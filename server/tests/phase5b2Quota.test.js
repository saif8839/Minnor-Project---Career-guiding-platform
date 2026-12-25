const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const crypto = require('node:crypto');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { getDatabaseUri } = require('../config/database');

// Stub only the provider boundary before routes load. AI wrappers, strict
// output validation, caches and routes all run as in production.
const aiProvider = require('../utils/aiProvider');
let providerCalls = [];
function fakeProvider({ kind, user }) {
  providerCalls.push({ kind, system: '', user });
  const data = JSON.parse(user);
  if (kind === 'search') {
    const query = data.query.slice(0, 60).replace(/\s+/g, ' ');
    return [{
      label: `Career for ${query}`, category: 'job',
      description: 'Generated career for quota testing.', icon: 'Q', tags: ['quota'],
    }];
  }
  if (kind === 'expansion') {
    return [{
      label: `Next step ${data.parent.label.slice(0, 80)}`,
      category: data.allowedCategories[0] ?? 'skill',
      description: 'Generated child for quota testing.', icon: 'Q', tags: ['quota'],
    }];
  }
  if (kind === 'summary') return summaryReport();
  if (kind === 'translation') return { translations: data.strings.map(entry => entry.text) };
  if (kind === 'skillDiscovery') {
    const skill = data.selectedSkills[0]?.label ?? 'Skill';
    return {
      storedMatches: [],
      newCareers: [{
        title: 'Generated Career Idea',
        summary: 'Explore this generated idea.',
        matchingSkills: [skill],
        additionalSkills: [],
        reasons: ['Matches a selected skill.'],
      }],
    };
  }
  throw new Error(`Unexpected provider kind: ${kind}`);
}
aiProvider.generateStructured = async (args) => fakeProvider(args);

const { createApp } = require('../app');
const Node = require('../models/Node');
const Summary = require('../models/Summary');
const User = require('../models/User');
const Session = require('../models/Session');
const AiUsage = require('../models/AiUsage');
const { reserveAiQuota, quotaConfig, quotaIdentity } = require('../services/aiQuota');
const { AIRequestError } = require('../utils/aiRequest');
const { accessTokenFor } = require('./helpers/auth');

function summaryReport() {
  return {
    essentialSkills: {
      technicalSkills: ['Quota Skill'],
      transferableSkills: ['Communication'],
      learningPriorities: ['Practice'],
    },
    roadmap: [{
      title: 'Quota Step',
      stage: 'Education',
      milestones: ['Learn'],
      institutions: ['Public university'],
      entranceExams: [],
      eligibility: [],
      qualifications: [],
      verificationNotes: ['Verify with official sources.'],
    }],
    careerSummary: {
      overview: 'A safe generated report.',
      nextActions: ['Review'],
      alternativeDirections: ['Explore'],
    },
    estimatedTimeline: '2 years',
  };
}

