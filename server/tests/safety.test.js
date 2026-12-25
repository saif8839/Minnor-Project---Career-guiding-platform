const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { getDatabaseUri } = require('../config/database');
const { requestAI, AIRequestError } = require('../utils/aiRequest');
const { parseSearchQuery, escapeRegex } = require('../utils/searchQuery');
const seed = require('../seed');
const Node = require('../models/Node');
const Expert = require('../models/Expert');
const Summary = require('../models/Summary');

// Never load .env or call Gemini: route dependencies are replaced before import.
const ai = require('../utils/ai');
let aiCalls = 0;
let aiError = new AIRequestError();
for (const name of ['generateSearchNodes', 'generateChildNodes', 'generatePathSummary']) {
  ai[name] = async () => { aiCalls++; throw aiError; };
}

let mongo;
let server;
let base;
let testUri;
before(async () => {
  mongo = await MongoMemoryServer.create({ instance: { ip: '127.0.0.1' } });
  testUri = getDatabaseUri({ NODE_ENV: 'test' }, { testUri: mongo.getUri('pathfinder_test') });
  await mongoose.connect(testUri);
  await Node.init();
  const app = require('../app').createApp({ NODE_ENV: 'test' });
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = `http://127.0.0.1:${server.address().port}/api`;
});
after(async () => {
  if (server) await new Promise(resolve => server.close(resolve));
  await mongoose.disconnect();
  if (mongo) await mongo.stop();
});

test('database configuration fails closed and preserves explicit production configuration', () => {
  const production = 'mongodb+srv://user:secret@production.invalid/live';
  assert.throws(() => getDatabaseUri({ MONGO_URI: production }), /DEV_MONGO_URI/);
  assert.throws(() => getDatabaseUri({ NODE_ENV: 'staging' }), /NODE_ENV/);
  assert.equal(getDatabaseUri({ NODE_ENV: 'production', MONGO_URI: production }), production);
  assert.throws(() => getDatabaseUri({ NODE_ENV: 'production' }), /MONGO_URI/);
  assert.throws(() => getDatabaseUri({ NODE_ENV: 'production', MONGO_URI: 'mongodb+srv://host/?retryWrites=true' }), /database name/);
  assert.throws(() => getDatabaseUri({
    MONGO_URI: production,
    DEV_MONGO_URI: 'mongodb+srv://other:credentials@production.invalid/live?retryWrites=true',
  }), /different databases/);
  assert.equal(getDatabaseUri({ DEV_MONGO_URI: 'mongodb://127.0.0.1:27017/dev' }),
    'mongodb://127.0.0.1:27017/dev');
  assert.throws(() => getDatabaseUri({ DEV_MONGO_URI: 'mongodb://localhost/' }), /database name/);
  assert.throws(() => getDatabaseUri({ NODE_ENV: 'test', MONGO_URI: production }), /test harness/);
  assert.throws(() => getDatabaseUri({ NODE_ENV: 'test' }, { testUri: production }), /test harness/);
});

test('development entry forces development and startup never seeds or connects without dev configuration', async () => {
  const devProcess = { env: { NODE_ENV: 'production' } };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../dev.js'), 'utf8'), {
    process: devProcess,
    require: name => assert.equal(name, './index'),
  });
  assert.equal(devProcess.env.NODE_ENV, 'development');

  for (const configured of [false, true]) {
    let connections = 0;
    let listens = 0;
    const fakeProcess = { env: configured
      ? { DEV_MONGO_URI: testUri, JWT_SECRET: 'a-strong-development-secret-1234567890' }
      : {} };
    const dependencies = {
      './app': { createApp: () => ({ locals: {}, listen() { listens++; } }) },
      mongoose: { connect: async uri => { assert.equal(uri, testUri); connections++; } },
      dotenv: { config() {} },
      './config/database': { getDatabaseUri: () => getDatabaseUri(fakeProcess.env) },
      './config/runtime': require('../config/runtime'),
      './utils/generatedNodes': { generationIndexReady: async () => true },
      './services/accountLifecycle': { supportsTransactions: async () => true },
    };
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../index.js'), 'utf8'), {
      process: fakeProcess,
      console: { log() {}, error() {} },
      require: name => {
        assert.ok(Object.hasOwn(dependencies, name), `Unexpected startup dependency: ${name}`);
        return dependencies[name];
      },
    });
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(connections, configured ? 1 : 0);
    assert.equal(listens, configured ? 1 : 0);
    assert.equal(fakeProcess.exitCode, configured ? undefined : 1);
  }
});

