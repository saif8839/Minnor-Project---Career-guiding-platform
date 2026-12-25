const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { getDatabaseUri } = require('../config/database');
const { AIRequestError } = require('../utils/aiRequest');

// Never load .env or call a provider: replace AI functions before loading routes.
const ai = require('../utils/ai');
let childCalls = 0;
let summaryCalls = 0;
let childImpl = async () => [];
let summaryImpl = async () => ({
  essentialSkills: { technicalSkills: ['Outcome'], transferableSkills: ['Communication'], learningPriorities: ['Practice'] },
  roadmap: [{ title: 'Step', stage: 'Education', milestones: ['Learn'], institutions: [], entranceExams: [], eligibility: [], qualifications: [], verificationNotes: [] }],
  careerSummary: { overview: 'Advice.', nextActions: ['Review'], alternativeDirections: ['Outcome'] },
  estimatedTimeline: '1 year',
});
ai.generateSearchNodes = async () => [];
ai.generateChildNodes = (...args) => { childCalls++; return childImpl(...args); };
ai.generatePathSummary = (...args) => { summaryCalls++; return summaryImpl(...args); };

const { createApp } = require('../app');
const Node = require('../models/Node');
const Summary = require('../models/Summary');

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
  process.env.JWT_SECRET = 'isolated-supplemental-generation-secret';
  const app = createApp({ NODE_ENV: 'test', AI_RATE_LIMIT: '1000', ...env });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}/api`;
  return async (path, { body, method, headers = {} } = {}) => {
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
before(async () => {
  mongo = await MongoMemoryServer.create({ instance: { ip: '127.0.0.1' } });
  const testUri = getDatabaseUri({ NODE_ENV: 'test' }, { testUri: mongo.getUri('supplemental_test') });
  await mongoose.connect(testUri);
  await Promise.all([Node.init(), Summary.init()]);
});
after(async () => {
  await mongoose.disconnect();
  if (mongo) await mongo.stop();
});
beforeEach(async () => {
  await Node.deleteMany({});
  await Summary.deleteMany({});
  childCalls = 0;
  summaryCalls = 0;
  childImpl = async () => [];
  summaryImpl = async () => ({
    essentialSkills: { technicalSkills: ['Outcome'], transferableSkills: ['Communication'], learningPriorities: ['Practice'] },
    roadmap: [{ title: 'Step', stage: 'Education', milestones: ['Learn'], institutions: [], entranceExams: [], eligibility: [], qualifications: [], verificationNotes: [] }],
    careerSummary: { overview: 'Advice.', nextActions: ['Review'], alternativeDirections: ['Outcome'] },
    estimatedTimeline: '1 year',
  });
});

test('supplemental generation extends predefined branches with deduplicated, validated nodes and one batch cap', async (t) => {
  const call = await api(t);
  const parent = await node('Design Branch', 'branch');
  const existingJob = await node('Civil Engineer', 'job', parent._id);
  const existingSkill = await node('AutoCAD', 'skill', parent._id);
  let received;
  childImpl = async (parentNode, categories, existingChildren) => {
    received = { parentNode, categories, existingChildren };
    return [
      suggestion('  civil   engineer ', 'job', { description: 'Duplicate of a stored child' }),
      suggestion('Structural Design', 'skill'),
      suggestion('structural design', 'job', { description: 'Duplicate inside the batch' }),
      suggestion('Wrong Category', 'class'),
      suggestion('Urban Planning', 'job'),
    ];
  };

  // Existing predefined children load immediately and the branch stays eligible.
  let response = await call(`/nodes/${parent._id}`);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('x-can-generate'), 'true');
  assert.deepEqual(response.body.map(item => item.label).sort(), ['AutoCAD', 'Civil Engineer']);
  assert.equal(childCalls, 0);

  response = await call(`/nodes/${parent._id}/generate`, { body: {} });
  assert.equal(response.status, 200);
  const access = response.headers.get('x-node-access');
  const headers = access ? { 'X-Node-Access': access } : {};
  assert.equal(childCalls, 1);
  assert.deepEqual(received.categories, ['job', 'skill']);
  assert.deepEqual(received.existingChildren, [
    { label: 'AutoCAD', category: 'skill' },
    { label: 'Civil Engineer', category: 'job' },
  ]);
  assert.deepEqual(response.body.map(item => item.label).sort(), ['Structural Design', 'Urban Planning']);
  assert.equal(response.body.every(item =>
    item.parentId === parent.id && item.origin === 'expansion' && item.generatedKey), true);
  assert.equal(await Node.countDocuments({ parentId: parent._id }), 4);
  assert.ok(await Node.findById(existingJob._id));
  assert.ok(await Node.findById(existingSkill._id));

  // Refresh returns predefined and generated children together; the one-batch cap disables more AI.
  // Pending generated children require scoped capability (B1).
  response = await call(`/nodes/${parent._id}`, { headers });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('x-can-generate'), 'false');
  assert.deepEqual(response.body.map(item => item.label).sort(), [
    'AutoCAD', 'Civil Engineer', 'Structural Design', 'Urban Planning',
  ]);
  // Without capability, only approved/legacy children are public.
  const publicOnly = await call(`/nodes/${parent._id}`);
  assert.deepEqual(publicOnly.body.map(item => item.label).sort(), ['AutoCAD', 'Civil Engineer']);

  response = await call(`/nodes/${parent._id}/generate`, { body: {}, headers });
  assert.equal(response.status, 200);
  assert.equal(childCalls, 1);
  assert.equal(response.body.length, 4);
  assert.equal(await Node.countDocuments({ parentId: parent._id }), 4);
});

test('branches without children still generate and category, depth and production restrictions remain enforced', async (t) => {
  const call = await api(t);
  const job = await node('Open Job', 'job');
  childImpl = async () => [suggestion('Communication', 'skill')];
  let response = await call(`/nodes/${job._id}`);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('x-can-generate'), 'true');
  assert.deepEqual(response.body, []);
  response = await call(`/nodes/${job._id}/generate`, { body: {} });
  assert.equal(response.status, 200);
  const access = response.headers.get('x-node-access');
  const headers = access ? { 'X-Node-Access': access } : {};
  assert.equal(childCalls, 1);
  assert.equal(response.body.length, 1);
  assert.equal(response.body[0].origin, 'expansion');
  response = await call(`/nodes/${job._id}`, { headers });
  assert.equal(response.headers.get('x-can-generate'), 'false');
  assert.equal(response.body.length, 1);
  // Without capability, pending generated child is not public.
  response = await call(`/nodes/${job._id}`);
  assert.equal(response.body.length, 0);

  // Terminal skill parent and depth-6 parent remain ineligible even with stored children.
  const skill = await node('Communication Skill', 'skill');
  await node('Stored Skill Child', 'job', skill._id);
  response = await call(`/nodes/${skill._id}`);
  assert.equal(response.headers.get('x-can-generate'), 'false');
  response = await call(`/nodes/${skill._id}/generate`, { body: {} });
  assert.equal(response.status, 200);
  assert.deepEqual(response.body.map(item => item.label), ['Stored Skill Child']);
  assert.equal(childCalls, 1);

  const classNode = await node('Deep Class', 'class');
  const stream = await node('Deep Stream', 'stream', classNode._id);
  const subject = await node('Deep Subject', 'subject', stream._id);
  const branch = await node('Deep Branch', 'branch', subject._id);
  const job5 = await node('Deep Job 5', 'job', branch._id);
  const job6 = await node('Deep Job 6', 'job', job5._id);
  await node('Too Deep Child', 'skill', job6._id);
  response = await call(`/nodes/${job6._id}`);
  assert.equal(response.headers.get('x-can-generate'), 'false');
  response = await call(`/nodes/${job6._id}/generate`, { body: {} });
  assert.equal(response.status, 200);
  assert.deepEqual(response.body.map(item => item.label), ['Too Deep Child']);
  assert.equal(childCalls, 1);

  // Production without the required generation index stays disabled for stored branches too.
  const productionParent = await node('Production Branch', 'branch');
  await node('Production Child', 'job', productionParent._id);
  const productionCall = await api(t, { NODE_ENV: 'production' });
  response = await productionCall(`/nodes/${productionParent._id}`);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('x-can-generate'), 'false');
  assert.deepEqual(response.body.map(item => item.label), ['Production Child']);
  response = await productionCall(`/nodes/${productionParent._id}/generate`, { body: {} });
  assert.equal(response.status, 503);
  assert.equal(response.body.code, 'AI_UNAVAILABLE');
  assert.equal(childCalls, 1);
});

test('duplicate-only AI suggestions fail safely without altering predefined children and retry succeeds', async (t) => {
  const call = await api(t);
  const parent = await node('Dup Branch', 'branch');
  const stored = await node('Civil Engineer', 'job', parent._id);
  childImpl = async () => [
    suggestion('civil engineer', 'job'),
    suggestion('CIVIL   ENGINEER', 'skill', { description: 'Duplicate spelling' }),
  ];

  let response = await call(`/nodes/${parent._id}/generate`, { body: {} });
  assert.equal(response.status, 502);
  assert.equal(response.body.code, 'AI_INVALID_RESPONSE');
  assert.equal(childCalls, 1);
  assert.equal(await Node.countDocuments({ parentId: parent._id }), 1);
  assert.ok(await Node.findById(stored._id));

  response = await call(`/nodes/${parent._id}`);
  assert.equal(response.headers.get('x-can-generate'), 'true');
  assert.deepEqual(response.body.map(item => item.label), ['Civil Engineer']);

  childImpl = async () => [suggestion('Structural Design', 'skill')];
  response = await call(`/nodes/${parent._id}/generate`, { body: {} });
  assert.equal(response.status, 200);
  assert.equal(childCalls, 2);
  assert.equal(response.body.length, 1);
  assert.equal(response.body[0].label, 'Structural Design');
  assert.equal(await Node.countDocuments({ parentId: parent._id }), 2);
  assert.ok(await Node.findById(stored._id));
});

test('failed supplemental requests preserve predefined children and retries are not cached', async (t) => {
  const call = await api(t);
  const parent = await node('Retry Branch', 'branch');
  await node('Civil Engineer', 'job', parent._id);
  childImpl = async () => { throw new AIRequestError('AI_RATE_LIMITED'); };

  let response = await call(`/nodes/${parent._id}/generate`, { body: {} });
  assert.equal(response.status, 503);
  assert.equal(response.body.code, 'AI_RATE_LIMITED');
  assert.equal(childCalls, 1);
  assert.equal(await Node.countDocuments({ parentId: parent._id }), 1);

  response = await call(`/nodes/${parent._id}`);
  assert.equal(response.headers.get('x-can-generate'), 'true');
  assert.deepEqual(response.body.map(item => item.label), ['Civil Engineer']);

  childImpl = async () => [suggestion('Urban Planning', 'job')];
  response = await call(`/nodes/${parent._id}/generate`, { body: {} });
  assert.equal(response.status, 200);
  assert.equal(childCalls, 2);
  assert.equal(response.body[0].label, 'Urban Planning');
  assert.equal(await Node.countDocuments({ parentId: parent._id }), 2);
});

test('concurrent supplemental requests share one provider call and persist each generated option once', async (t) => {
  const call = await api(t);
  const parent = await node('Concurrent Branch', 'branch');
  await node('Civil Engineer', 'job', parent._id);
  let release;
  let startedResolve;
  const started = new Promise(resolve => { startedResolve = resolve; });
  const gate = new Promise(resolve => { release = resolve; });
  childImpl = async () => {
    startedResolve();
    await gate;
    return [suggestion('Structural Design', 'skill'), suggestion('Urban Planning', 'job')];
  };

  const first = call(`/nodes/${parent._id}/generate`, { body: {} });
  const second = call(`/nodes/${parent._id}/generate`, { body: {} });
  await started;
  release();
  const [a, b] = await Promise.all([first, second]);
  assert.equal(a.status, 200);
  assert.equal(b.status, 200);
  assert.equal(childCalls, 1);
  for (const response of [a, b]) {
    assert.ok(response.body.some(item => item.label === 'Structural Design'));
    assert.ok(response.body.some(item => item.label === 'Urban Planning'));
  }
  const stored = await Node.find({ parentId: parent._id }).lean();
  assert.deepEqual(stored.map(item => item.label).sort(), ['Civil Engineer', 'Structural Design', 'Urban Planning']);
});

test('supplemental generated options persist for refresh, sharing and guest summaries', async (t) => {
  const call = await api(t);
  const parent = await node('Persist Branch', 'branch');
  await node('Civil Engineer', 'job', parent._id);
  childImpl = async () => [suggestion('Structural Design', 'skill')];

  let response = await call(`/nodes/${parent._id}/generate`, { body: {} });
  assert.equal(response.status, 200);
  const access = response.headers.get('x-node-access');
  const headers = access ? { 'X-Node-Access': access } : {};
  const generated = response.body[0];
  assert.equal(generated.parentId, parent.id);
  assert.equal(generated.origin, 'expansion');

  response = await call(`/nodes/${parent._id}`, { headers });
  assert.equal(response.status, 200);
  assert.deepEqual(response.body.map(item => item.label).sort(), ['Civil Engineer', 'Structural Design']);
  assert.equal(response.body.find(item => item._id === generated._id).origin, 'expansion');

  response = await call(`/nodes/single/${generated._id}`, { headers });
  assert.equal(response.status, 200);
  assert.equal(response.body.label, 'Structural Design');
  assert.equal(response.body.parentId, parent.id);

  response = await call('/summary', { body: { nodeIds: [parent.id, generated._id] }, headers });
  assert.equal(response.status, 200);
  assert.equal(summaryCalls, 1);
  assert.equal(response.body.fallback, undefined);
  const saved = await Summary.findById(response.body.summaryId);
  assert.equal(saved.userId, null);
  assert.deepEqual(saved.nodePath.map(String), [parent.id, generated._id]);
  assert.equal(childCalls, 1);
});
