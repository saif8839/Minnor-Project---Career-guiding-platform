const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { getDatabaseUri } = require('../config/database');
const { AIRequestError } = require('../utils/aiRequest');
const { accessTokenFor } = require('./helpers/auth');

const ai = require('../utils/ai');
let searchCalls = 0;
let childCalls = 0;
let summaryCalls = 0;
let searchImpl = async () => [];
let childImpl = async () => [];
let summaryImpl = async () => ({
  essentialSkills: { technicalSkills: ['Outcome'], transferableSkills: ['Communication'], learningPriorities: ['Practice'] },
  roadmap: [{ title: 'Step', stage: 'Education', milestones: ['Learn'], institutions: ['Public university'], entranceExams: [], eligibility: [], qualifications: [], verificationNotes: [] }],
  careerSummary: { overview: 'Advice.', nextActions: ['Review'], alternativeDirections: ['Outcome'] },
  estimatedTimeline: '1 year',
});
ai.generateSearchNodes = (...args) => { searchCalls++; return searchImpl(...args); };
ai.generateChildNodes = (...args) => { childCalls++; return childImpl(...args); };
ai.generatePathSummary = (...args) => { summaryCalls++; return summaryImpl(...args); };

const { createApp } = require('../app');
const Node = require('../models/Node');
const Summary = require('../models/Summary');
const User = require('../models/User');
const {
  MAX_TREE_DEPTH,
  expansionPolicy,
  generationIndexReady,
  insertGeneratedNodes,
} = require('../utils/generatedNodes');

const suppliedId = new mongoose.Types.ObjectId().toString();
const suggestion = (label, category = 'skill', overrides = {}) => ({
  label,
  category,
  description: `${label} description`,
  icon: '⚡',
  tags: [label.toLowerCase()],
  ...overrides,
});

async function node(label, category, parentId = null) {
  return Node.create({
    label,
    category,
    description: `${label} description`,
    icon: '📌',
    tags: [label],
    parentId,
  });
}