test('production startup disables index auto-creation and warns when node generation is unavailable', async () => {
  let connectOptions;
  let producesWarning = false;
  const fakeProcess = { env: {
    NODE_ENV: 'production',
    MONGO_URI: 'mongodb://db.example.test/prod',
    JWT_SECRET: 'a-strong-production-secret-1234567890',
    CLIENT_URL: 'https://app.example.test',
  } };
  const dependencies = {
    './app': { createApp: () => ({ locals: {}, listen() {} }) },
    mongoose: { connect: async (uri, options) => { connectOptions = options; } },
    dotenv: { config() {} },
    './config/database': { getDatabaseUri: () => fakeProcess.env.MONGO_URI },
    './config/runtime': require('../config/runtime'),
    './utils/generatedNodes': { generationIndexReady: async production => { assert.equal(production, true); return false; } },
    './services/accountLifecycle': { supportsTransactions: async () => true },
  };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../index.js'), 'utf8'), {
    process: fakeProcess,
    console: { log() {}, error() {}, warn: message => { producesWarning = /disabled/.test(message); } },
    require: name => {
      assert.ok(Object.hasOwn(dependencies, name), `Unexpected startup dependency: ${name}`);
      return dependencies[name];
    },
  });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(connectOptions.serverSelectionTimeoutMS, 10000);
  assert.equal(connectOptions.autoIndex, false);
  assert.equal(connectOptions.autoCreate, false);
  assert.equal(producesWarning, true);
  assert.equal(fakeProcess.exitCode, undefined);
});

test('search parser validates types and bounds and treats special characters literally', () => {
  assert.equal(parseSearchQuery(undefined), '');
  assert.equal(parseSearchQuery('  C++  '), 'C++');
  for (const value of [null, {}, [], 123, 'a'.repeat(101)]) {
    assert.throws(() => parseSearchQuery(value), { status: 400 });
  }
  assert.equal(parseSearchQuery('a'.repeat(100)).length, 100);
  for (const query of ['C++', 'C#', '[Python]', '(', '\\', '.*']) {
    const regex = new RegExp(`^${escapeRegex(query)}$`, 'i');
    assert.equal(regex.test(query), true);
    assert.equal(regex.test('unrelated'), false);
  }
});

test('search HTTP endpoint handles special characters with an isolated database', async () => {
  for (const label of ['C++', 'C#', '[Python]']) {
    await Node.create({ label, category: 'skill' });
    const response = await fetch(`${base}/search?q=${encodeURIComponent(label)}`);
    assert.equal(response.status, 200);
    assert.ok((await response.json()).some(node => node.label === label));
  }
  for (const query of ['q=x&q=y', `q=${'a'.repeat(101)}`]) {
    const beforeCalls = aiCalls;
    const response = await fetch(`${base}/search?${query}`);
    assert.equal(response.status, 400);
    assert.equal(aiCalls, beforeCalls);
  }
  const blank = await fetch(`${base}/search?q=%20`);
  assert.deepEqual(await blank.json(), []);
});

