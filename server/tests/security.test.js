const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const path = require('node:path');
const execFile = require('node:util').promisify(require('node:child_process').execFile);
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { getDatabaseUri } = require('../config/database');
const { createApp } = require('../app');
const Node = require('../models/Node');
const Expert = require('../models/Expert');
const Summary = require('../models/Summary');
const User = require('../models/User');
const ai = require('../utils/ai');
const { accessTokenFor } = require('./helpers/auth');

const id = () => new mongoose.Types.ObjectId().toString();
const suppliedId = id();
let generations = 0;
const suggestions = async () => {
  generations++;
  return [{
    label: 'Suggested', category: 'skill', description: 'A useful next skill.',
    icon: '⚡', tags: ['suggested'], _id: suppliedId, parentId: suppliedId, unexpected: true,
  }];
};
ai.generateChildNodes = suggestions;
ai.generateSearchNodes = suggestions;
ai.generatePathSummary = async () => {
  generations++;
  return {
    essentialSkills: {
      technicalSkills: ['Teaching'],
      transferableSkills: ['Communication'],
      learningPriorities: ['Practice'],
    },
    roadmap: [{
      title: 'Teaching', stage: 'Career entry', milestones: ['Practice.'],
      institutions: [], entranceExams: [], eligibility: [], qualifications: [], verificationNotes: [],
    }],
    careerSummary: { overview: 'Practice.', nextActions: ['Reflect.'], alternativeDirections: ['Teaching'] },
    estimatedTimeline: '2 years',
  };
};

let mongo, testUri, root, child, leaf, mentor, token;
before(async () => {
  process.env.JWT_SECRET = 'isolated-phase-1b-secret';
  mongo = await MongoMemoryServer.create({ instance: { ip: '127.0.0.1' } });
  testUri = getDatabaseUri({ NODE_ENV: 'test' }, { testUri: mongo.getUri('security_test') });
  await mongoose.connect(testUri);
  await Node.init();
  root = await Node.create({ label: 'Science', category: 'stream' });
  child = await Node.create({ label: 'Biology', category: 'subject', parentId: root._id });
  leaf = await Node.create({ label: 'Teaching', category: 'job', parentId: child._id });
  mentor = await User.create({ name: 'Reviewed Mentor', email: 'mentor@example.test',
    password: 'Fixture123', role: 'expert', expertStatus: 'approved' });
  token = await accessTokenFor(mentor);
});
after(async () => {
  await mongoose.disconnect();
  if (mongo) await mongo.stop();
});

