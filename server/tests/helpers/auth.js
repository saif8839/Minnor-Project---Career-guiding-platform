const crypto = require('node:crypto');
const jwt = require('jsonwebtoken');
const Session = require('../../models/Session');
const {
  DAY_MS,
  absoluteDays,
  refreshDays,
  hashToken,
  randomToken,
  signAccessToken,
} = require('../../utils/session');

async function createSession(user, overrides = {}) {
  const now = new Date();
  const absoluteExpiresAt = new Date(now.getTime() + absoluteDays() * DAY_MS);
  const expiresAt = new Date(Math.min(now.getTime() + refreshDays() * DAY_MS, absoluteExpiresAt.getTime()));
  return Session.create({
    userId: user._id ?? user.id,
    tokenHash: hashToken(randomToken()),
    expiresAt,
    absoluteExpiresAt,
    lastUsedAt: now,
    ...overrides,
  });
}

async function accessTokenFor(user, { sessionOverrides = {}, expiresIn = '15m' } = {}) {
  const session = await createSession(user, sessionOverrides);
  if (expiresIn === '15m') return signAccessToken(user, session._id);
  return jwt.sign({
    sub: String(user._id ?? user.id),
    role: user.role,
    typ: 'access',
    sid: String(session._id),
    jti: crypto.randomUUID(),
  }, process.env.JWT_SECRET, { algorithm: 'HS256', expiresIn });
}

module.exports = { createSession, accessTokenFor };
