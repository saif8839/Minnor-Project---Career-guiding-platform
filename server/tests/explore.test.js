const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { getDatabaseUri } = require('../config/database');

const { createApp } = require('../app');
const Node = require('../models/Node');

async function node(label, category, parentId = null, overrides = {}) {
  return Node.create({
    label, category, description: `${label} description`, icon: '📌',
    tags: [label], parentId, ...overrides,
  });
}

async function api(t) {
  const app = createApp({ NODE_ENV: 'test' });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}/api`;
  return async (path) => {
    const response = await fetch(base + path);
    const text = await response.text();
    return { status: response.status, body: text ? JSON.parse(text) : null };
  };
}

let mongo;
before(async () => {
  mongo = await MongoMemoryServer.create({ instance: { ip: '127.0.0.1' } });
  const testUri = getDatabaseUri({ NODE_ENV: 'test' }, { testUri: mongo.getUri('explore_test') });
  await mongoose.connect(testUri);
  await Node.init();
});
after(async () => {
  await mongoose.disconnect();
  if (mongo) await mongo.stop();
});
beforeEach(async () => {
  await Node.deleteMany({});
});

async function seed() {
  const science = await node('Science Stream', 'stream', null);
  const commerce = await node('Commerce Stream', 'stream', null);
  const cse = await node('B.Tech CSE', 'branch', science._id);
  const agriculture = await node('B.Sc Agriculture', 'branch', science._id);
  const physics = await node('Physics', 'subject', science._id);
  const software = await node('Software Engineer', 'job', cse._id);
  const analyst = await node('Data Analyst', 'job', commerce._id);
  const react = await node('React', 'skill', software._id, { tags: ['technology', 'web'] });
  const testing = await node('Testing', 'skill', software._id);
  const excel = await node('Excel', 'skill', analyst._id, { tags: ['business', 'data'] });
  const communicationA = await node('Communication', 'skill', software._id);
  const communicationB = await node('Communication', 'skill', analyst._id);
  const gis = await node('GIS Mapping', 'skill', agriculture._id, { tags: ['agriculture', 'technology'] });
  await node('AI Search Root', 'job', null, { origin: 'search' });
  return { science, commerce, cse, agriculture, physics, software, analyst, react, testing, excel, communicationA, communicationB, gis };
}

test('education remains the default and every category returns stored nodes', async (t) => {
  const call = await api(t);
  const data = await seed();
  let response = await call('/explore');
  assert.equal(response.status, 200);
  assert.equal(response.body.category, 'education');
  assert.equal(response.body.interest, null);
  assert.deepEqual(response.body.items.map(item => item.label), ['Commerce Stream', 'Science Stream']);

  const expectations = {
    degrees: ['B.Sc Agriculture', 'B.Tech CSE'],
    subjects: ['Physics'],
    skills: ['Communication', 'Communication', 'Excel', 'GIS Mapping', 'React', 'Testing'],
    careers: ['Data Analyst', 'Software Engineer'],
  };
  for (const [category, expected] of Object.entries(expectations)) {
    response = await call(`/explore?category=${category}`);
    assert.equal(response.status, 200, category);
    assert.equal(response.body.category, category);
    assert.deepEqual(response.body.items.map(item => item.label).sort(), expected.sort(), category);
    assert.ok(response.body.total >= expected.length);
  }
  // Search-origin roots stay excluded from stored starting points.
  response = await call('/explore?category=careers&limit=20');
  assert.equal(response.body.items.some(item => item.label === 'AI Search Root'), false);
  assert.ok(data.science);
});

test('interest browsing maps stored labels and tags without fabricating relationships', async (t) => {
  const call = await api(t);
  await seed();
  let response = await call('/explore/interests');
  assert.equal(response.status, 200);
  assert.equal(response.body.length, 11);
  assert.ok(response.body.some(interest => interest.id === 'technology' && interest.label === 'Technology & Computers'));

  response = await call('/explore?interest=technology&limit=20');
  assert.equal(response.status, 200);
  assert.equal(response.body.interest.id, 'technology');
  assert.equal(response.body.category, null);
  const labels = response.body.items.map(item => item.label);
  assert.ok(labels.includes('React'));
  assert.ok(labels.includes('GIS Mapping'));
  assert.equal(labels.includes('Communication'), false);

  response = await call('/explore?interest=agriculture&limit=20');
  assert.ok(response.body.items.some(item => item.label === 'GIS Mapping'));
  assert.equal(response.body.items.some(item => item.label === 'React'), false);
});

test('interest matching uses word boundaries and weighted fields', async (t) => {
  const call = await api(t);
  const science = await node('Science', 'stream', null);
  await node('Art Gallery', 'branch', science._id);
  await node('History', 'subject', science._id, { description: 'art history and culture' });
  await node('Earth Science', 'subject', science._id, { description: 'earth processes' });
  await node('Training Program', 'branch', science._id, { description: 'training for students' });

  let response = await call('/explore?interest=creative&limit=20');
  assert.equal(response.status, 200);
  const creative = response.body.items;
  assert.equal(creative.some(item => item.label === 'Earth Science'), false, 'art must not match inside earth');
  assert.ok(creative.some(item => item.label === 'Art Gallery'));
  assert.ok(creative.some(item => item.label === 'History'));
  assert.ok(creative.findIndex(item => item.label === 'Art Gallery') <
    creative.findIndex(item => item.label === 'History'), 'label matches rank above description matches');
  assert.deepEqual(creative.find(item => item.label === 'History').matchedTerms, ['art']);

  response = await call('/explore?interest=technology&limit=20');
  assert.equal(response.body.items.some(item => item.label === 'Training Program'), false, 'AI must not match inside training');
});

test('pagination is bounded and stable and duplicate labels carry parent context', async (t) => {
  const call = await api(t);
  await seed();
  const first = await call('/explore?category=skills&limit=2&page=1');
  const second = await call('/explore?category=skills&limit=2&page=2');
  assert.equal(first.status, 200);
  assert.equal(first.body.page, 1);
  assert.equal(first.body.limit, 2);
  assert.equal(first.body.hasMore, true);
  assert.equal(first.body.total, 6);
  assert.equal(second.body.page, 2);
  assert.equal(first.body.items.length, 2);
  assert.equal(second.body.items.length, 2);
  const firstIds = new Set(first.body.items.map(item => String(item._id)));
  assert.equal(second.body.items.some(item => firstIds.has(String(item._id))), false);

  const all = await call('/explore?category=skills&limit=20');
  const duplicates = all.body.items.filter(item => item.label === 'Communication');
  assert.equal(duplicates.length, 2);
  assert.deepEqual(duplicates.map(item => item.parent.label).sort(), ['Data Analyst', 'Software Engineer']);
});

test('empty results and invalid discovery parameters stay safe', async (t) => {
  const call = await api(t);
  let response = await call('/explore?category=subjects');
  assert.equal(response.status, 200);
  assert.deepEqual(response.body.items, []);
  assert.equal(response.body.total, 0);
  assert.equal(response.body.hasMore, false);

  for (const query of [
    'category=unknown', 'interest=unknown', 'category=skills&interest=technology',
    'page=0', 'page=abc', 'page=101', 'limit=0', 'limit=21', 'limit=x', 'extra=1',
  ]) {
    response = await call(`/explore?${query}`);
    assert.equal(response.status, 400, query);
  }
});