// Each test exercises the production middleware stack over HTTP, with fresh quotas.
async function api(t, env = {}) {
  const app = createApp({ NODE_ENV: 'test', ...env });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}/api`;
  return async (path, { body, raw, headers, method } = {}) => {
    const response = await fetch(base + path, {
      method: method || (body === undefined && raw === undefined ? 'GET' : 'POST'),
      headers: { 'Content-Type': 'application/json', ...headers },
      body: raw ?? JSON.stringify(body),
    });
    const text = await response.text();
    return { status: response.status, headers: response.headers, body: text ? JSON.parse(text) : null };
  };
}

test('malformed IDs and signed claims are rejected before querying MongoDB', async t => {
  const call = await api(t);
  const lookup = t.mock.method(Node, 'findById');
  const users = t.mock.method(User, 'findById');
  const paths = t.mock.method(Node, 'find');
  for (const route of ['/nodes/not-an-id', '/nodes/single/123']) {
    assert.equal((await call(route)).status, 400);
  }
  assert.equal((await call('/summary', { body: { nodeIds: [123] } })).status, 400);
  const badClaim = jwt.sign({ id: 'not-an-id' }, process.env.JWT_SECRET);
  assert.equal((await call('/auth/me', { headers: { Authorization: `Bearer ${badClaim}` } })).status, 401);
  const wrongAlgorithm = jwt.sign({ id: mentor.id }, process.env.JWT_SECRET, { algorithm: 'HS384' });
  assert.equal((await call('/auth/me', { headers: { Authorization: `Bearer ${wrongAlgorithm}` } })).status, 401);
  for (const spy of [lookup, users, paths]) assert.equal(spy.mock.callCount(), 0);
  for (const route of [`/nodes/${id()}`, `/nodes/single/${id()}`]) assert.equal((await call(route)).status, 404);
});

test('invalid, missing, repeated and disconnected paths do not generate or persist summaries', async t => {
  const call = await api(t);
  const count = await Summary.countDocuments();
  const calls = generations;
  for (const nodeIds of [[], Array.from({ length: 33 }, id), [root.id, root.id.toUpperCase()],
    [root.id, leaf.id], [child.id, root.id], 'invalid']) {
    assert.equal((await call('/summary', { body: { nodeIds } })).status, 400);
  }
  assert.equal((await call('/summary', { body: { nodeIds: [root.id, id()] } })).status, 404);
  assert.equal(await Summary.countDocuments(), count);
  assert.equal(generations, calls);
});

test('summary HTTP smoke: a connected search-started path keeps its response shape and verified ownership', async t => {
  const call = await api(t);
  const body = { nodeIds: [child.id.toUpperCase(), leaf.id], userId: id() };
  for (const authenticated of [false, true]) {
    const response = await call('/summary', { body, headers: authenticated ? { Authorization: `Bearer ${token}` } : {} });
    assert.equal(response.status, 200);
    const { summaryId, guestToken, ...report } = response.body;
    assert.equal(authenticated ? guestToken : typeof guestToken, authenticated ? undefined : 'string');
    assert.deepEqual(report, { pathLabel: 'Biology → Teaching', essentialSkills: { technicalSkills: ['Teaching'], transferableSkills: ['Communication'], learningPriorities: ['Practice'] },
      roadmap: [{
        title: 'Teaching', stage: 'Career entry', milestones: ['Practice.'],
        institutions: [], entranceExams: [], eligibility: [], qualifications: [], verificationNotes: [],
      }],
      careerSummary: { overview: 'Practice.', nextActions: ['Reflect.'], alternativeDirections: ['Teaching'] },
      estimatedTimeline: '2 years',
      contentVersion: 1,
    });
    const saved = await Summary.findById(summaryId);
    assert.deepEqual(saved.nodePath.map(String), [child.id, leaf.id]);
    assert.equal(saved.userId?.toString() ?? null, authenticated ? mentor.id : null);
  }
  const count = await Summary.countDocuments();
  const calls = generations;
  const expired = await accessTokenFor(mentor, { expiresIn: '-1s' });
  for (const authorization of ['', 'Basic test', 'Bearer invalid', `Bearer ${expired}`]) {
    assert.equal((await call('/summary', { body, headers: { Authorization: authorization } })).status, 401);
  }
  assert.equal(await Summary.countDocuments(), count);
  assert.equal(generations, calls);
});

test('malformed JSON, body size, fields, media types, query parameters and API errors use safe JSON', async t => {
  const previousMentorship = process.env.ENABLE_MENTORSHIP;
  process.env.ENABLE_MENTORSHIP = 'true';
  t.after(() => {
    if (previousMentorship === undefined) delete process.env.ENABLE_MENTORSHIP;
    else process.env.ENABLE_MENTORSHIP = previousMentorship;
  });
  const call = await api(t);
  const sentinel = 'private-fixture-detail';
  for (const [path, request, status] of [
    ['/auth/login', { raw: `{${sentinel}` }, 400],
    ['/auth/register', { body: [] }, 400],
    ['/auth/register', { body: { requestExpert: 'yes' } }, 400],
    ['/auth/request-expert', { headers: { Authorization: `Bearer ${token}` }, body: { extra: true } }, 400],
    ['/summary', { raw: 'text', headers: { 'Content-Type': 'text/plain' } }, 415],
    ['/summary', { body: { nodeIds: [root.id], pathLabel: 'unexpected' } }, 400],
    ['/summary', { body: {} }, 400],
    ['/auth/login', { body: { password: 'x'.repeat(17 * 1024) } }, 413],
    ['/search?q=test&other=1', {}, 400],
    ['/nodes?unexpected=1', {}, 400],
    ['/not-a-route', {}, 404],
  ]) {
    const response = await call(path, request);
    assert.equal(response.status, status, path);
    assert.deepEqual(Object.keys(response.body).sort(), ['code', 'error']);
    assert.ok(!JSON.stringify(response.body).includes(sentinel));
  }
  t.mock.method(Expert, 'find', () => { throw new Error(sentinel); });
  const failed = await call('/experts');
  assert.equal(failed.status, 500);
  assert.deepEqual(failed.body, { error: 'Internal server error.', code: 'INTERNAL_ERROR' });
});

test('API headers allow the configured frontend and reject unlisted origins', async t => {
  const previousMentorship = process.env.ENABLE_MENTORSHIP;
  process.env.ENABLE_MENTORSHIP = 'true';
  t.after(() => {
    if (previousMentorship === undefined) delete process.env.ENABLE_MENTORSHIP;
    else process.env.ENABLE_MENTORSHIP = previousMentorship;
  });
  const origin = 'https://app.example.test';
  const call = await api(t, { NODE_ENV: 'production', CLIENT_URL: `${origin}/` });
  const response = await call('/experts', { headers: { Origin: origin } });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('Access-Control-Allow-Origin'), origin);
  assert.equal(response.headers.get('X-Content-Type-Options'), 'nosniff');
  assert.match(response.headers.get('Content-Security-Policy'), /frame-src 'self' https:\/\/www\.youtube\.com/);
  const preflight = await call('/summary', { method: 'OPTIONS', headers: {
    Origin: origin, 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'Authorization',
  } });
  assert.equal(preflight.status, 204);
  assert.match(preflight.headers.get('Access-Control-Allow-Headers'), /Authorization/i);
  const denied = await call('/experts', { headers: { Origin: 'http://localhost:5173' } });
  assert.equal(denied.status, 403);
  assert.equal(denied.headers.has('Access-Control-Allow-Origin'), false);
  assert.equal((await call('/experts')).status, 200);
});

function assertLimited(response) {
  assert.equal(response.status, 429);
  assert.equal(response.body.code, 'RATE_LIMITED');
  assert.ok(response.body.retryAfter > 0);
  assert.equal(response.body.retryAfter, Number(response.headers.get('Retry-After')));
  assert.ok(response.headers.has('RateLimit'));
}

test('public and authentication quotas return retry information and are separate', async t => {
  const previousMentorship = process.env.ENABLE_MENTORSHIP;
  process.env.ENABLE_MENTORSHIP = 'true';
  t.after(() => {
    if (previousMentorship === undefined) delete process.env.ENABLE_MENTORSHIP;
    else process.env.ENABLE_MENTORSHIP = previousMentorship;
  });
  const call = await api(t, { API_RATE_LIMIT: 4, AUTH_RATE_LIMIT: 1 });
  assert.equal((await call('/auth/login', { body: {} })).status, 400);
  assertLimited(await call('/auth/register', { body: {} }));
  assert.equal((await call('/nodes')).status, 200);
  assert.equal((await call('/experts')).status, 200);
  assertLimited(await call('/search', { headers: { 'X-Forwarded-For': '192.0.2.9' } }));
});

test('one configurable AI quota covers all generators, leaving stored paths and search available', async t => {
  const call = await api(t, { AI_RATE_LIMIT: 1 });
  const starts = generations;
  const expanded = await call(`/nodes/${leaf.id}/generate`, { body: {} });
  assert.equal(expanded.status, 200);
  assert.equal(expanded.body[0].parentId, leaf.id);
  assert.notEqual(expanded.body[0]._id, suppliedId);
  assert.equal(expanded.body[0].unexpected, undefined);
  const expandedAccess = expanded.headers.get('x-node-access');
  const expandedHeaders = expandedAccess ? { 'X-Node-Access': expandedAccess } : {};
  const openJob = await Node.create({ label: 'Open Job', category: 'job' });
  assertLimited(await call('/search/generate', { body: { q: 'Absent' } }));
  assertLimited(await call('/summary', { body: { nodeIds: [root.id] } }));
  assertLimited(await call(`/nodes/${openJob.id}/generate`, { body: {} }));
  assert.equal((await call(`/nodes/${root.id}`)).status, 200);
  // Pending generated nodes are only visible with scoped capability (B1).
  assert.equal((await call(`/nodes/${leaf.id}`, { headers: expandedHeaders })).body[0]._id, expanded.body[0]._id);
  await Node.insertMany(['One', 'Two', 'Three'].map(n => ({ label: `Known ${n}`, category: 'skill' })));
  assert.equal((await call('/search?q=Known')).body.length, 3);
  assert.equal((await call('/search?q=MissingQuery')).status, 200);
  assert.equal(generations, starts + 1);
});

test('mentor uploads normalize supported videos, reject invalid fields and leave legacy records intact', async t => {
  const previousMentorship = process.env.ENABLE_MENTORSHIP;
  process.env.ENABLE_MENTORSHIP = 'true';
  t.after(() => {
    if (previousMentorship === undefined) delete process.env.ENABLE_MENTORSHIP;
    else process.env.ENABLE_MENTORSHIP = previousMentorship;
  });
  const call = await api(t);
  const video = 'ua-CiDNNj30';
  const canonical = `https://www.youtube.com/embed/${video}`;
  const upload = { name: 'Mentor', field: 'Careers', videoUrl: video };
  const headers = { Authorization: `Bearer ${token}` };
  for (const videoUrl of [video, `https://youtu.be/${video}?t=10`, `https://m.youtube.com/watch?v=${video}`,
    `https://youtube.com/shorts/${video}`, canonical]) {
    const response = await call('/experts/upload', { headers, body: { ...upload, videoUrl } });
    assert.equal(response.status, 201);
    assert.equal(response.body.videoUrl, canonical);
    assert.equal(response.body.isMentorUpload, true);
    assert.equal(response.body.userId, undefined);
    assert.equal((await Expert.findById(response.body._id)).videoUrl, canonical);
  }
  const count = await Expert.countDocuments();
  for (const fields of [{ videoUrl: 'https://example.test/embed/ua-CiDNNj30' }, { videoUrl: 'short' },
    { videoUrl: null }, { videoUrl: 'https://www.youtube.com/' }, { field: [] }, { name: ' ' },
    { bio: { text: 'object' } }, { userId: id() }]) {
    assert.equal((await call('/experts/upload', { headers, body: { ...upload, ...fields } })).status, 400);
  }
  assert.equal(await Expert.countDocuments(), count);
  const old = await Expert.create({ ...upload, videoUrl: 'https://example.test/legacy' });
  const listing = await call('/experts');
  assert.equal(listing.body.find(entry => entry._id === old.id).videoUrl, '');
  assert.equal(listing.body.find(entry => entry._id === old.id).isMentorUpload, false);
  assert.ok(listing.body.every(entry => entry.userId === undefined));
  assert.equal((await Expert.findById(old.id)).videoUrl, old.videoUrl);
});

