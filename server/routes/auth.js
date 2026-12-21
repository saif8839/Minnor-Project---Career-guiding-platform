const router = require('express').Router();
const crypto = require('node:crypto');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { authMiddleware } = require('../middleware/authMiddleware');
const { publicUser, isApprovedExpert } = require('../services/expertAccess');
const {
  ValidationError,
  validateFields,
  validateEmail,
  validateName,
  validateLoginPassword,
  validateNewPassword,
} = require('../utils/validation');

const signToken = (user) =>
  jwt.sign({ id: user._id, role: user.role }, process.env.JWT_SECRET, {
    algorithm: 'HS256',
    expiresIn: '7d',
    // Distinct login tokens let clients ignore stale responses from older sessions.
    jwtid: crypto.randomUUID(),
  });

function sendValidationError(res, err) {
  return res.status(err.status || 400).json({ error: err.message, code: err.code || 'VALIDATION_ERROR' });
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
    const requestExpert = body.requestExpert === true;

    const existing = await User.findOne({ email });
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

    return res.status(201).json({ token: signToken(user), user: publicUser(user) });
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

    const user = await User.findOne({ email });
    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password.', code: 'INVALID_CREDENTIALS' });
    }
    const valid = await user.comparePassword(password);
    if (!valid) {
      return res.status(401).json({ error: 'Invalid email or password.', code: 'INVALID_CREDENTIALS' });
    }

    return res.json({ token: signToken(user), user: publicUser(user) });
  } catch (err) {
    if (err instanceof ValidationError) return sendValidationError(res, err);
    return res.status(500).json({ error: 'Sign in failed. Please try again.', code: 'LOGIN_FAILED' });
  }
});

// GET /api/auth/me
router.get('/me', authMiddleware, (req, res) => {
  res.json({ user: publicUser(req.user) });
});

// POST /api/auth/request-expert
router.post('/request-expert', authMiddleware, async (req, res) => {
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
