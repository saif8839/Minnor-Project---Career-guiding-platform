const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { execFile } = require('node:child_process');
const path = require('node:path');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const { MongoMemoryServer } = require('mongodb-memory-server');
const User = require('../models/User');
const Expert = require('../models/Expert');
const { approveExpertUser, rejectExpertUser } = require('../services/expertAccess');

process.env.JWT_SECRET = 'phase-1a-test-secret';

let mongo;
let server;
let base;
let testUri;

before(async () => {
  mongo = await MongoMemoryServer.create({ instance: { ip: '127.0.0.1' } });
  testUri = mongo.getUri('pathfinder_auth_test');
  await mongoose.connect(testUri);
  await User.init();
  const app = require('../app').createApp({ NODE_ENV: 'test', AUTH_RATE_LIMIT: 100 });
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = `http://127.0.0.1:${server.address().port}/api`;
});

after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  await mongoose.disconnect();
  if (mongo) await mongo.stop();
});

async function call(method, route, { body, token } = {}) {
  const response = await fetch(base + route, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const text = await response.text();
  return { status: response.status, body: text ? JSON.parse(text) : null, text };
}

const PASSWORD = 'Str0ngPassw0rd1';
const unique = () => `user-${Date.now()}-${Math.random().toString(16).slice(2)}@example.com`;

test('registration validation rejects invalid input with safe 400 responses', async () => {
  const cases = [
    [{}, 'NAME_REQUIRED'],
    [{ name: 'A', email: 'a@b.co', password: PASSWORD }, 'NAME_INVALID'],
    [{ name: 'Valid Name', email: 'not-an-email', password: PASSWORD }, 'EMAIL_INVALID'],
    [{ name: 'Valid Name', email: 'a@b.co', password: 'short1' }, 'PASSWORD_TOO_SHORT'],
    [{ name: 'Valid Name', email: 'a@b.co', password: 'onlyletters' }, 'PASSWORD_WEAK'],
    [{ name: 'Valid Name', email: 'a@b.co', password: 'A1'.repeat(40) }, 'PASSWORD_TOO_LONG'],
  ];
  for (const [body, code] of cases) {
    const result = await call('POST', '/auth/register', { body });
    assert.equal(result.status, 400, `expected 400 for ${code}`);
    assert.equal(result.body.code, code);
    if (body.password) assert.equal(result.text.includes(body.password), false);
  }
});

test('registration normalizes email and rejects duplicates case-insensitively', async () => {
  const email = unique();
  const created = await call('POST', '/auth/register', {
    body: { name: '  Case   Tester ', email: `  ${email.toUpperCase()}  `, password: PASSWORD },
  });
  assert.equal(created.status, 201);
  assert.equal(created.body.user.email, email);
  assert.equal(created.body.user.name, 'Case Tester');
  assert.equal(created.body.user.role, 'student');
  assert.equal(created.body.user.expertStatus, 'none');
  assert.ok(created.body.token);

  const duplicate = await call('POST', '/auth/register', {
    body: { name: 'Duplicate', email: email.toUpperCase(), password: PASSWORD },
  });
  assert.equal(duplicate.status, 409);
  assert.equal(duplicate.body.code, 'EMAIL_TAKEN');
});

test('login accepts differently-cased email and never exposes password hashes', async () => {
  const email = unique();
  const registered = await call('POST', '/auth/register', {
    body: { name: 'Login Tester', email, password: PASSWORD },
  });

  const login = await call('POST', '/auth/login', {
    body: { email: `  ${email.toUpperCase()}  `, password: PASSWORD },
  });
  assert.equal(login.status, 200);
  assert.equal(login.body.user.id, registered.body.user.id);
  for (const payload of [registered.text, login.text]) {
    assert.ok(!payload.includes('$2a$') && !payload.includes('$2b$'));
    assert.equal(payload.includes('"password"'), false);
  }

  const wrong = await call('POST', '/auth/login', { body: { email, password: 'Wr0ngPassword1' } });
  const unknown = await call('POST', '/auth/login', { body: { email: unique(), password: PASSWORD } });
  assert.equal(wrong.status, 401);
  assert.equal(unknown.status, 401);
  assert.equal(wrong.body.message, undefined);
  assert.equal(wrong.body.error, unknown.body.error);
  assert.equal(wrong.body.code, 'INVALID_CREDENTIALS');
});

test('existing short legacy passwords still sign in', async () => {
  const email = unique();
  await User.create({ name: 'Legacy Student', email, password: 'old123' });
  const login = await call('POST', '/auth/login', { body: { email, password: 'old123' } });
  assert.equal(login.status, 200);
});

test('legacy stateless, malformed, expired and orphaned JWTs are rejected with distinct codes', async () => {
  const email = unique();
  const registered = await call('POST', '/auth/register', {
    body: { name: 'Token Tester', email, password: PASSWORD },
  });
  const userId = registered.body.user.id;
  const sessionId = jwt.decode(registered.body.token).sid;

  const missing = await call('GET', '/auth/me');
  assert.equal(missing.status, 401);
  assert.equal(missing.body.code, 'TOKEN_MISSING');

  const invalid = await call('GET', '/auth/me', { token: 'not-a-jwt' });
  assert.equal(invalid.status, 401);
  assert.equal(invalid.body.code, 'TOKEN_INVALID');

  // Previous releases signed stateless tokens with only `id`. They must not
  // fall back to unbound access; those users have to sign in again.
  const legacyIdToken = jwt.sign({ id: userId }, process.env.JWT_SECRET, { expiresIn: '7d' });
  let response = await call('GET', '/auth/me', { token: legacyIdToken });
  assert.equal(response.status, 401);
  assert.equal(response.body.code, 'TOKEN_INVALID');

  const noTypeToken = jwt.sign(
    { sub: userId, sid: new mongoose.Types.ObjectId().toString() },
    process.env.JWT_SECRET, { expiresIn: '7d' },
  );
  response = await call('GET', '/auth/me', { token: noTypeToken });
  assert.equal(response.status, 401);
  assert.equal(response.body.code, 'TOKEN_INVALID');

  const noSessionToken = jwt.sign(
    { sub: userId, typ: 'access' },
    process.env.JWT_SECRET, { expiresIn: '7d' },
  );
  response = await call('GET', '/auth/me', { token: noSessionToken });
  assert.equal(response.status, 401);
  assert.equal(response.body.code, 'TOKEN_INVALID');

  const wrongTypeToken = jwt.sign(
    { sub: userId, sid: sessionId, typ: 'refresh' },
    process.env.JWT_SECRET, { expiresIn: '7d' },
  );
  response = await call('GET', '/auth/me', { token: wrongTypeToken });
  assert.equal(response.status, 401);
  assert.equal(response.body.code, 'TOKEN_INVALID');

  const expiredToken = jwt.sign(
    { sub: userId, sid: sessionId, typ: 'access' },
    process.env.JWT_SECRET, { expiresIn: '-1s' },
  );
  response = await call('GET', '/auth/me', { token: expiredToken });
  assert.equal(response.status, 401);
  assert.equal(response.body.code, 'TOKEN_EXPIRED');

  const unknownSessionToken = jwt.sign(
    { sub: userId, sid: new mongoose.Types.ObjectId().toString(), typ: 'access' },
    process.env.JWT_SECRET, { expiresIn: '15m' },
  );
  response = await call('GET', '/auth/me', { token: unknownSessionToken });
  assert.equal(response.status, 401);
  assert.equal(response.body.code, 'SESSION_REVOKED');

  // A session whose user was removed is invalid too.
  await User.deleteOne({ _id: userId });
  response = await call('GET', '/auth/me', { token: registered.body.token });
  assert.equal(response.status, 401);
  assert.equal(response.body.code, 'TOKEN_INVALID');
});

test('authentication restoration returns the stored profile and role', async () => {
  const email = unique();
  const registered = await call('POST', '/auth/register', {
    body: { name: 'Restore Tester', email, password: PASSWORD },
  });
  const restored = await call('GET', '/auth/me', { token: registered.body.token });
  assert.equal(restored.status, 200);
  assert.deepEqual(restored.body.user, {
    id: registered.body.user.id,
    name: 'Restore Tester',
    email,
    role: 'student',
    expertStatus: 'none',
  });
  assert.equal(restored.text.includes('password'), false);
});

test('registration cannot self-grant expert privileges', async () => {
  const result = await call('POST', '/auth/register', {
    body: {
      name: 'Sneaky Student',
      email: unique(),
      password: PASSWORD,
      role: 'expert',
      expertStatus: 'approved',
    },
  });
  assert.equal(result.status, 201);
  assert.equal(result.body.user.role, 'student');
  assert.equal(result.body.user.expertStatus, 'none');
});

test('mentor requests are pending until explicitly approved', async (t) => {
  const previousMentorship = process.env.ENABLE_MENTORSHIP;
  process.env.ENABLE_MENTORSHIP = 'true';
  t.after(() => {
    if (previousMentorship === undefined) delete process.env.ENABLE_MENTORSHIP;
    else process.env.ENABLE_MENTORSHIP = previousMentorship;
  });
  const email = unique();
  const registered = await call('POST', '/auth/register', {
    body: { name: 'Pending Mentor', email, password: PASSWORD, requestExpert: true },
  });
  assert.equal(registered.body.user.role, 'student');
  assert.equal(registered.body.user.expertStatus, 'pending');
  const token = registered.body.token;

  const upload = { name: 'Mentor Video', field: 'Testing', videoUrl: 'https://youtu.be/ua-CiDNNj30' };
  const blocked = await call('POST', '/experts/upload', { body: upload, token });
  assert.equal(blocked.status, 403);
  assert.equal(blocked.body.code, 'EXPERT_APPROVAL_REQUIRED');

  const repeated = await call('POST', '/auth/request-expert', { token });
  assert.equal(repeated.status, 409);
  assert.equal(repeated.body.code, 'EXPERT_REQUEST_PENDING');

  const user = await User.findOne({ email });
  await approveExpertUser(user);

  const restored = await call('GET', '/auth/me', { token });
  assert.equal(restored.body.user.role, 'expert');
  assert.equal(restored.body.user.expertStatus, 'approved');

  const allowed = await call('POST', '/experts/upload', { body: upload, token });
  assert.equal(allowed.status, 201);

  const again = await call('POST', '/auth/request-expert', { token });
  assert.equal(again.status, 409);
  assert.equal(again.body.code, 'EXPERT_ALREADY_APPROVED');
});

test('rejected requests keep student access and can be resubmitted', async (t) => {
  const previousMentorship = process.env.ENABLE_MENTORSHIP;
  process.env.ENABLE_MENTORSHIP = 'true';
  t.after(() => {
    if (previousMentorship === undefined) delete process.env.ENABLE_MENTORSHIP;
    else process.env.ENABLE_MENTORSHIP = previousMentorship;
  });
  const email = unique();
  const registered = await call('POST', '/auth/register', {
    body: { name: 'Rejected Mentor', email, password: PASSWORD, requestExpert: true },
  });
  await rejectExpertUser(await User.findOne({ email }));

  const restored = await call('GET', '/auth/me', { token: registered.body.token });
  assert.equal(restored.body.user.role, 'student');
  assert.equal(restored.body.user.expertStatus, 'rejected');

  const resubmitted = await call('POST', '/auth/request-expert', { token: registered.body.token });
  assert.equal(resubmitted.status, 200);
  assert.equal(resubmitted.body.user.expertStatus, 'pending');
});

test('each login issues a distinct token for the same account', async () => {
  const email = unique();
  await call('POST', '/auth/register', { body: { name: 'Token Tester', email, password: PASSWORD } });
  const first = await call('POST', '/auth/login', { body: { email, password: PASSWORD } });
  const second = await call('POST', '/auth/login', { body: { email, password: PASSWORD } });
  assert.equal(first.status, 200);
  assert.equal(second.status, 200);
  assert.notEqual(first.body.token, second.body.token);
});

test('legacy expert accounts are not implicitly approved and can request verification', async (t) => {
  const previousMentorship = process.env.ENABLE_MENTORSHIP;
  process.env.ENABLE_MENTORSHIP = 'true';
  t.after(() => {
    if (previousMentorship === undefined) delete process.env.ENABLE_MENTORSHIP;
    else process.env.ENABLE_MENTORSHIP = previousMentorship;
  });
  const email = unique();
  const legacy = await User.create({ name: 'Legacy Expert', email, password: PASSWORD, role: 'expert' });
  // Simulate a record created before expertStatus existed at all.
  await User.collection.updateOne({ _id: legacy._id }, { $unset: { expertStatus: '' } });
  const existingContent = await Expert.create({
    name: 'Existing Mentor Video',
    field: 'Legacy',
    videoUrl: 'https://example.com/existing',
    userId: legacy._id,
  });

  const login = await call('POST', '/auth/login', { body: { email, password: PASSWORD } });
  assert.equal(login.status, 200);
  assert.equal(login.body.user.role, 'expert');
  assert.equal(login.body.user.expertStatus, 'none');
  const token = login.body.token;

  // Reading the account never rewrites the stored record.
  assert.equal((await User.collection.findOne({ _id: legacy._id })).expertStatus, undefined);

  // Uploads require explicit approval.
  const upload = { name: 'Legacy New Video', field: 'Testing', videoUrl: 'https://youtu.be/8hly31xKli0' };
  const blocked = await call('POST', '/experts/upload', { body: upload, token });
  assert.equal(blocked.status, 403);
  assert.equal(blocked.body.code, 'EXPERT_APPROVAL_REQUIRED');

  // Existing public mentor content stays visible and unchanged.
  const listing = await call('GET', '/experts');
  assert.ok(listing.body.some((entry) => entry._id === String(existingContent._id)));
  assert.equal((await Expert.findById(existingContent._id)).name, 'Existing Mentor Video');
  assert.equal((await User.collection.findOne({ _id: legacy._id })).expertStatus, undefined);

  // Legacy experts can request verification through the normal flow.
  const requested = await call('POST', '/auth/request-expert', { token });
  assert.equal(requested.status, 200);
  assert.equal(requested.body.user.expertStatus, 'pending');
  assert.equal((await call('POST', '/experts/upload', { body: upload, token })).status, 403);

  await approveExpertUser(await User.findOne({ email }));
  const approved = await call('GET', '/auth/me', { token });
  assert.equal(approved.body.user.role, 'expert');
  assert.equal(approved.body.user.expertStatus, 'approved');
  assert.equal((await call('POST', '/experts/upload', { body: upload, token })).status, 201);
});

test('development approval tool refuses to run in production', async () => {
  const result = await new Promise((resolve) => {
    execFile(
      process.execPath,
      [path.join(__dirname, '..', 'scripts', 'approve-expert.js'), '--audit'],
      { cwd: __dirname, env: { ...process.env, NODE_ENV: 'production' }, timeout: 20000 },
      (error, stdout, stderr) => resolve({ error, stdout, stderr })
    );
  });
  assert.ok(result.error, 'expected a non-zero exit');
  assert.equal(result.error.code, 1);
  assert.match(result.stderr, /disabled in production/);
  assert.equal(result.stderr.includes(testUri), false);
});