test('approval HTTP smoke: request review, approve via CLI, upload and read the public video', async t => {
  const previousMentorship = process.env.ENABLE_MENTORSHIP;
  process.env.ENABLE_MENTORSHIP = 'true';
  t.after(() => {
    if (previousMentorship === undefined) delete process.env.ENABLE_MENTORSHIP;
    else process.env.ENABLE_MENTORSHIP = previousMentorship;
  });
  const call = await api(t);
  const email = 'smoke@example.test';
  const registration = await call('/auth/register', { body: { name: 'Smoke Mentor', email, password: 'SmokePass123' } });
  assert.equal(registration.status, 201);
  const headers = { Authorization: `Bearer ${registration.body.token}` };
  const request = await call('/auth/request-expert', { method: 'POST', headers });
  assert.equal(request.body.user.expertStatus, 'pending');
  const body = { name: 'Smoke Mentor', field: 'Teaching', videoUrl: 'https://youtu.be/ua-CiDNNj30' };
  assert.equal((await call('/experts/upload', { headers, body })).status, 403);
  await execFile(process.execPath, [path.resolve(__dirname, '../scripts/approve-expert.js'), email], {
    cwd: __dirname, env: { ...process.env, NODE_ENV: 'development', ENABLE_MENTORSHIP: 'true', DEV_MONGO_URI: testUri, MONGO_URI: '' },
    timeout: 20000,
  });
  const upload = await call('/experts/upload', { headers, body });
  assert.equal(upload.status, 201);
  const list = await call('/experts');
  const listed = list.body.find(entry => entry._id === upload.body._id);
  assert.equal(listed.videoUrl, 'https://www.youtube.com/embed/ua-CiDNNj30');
  assert.equal(listed.isMentorUpload, true);
  assert.equal(listed.userId, undefined);
});

