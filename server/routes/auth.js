const router = require('express').Router();
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const Session = require('../models/Session');
const Summary = require('../models/Summary');
const Expert = require('../models/Expert');
const AiUsage = require('../models/AiUsage');
const { authMiddleware } = require('../middleware/authMiddleware');
const { requireCookieCsrf } = require('../middleware/csrf');
const { publicUser, isApprovedExpert } = require('../services/expertAccess');
const {
  DAY_MS, REFRESH_COOKIE, REFRESH_GRACE_MS, absoluteDays, refreshDays, randomToken, hashToken,
  parseCookies, setRefreshCookie, clearRefreshCookie, signAccessToken,
} = require('../utils/session');
const {
  ValidationError,
  validateFields,
  validateEmail,
  validateName,
  validateLoginPassword,
  validateNewPassword,
} = require('../utils/validation');
const { isMentorshipEnabled } = require('../utils/featureFlags');
const {
  markAccountDeleted,
  reconcileDeletedAccount,
  runInTransaction,
  transactionsRequired,
} = require('../services/accountLifecycle');

// A real bcrypt comparison for unknown emails keeps failed-login timing similar.
const DUMMY_HASH = '$2b$12$EKaL9EXuu9WUiJGJdMKrWOlgxMdPNOdIRq5aLXtk0UvOtuTpAR.02';
const ROTATED_TOKEN_HISTORY = 10;

function sendValidationError(res, err) {
  return res.status(err.status || 400).json({ error: err.message, code: err.code || 'VALIDATION_ERROR' });
}

async function startSession(user, res) {
  const raw = randomToken();
  const now = new Date();
  const absoluteExpiresAt = new Date(now.getTime() + absoluteDays() * DAY_MS);
  const expiresAt = new Date(Math.min(now.getTime() + refreshDays() * DAY_MS, absoluteExpiresAt.getTime()));
  const session = await Session.create({
    userId: user._id,
    tokenHash: hashToken(raw),
    expiresAt,
    absoluteExpiresAt,
    lastUsedAt: now,
  });
  setRefreshCookie(res, raw, expiresAt);
  return session;
}

function authPayload(user, session) {
  return { token: signAccessToken(user, session._id), user: publicUser(user) };
}

// POST /api/auth/register
// Accepts optional `requestExpert: true`; the role itself is always assigned server-side.
router.post('/register', async (req, res) => {
  const body = req.body || {};
  try {
    validateFields(body, ['name', 'email', 'password', 'requestExpert', 'role', 'expertStatus']);
    if (body.requestExpert !== undefined && typeof body.requestExpert !== 'boolean') {
      throw new ValidationError('requestExpert must be a boolean.');
    }
    const name = validateName(body.name);
    const email = validateEmail(body.email);
    const password = validateNewPassword(body.password);
    const requestExpert = isMentorshipEnabled() && body.requestExpert === true;

    const existing = await User.findOne({ email }).select('_id');
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists.', code: 'EMAIL_TAKEN' });
    }

    const user = await User.create({
      name,
      email,
      password,
      role: 'student',
      expertStatus: requestExpert ? 'pending' : 'none',
    });

    const session = await startSession(user, res);
    return res.status(201).json(authPayload(user, session));
  } catch (err) {
    if (err instanceof ValidationError) return sendValidationError(res, err);
    if (err.code === 11000) {
      return res.status(409).json({ error: 'An account with this email already exists.', code: 'EMAIL_TAKEN' });
    }
    return res.status(500).json({ error: 'Registration failed. Please try again.', code: 'REGISTRATION_FAILED' });
  }
});

// POST /api/auth/login
router.post('/login', async (req, res) => {
  const body = req.body || {};
  try {
    validateFields(body, ['email', 'password']);
    const email = validateEmail(body.email);
    const password = validateLoginPassword(body.password);

    const user = await User.findOne({ email }).select('+password');
    const valid = user
      ? await user.comparePassword(password)
      : await bcrypt.compare(password, DUMMY_HASH);
    if (!user || !valid) {
      return res.status(401).json({ error: 'Invalid email or password.', code: 'INVALID_CREDENTIALS' });
    }

    const session = await startSession(user, res);
    return res.json(authPayload(user, session));
  } catch (err) {
    if (err instanceof ValidationError) return sendValidationError(res, err);
    return res.status(500).json({ error: 'Sign in failed. Please try again.', code: 'LOGIN_FAILED' });
  }
});

