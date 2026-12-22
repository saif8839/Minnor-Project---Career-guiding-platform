const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { getDatabaseUri } = require('../config/database');
const { AIRequestError } = require('../utils/aiRequest');

// Never load .env or call a provider: replace AI functions before loading routes.
const ai = require('../utils/ai');
let discoveryCalls = 0;
let discoveryImpl = async () => ({ storedMatches: [], newCareers: [] });
ai.generateSearchNodes = async () => [];
ai.generateChildNodes = async () => [];
ai.generatePathSummary = async () => { throw new AIRequestError('AI_UNAVAILABLE'); };
ai.generateSkillCareers = (...args) => { discoveryCalls++; return discoveryImpl(...args); };

const { createApp } = require('../app');
const Node = require('../models/Node');

async function node(label, category, parentId = null, overrides = {}) {
  return Node.create({
    label,
    category,
    description: `${label} description`,
    icon: '📌',
    tags: [label],
    parentId,
    ...overrides,
  });
}

async function api(t, env = {}) {
  const app = createApp({ NODE_ENV: 'test', AI_RATE_LIMIT: '1000', ...env });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}/api`;
  return async (path, { body, method } = {}) => {
    const response = await fetch(base + path, {
      method: method || (body === undefined ? 'GET' : 'POST'),
      headers: { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await response.text();
    return { status: response.status, headers: response.headers, body: text ? JSON.parse(text) : null };
  };
}

const labels = items => items.map(item => item.label).sort();
const ids = items => items.map(item => String(item._id));

let mongo;
before(async () => {
  mongo = await MongoMemoryServer.create({ instance: { ip: '127.0.0.1' } });
  const testUri = getDatabaseUri({ NODE_ENV: 'test' }, { testUri: mongo.getUri('skill_discovery_test') });
  await mongoose.connect(testUri);
  await Node.init();
});
after(async () => {
  await mongoose.disconnect();
  if (mongo) await mongo.stop();
});
beforeEach(async () => {
  await Node.deleteMany({});
  discoveryCalls = 0;
  discoveryImpl = async () => ({ storedMatches: [], newCareers: [] });
});

test('stored matches use direct parent links and distinguish label-only relevance', async (t) => {
  const call = await api(t);
  const engineering = await node('Engineering Degree', 'branch');
  const design = await node('Design Degree', 'branch');
  const software = await node('Software Engineer', 'job', engineering._id);
  const researcher = await node('Researcher', 'job', engineering._id);
  const teacher = await node('Teacher', 'job', design._id);
  const reactA = await node('React', 'skill', software._id);
  const nodeSkill = await node('Node.js', 'skill', software._id);
  const testing = await node('Testing', 'skill', software._id);
  const reactB = await node('React', 'skill', researcher._id);
  const data = await node('Data Analysis', 'skill', researcher._id);
  const communicationStored = await node('Communication', 'skill', teacher._id);
  const communicationOther = await node('Communication', 'skill', design._id);
  const unmatched = await node('Public Speaking', 'skill', design._id);

  let response = await call('/skills/matches', { body: { skillIds: ids([reactA, nodeSkill, reactB, communicationOther, unmatched]) } });
  assert.equal(response.status, 200);
  assert.equal(response.body.source, 'stored');
  const byLabel = new Map(response.body.matches.map(match => [match.job.label, match]));

  const softwareMatch = byLabel.get('Software Engineer');
  assert.equal(softwareMatch.relationship, 'stored-link');
  assert.deepEqual(labels(softwareMatch.exactMatchingSkills), ['Node.js', 'React']);
  assert.deepEqual(labels(softwareMatch.additionalSkills), ['Testing']);
  assert.equal(softwareMatch.coverage.matched, 3);
  assert.equal(softwareMatch.coverage.total, 5);
  assert.equal(softwareMatch.coverage.level, 'combined');
  assert.ok(softwareMatch.reasons.some(reason => /Stored link/.test(reason)));
  assert.equal(response.body.matches[0].job.label, 'Software Engineer');

  const researcherMatch = byLabel.get('Researcher');
  assert.equal(researcherMatch.relationship, 'stored-link');
  assert.deepEqual(labels(researcherMatch.exactMatchingSkills), ['React']);
  assert.deepEqual(labels(researcherMatch.additionalSkills), ['Data Analysis']);
  assert.equal(researcherMatch.coverage.matched, 2);
  assert.equal(researcherMatch.coverage.level, 'combined');

  const teacherMatch = byLabel.get('Teacher');
  assert.equal(teacherMatch.relationship, 'label-only');
  assert.deepEqual(teacherMatch.exactMatchingSkills, []);
  assert.deepEqual(labels(teacherMatch.labelMatchingSkills), ['Communication']);
  assert.equal(teacherMatch.coverage.level, 'partial');
  assert.ok(teacherMatch.reasons.some(reason => /Shared label only/.test(reason)));

  // A career covering every selected skill is a strong match and ranks first.
  const strong = await call('/skills/matches', { body: { skillIds: ids([reactA, nodeSkill]) } });
  assert.equal(strong.status, 200);
  assert.equal(strong.body.matches[0].job.label, 'Software Engineer');
  assert.equal(strong.body.matches[0].coverage.matched, 2);
  assert.equal(strong.body.matches[0].coverage.level, 'strong');

  assert.equal(byLabel.has('Design Degree'), false);
  assert.deepEqual(response.body.unmatchedSkills.map(skill => skill.label).sort(),
    ['Communication', 'Public Speaking']);
  assert.ok(communicationStored);
  assert.ok(communicationOther);
  assert.equal(discoveryCalls, 0);

  // Selection validation: 1-8 unique stored skill IDs only.
  for (const skillIds of [[], Array.from({ length: 9 }, () => new mongoose.Types.ObjectId().toString()),
    [String(reactA._id), String(reactA._id)], [String(software._id)],
    [String(reactA._id), new mongoose.Types.ObjectId().toString()]]) {
    response = await call('/skills/matches', { body: { skillIds } });
    assert.equal(response.status, 400);
  }
  response = await call('/skills/matches', { body: { skillIds: [String(reactA._id)], extra: true } });
  assert.equal(response.status, 400);
});

test('explicit AI discovery returns stored matches plus unverified new careers without persisting them', async (t) => {
  const call = await api(t);
  const engineering = await node('Engineering Degree', 'branch');
  const software = await node('Software Engineer', 'job', engineering._id);
  const researcher = await node('Researcher', 'job', engineering._id);
  const react = await node('React', 'skill', software._id);
  const testing = await node('Testing', 'skill', software._id);
  const data = await node('Data Analysis', 'skill', researcher._id);
  const communication = await node('Communication', 'skill', engineering._id);
  const lead = await node('Product Lead', 'job', engineering._id);
  await node('React', 'skill', lead._id);
  await node('Communication', 'skill', lead._id);
  const beforeCount = await Node.countDocuments();

  discoveryImpl = async (selected, candidates) => {
    assert.ok(selected.every(skill => ['Communication', 'React'].includes(skill.label)));
    assert.ok(candidates.some(job => job.label === 'Software Engineer'));
    return {
      // Deliberately ranks the one-skill career first; coverage must reorder it.
      storedMatches: [
        { jobId: String(software._id), reasons: ['Uses the selected React skill.'] },
        { jobId: String(lead._id), reasons: ['Combines React and communication.'] },
      ],
      newCareers: [
        {
          title: 'Developer Advocate',
          summary: 'Explain technical products and support developers.',
          matchingSkills: ['React'],
          additionalSkills: ['Public speaking', 'Technical writing'],
          reasons: ['Builds on React and communication.'],
        },
        {
          title: 'Technical Program Manager',
          summary: 'Coordinate technical projects across teams.',
          matchingSkills: ['React', 'Communication'],
          additionalSkills: ['Project planning'],
          reasons: ['Combines both selected skills.'],
        },
      ],
    };
  };

  let response = await call('/skills/discover', { body: { skillIds: ids([react, communication]) } });
  assert.equal(response.status, 200);
  assert.equal(response.body.source, 'ai');
  assert.equal(discoveryCalls, 1);
  const stored = response.body.storedMatches.find(match => match.job.label === 'Software Engineer');
  assert.equal(stored.coverage.matched, 1);
  assert.equal(stored.coverage.total, 2);
  assert.equal(stored.coverage.level, 'partial');
  assert.deepEqual(labels(stored.exactMatchingSkills), ['React']);
  assert.deepEqual(labels(stored.additionalSkills), ['Testing']);
  assert.ok(stored.reasons.includes('Uses the selected React skill.'));
  // Coverage ranks the two-skill stored career ahead of the AI's one-skill pick.
  assert.equal(response.body.storedMatches[0].job.label, 'Product Lead');
  assert.equal(response.body.storedMatches[0].coverage.level, 'strong');
  const newCareer = response.body.newCareers.find(career => career.title === 'Developer Advocate');
  assert.equal(newCareer.verified, false);
  assert.equal(newCareer.coverage.level, 'partial');
  assert.deepEqual(newCareer.matchingSkills, ['React']);
  assert.deepEqual(newCareer.additionalSkills, ['Public speaking', 'Technical writing']);
  // New AI careers are also coverage-ranked before AI order.
  assert.equal(response.body.newCareers[0].title, 'Technical Program Manager');
  assert.equal(response.body.newCareers[0].coverage.level, 'strong');
  assert.equal(response.body.newCareers[0].verified, false);

  // Nothing was persisted and no skill-to-career edge was created.
  assert.equal(await Node.countDocuments(), beforeCount);
  assert.equal((await Node.findById(software._id)).parentId.toString(), engineering.id);
  assert.equal((await Node.findById(react._id)).parentId.toString(), software.id);

  // Identical combinations are cached; a different combination calls the provider again.
  response = await call('/skills/discover', { body: { skillIds: ids([communication, react]) } });
  assert.equal(response.status, 200);
  assert.equal(discoveryCalls, 1);
  discoveryImpl = async () => ({
    storedMatches: [],
    newCareers: [{
      title: 'Support Engineer', summary: 'Help users solve technical problems.',
      matchingSkills: ['React'], additionalSkills: ['Troubleshooting'], reasons: ['React is relevant.'],
    }],
  });
  response = await call('/skills/discover', { body: { skillIds: ids([react]) } });
  assert.equal(response.status, 200);
  assert.equal(discoveryCalls, 2);
});

test('AI discovery rejects fabricated relationships, is never cached on failure and stays guest-accessible', async (t) => {
  const call = await api(t);
  const engineering = await node('Engineering Degree', 'branch');
  const software = await node('Software Engineer', 'job', engineering._id);
  const react = await node('React', 'skill', software._id);
  const communication = await node('Communication', 'skill', engineering._id);

  discoveryImpl = async () => ({
    storedMatches: [{ jobId: new mongoose.Types.ObjectId().toString(), reasons: ['Not a supplied candidate.'] }],
    newCareers: [],
  });
  let response = await call('/skills/discover', { body: { skillIds: ids([react, communication]) } });
  assert.equal(response.status, 502);
  assert.equal(response.body.code, 'AI_INVALID_RESPONSE');

  discoveryImpl = async () => ({
    storedMatches: [],
    newCareers: [{
      title: 'Invented Role', summary: 'Summary.', matchingSkills: ['Skill not selected'],
      additionalSkills: [], reasons: ['Invented match.'],
    }],
  });
  response = await call('/skills/discover', { body: { skillIds: ids([react]) } });
  assert.equal(response.status, 502);
  assert.equal(response.body.code, 'AI_INVALID_RESPONSE');

  // A failure is not cached; the next explicit request can succeed.
  discoveryImpl = async () => ({
    storedMatches: [],
    newCareers: [{
      title: 'Support Engineer', summary: 'Help users solve technical problems.',
      matchingSkills: ['React'], additionalSkills: ['Troubleshooting'],
      reasons: ['React is relevant to debugging interfaces.'],
    }],
  });
  response = await call('/skills/discover', { body: { skillIds: ids([react]) } });
  assert.equal(response.status, 200);
  assert.equal(response.body.newCareers[0].verified, false);
  assert.equal(response.body.newCareers[0].title, 'Support Engineer');

  // The AI endpoint obeys the shared generation quota.
  const limited = await api(t, { AI_RATE_LIMIT: '1' });
  response = await limited('/skills/discover', { body: { skillIds: ids([react]) } });
  assert.equal(response.status, 200);
  response = await limited('/skills/discover', { body: { skillIds: ids([react, communication]) } });
  assert.equal(response.status, 429);
  assert.equal(response.body.code, 'RATE_LIMITED');
});