test('mentorship endpoints are unavailable when ENABLE_MENTORSHIP is disabled', async t => {
  const previousMentorship = process.env.ENABLE_MENTORSHIP;
  delete process.env.ENABLE_MENTORSHIP;
  t.after(() => {
    if (previousMentorship === undefined) delete process.env.ENABLE_MENTORSHIP;
    else process.env.ENABLE_MENTORSHIP = previousMentorship;
  });
  const call = await api(t);

  const listing = await call('/experts');
  assert.equal(listing.status, 404);
  assert.equal(listing.body.code, 'MENTORSHIP_DISABLED');

  const upload = await call('/experts/upload', {
    headers: { Authorization: `Bearer ${token}` },
    body: { name: 'Mentor', field: 'Careers', videoUrl: 'ua-CiDNNj30' },
  });
  assert.equal(upload.status, 404);
  assert.equal(upload.body.code, 'MENTORSHIP_DISABLED');

  const request = await call('/auth/request-expert', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(request.status, 404);
  assert.equal(request.body.code, 'MENTORSHIP_DISABLED');

  // Normal student registration still works; requestExpert is ignored when disabled.
  const email = 'disabled-mentor@example.test';
  const registration = await call('/auth/register', {
    body: { name: 'Student', email, password: 'SmokePass123', requestExpert: true },
  });
  assert.equal(registration.status, 201);
  assert.equal(registration.body.user.role, 'student');
  assert.equal(registration.body.user.expertStatus, 'none');
});