// POST /api/auth/refresh
// Rotates the refresh token. A concurrent duplicate within the grace window
// receives a fresh access token without overwriting the winner's cookie.
router.post('/refresh', requireCookieCsrf, async (req, res) => {
  const raw = parseCookies(req.headers.cookie)[REFRESH_COOKIE];
  if (!raw) return res.status(401).json({ error: 'Your session has expired.', code: 'REFRESH_MISSING' });
  const now = new Date();
  const currentHash = hashToken(raw);
  const nextRaw = randomToken();
  const nextHash = hashToken(nextRaw);

  const current = await Session.findOne({
    tokenHash: currentHash, revokedAt: null,
    expiresAt: { $gt: now }, absoluteExpiresAt: { $gt: now },
  });
  if (current) {
    const nextExpiry = new Date(Math.min(now.getTime() + refreshDays() * DAY_MS, current.absoluteExpiresAt.getTime()));
    const rotated = await Session.findOneAndUpdate(
      {
        _id: current._id, tokenHash: currentHash, revokedAt: null,
        expiresAt: { $gt: now }, absoluteExpiresAt: { $gt: now },
      },
      {
        $set: { tokenHash: nextHash, lastUsedAt: now, expiresAt: nextExpiry },
        $push: {
          rotatedTokens: {
            $each: [{ tokenHash: currentHash, rotatedAt: now }],
            $slice: -ROTATED_TOKEN_HISTORY,
          },
        },
      },
      { returnDocument: 'after' },
    );
    if (rotated) {
      const user = await User.findById(rotated.userId).select('-password');
      if (!user) {
        await Session.updateOne({ _id: rotated._id }, { $set: { revokedAt: now } });
        clearRefreshCookie(res);
        return res.status(401).json({ error: 'Your session is invalid.', code: 'SESSION_INVALID' });
      }
      setRefreshCookie(res, nextRaw, rotated.expiresAt);
      return res.json(authPayload(user, rotated));
    }
  }

  // A concurrent or out-of-order request may present a token that was rotated
  // moments ago (the losing request never overwrites the winner's cookie).
  const previous = await Session.findOne({
    'rotatedTokens.tokenHash': currentHash, revokedAt: null,
    expiresAt: { $gt: now }, absoluteExpiresAt: { $gt: now },
  });
  if (previous) {
    const entry = previous.rotatedTokens.find(item => item.tokenHash === currentHash);
    const elapsed = entry ? now.getTime() - entry.rotatedAt.getTime() : Infinity;
    if (elapsed <= REFRESH_GRACE_MS) {
      const user = await User.findById(previous.userId).select('-password');
      if (user) return res.json(authPayload(user, previous));
      await Session.updateOne({ _id: previous._id }, { $set: { revokedAt: now } });
    } else {
      // Reuse of a consumed refresh token outside the grace window: revoke the
      // whole session family so a stolen copy cannot keep refreshing.
      await Session.updateOne({ _id: previous._id, revokedAt: null }, { $set: { revokedAt: now } });
      clearRefreshCookie(res);
      return res.status(401).json({ error: 'Your session has ended. Please sign in again.', code: 'SESSION_REUSED' });
    }
  }
  clearRefreshCookie(res);
  return res.status(401).json({ error: 'Your session has expired.', code: 'REFRESH_INVALID' });
});

// POST /api/auth/logout
router.post('/logout', requireCookieCsrf, async (req, res) => {
  const raw = parseCookies(req.headers.cookie)[REFRESH_COOKIE];
  if (raw) {
    const hash = hashToken(raw);
    await Session.updateMany(
      { $or: [{ tokenHash: hash }, { 'rotatedTokens.tokenHash': hash }], revokedAt: null },
      { $set: { revokedAt: new Date() } },
    );
  }
  clearRefreshCookie(res);
  return res.status(204).end();
});

