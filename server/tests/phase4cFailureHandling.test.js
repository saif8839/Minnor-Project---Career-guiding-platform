const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { getDatabaseUri } = require('../config/database');
const { AIRequestError } = require('../utils/aiRequest');

// Never load .env or call Gemini: replace provider functions before loading routes.
const ai = require('../utils/ai');
let calls = 0;
let implementation = async () => { throw new AIRequestError('AI_UNAVAILABLE'); };
for (const name of ['generateSearchNodes', 'generateChildNodes', 'generatePathSummary']) {
  ai[name] = (...args) => { calls++; return implementation(...args); };
}

const { createApp } = require('../app');
const Node = require('../models/Node');
const Summary = require('../models/Summary');

let mongo;
let server;
let base;

before(async () => {
  mongo = await MongoMemoryServer.create({ instance: { ip: '127.0.0.1' } });
  const testUri = getDatabaseUri({ NODE_ENV: 'test' }, { testUri: mongo.getUri('phase4c_test') });
  await mongoose.connect(testUri);
  await Promise.all([Node.init(), Summary.init()]);
  const app = createApp({ NODE_ENV: 'test', AI_RATE_LIMIT: '1000' });
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = `http://127.0.0.1:${server.address().port}/api`;
});

after(async () => {
  if (server) await new Promise(resolve => server.close(resolve));
  await mongoose.disconnect();
  if (mongo) await mongo.stop();
});

beforeEach(async () => {
  await Node.deleteMany({});
  await Summary.deleteMany({});
  calls = 0;
});

async function post(path, body) {
  const response = await fetch(base + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const text = await response.text();
  return { status: response.status, body: text ? JSON.parse(text) : null };
}

const failures = [
  ['AI_AUTH_FAILED', 503],
  ['AI_RATE_LIMITED', 503],
  ['AI_TIMEOUT', 504],
  ['AI_INVALID_RESPONSE', 502],
  ['AI_UNAVAILABLE', 503],
];

test('explicit AI endpoints sanitize every provider failure and never cache or persist it', async () => {
  const job = await Node.create({
    label: 'Failure Test Job', category: 'job', description: 'Fixture parent',
    icon: '📌', tags: ['fixture'],
  });
  const sentinel = 'private-provider-detail';

  for (const [code, status] of failures) {
    implementation = async () => { throw new AIRequestError(code); };
    const query = `Absent${code}`;

    let response = await post('/search/generate', { q: query });
    assert.equal(response.status, status, `search ${code}`);
    assert.deepEqual(response.body, { error: new AIRequestError(code).message, code });
    assert.equal(JSON.stringify(response.body).includes(sentinel), false);
    const callsAfterFirst = calls;

    response = await post('/search/generate', { q: query });
    assert.equal(response.status, status, `search retry ${code}`);
    assert.equal(calls, callsAfterFirst + 1, `${code} failure must not be cached`);
    assert.equal(await Node.countDocuments({ origin: 'search' }), 0);

    response = await post(`/nodes/${job._id}/generate`, {});
    assert.equal(response.status, status, `node ${code}`);
    assert.deepEqual(response.body, { error: new AIRequestError(code).message, code });
    assert.equal(await Node.countDocuments({ parentId: job._id }), 0);

    response = await post('/summary', { nodeIds: [job.id] });
    assert.equal(response.status, 200, `summary ${code}`);
    assert.equal(response.body.fallback, code);
    assert.equal(response.body.error, undefined);
    assert.ok(response.body.essentialSkills.technicalSkills.length > 0);
    assert.ok(response.body.roadmap.length > 0);
    assert.ok(response.body.careerSummary.overview.length > 0);
    assert.ok(response.body.estimatedTimeline.length > 0);
    const saved = await Summary.findById(response.body.summaryId);
    assert.ok(saved && saved.essentialSkills.technicalSkills.length > 0 && saved.roadmap.length > 0);
  }

  // A later success is clearly distinguishable from fallback guidance.
  implementation = async () => ({
    essentialSkills: { technicalSkills: ['Recovered skill'], transferableSkills: ['Recovered transferable'], learningPriorities: ['Recovered priority'] },
    roadmap: [{ title: 'Recovered step', stage: 'Education', milestones: ['Recovered milestone'], institutions: [], entranceExams: [], eligibility: [], qualifications: [], verificationNotes: [] }],
    careerSummary: { overview: 'Recovered AI advice', nextActions: ['Recovered action'], alternativeDirections: ['Recovered outcome'] },
    estimatedTimeline: '1 year',
  });
  const recovered = await post('/summary', { nodeIds: [job.id] });
  assert.equal(recovered.status, 200);
  assert.equal(recovered.body.fallback, undefined);
  assert.equal(recovered.body.careerSummary.alternativeDirections[0], 'Recovered outcome');
  assert.equal(recovered.body.careerSummary.overview, 'Recovered AI advice');
});

test('stored exploration stays available when AI fails and generated attribution is explicit', async () => {
  const root = await Node.create({ label: 'Stored Root', category: 'class' });
  const child = await Node.create({
    label: 'Stored Child', category: 'stream', parentId: root._id,
  });
  implementation = async () => { throw new AIRequestError('AI_AUTH_FAILED'); };

  const storedRoot = await fetch(`${base}/nodes`);
  assert.equal(storedRoot.status, 200);
  assert.ok((await storedRoot.json()).some(node => node.label === 'Stored Root'));

  const storedChildren = await fetch(`${base}/nodes/${root._id}`);
  assert.equal(storedChildren.status, 200);
  assert.equal(storedChildren.headers.get('x-can-generate'), 'true');
  assert.deepEqual((await storedChildren.json()).map(node => node._id), [child.id]);

  const storedSearch = await fetch(`${base}/search?q=Stored`);
  assert.equal(storedSearch.status, 200);
  assert.ok((await storedSearch.json()).length >= 2);
  assert.equal(calls, 0);

  implementation = async () => [{
    label: 'Generated Skill', category: 'skill', description: 'Generated fixture',
    icon: '⚡', tags: ['generated'],
  }];
  const generated = await post(`/nodes/${child._id}/generate`, {});
  assert.equal(generated.status, 200);
  assert.equal(generated.body[0].parentId, child.id);
  assert.equal(generated.body[0].origin, 'expansion');
});