test('AI failure contracts keep stored browsing available, sanitize node errors and fall back for summaries', async () => {
  const node = await Node.create({ label: 'Test career', category: 'job' });
  const stored = await fetch(`${base}/nodes/${node._id}`);
  assert.equal(stored.status, 200);
  assert.equal(stored.headers.get('x-can-generate'), 'true');
  assert.deepEqual(await stored.json(), []);
  const callsBefore = aiCalls;
  for (const timeout of [false, true]) {
    aiError = new AIRequestError(timeout);
    const response = await fetch(`${base}/nodes/${node._id}/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    });
    assert.equal(response.status, timeout ? 504 : 503);
    const body = await response.json();
    assert.equal(body.code, timeout ? 'AI_TIMEOUT' : 'AI_UNAVAILABLE');
    assert.equal(JSON.stringify(body).includes('private'), false);
    const summary = await fetch(`${base}/summary`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nodeIds: [String(node._id)] }),
    });
    assert.equal(summary.status, 200);
    const report = await summary.json();
    assert.ok(report.roadmap.length);
    assert.ok(report.careerSummary.overview.length);
    assert.equal(report.fallback, timeout ? 'AI_TIMEOUT' : 'AI_UNAVAILABLE');
  }
  assert.equal(aiCalls, callsBefore + 4);
  assert.equal(await Summary.countDocuments(), 2);
  assert.equal(await Node.countDocuments({ parentId: node._id }), 0);
});

test('AI requests retry transient errors, sanitize failures and abort on deadline', async () => {
  let attempts = 0;
  assert.equal(await requestAI(async () => {
    if (++attempts < 3) throw Object.assign(new Error('private provider details'), { status: 429 });
    return 'ok';
  }, { retryDelayMs: 1 }), 'ok');
  assert.equal(attempts, 3);
  attempts = 0;
  await assert.rejects(requestAI(async () => {
    attempts++;
    throw Object.assign(new Error('private provider details'), { status: 503 });
  }, { retryDelayMs: 1 }), { code: 'AI_UNAVAILABLE' });
  assert.equal(attempts, 3);
  await assert.rejects(requestAI(async () => { throw new Error('private provider details'); }),
    error => error.code === 'AI_UNAVAILABLE' && !error.message.includes('private'));
  await assert.rejects(requestAI(async () => {
    throw Object.assign(new Error('private timeout details'), { name: 'AbortError' });
  }), { code: 'AI_TIMEOUT' });
  let signal;
  await assert.rejects(requestAI(s => {
    signal = s;
    return new Promise(() => {});
  }, { timeoutMs: 20 }), { code: 'AI_TIMEOUT' });
  assert.equal(signal.aborted, true);
});

test('seed blocks production and existing connections; reruns preserve records and IDs', async () => {
  await assert.rejects(seed({ env: { NODE_ENV: 'production' } }), /disabled in production/);
  await assert.rejects(seed({ env: { NODE_ENV: 'test' }, testUri }), /disconnected/);
  const custom = await Node.create({ label: 'Custom career', category: 'job' });
  const expert = await Expert.create({ name: 'Custom mentor', field: 'Science', videoUrl: 'https://example.invalid/video' });
  await mongoose.disconnect();
  const options = { env: { NODE_ENV: 'test' }, testUri };
  await seed(options);
  const root = await Node.findOne({ label: '10th Class', parentId: null });
  root.description = 'Existing editorial content';
  await root.save();
  const counts = [await Node.countDocuments(), await Expert.countDocuments(), await Summary.countDocuments()];
  const fixture = await Expert.findOne({ name: 'Dr. Priya Sharma' });
  fixture.bio = 'Existing mentor content';
  await fixture.save();
  const originalNodes = await Node.find().sort({ _id: 1 }).lean();
  const originalExperts = await Expert.find().sort({ _id: 1 }).lean();
  await mongoose.disconnect();
  await seed(options);
  assert.deepEqual([await Node.countDocuments(), await Expert.countDocuments(), await Summary.countDocuments()], counts);
  assert.deepEqual(await Node.find().sort({ _id: 1 }).lean(), originalNodes);
  assert.deepEqual(await Expert.find().sort({ _id: 1 }).lean(), originalExperts);
  assert.equal((await Node.findById(root._id)).description, 'Existing editorial content');
  assert.equal((await Expert.findById(fixture._id)).bio, 'Existing mentor content');
  assert.ok(await Node.findById(custom._id));
  assert.ok(await Expert.findById(expert._id));
});
