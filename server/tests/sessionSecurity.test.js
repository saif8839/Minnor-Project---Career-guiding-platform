const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { once } = require('node:events');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { getDatabaseUri } = require('../config/database');
const { validateRuntimeConfig } = require('../config/runtime');

// No AI is needed for session security.
const ai = require('../utils/ai');
ai.generateSearchNodes = async () => [];
ai.generateChildNodes = async () => [];
ai.generatePathSummary = async () => { throw new Error('unexpected AI call'); };
ai.generateSkillCareers = async () => { throw new Error('unexpected AI call'); };
ai.generateReportTranslation = async () => { throw new Error('unexpected AI call'); };

const { createApp } = require('../app');
const User = require('../models/User');
const Session = require('../models/Session');
const { cookieSettings, hashToken } = require('../utils/session');

const ORIGIN = 'http://localhost:5173';
const CSRF = { Origin: ORIGIN, 'X-CSRF': '1' };

function setCookies(response) {
  const values = typeof response.headers.getSetCookie === 'function'
    ? response.headers.getSetCookie()
    : [response.headers.get('set-cookie')].filter(Boolean);
  return values;
}

function refreshCookie(response) {
  const cookie = setCookies(response).find(value => value.startsWith('pf_refresh='));
  return cookie ? cookie.split(';')[0] : null;
}

function rawCookieToken(cookie) {
  return cookie.slice('pf_refresh='.length);
}