// GET /api/auth/me
router.get('/me', authMiddleware, (req, res) => {
  res.json({ user: publicUser(req.user) });
});

// DELETE /api/auth/account
// Requires the current password and an explicit confirmation phrase. Deletes
// the account, all sessions, owned reports (with embedded translations) and
// mentor uploads tied to this account. Shared career nodes are never deleted.
router.delete('/account', authMiddleware, async (req, res) => {
  try {
    validateFields(req.body ?? {}, ['password', 'confirm']);
    const password = validateLoginPassword(req.body?.password);
    if (req.body?.confirm !== 'DELETE') {
      throw new ValidationError('Type DELETE to confirm account deletion.', 'CONFIRMATION_REQUIRED');
    }
    const user = await User.findById(req.user._id).select('+password');
    if (!user) {
      return res.status(404).json({ error: 'Account not found.', code: 'ACCOUNT_NOT_FOUND' });
    }
    const valid = await user.comparePassword(password);
    if (!valid) {
      // 403 (not 401) keeps the client refresh interceptor from treating a
      // re-authentication mismatch as an expired access token.
      return res.status(403).json({ error: 'Password is incorrect.', code: 'INVALID_CREDENTIALS' });
    }
    // The durable deletion marker wins any race with in-flight report
    // persistence. In production this runs as a MongoDB transaction so deletion
    // of personal records and the lifecycle guard commit atomically.
    const production = transactionsRequired(process.env);
    await runInTransaction(async (session) => {
      if (session) {
        await markAccountDeleted(user._id, new Date(), session);
        await Summary.deleteMany({ userId: user._id }, { session });
        await Session.deleteMany({ userId: user._id }, { session });
        await Expert.deleteMany({ userId: user._id }, { session });
        await AiUsage.deleteMany({ _id: { $regex: `:user:${user._id}$` } }, { session });
        await User.deleteOne({ _id: user._id }, { session });
        return;
      }
      if (production) {
        const err = new Error('MongoDB transactions are required for account lifecycle safety in production.');
        err.code = 'TRANSACTIONS_REQUIRED';
        throw err;
      }
      // Standalone development/test fallback with idempotent reconciliation.
      await markAccountDeleted(user._id);
      await reconcileDeletedAccount(user._id);
    }, { env: process.env, allowFallback: !production });
    // Idempotent cleanup for interrupted standalone fallback runs.
    if (!production) await reconcileDeletedAccount(user._id).catch(() => {});
    clearRefreshCookie(res);
    return res.status(204).end();
  } catch (err) {
    if (err instanceof ValidationError) return sendValidationError(res, err);
    if (err?.code === 'TRANSACTIONS_REQUIRED') {
      return res.status(503).json({ error: 'Account lifecycle protection is unavailable. Please try again later.', code: 'LIFECYCLE_UNAVAILABLE' });
    }
    return res.status(500).json({ error: 'Account deletion failed. Please try again.', code: 'ACCOUNT_DELETION_FAILED' });
  }
});

// POST /api/auth/request-expert
router.post('/request-expert', authMiddleware, async (req, res) => {
  if (!isMentorshipEnabled()) {
    return res.status(404).json({ error: 'Mentorship is not available.', code: 'MENTORSHIP_DISABLED' });
  }
  validateFields(req.body ?? {}, []);
  try {
    if (isApprovedExpert(req.user)) {
      return res.status(409).json({ error: 'This account is already an approved mentor.', code: 'EXPERT_ALREADY_APPROVED' });
    }
    if (req.user.expertStatus === 'pending') {
      return res.status(409).json({ error: 'Your mentor request is already pending review.', code: 'EXPERT_REQUEST_PENDING' });
    }
    req.user.expertStatus = 'pending';
    await req.user.save();
    return res.json({ user: publicUser(req.user) });
  } catch (err) {
    return res.status(500).json({ error: 'Could not submit the mentor request. Please try again.', code: 'EXPERT_REQUEST_FAILED' });
  }
});

module.exports = router;
