const crypto = require('node:crypto');
const jwt = require('jsonwebtoken');

const REFRESH_COOKIE = 'pf_refresh';
const REFRESH_GRACE_MS = 30_000;
const DAY_MS = 86_400_000;

function positiveDays(name, fallback) {
  const value = Number(process.env[name]);
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

const refreshDays = () => positiveDays('REFRESH_TOKEN_TTL_DAYS', 30);
const absoluteDays = () => positiveDays('SESSION_ABSOLUTE_TTL_DAYS', 90);
const guestDays = () => positiveDays('GUEST_REPORT_TTL_DAYS', 30);

function randomToken() {
  return crypto.randomBytes(32).toString('base64url');
}

function hashToken(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex');
}

function tokensMatch(rawToken, storedHash) {
  if (!rawToken || !storedHash) return false;
  const presented = Buffer.from(hashToken(rawToken));
  const stored = Buffer.from(String(storedHash));
  return presented.length === stored.length && crypto.timingSafeEqual(presented, stored);
}

function cookieSettings() {
  const production = process.env.NODE_ENV === 'production';
  // Same-site deployment is the preferred architecture, so Lax is the default
  // in every environment. Cross-site deployments must opt in explicitly.
  const sameSite = String(process.env.COOKIE_SAME_SITE || 'lax').toLowerCase();
  if (!['lax', 'strict', 'none'].includes(sameSite)) throw new Error('COOKIE_SAME_SITE must be lax, strict or none.');
  if (sameSite === 'none' && process.env.COOKIE_SECURE === 'false') {
    throw new Error('COOKIE_SAME_SITE=none requires secure cookies.');
  }
  const secure = process.env.COOKIE_SECURE === 'true' || production || sameSite === 'none';
  return { httpOnly: true, secure, sameSite, path: '/api/auth' };
}

function setRefreshCookie(res, token, expires) {
  res.cookie(REFRESH_COOKIE, token, { ...cookieSettings(), expires });
}

function clearRefreshCookie(res) {
  res.clearCookie(REFRESH_COOKIE, cookieSettings());
}

function parseCookies(header = '') {
  const cookies = {};
  for (const part of String(header).split(';')) {
    const index = part.indexOf('=');
    if (index === -1) continue;
    const name = part.slice(0, index).trim();
    if (!name || Object.hasOwn(cookies, name)) continue;
    try {
      cookies[name] = decodeURIComponent(part.slice(index + 1).trim());
    } catch {
      cookies[name] = part.slice(index + 1).trim();
    }
  }
  return cookies;
}

function signAccessToken(user, sessionId) {
  return jwt.sign({
    sub: String(user._id),
    role: user.role,
    typ: 'access',
    ...(sessionId && { sid: String(sessionId) }),
  }, process.env.JWT_SECRET, {
    algorithm: 'HS256',
    expiresIn: process.env.ACCESS_TOKEN_TTL || '15m',
    jwtid: crypto.randomUUID(),
  });
}

function guestTokenExpiry() {
  return new Date(Date.now() + guestDays() * DAY_MS);
}

module.exports = {
  REFRESH_COOKIE,
  REFRESH_GRACE_MS,
  DAY_MS,
  refreshDays,
  absoluteDays,
  guestDays,
  randomToken,
  hashToken,
  tokensMatch,
  cookieSettings,
  setRefreshCookie,
  clearRefreshCookie,
  parseCookies,
  signAccessToken,
  guestTokenExpiry,
};