async function api(t, env = {}) {
  const app = createApp({ NODE_ENV: 'test', AI_RATE_LIMIT: '1000', ...env });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}/api`;
  return async (path, { body, headers = {}, method } = {}) => {
    const response = await fetch(base + path, {
      method: method || (body === undefined ? 'GET' : 'POST'),
      headers: { 'Content-Type': 'application/json', ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await response.text();
    return { status: response.status, headers: response.headers, body: text ? JSON.parse(text) : null };
  };
}

async function node(label, category, parentId = null) {
  return Node.create({
    label, category, description: `${label} description`, icon: 'Q', tags: [label], parentId,
  });
}

async function userFixture(email) {
  return User.create({
    name: 'Quota User', email, password: 'Fixture123', role: 'student',
  });
}

async function usageCount() {
  const docs = await AiUsage.find({ _id: /:global$/ }).lean();
  return docs[0]?.count ?? 0;
}

async function identityCount(req) {
  const identity = quotaIdentity(req);
  const key = identity.scope;
  const docs = await AiUsage.find({}).lean();
  return docs.find(doc => doc._id.endsWith(key))?.count ?? 0;
}

let mongo;
before(async () => {
  process.env.JWT_SECRET = 'isolated-phase-5b2-quota-secret';
  mongo = await MongoMemoryServer.create({ instance: { ip: '127.0.0.1' } });
  const testUri = getDatabaseUri({ NODE_ENV: 'test' }, { testUri: mongo.getUri('phase5b2_quota_test') });
  await mongoose.connect(testUri);
  await Promise.all([Node.init(), Summary.init(), User.init(), Session.init(), AiUsage.init()]);
});
after(async () => {
  await mongoose.disconnect();
  if (mongo) await mongo.stop();
});
beforeEach(async () => {
  await Promise.all([
    Node.deleteMany({}), Summary.deleteMany({}), User.deleteMany({}),
    Session.deleteMany({}), AiUsage.deleteMany({}),
  ]);
  providerCalls = [];
});

test('quota reservations are atomic per identity and globally under concurrent requests', async () => {
  const config = quotaConfig({
    NODE_ENV: 'test', AI_QUOTA_USER_LIMIT: '3', AI_QUOTA_GUEST_LIMIT: '2',
    AI_QUOTA_GLOBAL_LIMIT: '6', AI_QUOTA_WINDOW_HOURS: '24',
  });
  const userId = new mongoose.Types.ObjectId();
  const reqFor = (overrides = {}) => ({
    app: { locals: { aiQuota: config } },
    user: overrides.user === undefined ? { _id: userId } : overrides.user,
    ip: overrides.ip ?? '198.51.100.7',
    socket: {},
  });

  // Ten concurrent requests for one user: exactly the per-user limit passes.
  let settled = await Promise.allSettled(
    Array.from({ length: 10 }, () => reserveAiQuota(reqFor())),
  );
  assert.equal(settled.filter(result => result.status === 'fulfilled').length, 3);
  const rejections = settled.filter(result => result.status === 'rejected');
  assert.equal(rejections.length, 7);
  for (const result of rejections) {
    assert.equal(result.reason.code, 'AI_QUOTA_EXCEEDED');
    assert.equal(result.reason.status, 429);
  }
  assert.equal(await identityCount(reqFor()), 3);
  assert.equal(await usageCount(), 3);

  // Global quota: distinct identities race, but only the global limit passes.
  await AiUsage.deleteMany({});
  const globalConfig = quotaConfig({
    NODE_ENV: 'test', AI_QUOTA_USER_LIMIT: '10', AI_QUOTA_GUEST_LIMIT: '10',
    AI_QUOTA_GLOBAL_LIMIT: '3', AI_QUOTA_WINDOW_HOURS: '24',
  });
  const globalReqs = Array.from({ length: 6 }, (_, index) => ({
    app: { locals: { aiQuota: globalConfig } },
    user: { _id: new mongoose.Types.ObjectId() },
    ip: '198.51.100.8',
    socket: {},
  }));
  settled = await Promise.allSettled(globalReqs.map(req => reserveAiQuota(req)));
  assert.equal(settled.filter(result => result.status === 'fulfilled').length, 3);
  assert.equal(await usageCount(), 3);
  assert.equal(await AiUsage.countDocuments({}), 4, 'three user counters plus one global counter');

  // Guests are scoped by a one-way IP digest and share one guest counter.
  await AiUsage.deleteMany({});
  const guestConfig = quotaConfig({
    NODE_ENV: 'test', AI_QUOTA_USER_LIMIT: '10', AI_QUOTA_GUEST_LIMIT: '1',
    AI_QUOTA_GLOBAL_LIMIT: '100', AI_QUOTA_WINDOW_HOURS: '24',
  });
  const guestReq = {
    app: { locals: { aiQuota: guestConfig } }, user: undefined, ip: '203.0.113.9', socket: {},
  };
  settled = await Promise.allSettled(
    Array.from({ length: 5 }, () => reserveAiQuota(guestReq)),
  );
  assert.equal(settled.filter(result => result.status === 'fulfilled').length, 1);
  assert.equal(await identityCount(guestReq), 1);
  const identity = quotaIdentity(guestReq);
  assert.equal(identity.type, 'guest');
  assert.equal(identity.scope.includes('203.0.113.9'), false);
  assert.equal(identity.scope, `guest:${crypto.createHash('sha256').update('203.0.113.9').digest('hex').slice(0, 32)}`);
  const guestDocs = await AiUsage.find({ _id: /:guest:/ }).lean();
  assert.equal(guestDocs.length, 1);
  assert.equal(JSON.stringify(guestDocs[0]).includes('203.0.113.9'), false);
});

test('database quota exhaustion returns sanitized 429 responses across all generators without growing data', async (t) => {
  const call = await api(t, {
    AI_QUOTA_USER_LIMIT: '10', AI_QUOTA_GUEST_LIMIT: '10', AI_QUOTA_GLOBAL_LIMIT: '1',
    AI_QUOTA_WINDOW_HOURS: '24',
  });
  const owner = await userFixture('quota-owner@example.test');
  const token = await accessTokenFor(owner);
  const root = await node('Quota Root', 'branch');
  const child = await node('Quota Job', 'job', root._id);
  const branch = await node('Expand Branch', 'branch');
  const job = await node('Skill Job', 'job');
  const skill = await node('Skill Seed', 'skill', job._id);
  const existing = await Summary.create({
    userId: owner._id, nodePath: [root._id, child._id], pathLabel: 'Quota Root → Quota Job',
    ...summaryReport(),
  });

  // The one global slot is consumed by a real provider call.
  let response = await call('/search/generate', { body: { q: 'Global Quota First' } });
  assert.equal(response.status, 200);
  assert.equal(providerCalls.length, 1);
  assert.equal(await usageCount(), 1);

  const failure = { error: new AIRequestError('AI_QUOTA_EXCEEDED').message, code: 'AI_QUOTA_EXCEEDED' };
  const authHeaders = { Authorization: `Bearer ${token}` };
  const assertQuota429 = (result, label) => {
    assert.equal(result.status, 429, label);
    assert.deepEqual(result.body, failure, `${label} body must stay sanitized and exact`);
    const retryAfter = result.headers.get('retry-after');
    assert.ok(retryAfter, `${label} must include Retry-After`);
    assert.match(retryAfter, /^[1-9]\d*$/, `${label} Retry-After must be integer seconds`);
    const seconds = Number(retryAfter);
    assert.ok(seconds >= 1 && seconds <= 24 * 3600, `${label} Retry-After must be within the quota window`);
  };

  response = await call('/search/generate', { body: { q: 'Xyzzy Plugh Frobnicate' }, headers: authHeaders });
  assertQuota429(response, 'search quota exhaustion');

  const nodesBeforeBlocked = await Node.countDocuments({ parentId: branch._id });
  response = await call(`/nodes/${branch._id}/generate`, { body: {}, headers: authHeaders });
  assertQuota429(response, 'expansion quota exhaustion');
  assert.equal(await Node.countDocuments({ parentId: branch._id }), nodesBeforeBlocked);

  const summariesBefore = await Summary.countDocuments({});
  response = await call('/summary', { body: { nodeIds: [root.id, child.id] }, headers: authHeaders });
  assertQuota429(response, 'summary quota exhaustion');
  assert.equal(await Summary.countDocuments({}), summariesBefore, 'quota failure never stores a fallback report');

  response = await call(`/summary/${existing._id}/translate`, { body: { language: 'hi' }, headers: authHeaders });
  assertQuota429(response, 'translation quota exhaustion');
  assert.equal((await Summary.findById(existing._id)).translations.length, 0);

  response = await call('/skills/discover', { body: { skillIds: [skill.id] }, headers: authHeaders });
  assertQuota429(response, 'discovery quota exhaustion');
  assert.ok(await Node.findById(skill._id), 'selected skill exists but no discovery work was cached/saved');

  assert.equal(providerCalls.length, 1, 'rejected quota requests never call the provider');
  assert.equal(await usageCount(), 1, 'failed reservations roll back');
  assert.equal(await identityCount({ user: owner, ip: '127.0.0.1', socket: {} }), 0);
  assert.equal(JSON.stringify(response.body).includes('provider'), false);

  // Stored-only features and existing reports stay available.
  assert.equal((await call('/search?q=Quota')).status, 200);
  assert.equal((await call(`/nodes/${branch._id}`)).status, 200);
  assert.equal((await call(`/summary/${existing._id}`, { headers: authHeaders })).status, 200);
});

test('cache hits and shared in-flight requests never consume provider-call quota', async (t) => {
  const call = await api(t, {
    AI_QUOTA_USER_LIMIT: '100', AI_QUOTA_GUEST_LIMIT: '5', AI_QUOTA_GLOBAL_LIMIT: '100',
    AI_QUOTA_WINDOW_HOURS: '24',
  });
  const guestReq = { user: undefined, ip: '127.0.0.1', socket: {} };

  // First search caches; repeated and concurrent identical searches reuse it.
  let response = await call('/search/generate', { body: { q: 'Cached Query', supplement: true } });
  assert.equal(response.status, 200);
  assert.equal(providerCalls.length, 1);
  assert.equal(await usageCount(), 1);
  assert.equal(await identityCount(guestReq), 1);

  response = await call('/search/generate', { body: { q: 'Cached Query', supplement: true } });
  assert.equal(response.status, 200);
  assert.equal(providerCalls.length, 1);
  assert.equal(await usageCount(), 1, 'search cache hit consumes no quota');

  const shared = await Promise.all(
    Array.from({ length: 4 }, () => call('/search/generate', { body: { q: 'Shared Query', supplement: true } })),
  );
  assert.ok(shared.every(result => result.status === 200));
  assert.equal(providerCalls.filter(callItem => callItem.kind === 'search').length, 2);
  assert.equal(await usageCount(), 2, 'four shared concurrent requests consume one provider-call quota');

  // Summary, translation and skill discovery cache hits also stay free.
  const owner = await userFixture('cache-owner@example.test');
  const token = await accessTokenFor(owner);
  const authHeaders = { Authorization: `Bearer ${token}` };
  const root = await node('Cache Root', 'branch');
  const child = await node('Cache Job', 'job', root._id);
  const branch = await node('Cache Branch', 'branch');
  const job = await node('Cache Job Candidate', 'job');
  const skill = await node('Cache Skill', 'skill', job._id);

  response = await call('/summary', { body: { nodeIds: [root.id, child.id] }, headers: authHeaders });
  assert.equal(response.status, 200);
  const summaryId = response.body.summaryId;
  assert.equal(providerCalls.filter(callItem => callItem.kind === 'summary').length, 1);
  assert.equal(await usageCount(), 3);

  response = await call('/summary', { body: { nodeIds: [root.id, child.id] }, headers: authHeaders });
  assert.equal(response.status, 200);
  assert.equal(providerCalls.filter(callItem => callItem.kind === 'summary').length, 1);
  assert.equal(await usageCount(), 3, 'summary cache hit consumes no quota');

  response = await call(`/summary/${summaryId}/translate`, { body: { language: 'hi' }, headers: authHeaders });
  assert.equal(response.status, 200);
  assert.equal(providerCalls.filter(callItem => callItem.kind === 'translation').length, 1);
  assert.equal(await usageCount(), 4);

  response = await call(`/summary/${summaryId}/translate`, { body: { language: 'hi' }, headers: authHeaders });
  assert.equal(response.status, 200);
  assert.equal(response.body.cached, true);
  assert.equal(providerCalls.filter(callItem => callItem.kind === 'translation').length, 1);
  assert.equal(await usageCount(), 4, 'stored translation hit consumes no quota');

  response = await call(`/nodes/${branch._id}/generate`, { body: {}, headers: authHeaders });
  assert.equal(response.status, 200);
  assert.equal(providerCalls.filter(callItem => callItem.kind === 'expansion').length, 1);
  assert.equal(await usageCount(), 5);

  response = await call(`/nodes/${branch._id}/generate`, { body: {}, headers: authHeaders });
  assert.equal(response.status, 200);
  assert.equal(providerCalls.filter(callItem => callItem.kind === 'expansion').length, 1);
  assert.equal(await usageCount(), 5, 'one generated batch per branch, second request consumes no quota');

  response = await call('/skills/discover', { body: { skillIds: [skill.id] }, headers: authHeaders });
  assert.equal(response.status, 200);
  assert.equal(providerCalls.filter(callItem => callItem.kind === 'skillDiscovery').length, 1);
  assert.equal(await usageCount(), 6);

  response = await call('/skills/discover', { body: { skillIds: [skill.id] }, headers: authHeaders });
  assert.equal(response.status, 200);
  assert.equal(providerCalls.filter(callItem => callItem.kind === 'skillDiscovery').length, 1);
  assert.equal(await usageCount(), 6, 'discovery cache hit consumes no quota');
});

test('concurrent distinct requests cannot exceed a per-user limit and guest usage is separate', async (t) => {
  const call = await api(t, {
    AI_QUOTA_USER_LIMIT: '2', AI_QUOTA_GUEST_LIMIT: '1', AI_QUOTA_GLOBAL_LIMIT: '100',
    AI_QUOTA_WINDOW_HOURS: '24',
  });
  const owner = await userFixture('concurrent-owner@example.test');
  const token = await accessTokenFor(owner);
  const headers = { Authorization: `Bearer ${token}` };

  const responses = await Promise.all(
    ['A', 'B', 'C', 'D', 'E'].map(letter =>
      call('/search/generate', { body: { q: `Concurrent User ${letter}` }, headers })),
  );
  const statuses = responses.map(response => response.status).sort((a, b) => a - b);
  assert.deepEqual(statuses, [200, 200, 429, 429, 429]);
  const rejected = responses.filter(response => response.status === 429);
  for (const response of rejected) {
    assert.deepEqual(response.body, {
      error: new AIRequestError('AI_QUOTA_EXCEEDED').message,
      code: 'AI_QUOTA_EXCEEDED',
    });
  }
  assert.equal(providerCalls.length, 2, 'only two reserved requests start provider work');
  const userReq = { user: owner, ip: '127.0.0.1', socket: {} };
  assert.equal(await identityCount(userReq), 2);
  assert.equal(await usageCount(), 2);
  assert.equal(await Node.countDocuments({ origin: 'search' }), 2);

  // A guest has a separate smaller allowance; another user is also separate.
  let response = await call('/search/generate', { body: { q: 'Guest One' } });
  assert.equal(response.status, 200);
  response = await call('/search/generate', { body: { q: 'Guest Two' } });
  assert.equal(response.status, 429);
  assert.equal(response.body.code, 'AI_QUOTA_EXCEEDED');
  assert.equal(await usageCount(), 3);

  const other = await userFixture('other-owner@example.test');
  const otherToken = await accessTokenFor(other);
  response = await call('/search/generate', {
    body: { q: 'Other User Search' }, headers: { Authorization: `Bearer ${otherToken}` },
  });
  assert.equal(response.status, 200);
  assert.equal(await usageCount(), 4);
});
