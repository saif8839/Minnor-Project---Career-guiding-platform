const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { getDatabaseUri } = require('../config/database');

// Never load .env or call a provider: replace AI functions before loading routes.
const ai = require('../utils/ai');
let summaryCalls = 0;
let receivedPath = [];
const report = () => ({
  essentialSkills: {
    technicalSkills: ['Technical skill'],
    transferableSkills: ['Communication'],
    learningPriorities: ['Practice'],
  },
  roadmap: [{
    title: 'Step', stage: 'Education', milestones: ['Learn'],
    institutions: ['Public university'], entranceExams: [], eligibility: [],
    qualifications: [], verificationNotes: [],
  }],
  careerSummary: { overview: 'Overview.', nextActions: ['Review'], alternativeDirections: ['Alternative'] },
  estimatedTimeline: '1 year',
});
ai.generateSearchNodes = async () => [];
ai.generateChildNodes = async () => [];
ai.generatePathSummary = async (nodes) => { summaryCalls++; receivedPath = nodes.map(node => node.label); return report(); };
ai.generateReportTranslation = async () => ({ translations: [] });

const { createApp } = require('../app');
const Node = require('../models/Node');
const Summary = require('../models/Summary');

async function node(label, category, parentId = null) {
  return Node.create({
    label, category, description: `${label} description`, icon: '📌', tags: [label], parentId,
  });
}

async function api(t) {
  const app = createApp({ NODE_ENV: 'test', AI_RATE_LIMIT: '1000' });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}/api`;
  return async (path, body) => {
    const response = await fetch(base + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const text = await response.text();
    return { status: response.status, body: text ? JSON.parse(text) : null };
  };
}

let mongo;
before(async () => {
  mongo = await MongoMemoryServer.create({ instance: { ip: '127.0.0.1' } });
  const testUri = getDatabaseUri({ NODE_ENV: 'test' }, { testUri: mongo.getUri('pathways_test') });
  await mongoose.connect(testUri);
  await Promise.all([Node.init(), Summary.init()]);
});
after(async () => {
  await mongoose.disconnect();
  if (mongo) await mongo.stop();
});
beforeEach(async () => {
  await Promise.all([Node.deleteMany({}), Summary.deleteMany({})]);
  summaryCalls = 0;
  receivedPath = [];
});

test('all supported pathway shapes generate one report from the exact selected path', async (t) => {
  const call = await api(t);
  const education = await node('12th Science', 'class');
  const degree = await node('B.Sc Agriculture', 'branch', education._id);
  const job = await node('Agricultural Consultant', 'job', degree._id);
  const skill = await node('Data Analysis & GIS', 'skill', job._id);

  const paths = [
    { ids: [education, degree, job], labels: ['12th Science', 'B.Sc Agriculture', 'Agricultural Consultant'] },
    { ids: [education, degree, job, skill], labels: ['12th Science', 'B.Sc Agriculture', 'Agricultural Consultant', 'Data Analysis & GIS'] },
    { ids: [job, skill], labels: ['Agricultural Consultant', 'Data Analysis & GIS'] },
    { ids: [job], labels: ['Agricultural Consultant'] },
    { ids: [skill], labels: ['Data Analysis & GIS'] },
  ];
  for (const path of paths) {
    const response = await call('/summary', { nodeIds: path.ids.map(item => item.id) });
    assert.equal(response.status, 200, path.labels.join(' -> '));
    assert.equal(response.body.fallback, undefined, path.labels.join(' -> '));
    assert.deepEqual(receivedPath, path.labels);
    assert.ok(response.body.roadmap.length > 0);
    assert.ok(response.body.essentialSkills.technicalSkills.length > 0);
    assert.ok(response.body.careerSummary.overview.length > 0);
  }
  assert.equal(summaryCalls, paths.length);
});
