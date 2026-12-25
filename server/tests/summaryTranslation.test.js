const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { getDatabaseUri } = require('../config/database');
const { AIRequestError } = require('../utils/aiRequest');

// Never load .env or call a provider: replace AI functions before loading routes.
const ai = require('../utils/ai');
let summaryCalls = 0;
let translationCalls = 0;
let translationImpl;
ai.generateSearchNodes = async () => [];
ai.generateChildNodes = async () => [];
let summaryImpl = async () => englishReport();
ai.generatePathSummary = async () => { summaryCalls++; return summaryImpl(); };
ai.generateReportTranslation = async (report, language) => {
  translationCalls++;
  return translationImpl(report, language);
};

const { createApp } = require('../app');
const Node = require('../models/Node');
const Summary = require('../models/Summary');
const User = require('../models/User');
const { collectReportStrings } = require('../utils/reportTranslation');
const { hashToken } = require('../utils/session');
const { accessTokenFor } = require('./helpers/auth');

function englishReport() {
  return {
    essentialSkills: {
      technicalSkills: ['React', 'Testing'],
      transferableSkills: ['Communication'],
      learningPriorities: ['Build 2 projects'],
    },
    roadmap: [{
      title: 'B.Tech CSE', stage: 'Education', milestones: ['Complete 4 years'],
      institutions: ['Public university'], entranceExams: ['JEE'], eligibility: ['50% marks'],
      qualifications: ['B.Tech'], verificationNotes: ['Verify fees'],
    }],
    careerSummary: {
      overview: 'Study for 4 years.',
      nextActions: ['Build 2 projects'],
      alternativeDirections: ['Data Science'],
    },
    estimatedTimeline: '4 years',
  };
}

function hindiReport() {
  return {
    essentialSkills: {
      technicalSkills: ['React', 'परीक्षण'],
      transferableSkills: ['संवाद'],
      learningPriorities: ['2 प्रोजेक्ट बनाएँ'],
    },
    roadmap: [{
      title: 'B.Tech CSE', stage: 'शिक्षा', milestones: ['4 वर्ष पूरे करें'],
      institutions: ['सार्वजनिक विश्वविद्यालय'], entranceExams: ['JEE'], eligibility: ['50% अंक'],
      qualifications: ['B.Tech'], verificationNotes: ['शुल्क सत्यापित करें'],
    }],
    careerSummary: {
      overview: '4 वर्ष अध्ययन करें।',
      nextActions: ['2 प्रोजेक्ट बनाएँ'],
      alternativeDirections: ['डेटा साइंस'],
    },
    estimatedTimeline: '4 वर्ष',
  };
}

async function node(label, category, parentId = null) {
  return Node.create({
    label, category, description: `${label} description`, icon: '📌', tags: [label], parentId,
  });
}

function translationsFor(source = englishReport(), target = hindiReport()) {
  const sourceEntries = collectReportStrings(source);
  const targetEntries = collectReportStrings(target);
  assert.equal(sourceEntries.length, targetEntries.length);
  return { translations: targetEntries.map(entry => entry.value) };
}