async function api(t) {
  const app = createApp({ NODE_ENV: 'test', AI_RATE_LIMIT: '1000' });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}/api`;
  return async (method, path, { body, headers = {} } = {}) => {
    const response = await fetch(base + path, {
      method,
      headers: { 'Content-Type': 'application/json', ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await response.text();
    return { status: response.status, headers: response.headers, body: text ? JSON.parse(text) : null, text };
  };
}

let mongo;
let account = 0;
before(async () => {
  process.env.JWT_SECRET = 'isolated-session-security-secret';
  mongo = await MongoMemoryServer.create({ instance: { ip: '127.0.0.1' } });
  const testUri = getDatabaseUri({ NODE_ENV: 'test' }, { testUri: mongo.getUri('session_test') });
  await mongoose.connect(testUri);
  await Promise.all([User.init(), Session.init()]);
});
after(async () => {
  await mongoose.disconnect();
  if (mongo) await mongo.stop();
});
beforeEach(async () => {
  await Promise.all([User.deleteMany({}), Session.deleteMany({})]);
});

async function register(call) {
  account++;
  const response = await call('POST', '/auth/register', {
    body: { name: `Session User ${account}`, email: `session${account}@example.test`, password: 'Fixture123' },
  });
  assert.equal(response.status, 201);
  return response;
}

test('session collection defines the expiresAt TTL index', async () => {
  const indexes = await Session.collection.indexes();
  const ttl = indexes.find(index => index.key?.expiresAt === 1);
  assert.ok(ttl, 'Session collection has an expiresAt index');
  assert.equal(ttl.expireAfterSeconds, 0);
  assert.ok(indexes.some(index => index.unique && index.key?.tokenHash === 1));
  assert.ok(indexes.some(index => index.key?.['rotatedTokens.tokenHash'] === 1));
});

test('login issues a short-lived access token and a hashed HttpOnly refresh session', async (t) => {
  const call = await api(t);
  const registered = await register(call);
  const decoded = jwt.decode(registered.body.token);
  assert.ok(decoded.exp - decoded.iat <= 15 * 60);
  assert.equal(decoded.typ, 'access');
  assert.ok(decoded.sid);
  assert.ok(decoded.jti);
  assert.equal(registered.body.user.password, undefined);

  const cookie = refreshCookie(registered);
  assert.ok(cookie);
  const raw = rawCookieToken(cookie);
  const email = registered.body.user.email;
  const cookieHeader = setCookies(registered).find(value => value.startsWith('pf_refresh='));
  assert.match(cookieHeader, /HttpOnly/i);
  assert.match(cookieHeader, /Path=\/api\/auth/i);
  assert.match(cookieHeader, /SameSite=Lax/i);
  const session = await Session.findOne({});
  assert.notEqual(session.tokenHash, raw);
  assert.equal(session.tokenHash, crypto.createHash('sha256').update(raw).digest('hex'));
  assert.equal((await User.findOne({ email })).password, undefined);
  assert.ok((await User.findOne({ email }).select('+password')).password);

  // Plaintext refresh credentials only travel in the HttpOnly cookie.
  assert.equal(registered.text.includes(raw), false);
  assert.equal(JSON.stringify(registered.body).includes(session.tokenHash), false);
  assert.equal(registered.text.includes('tokenHash'), false);
});

test('refresh rotates atomically under concurrency and grace-window expiry turns reuse into revocation', async (t) => {
  const call = await api(t);
  const registered = await register(call);
  const cookie = refreshCookie(registered);
  const originalHash = hashToken(rawCookieToken(cookie));

  const responses = await Promise.all(Array.from({ length: 5 }, () =>
    call('POST', '/auth/refresh', { body: {}, headers: { Cookie: cookie, ...CSRF } })));
  for (const response of responses) assert.equal(response.status, 200);
  const rotatedCookies = responses.flatMap(response => setCookies(response))
    .filter(value => value.startsWith('pf_refresh='));
  assert.equal(rotatedCookies.length, 1, 'only the winning refresh rotates the cookie');
  const winner = responses.find(response => setCookies(response).some(v => v.startsWith('pf_refresh=')));
  const nextCookie = refreshCookie(winner);
  assert.notEqual(nextCookie, cookie);
  let session = await Session.findOne({});
  assert.equal(session.revokedAt, null);
  assert.equal(session.tokenHash, hashToken(rawCookieToken(nextCookie)));
  assert.equal(session.rotatedTokens.length, 1);
  assert.equal(session.rotatedTokens[0].tokenHash, originalHash);
  assert.equal(session.rotatedTokens.some(item => item.tokenHash === rawCookieToken(nextCookie)), false);

  // Every plaintext refresh token stays out of JSON response bodies.
  for (const response of responses) {
    assert.equal(response.text.includes(rawCookieToken(cookie)), false);
    assert.equal(response.text.includes(rawCookieToken(nextCookie)), false);
  }

  // A concurrent/out-of-order request with the old cookie inside the grace
  // window gets an access token but no replacement cookie.
  const inGrace = await call('POST', '/auth/refresh', { body: {}, headers: { Cookie: cookie, ...CSRF } });
  assert.equal(inGrace.status, 200);
  assert.equal(refreshCookie(inGrace), null);
  assert.equal(inGrace.text.includes(rawCookieToken(cookie)), false);

  // Outside the grace window the old token is treated as replay and revokes
  // the whole session family.
  await Session.updateOne(
    { _id: session._id, 'rotatedTokens.tokenHash': originalHash },
    { $set: { 'rotatedTokens.$.rotatedAt': new Date(Date.now() - 60_000) } },
  );
  const reused = await call('POST', '/auth/refresh', { body: {}, headers: { Cookie: cookie, ...CSRF } });
  assert.equal(reused.status, 401);
  assert.equal(reused.body.code, 'SESSION_REUSED');
  assert.ok(setCookies(reused).some(value => value.startsWith('pf_refresh=;')));
  session = await Session.findOne({});
  assert.ok(session.revokedAt);
  const newCookieAfterRevoke = await call('POST', '/auth/refresh', {
    body: {}, headers: { Cookie: nextCookie, ...CSRF },
  });
  assert.equal(newCookieAfterRevoke.status, 401);

  // A tampered or expired token never restores a session.
  const fresh = await call('POST', '/auth/login', {
    body: { email: registered.body.user.email, password: 'Fixture123' },
  });
  const freshCookie = refreshCookie(fresh);
  const tampered = await call('POST', '/auth/refresh', {
    body: {}, headers: { Cookie: `${freshCookie.slice(0, -1)}x`, ...CSRF },
  });
  assert.equal(tampered.status, 401);
  await Session.updateMany({}, { $set: { expiresAt: new Date(Date.now() - 1000) } });
  const expired = await call('POST', '/auth/refresh', { body: {}, headers: { Cookie: freshCookie, ...CSRF } });
  assert.equal(expired.status, 401);
});

test('multiple sequential rotations keep a short replay history for out-of-order tabs', async (t) => {
  const call = await api(t);
  const registered = await register(call);
  const t0 = refreshCookie(registered);
  const first = await call('POST', '/auth/refresh', { body: {}, headers: { Cookie: t0, ...CSRF } });
  assert.equal(first.status, 200);
  const t1 = refreshCookie(first);
  const second = await call('POST', '/auth/refresh', { body: {}, headers: { Cookie: t1, ...CSRF } });
  assert.equal(second.status, 200);
  const t2 = refreshCookie(second);
  assert.ok(t2 && t2 !== t1 && t1 !== t0);

  let session = await Session.findOne({});
  assert.equal(session.rotatedTokens.length, 2);
  assert.equal(session.tokenHash, hashToken(rawCookieToken(t2)));
  assert.deepEqual(
    session.rotatedTokens.map(item => item.tokenHash),
    [rawCookieToken(t0), rawCookieToken(t1)].map(hashToken),
  );

  // Delayed t0 still works inside the grace window even though t1 already rotated.
  const delayed = await call('POST', '/auth/refresh', { body: {}, headers: { Cookie: t0, ...CSRF } });
  assert.equal(delayed.status, 200);
  assert.equal(refreshCookie(delayed), null);
  assert.equal(delayed.text.includes(rawCookieToken(t0)), false);

  // Once the delayed token is older than the grace window, replay revokes it.
  await Session.updateOne({ _id: session._id }, {
    $set: { 'rotatedTokens.0.rotatedAt': new Date(Date.now() - 60_000) },
  });
  const replay = await call('POST', '/auth/refresh', { body: {}, headers: { Cookie: t0, ...CSRF } });
  assert.equal(replay.status, 401);
  assert.equal(replay.body.code, 'SESSION_REUSED');
  session = await Session.findOne({});
  assert.ok(session.revokedAt);
});

test('cookie endpoints require Origin and CSRF protection, and logout revokes the access token', async (t) => {
  const call = await api(t);
  const registered = await register(call);
  const cookie = refreshCookie(registered);
  const access = registered.body.token;

  let response = await call('POST', '/auth/refresh', { body: {}, headers: { Cookie: cookie } });
  assert.equal(response.status, 403);
  assert.equal(response.body.code, 'CSRF_ORIGIN_DENIED');
  response = await call('POST', '/auth/refresh', {
    body: {}, headers: { Cookie: cookie, Origin: 'https://evil.example', 'X-CSRF': '1' },
  });
  assert.equal(response.status, 403);
  response = await call('POST', '/auth/refresh', {
    body: {}, headers: { Cookie: cookie, Origin: ORIGIN },
  });
  assert.equal(response.status, 403);
  assert.equal(response.body.code, 'CSRF_HEADER_REQUIRED');

  response = await call('GET', '/auth/me', { headers: { Authorization: `Bearer ${access}` } });
  assert.equal(response.status, 200);
  response = await call('POST', '/auth/logout', { body: {}, headers: { Cookie: cookie, ...CSRF } });
  assert.equal(response.status, 204);
  assert.ok(setCookies(response).some(value => value.startsWith('pf_refresh=;')));
  response = await call('GET', '/auth/me', { headers: { Authorization: `Bearer ${access}` } });
  assert.equal(response.status, 401);
  assert.equal(response.body.code, 'SESSION_REVOKED');
  response = await call('POST', '/auth/refresh', { body: {}, headers: { Cookie: cookie, ...CSRF } });
  assert.equal(response.status, 401);

  // Logout also revokes a session referenced by a rotated (previous) cookie.
  const fresh = await register(call);
  const original = refreshCookie(fresh);
  const rotated = await call('POST', '/auth/refresh', { body: {}, headers: { Cookie: original, ...CSRF } });
  const next = refreshCookie(rotated);
  response = await call('POST', '/auth/logout', { body: {}, headers: { Cookie: original, ...CSRF } });
  assert.equal(response.status, 204);
  response = await call('POST', '/auth/refresh', { body: {}, headers: { Cookie: next, ...CSRF } });
  assert.equal(response.status, 401);
});

test('same-site auth works with first-party cookies and fails closed when the refresh cookie is blocked', async (t) => {
  const call = await api(t);
  const registered = await register(call);
  const cookie = refreshCookie(registered);
  assert.match(cookieSettings().sameSite, /lax/i, 'development defaults to the same-site Lax cookie');

  // Same-site requests carry the first-party cookie; no third-party cookie is needed.
  const refreshed = await call('POST', '/auth/refresh', { body: {}, headers: { Cookie: cookie, ...CSRF } });
  assert.equal(refreshed.status, 200);
  assert.ok(jwt.decode(refreshed.body.token).sid);

  // If a browser blocks the third-party cookie entirely, recovery fails closed
  // without issuing an access token.
  const blocked = await call('POST', '/auth/refresh', { body: {}, headers: { ...CSRF } });
  assert.equal(blocked.status, 401);
  assert.equal(blocked.body.code, 'REFRESH_MISSING');
  assert.equal(blocked.body.token, undefined);
});

test('login failures are generic and cookie attributes match the environment', async (t) => {
  const call = await api(t);
  const registered = await register(call);
  const unknown = await call('POST', '/auth/login', {
    body: { email: 'nobody@example.test', password: 'Wrong123' },
  });
  const wrong = await call('POST', '/auth/login', {
    body: { email: registered.body.user.email, password: 'Wrong123' },
  });
  assert.equal(unknown.status, 401);
  assert.equal(wrong.status, 401);
  assert.deepEqual(unknown.body, wrong.body);
  assert.equal(setCookies(unknown).length, 0);

  const saved = { sameSite: process.env.COOKIE_SAME_SITE, secure: process.env.COOKIE_SECURE, mode: process.env.NODE_ENV };
  try {
    delete process.env.COOKIE_SAME_SITE;
    delete process.env.COOKIE_SECURE;
    process.env.NODE_ENV = 'development';
    assert.equal(cookieSettings().sameSite, 'lax');
    assert.equal(cookieSettings().secure, false);
    // Preferred same-site production deployment defaults to Lax + Secure.
    process.env.NODE_ENV = 'production';
    assert.equal(cookieSettings().sameSite, 'lax');
    assert.equal(cookieSettings().secure, true);
    process.env.COOKIE_SAME_SITE = 'strict';
    assert.equal(cookieSettings().sameSite, 'strict');
    process.env.COOKIE_SAME_SITE = 'none';
    assert.equal(cookieSettings().sameSite, 'none');
    assert.equal(cookieSettings().secure, true);
    process.env.COOKIE_SECURE = 'false';
    assert.throws(() => cookieSettings(), /requires secure cookies/);
  } finally {
    process.env.NODE_ENV = saved.mode;
    if (saved.sameSite === undefined) delete process.env.COOKIE_SAME_SITE; else process.env.COOKIE_SAME_SITE = saved.sameSite;
    if (saved.secure === undefined) delete process.env.COOKIE_SECURE; else process.env.COOKIE_SECURE = saved.secure;
  }

  const strong = 'Pf8!qR2#vL9@xT4$mN7&cK1*wD6^hG3%';
  assert.throws(() => validateRuntimeConfig({
    NODE_ENV: 'production', JWT_SECRET: strong, CLIENT_URL: 'https://app.example.test', COOKIE_SECURE: 'false',
  }), /COOKIE_SECURE=false/);
  assert.throws(() => validateRuntimeConfig({
    NODE_ENV: 'development', JWT_SECRET: strong, COOKIE_SAME_SITE: 'none', COOKIE_SECURE: 'false',
  }), /COOKIE_SECURE=false/);
  assert.throws(() => validateRuntimeConfig({
    NODE_ENV: 'development', JWT_SECRET: strong, COOKIE_SAME_SITE: 'invalid',
  }), /COOKIE_SAME_SITE/);
});