async function api(t, env = {}) {
  const app = createApp({ NODE_ENV: 'test', AI_RATE_LIMIT: '1000', ...env });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}/api`;
  return async (path, { body, headers, method } = {}) => {
    const response = await fetch(base + path, {
      method: method || (body === undefined ? 'GET' : 'POST'),
      headers: { 'Content-Type': 'application/json', ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await response.text();
    return { status: response.status, headers: response.headers, body: text ? JSON.parse(text) : null };
  };
}

let mongo;
let testUri;
before(async () => {
  process.env.JWT_SECRET = 'isolated-phase-1c-secret';
  mongo = await MongoMemoryServer.create({ instance: { ip: '127.0.0.1' } });
  testUri = getDatabaseUri({ NODE_ENV: 'test' }, { testUri: mongo.getUri('phase1c_test') });
  await mongoose.connect(testUri);
  await Promise.all([Node.init(), Summary.init(), User.init()]);
});
after(async () => {
  await mongoose.disconnect();
  if (mongo) await mongo.stop();
});
beforeEach(async () => {
  await Node.deleteMany({});
  await Summary.deleteMany({});
  await User.deleteMany({});
  searchCalls = 0;
  childCalls = 0;
  summaryCalls = 0;
  searchImpl = async () => [];
  childImpl = async () => [];
  summaryImpl = async () => ({ outcomes: ['Outcome'], advice: 'Advice.', estimatedTimeline: '1 year' });
});

test('stored browsing never calls AI or consumes the AI quota', async (t) => {
  const root = await node('Root Class', 'class');
  await node('Root Stream', 'stream', root._id);
  const job = await node('Root Job', 'job');
  const call = await api(t, { AI_RATE_LIMIT: 1 });

  let response = await call(`/nodes/${root._id}`);
  assert.equal(response.status, 200);
  assert.deepEqual(response.body.map(n => n.label), ['Root Stream']);
  // Existing predefined children still allow explicit supplemental generation.
  assert.equal(response.headers.get('x-can-generate'), 'true');

  response = await call('/nodes');
  assert.deepEqual(response.body.map(n => n.label), ['Root Class', 'Root Job']);

  response = await call('/search?q=Root');
  assert.equal(response.status, 200);
  assert.equal(response.body.length, 3);

  response = await call(`/nodes/${job._id}`);
  assert.equal(response.status, 200);
  assert.deepEqual(response.body, []);
  assert.equal(response.headers.get('x-can-generate'), 'true');
  assert.deepEqual([searchCalls, childCalls, summaryCalls], [0, 0, 0]);

  // The AI quota is still available because browsing used only stored data.
  childImpl = async () => [suggestion('Communication', 'skill')];
  response = await call(`/nodes/${job._id}/generate`, { body: {} });
  assert.equal(response.status, 200);
  const access = response.headers.get('x-node-access');
  const accessHeaders = access ? { 'X-Node-Access': access } : {};
  assert.equal(childCalls, 1);

  // Even after the AI quota is exhausted, stored paths and search keep working.
  // Pending generated children require scoped capability (B1), not public listing.
  response = await call(`/nodes/${job._id}`, { headers: accessHeaders });
  assert.equal(response.status, 200);
  assert.equal(response.body.length, 1);
  response = await call('/search?q=Root');
  assert.equal(response.status, 200);
  assert.equal(response.body.length, 3);
});

test('explicit AI search validates, deduplicates, isolates root results, stays explorable and caches', async (t) => {
  const existingRoot = await node('Stored Root', 'class');
  const call = await api(t);
  let seenQuery;
  searchImpl = async (query) => {
    seenQuery = query;
    return [
      suggestion('  Zyx   Career ', 'JOB', {
        description: ' Build things ', icon: '🤖', tags: [' Zyx '],
        _id: suppliedId, parentId: suppliedId, unexpected: true,
      }),
      suggestion('zyx career', 'skill', { description: 'duplicate' }),
      suggestion('Zyx Analyst', 'job', { tags: ['zyx'] }),
    ];
  };

  const beforeRoots = (await call('/nodes')).body.map(n => n.label);
  const first = await call('/search/generate', { body: { q: '  Zyx   ' } });
  assert.equal(first.status, 200);
  assert.equal(seenQuery, 'Zyx');
  assert.deepEqual(first.body.map(n => n.label).sort(), ['Zyx Analyst', 'Zyx Career']);
  assert.equal(first.body.every(n => n.category === 'job' && n.origin === 'search' && n.parentId === null), true);
  assert.equal(first.body.some(n => n._id === suppliedId || n.unexpected !== undefined), false);
  assert.equal(await Node.countDocuments({ origin: 'search' }), 2);

  // Search-created roots do not pollute the root list.
  assert.deepEqual((await call('/nodes')).body.map(n => n.label), beforeRoots);
  assert.ok(beforeRoots.includes(existingRoot.label));

  // Pending generated nodes are not publicly searchable/listable by ID (B1).
  const stored = await call('/search?q=Zyx');
  assert.equal(stored.status, 200);
  assert.equal(stored.body.some(n => n.label === 'Zyx Career'), false);

  // A repeated query reuses the cached successful generation (stored matches are < 3).
  const second = await call('/search/generate', { body: { q: 'zyx' } });
  assert.equal(second.status, 200);
  assert.deepEqual(second.body.map(n => n._id).sort(), first.body.map(n => n._id).sort());
  assert.equal(searchCalls, 1);

  // Scoped capability (returned by generation) allows the exploration workflow.
  const access = [first.headers.get('x-node-access'), second.headers.get('x-node-access')].filter(Boolean).join(',');
  const accessHeaders = access ? { 'X-Node-Access': access } : {};
  const chosen = first.body.find(n => n.label === 'Zyx Career');
  let response = await call(`/nodes/${chosen._id}`, { headers: accessHeaders });
  assert.equal(response.status, 200);
  assert.deepEqual(response.body, []);
  assert.equal(response.headers.get('x-can-generate'), 'true');
  childImpl = async () => [suggestion('Zyx Learning', 'skill')];
  response = await call(`/nodes/${chosen._id}/generate`, { body: {}, headers: accessHeaders });
  assert.equal(response.status, 200);
  const childAccess = [access, response.headers.get('x-node-access')].filter(Boolean).join(',');
  assert.equal(response.body[0].parentId, chosen._id);
  assert.equal(childCalls, 1);
  // Pending child is not public without capability.
  const noAccessChild = await call(`/nodes/single/${response.body[0]._id}`);
  assert.equal(noAccessChild.status, 404);
  const withAccessChild = await call(`/nodes/single/${response.body[0]._id}`, { headers: { 'X-Node-Access': childAccess } });
  assert.equal(withAccessChild.status, 200);
});

test('supplemental AI search generates when stored matches exist and reuses its cache', async (t) => {
  const call = await api(t);
  for (const label of ['Supplement Alpha', 'Supplement Beta', 'Supplement Gamma']) await node(label, 'job');
  searchImpl = async (query) => {
    assert.equal(query, 'Supplement');
    return [suggestion('Supplement AI Career', 'job')];
  };
  let response = await call('/search/generate', { body: { q: 'Supplement' } });
  assert.equal(response.status, 200);
  assert.equal(searchCalls, 0);
  assert.equal(response.body.some(n => n.label === 'Supplement AI Career'), false);

  response = await call('/search/generate', { body: { q: 'Supplement', supplement: true } });
  assert.equal(response.status, 200);
  assert.equal(searchCalls, 1);
  const generated = response.body.find(n => n.label === 'Supplement AI Career');
  assert.equal(generated.origin, 'search');
  assert.equal(response.body.some(n => n.label === 'Supplement Alpha'), true);

  // The same query reuses the generation cache instead of calling the provider again.
  response = await call('/search/generate', { body: { q: 'Supplement', supplement: true } });
  assert.equal(response.status, 200);
  assert.equal(searchCalls, 1);

  response = await call('/search/generate', { body: { q: 'Supplement', supplement: 'yes' } });
  assert.equal(response.status, 400);
});

test('concurrent identical explicit searches share one provider call', async (t) => {
  const call = await api(t);
  let release;
  let startedResolve;
  const started = new Promise((resolve) => { startedResolve = resolve; });
  const gate = new Promise((resolve) => { release = resolve; });
  searchImpl = async () => {
    startedResolve();
    await gate;
    return [suggestion('Concurrent Skill', 'skill')];
  };
  const first = call('/search/generate', { body: { q: 'Concurrent Query' } });
  const second = call('/search/generate', { body: { q: 'Concurrent Query' } });
  await started;
  release();
  const [a, b] = await Promise.all([first, second]);
  assert.equal(a.status, 200);
  assert.equal(b.status, 200);
  assert.equal(searchCalls, 1);
  assert.equal(a.body[0]._id, b.body[0]._id);
  assert.equal(await Node.countDocuments({ label: 'Concurrent Skill' }), 1);
});

test('AI failures and invalid output are never cached or partially saved', async (t) => {
  const call = await api(t);
  searchImpl = async () => {
    throw new AIRequestError('AI_RATE_LIMITED');
  };
  let response = await call('/search/generate', { body: { q: 'Retry Query' } });
  assert.equal(response.status, 503);
  assert.equal(response.body.code, 'AI_RATE_LIMITED');
  assert.equal(JSON.stringify(response.body).includes('AI_RATE_LIMITED'), true);
  assert.equal(response.body.error, 'The AI provider is busy. Try again later.');
  response = await call('/search/generate', { body: { q: 'Retry Query' } });
  assert.equal(response.status, 503);
  assert.equal(searchCalls, 2);

  searchImpl = async () => [{ label: 'Broken' }];
  response = await call('/search/generate', { body: { q: 'Invalid Query' } });
  assert.equal(response.status, 502);
  assert.equal(response.body.code, 'AI_INVALID_RESPONSE');
  assert.equal(searchCalls, 3);

  searchImpl = async () => [
    suggestion('Good Skill', 'skill'),
    { label: 'Missing fields', category: 'skill' },
  ];
  response = await call('/search/generate', { body: { q: 'Partial Query' } });
  assert.equal(response.status, 502);
  assert.equal(await Node.countDocuments({ label: 'Good Skill' }), 0);

  searchImpl = async () => [suggestion('Recovered Skill', 'skill')];
  response = await call('/search/generate', { body: { q: 'Invalid Query' } });
  assert.equal(response.status, 200);
  assert.equal(response.body.length, 1);
  assert.equal(response.body[0].label, 'Recovered Skill');
  assert.equal(searchCalls, 5);
  assert.equal(await Node.countDocuments(), 1);

  for (const body of [{ q: 'a' }, { q: 'ab', extra: 1 }, {}, { q: 123 }]) {
    response = await call('/search/generate', { body });
    assert.equal(response.status, 400);
  }
});

test('child generation enforces transitions, deduplication, legacy reuse and concurrent uniqueness', async (t) => {
  const call = await api(t);

  const skill = await node('Communication', 'skill');
  let response = await call(`/nodes/${skill._id}`);
  assert.equal(response.status, 200);
  assert.deepEqual(response.body, []);
  assert.equal(response.headers.get('x-can-generate'), 'false');
  response = await call(`/nodes/${skill._id}/generate`, { body: {} });
  assert.equal(response.status, 200);
  assert.deepEqual(response.body, []);
  assert.equal(childCalls, 0);

  const job = await node('Software Engineer', 'job');
  let received;
  childImpl = async (parent, categories) => {
    received = { parent, categories };
    return [
      suggestion('  Communication ', 'SKILL', { _id: suppliedId, parentId: suppliedId, unexpected: true }),
      suggestion('communication', 'skill', { description: 'duplicate' }),
      suggestion('Data Science', 'job'),
      suggestion('Teamwork', 'skill'),
    ];
  };
  response = await call(`/nodes/${job._id}/generate`, { body: {} });
  assert.equal(response.status, 200);
  const childAccess = response.headers.get('x-node-access');
  const childHeaders = childAccess ? { 'X-Node-Access': childAccess } : {};
  assert.deepEqual(received.categories, ['skill']);
  assert.equal(received.parent.label, 'Software Engineer');
  assert.deepEqual(response.body.map(n => n.label).sort(), ['Communication', 'Teamwork']);
  assert.equal(response.body.every(n => n.parentId === job.id && n.origin === 'expansion' && n.category === 'skill'), true);
  assert.equal(response.body.some(n => n._id === suppliedId || n.unexpected !== undefined), false);

  // Stored children are returned without another provider call (scoped capability required for pending nodes).
  response = await call(`/nodes/${job._id}/generate`, { body: {}, headers: childHeaders });
  assert.equal(response.status, 200);
  assert.equal(response.body.length, 2);
  assert.equal(response.headers.get('x-can-generate'), 'false');
  assert.equal(childCalls, 1);
  // Without capability, pending generated children are not public.
  const noAccess = await call(`/nodes/${job._id}`);
  assert.equal(noAccess.status, 200);
  assert.equal(noAccess.body.length, 0);

  // Unmarked legacy siblings are reused as-is, never rewritten or duplicated.
  const legacyParent = await node('Legacy Class', 'class');
  const legacy = await Node.create({
    label: 'Legacy   Skill', category: 'skill', description: 'Old content', icon: '📌',
    parentId: legacyParent._id,
  });
  const reused = await insertGeneratedNodes(
    [suggestion('legacy skill', 'skill')],
    legacyParent._id,
  );
  assert.equal(reused[0]._id.toString(), legacy._id.toString());
  assert.equal(reused[0].label, 'Legacy   Skill');
  const rawLegacy = await Node.collection.findOne({ _id: legacy._id });
  assert.equal(rawLegacy.generatedKey, undefined);
  assert.equal(rawLegacy.origin, undefined);
  assert.equal(await Node.countDocuments({ parentId: legacyParent._id }), 1);

  // Concurrent inserts for the same normalized sibling rely on the unique partial index.
  const concurrentParent = await node('Concurrent Parent', 'branch');
  const payload = [suggestion('Shared Child', 'job')];
  const [a, b] = await Promise.all([
    insertGeneratedNodes(payload, concurrentParent._id),
    insertGeneratedNodes(payload, concurrentParent._id),
  ]);
  assert.equal(a[0]._id.toString(), b[0]._id.toString());
  assert.equal(await Node.countDocuments({ parentId: concurrentParent._id }), 1);
});

test('career tree blocks terminal nodes and excessive depth while preserving seeded transitions', async (t) => {
  const call = await api(t);
  const levelClass = await node('Level Class', 'class');
  const levelStream = await node('Level Stream', 'stream', levelClass._id);
  const levelSubject = await node('Level Subject', 'subject', levelStream._id);
  const levelBranch = await node('Level Branch', 'branch', levelSubject._id);
  const levelJob = await node('Level Job', 'job', levelBranch._id);

  let received;
  childImpl = async (parent, categories) => {
    received = { parent, categories };
    return [suggestion('Level Skill', 'skill')];
  };
  let response = await call(`/nodes/${levelJob._id}/generate`, { body: {} });
  assert.equal(response.status, 200);
  assert.equal(response.body.length, 1);
  assert.deepEqual(received.categories, ['skill']);
  const levelSkill = response.body[0];
  assert.equal(levelSkill.parentId, levelJob.id);
  const levelSkillAccess = response.headers.get('x-node-access');
  const levelSkillHeaders = levelSkillAccess ? { 'X-Node-Access': levelSkillAccess } : {};

  response = await call(`/nodes/${levelSkill._id}/generate`, { body: {}, headers: levelSkillHeaders });
  assert.equal(response.status, 200);
  assert.deepEqual(response.body, []);
  assert.equal(childCalls, 1);

  // A sixth-level non-terminal legacy chain still cannot branch further.
  const deepClass = await node('Deep Class', 'class');
  const deepStream = await node('Deep Stream', 'stream', deepClass._id);
  const deepSubject = await node('Deep Subject', 'subject', deepStream._id);
  const deepBranch = await node('Deep Branch', 'branch', deepSubject._id);
  const deepJob5 = await node('Deep Job 5', 'job', deepBranch._id);
  const deepJob6 = await node('Deep Job 6', 'job', deepJob5._id);
  assert.equal(MAX_TREE_DEPTH, 6);
  assert.equal(await expansionPolicy(deepJob6), null);
  const policy = await expansionPolicy(levelJob);
  assert.deepEqual(policy.categories, ['skill']);
  assert.ok(policy.excluded.includes('level job') && policy.excluded.includes('level class'));

  response = await call(`/nodes/${deepJob6._id}`);
  assert.equal(response.status, 200);
  assert.deepEqual(response.body, []);
  assert.equal(response.headers.get('x-can-generate'), 'false');
  response = await call(`/nodes/${deepJob6._id}/generate`, { body: {} });
  assert.equal(response.status, 200);
  assert.deepEqual(response.body, []);
  assert.equal(childCalls, 1);
});

test('summary validates output, caches successes, keeps verified ownership and falls back without caching failures', async (t) => {
  const call = await api(t);
  const root = await node('Sum Class', 'class');
  const child = await node('Sum Stream', 'stream', root._id);
  const user = await User.create({
    name: 'Summary User', email: 'summary@example.test', password: 'Fixture123', role: 'student',
  });
  const token = await accessTokenFor(user);
  let receivedPath;
  summaryImpl = async (nodes) => {
    receivedPath = nodes.map(n => n.label);
    return {
      essentialSkills: { technicalSkills: ['Outcome'], transferableSkills: ['Communication'], learningPriorities: ['Practice'] },
      roadmap: [{ title: 'Step', stage: 'Education', milestones: ['Learn'], institutions: ['Public university'], entranceExams: [], eligibility: [], qualifications: [], verificationNotes: [] }],
      careerSummary: { overview: 'Advice.', nextActions: ['Review'], alternativeDirections: ['Outcome'] },
      estimatedTimeline: '2 years',
    };
  };

  let response = await call('/summary', { body: { nodeIds: [root.id, child.id], userId: new mongoose.Types.ObjectId().toString() } });
  assert.equal(response.status, 200);
  assert.deepEqual(Object.keys(response.body).sort(), ['careerSummary', 'contentVersion', 'essentialSkills', 'estimatedTimeline', 'guestToken', 'pathLabel', 'roadmap', 'summaryId']);
  assert.equal(summaryCalls, 1);
  assert.deepEqual(receivedPath, ['Sum Class', 'Sum Stream']);
  assert.equal((await Summary.findById(response.body.summaryId)).userId, null);

  // Same path is served from cached generation; ownership still follows the verified token.
  response = await call('/summary', {
    body: { nodeIds: [root.id, child.id] },
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(response.status, 200);
  assert.equal(summaryCalls, 1);
  assert.equal((await Summary.findById(response.body.summaryId)).userId.toString(), user.id);

  // Invalid AI output falls back to deterministic content and is never saved raw.
  summaryImpl = async () => ({ essentialSkills: {}, roadmap: [], careerSummary: {}, estimatedTimeline: 'x' });
  response = await call('/summary', { body: { nodeIds: [child.id] } });
  assert.equal(response.status, 200);
  assert.equal(response.body.fallback, 'AI_INVALID_RESPONSE');
  assert.ok(response.body.essentialSkills.technicalSkills.length > 0);
  assert.ok(response.body.roadmap.length > 0);
  assert.notEqual(response.body.careerSummary.overview, 'provider raw advice');
  const invalidSaved = await Summary.findById(response.body.summaryId);
  assert.ok(invalidSaved.essentialSkills.technicalSkills.length > 0);
  assert.ok(invalidSaved.roadmap.length > 0);
  assert.notEqual(invalidSaved.careerSummary.overview, 'provider raw advice');

  // A failed generation is not cached, so retrying the same path can succeed.
  summaryImpl = async () => ({
    essentialSkills: { technicalSkills: ['Recovered'], transferableSkills: ['Recovered'], learningPriorities: ['Recovered'] },
    roadmap: [{ title: 'Recovered', stage: 'Education', milestones: ['Recovered'], institutions: [], entranceExams: [], eligibility: [], qualifications: [], verificationNotes: [] }],
    careerSummary: { overview: 'Recovered advice', nextActions: ['Recovered'], alternativeDirections: ['Recovered'] },
    estimatedTimeline: '1 year',
  });
  const callsBefore = summaryCalls;
  response = await call('/summary', { body: { nodeIds: [child.id] } });
  assert.equal(response.status, 200);
  assert.equal(response.body.fallback, undefined);
  assert.equal(response.body.careerSummary.alternativeDirections[0], 'Recovered');
  assert.equal(summaryCalls, callsBefore + 1);

  // Provider credential failures become a safe fallback, never an HTTP 401.
  summaryImpl = async () => {
    throw new AIRequestError('AI_AUTH_FAILED');
  };
  response = await call('/summary', { body: { nodeIds: [root.id] } });
  assert.equal(response.status, 200);
  assert.equal(response.body.fallback, 'AI_AUTH_FAILED');
  assert.equal(response.body.error, undefined);
});

test('required indexes exist and production disables generation until the unique index is present', async (t) => {
  const nodeIndexes = await Node.collection.indexes();
  assert.ok(nodeIndexes.some(index => index.key.parentId === 1));
  assert.ok(nodeIndexes.some(index => index.unique && index.key.parentId === 1 &&
    index.key.generatedKey === 1 && index.partialFilterExpression?.generatedKey?.$type === 'string'));
  const summaryIndexes = await Summary.collection.indexes();
  assert.ok(summaryIndexes.some(index => index.key.userId === 1));

  const parent = await node('Production Job', 'job');
  const call = await api(t, { NODE_ENV: 'production' });
  let response = await call(`/nodes/${parent._id}`);
  assert.equal(response.status, 200);
  assert.deepEqual(response.body, []);
  assert.equal(response.headers.get('x-can-generate'), 'false');
  response = await call(`/nodes/${parent._id}/generate`, { body: {} });
  assert.equal(response.status, 503);
  assert.equal(response.body.code, 'AI_UNAVAILABLE');
  assert.equal(childCalls, 0);
  response = await call('/search?q=Production');
  assert.equal(response.status, 200);
  assert.ok(response.body.some(n => n.label === 'Production Job'));

  assert.equal(await generationIndexReady(true), true);
  await Node.collection.dropIndex('unique_generated_sibling');
  assert.equal(await generationIndexReady(true), false);
  await Node.createIndexes();
  assert.equal(await generationIndexReady(true), true);
});