function translationsWith(path, text) {
  const entries = collectReportStrings(englishReport());
  const translations = translationsFor().translations;
  const index = entries.findIndex(entry => entry.path.join('.') === path);
  assert.notEqual(index, -1);
  translations[index] = text;
  return { translations };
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

let mongo;
before(async () => {
  process.env.JWT_SECRET = 'isolated-translation-secret';
  mongo = await MongoMemoryServer.create({ instance: { ip: '127.0.0.1' } });
  const testUri = getDatabaseUri({ NODE_ENV: 'test' }, { testUri: mongo.getUri('translation_test') });
  await mongoose.connect(testUri);
  await Promise.all([Node.init(), Summary.init(), User.init()]);
});
after(async () => {
  await mongoose.disconnect();
  if (mongo) await mongo.stop();
});
beforeEach(async () => {
  await Promise.all([Node.deleteMany({}), Summary.deleteMany({}), User.deleteMany({})]);
  summaryCalls = 0;
  translationCalls = 0;
  translationImpl = async () => translationsFor();
});

async function path() {
  const root = await node('Translation Class', 'class');
  const child = await node('Translation Stream', 'stream', root._id);
  return [root, child];
}

test('one explicit request translates the whole report and caches by report, version and language', async (t) => {
  const call = await api(t);
  const [root, child] = await path();
  let response = await call('/summary', { body: { nodeIds: [root.id, child.id] } });
  assert.equal(response.status, 200);
  assert.equal(response.body.contentVersion, 1);
  const summaryId = response.body.summaryId;
  const guestToken = response.body.guestToken;

  response = await call(`/summary/${summaryId}/translate`, { body: { language: 'hi' }, headers: { 'X-Report-Token': guestToken } });
  assert.equal(response.status, 200);
  assert.equal(response.body.cached, false);
  assert.equal(response.body.language, 'hi');
  assert.equal(response.body.contentVersion, 1);
  assert.deepEqual(response.body.essentialSkills, hindiReport().essentialSkills);
  assert.deepEqual(response.body.roadmap, hindiReport().roadmap);
  assert.deepEqual(response.body.careerSummary, hindiReport().careerSummary);
  assert.equal(response.body.estimatedTimeline, '4 वर्ष');
  assert.equal(translationCalls, 1);
  const savedAfterTranslation = await Summary.findById(summaryId).lean();
  assert.deepEqual(savedAfterTranslation.essentialSkills, englishReport().essentialSkills);
  assert.deepEqual(savedAfterTranslation.roadmap, englishReport().roadmap);
  assert.deepEqual(savedAfterTranslation.careerSummary, englishReport().careerSummary);
  assert.equal(savedAfterTranslation.estimatedTimeline, englishReport().estimatedTimeline);

  response = await call(`/summary/${summaryId}/translate`, { body: { language: 'hi' }, headers: { 'X-Report-Token': guestToken } });
  assert.equal(response.status, 200);
  assert.equal(response.body.cached, true);
  assert.equal(translationCalls, 1);
  assert.equal((await Summary.findById(summaryId)).translations.length, 1);

  // A new content version invalidates the cached translation.
  await Summary.updateOne({ _id: summaryId }, { $set: { contentVersion: 2 } });
  response = await call(`/summary/${summaryId}/translate`, { body: { language: 'hi' }, headers: { 'X-Report-Token': guestToken } });
  assert.equal(response.status, 200);
  assert.equal(response.body.cached, false);
  assert.equal(response.body.contentVersion, 2);
  assert.equal(translationCalls, 2);
  assert.equal((await Summary.findById(summaryId)).translations.length, 2);

  // Unsupported language, malformed ID and a missing report never call AI.
  response = await call(`/summary/${summaryId}/translate`, { body: { language: 'en' } });
  assert.equal(response.status, 400);
  assert.equal(response.body.code, 'UNSUPPORTED_LANGUAGE');
  response = await call('/summary/not-an-id/translate', { body: { language: 'hi' } });
  assert.equal(response.status, 400);
  response = await call(`/summary/${new mongoose.Types.ObjectId()}/translate`, { body: { language: 'hi' } });
  assert.equal(response.status, 404);
  assert.equal(translationCalls, 2);
});

test('owned reports require their owner while guest reports remain accessible', async (t) => {
  const call = await api(t);
  const [root, child] = await path();
  const owner = await User.create({
    name: 'Translation Owner', email: 'translation@example.test', password: 'Fixture123', role: 'student',
  });
  const other = await User.create({
    name: 'Other User', email: 'other@example.test', password: 'Fixture123', role: 'student',
  });
  const ownerToken = await accessTokenFor(owner);
  const otherToken = await accessTokenFor(other);
  let response = await call('/summary', {
    body: { nodeIds: [root.id, child.id] },
    headers: { Authorization: `Bearer ${ownerToken}` },
  });
  assert.equal(response.status, 200);
  const ownedId = response.body.summaryId;

  response = await call(`/summary/${ownedId}/translate`, { body: { language: 'hi' } });
  assert.equal(response.status, 404);
  response = await call(`/summary/${ownedId}/translate`, {
    body: { language: 'hi' }, headers: { Authorization: `Bearer ${otherToken}` },
  });
  assert.equal(response.status, 404);
  response = await call(`/summary/${ownedId}/translate`, {
    body: { language: 'hi' }, headers: { Authorization: 'Bearer invalid' },
  });
  assert.equal(response.status, 401);
  assert.equal(translationCalls, 0);
  response = await call(`/summary/${ownedId}/translate`, {
    body: { language: 'hi' }, headers: { Authorization: `Bearer ${ownerToken}` },
  });
  assert.equal(response.status, 200);
  assert.equal(translationCalls, 1);

  // Even with a cached Hindi translation, another user cannot read it.
  response = await call(`/summary/${ownedId}/translate`, { body: { language: 'hi' } });
  assert.equal(response.status, 404);
  response = await call(`/summary/${ownedId}/translate`, {
    body: { language: 'hi' }, headers: { Authorization: `Bearer ${otherToken}` },
  });
  assert.equal(response.status, 404);
  assert.equal(translationCalls, 1);

  // A guest report is a capability URL and needs no account.
  response = await call('/summary', { body: { nodeIds: [root.id, child.id] } });
  const guestId = response.body.summaryId;
  const guestToken = response.body.guestToken;
  response = await call(`/summary/${guestId}/translate`, { body: { language: 'hi' }, headers: { 'X-Report-Token': guestToken } });
  assert.equal(response.status, 200);
  assert.equal(translationCalls, 2);
});

test('invalid or failed translations are never persisted and can be retried', async (t) => {
  const call = await api(t);
  const [root, child] = await path();
  let response = await call('/summary', { body: { nodeIds: [root.id, child.id] } });
  const summaryId = response.body.summaryId;
  const guestToken = response.body.guestToken;

  translationImpl = async () => { throw new AIRequestError('AI_RATE_LIMITED'); };
  response = await call(`/summary/${summaryId}/translate`, { body: { language: 'hi' }, headers: { 'X-Report-Token': guestToken } });
  assert.equal(response.status, 503);
  assert.equal(response.body.code, 'AI_RATE_LIMITED');
  assert.equal((await Summary.findById(summaryId)).translations.length, 0);

  translationImpl = async () => translationsWith('estimatedTimeline', '5 वर्ष');
  response = await call(`/summary/${summaryId}/translate`, { body: { language: 'hi' }, headers: { 'X-Report-Token': guestToken } });
  assert.equal(response.status, 502);
  assert.equal(response.body.code, 'AI_INVALID_RESPONSE');
  assert.equal((await Summary.findById(summaryId)).translations.length, 0);

  translationImpl = async () => translationsWith('roadmap.0.entranceExams.0', 'इंजीनियरिंग प्रवेश परीक्षा');
  response = await call(`/summary/${summaryId}/translate`, { body: { language: 'hi' }, headers: { 'X-Report-Token': guestToken } });
  assert.equal(response.status, 502);
  assert.equal((await Summary.findById(summaryId)).translations.length, 0);

  translationImpl = async () => ({ translations: translationsFor().translations.slice(0, -1) });
  response = await call(`/summary/${summaryId}/translate`, { body: { language: 'hi' }, headers: { 'X-Report-Token': guestToken } });
  assert.equal(response.status, 502);
  assert.equal((await Summary.findById(summaryId)).translations.length, 0);

  translationImpl = async () => translationsFor();
  response = await call(`/summary/${summaryId}/translate`, { body: { language: 'hi' }, headers: { 'X-Report-Token': guestToken } });
  assert.equal(response.status, 200);
  assert.equal(response.body.cached, false);
  assert.equal(translationCalls, 5);
  assert.equal((await Summary.findById(summaryId)).translations.length, 1);
});

test('changing stored report content bumps the version and clears translations', async () => {
  const [root, child] = await path();
  const doc = await Summary.create({
    nodePath: [root._id, child._id],
    pathLabel: 'Versioned report',
    ...englishReport(),
    translations: [{
      language: 'hi', contentVersion: 1, ...hindiReport(), translatedAt: new Date(),
    }],
  });
  await Summary.updateOne({ _id: doc._id }, { $set: { estimatedTimeline: '5 years' } });
  let saved = await Summary.findById(doc._id).lean();
  assert.equal(saved.contentVersion, 2);
  assert.equal(saved.translations.length, 0);
  assert.equal(saved.estimatedTimeline, '5 years');

  // Adding a translation is not a report change and must not invalidate itself.
  await Summary.updateOne({ _id: doc._id }, {
    $push: {
      translations: {
        language: 'hi', contentVersion: 2, ...hindiReport(), translatedAt: new Date(),
      },
    },
  });
  saved = await Summary.findById(doc._id).lean();
  assert.equal(saved.contentVersion, 2);
  assert.equal(saved.translations.length, 1);
});

test('stored reports are retrievable by ID with owner and guest rules', async (t) => {
  const call = await api(t);
  const [root, child] = await path();
  const owner = await User.create({
    name: 'Report Owner', email: 'report-owner@example.test', password: 'Fixture123', role: 'student',
  });
  const other = await User.create({
    name: 'Other Reader', email: 'other-reader@example.test', password: 'Fixture123', role: 'student',
  });
  const ownerToken = await accessTokenFor(owner);
  const otherToken = await accessTokenFor(other);
  const expiredToken = await accessTokenFor(owner, { expiresIn: '-1s' });

  let response = await call('/summary', {
    body: { nodeIds: [root.id, child.id] },
    headers: { Authorization: `Bearer ${ownerToken}` },
  });
  const summaryId = response.body.summaryId;
  await call(`/summary/${summaryId}/translate`, {
    body: { language: 'hi' }, headers: { Authorization: `Bearer ${ownerToken}` },
  });
  const summaryCallsAfter = summaryCalls;
  const translationCallsAfter = translationCalls;

  response = await call(`/summary/${summaryId}`, { headers: { Authorization: `Bearer ${ownerToken}` } });
  assert.equal(response.status, 200);
  assert.equal(response.body.summaryId, summaryId);
  assert.deepEqual(response.body.path.map(node => node.label), ['Translation Class', 'Translation Stream']);
  assert.equal(response.body.fallback, null);
  assert.equal(response.body.legacyFormat, false);
  assert.equal(response.body.translations.length, 1);
  assert.equal(response.body.translations[0].language, 'hi');
  assert.equal(response.body.translations[0].contentVersion, 1);
  assert.equal(response.body.estimatedTimeline, englishReport().estimatedTimeline);
  assert.equal(response.body.translations[0].estimatedTimeline, hindiReport().estimatedTimeline);

  response = await call(`/summary/${summaryId}`);
  assert.equal(response.status, 404);
  response = await call(`/summary/${summaryId}`, { headers: { Authorization: `Bearer ${otherToken}` } });
  assert.equal(response.status, 404);
  response = await call(`/summary/${summaryId}`, { headers: { Authorization: `Bearer ${expiredToken}` } });
  assert.equal(response.status, 401);
  response = await call('/summary/not-an-id');
  assert.equal(response.status, 400);
  response = await call(`/summary/${new mongoose.Types.ObjectId()}`);
  assert.equal(response.status, 404);
  assert.equal(summaryCalls, summaryCallsAfter);
  assert.equal(translationCalls, translationCallsAfter);

  // Guest reports keep capability access without an account.
  response = await call('/summary', { body: { nodeIds: [root.id, child.id] } });
  const guestId = response.body.summaryId;
  const guestToken = response.body.guestToken;
  response = await call(`/summary/${guestId}`, { headers: { 'X-Report-Token': guestToken } });
  assert.equal(response.status, 200);
  assert.equal(response.body.summaryId, guestId);
  response = await call(`/summary/${guestId}`);
  assert.equal(response.status, 404, 'ObjectId alone is not a guest capability');
  response = await call(`/summary/${guestId}`, { headers: { 'X-Report-Token': 'wrong-token' } });
  assert.equal(response.status, 404);
  await Summary.updateOne({ _id: guestId }, { $set: { guestTokenExpiresAt: new Date(Date.now() - 1000) } });
  response = await call(`/summary/${guestId}`, { headers: { 'X-Report-Token': guestToken } });
  assert.equal(response.status, 404, 'expired guest capability');
  const callsBeforeExpiredTranslation = translationCalls;
  response = await call(`/summary/${guestId}/translate`, {
    body: { language: 'hi' }, headers: { 'X-Report-Token': guestToken },
  });
  assert.equal(response.status, 404, 'expired guest capability cannot translate');
  assert.equal(translationCalls, callsBeforeExpiredTranslation);

  // Legacy guest reports without a stored token hash are not made public again.
  const legacyGuest = await Summary.create({
    userId: null, nodePath: [root._id], pathLabel: 'Legacy Guest', ...englishReport(),
  });
  response = await call(`/summary/${legacyGuest._id}`);
  assert.equal(response.status, 404);

  // Fallback status is stored and returned by direct access.
  summaryImpl = async () => { throw new AIRequestError('AI_UNAVAILABLE'); };
  response = await call('/summary', { body: { nodeIds: [root.id] } });
  summaryImpl = async () => englishReport();
  assert.equal(response.body.fallback, 'AI_UNAVAILABLE');
  response = await call(`/summary/${response.body.summaryId}`, {
    headers: { 'X-Report-Token': response.body.guestToken },
  });
  assert.equal(response.status, 200);
  assert.equal(response.body.fallback, 'AI_UNAVAILABLE');
});

test('guest capability tokens are hashed at rest and never appear in logs or echoed responses', async (t) => {
  const call = await api(t);
  const [root, child] = await path();
  const warnings = [];
  const originalWarn = console.warn;
  console.warn = (...args) => warnings.push(args.map(String).join(' '));
  try {
    summaryImpl = async () => { throw new AIRequestError('AI_UNAVAILABLE'); };
    let response = await call('/summary', { body: { nodeIds: [root.id, child.id] } });
    assert.equal(response.status, 200);
    const guestToken = response.body.guestToken;
    const summaryId = response.body.summaryId;
    assert.equal(typeof guestToken, 'string');
    assert.ok(guestToken.length >= 32);

    const saved = await Summary.findById(summaryId).select('+guestTokenHash');
    assert.notEqual(saved.guestTokenHash, guestToken);
    assert.equal(saved.guestTokenHash, hashToken(guestToken));
    assert.ok(saved.guestTokenExpiresAt instanceof Date && saved.guestTokenExpiresAt > new Date());

    response = await call(`/summary/${summaryId}`, { headers: { 'X-Report-Token': guestToken } });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
    assert.equal(JSON.stringify(response.body).includes(guestToken), false);
    assert.equal(JSON.stringify(response.body).includes(saved.guestTokenHash), false);

    const denied = await call(`/summary/${summaryId}`, { headers: { 'X-Report-Token': 'wrong-token' } });
    assert.equal(denied.status, 404);
    for (const line of warnings) {
      assert.equal(line.includes(guestToken), false);
      assert.equal(line.includes(saved.guestTokenHash), false);
    }
  } finally {
    console.warn = originalWarn;
    summaryImpl = async () => englishReport();
  }
});

test('translation requests share the existing AI quota and cache hits do not consume it', async (t) => {
  const setup = await api(t);
  const call = await api(t, { AI_RATE_LIMIT: '1' });
  const [root, child] = await path();
  const first = await setup('/summary', { body: { nodeIds: [root.id, child.id] } });
  const second = await setup('/summary', { body: { nodeIds: [root.id, child.id] } });
  let response = await call(`/summary/${first.body.summaryId}/translate`, { body: { language: 'hi' }, headers: { 'X-Report-Token': first.body.guestToken } });
  assert.equal(response.status, 200);
  response = await call(`/summary/${first.body.summaryId}/translate`, { body: { language: 'hi' }, headers: { 'X-Report-Token': first.body.guestToken } });
  assert.equal(response.status, 200);
  assert.equal(response.body.cached, true);
  response = await call(`/summary/${second.body.summaryId}/translate`, { body: { language: 'hi' }, headers: { 'X-Report-Token': second.body.guestToken } });
  assert.equal(response.status, 429);
  assert.equal(response.body.code, 'RATE_LIMITED');
});

function deferredTranslation() {
  let release;
  let enteredResolve;
  const entered = new Promise(resolve => { enteredResolve = resolve; });
  const gate = new Promise(resolve => { release = resolve; });
  return {
    entered,
    release,
    install(impl = async () => translationsFor()) {
      translationImpl = async (...args) => {
        enteredResolve();
        await gate;
        return impl(...args);
      };
    },
  };
}

test('deleting a report during an in-flight translation returns no stale content and never resurrects it', async (t) => {
  const call = await api(t);
  const [root, child] = await path();
  let response = await call('/summary', { body: { nodeIds: [root.id, child.id] } });
  const summaryId = response.body.summaryId;
  const guestToken = response.body.guestToken;

  const paused = deferredTranslation();
  paused.install();
  const pending = call(`/summary/${summaryId}/translate`, {
    body: { language: 'hi' }, headers: { 'X-Report-Token': guestToken },
  });
  await paused.entered;
  assert.equal(translationCalls, 1);

  const deleted = await call(`/summary/${summaryId}`, {
    method: 'DELETE', headers: { 'X-Report-Token': guestToken },
  });
  assert.equal(deleted.status, 204);
  assert.equal(await Summary.countDocuments({ _id: summaryId }), 0);

  paused.release();
  response = await pending;
  assert.equal(response.status, 404, 'translation of a deleted report must not report success');
  assert.deepEqual(response.body, { error: 'Summary not found.', code: 'SUMMARY_NOT_FOUND' });
  assert.equal(JSON.stringify(response.body).includes(hindiReport().estimatedTimeline), false);
  assert.equal(await Summary.countDocuments({ _id: summaryId }), 0, 'deleted report is not recreated');
  assert.equal(translationCalls, 1);
});

test('a content-version change during translation persists nothing and returns a sanitized error', async (t) => {
  const call = await api(t);
  const [root, child] = await path();
  let response = await call('/summary', { body: { nodeIds: [root.id, child.id] } });
  const summaryId = response.body.summaryId;
  const guestToken = response.body.guestToken;

  const paused = deferredTranslation();
  paused.install();
  const pending = call(`/summary/${summaryId}/translate`, {
    body: { language: 'hi' }, headers: { 'X-Report-Token': guestToken },
  });
  await paused.entered;

  // Changing stored report content bumps contentVersion to 2 and clears
  // embedded translations while the version-1 translation is still running.
  await Summary.updateOne({ _id: summaryId }, { $set: { estimatedTimeline: '5 years' } });
  const changed = await Summary.findById(summaryId).lean();
  assert.equal(changed.contentVersion, 2);
  assert.equal(changed.translations.length, 0);

  paused.release();
  response = await pending;
  assert.equal(response.status, 404);
  assert.deepEqual(response.body, { error: 'Summary not found.', code: 'SUMMARY_NOT_FOUND' });
  const saved = await Summary.findById(summaryId).lean();
  assert.equal(saved.contentVersion, 2);
  assert.equal(saved.estimatedTimeline, '5 years');
  assert.equal(saved.translations.length, 0, 'stale translation for version 1 is never persisted');
});

test('guest capability expiry during translation never persists or leaks the translation', async (t) => {
  const call = await api(t);
  const [root, child] = await path();
  let response = await call('/summary', { body: { nodeIds: [root.id, child.id] } });
  const summaryId = response.body.summaryId;
  const guestToken = response.body.guestToken;

  const paused = deferredTranslation();
  paused.install();
  const pending = call(`/summary/${summaryId}/translate`, {
    body: { language: 'hi' }, headers: { 'X-Report-Token': guestToken },
  });
  await paused.entered;

  await Summary.updateOne({ _id: summaryId }, { $set: { guestTokenExpiresAt: new Date(Date.now() - 1000) } });
  paused.release();
  response = await pending;
  assert.equal(response.status, 404);
  assert.deepEqual(response.body, { error: 'Summary not found.', code: 'SUMMARY_NOT_FOUND' });
  assert.equal(JSON.stringify(response.body).includes(hindiReport().estimatedTimeline), false);
  const saved = await Summary.findById(summaryId).lean();
  assert.equal(saved.translations.length, 0, 'unauthorized translation is not persisted');
});

test('concurrent translation requests store one translation and reuse the shared cached result', async (t) => {
  const call = await api(t);
  const [root, child] = await path();
  let response = await call('/summary', { body: { nodeIds: [root.id, child.id] } });
  const summaryId = response.body.summaryId;
  const guestToken = response.body.guestToken;

  const paused = deferredTranslation();
  paused.install();
  const first = call(`/summary/${summaryId}/translate`, {
    body: { language: 'hi' }, headers: { 'X-Report-Token': guestToken },
  });
  const second = call(`/summary/${summaryId}/translate`, {
    body: { language: 'hi' }, headers: { 'X-Report-Token': guestToken },
  });
  await paused.entered;
  // Give the second request time to join the shared in-flight generation.
  await new Promise(resolve => setTimeout(resolve, 30));
  assert.equal(translationCalls, 1, 'concurrent identical translations share one provider call');
  paused.release();
  const responses = await Promise.all([first, second]);
  assert.deepEqual(responses.map(item => item.status), [200, 200]);
  assert.deepEqual(responses.map(item => item.body.cached).sort(), [false, true]);
  for (const item of responses) {
    assert.deepEqual(item.body.essentialSkills, hindiReport().essentialSkills);
    assert.equal(item.body.contentVersion, 1);
    assert.equal(item.body.language, 'hi');
  }
  const saved = await Summary.findById(summaryId).lean();
  assert.equal(saved.translations.length, 1, 'the translation is cached exactly once');
  assert.equal(saved.translations[0].contentVersion, 1);
  assert.equal(translationCalls, 1);
});
