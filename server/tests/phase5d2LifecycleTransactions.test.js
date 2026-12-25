const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const mongoose = require('mongoose');
const { MongoMemoryReplSet } = require('mongodb-memory-server');

const aiProvider = require('../utils/aiProvider');
let providerCalls = [];
let providerImpl = async () => { throw new Error('unconfigured provider call'); };
aiProvider.generateStructured = async (args) => { providerCalls.push(args); return providerImpl(args); };

const { createApp } = require('../app');
const Node = require('../models/Node');
const Summary = require('../models/Summary');
const User = require('../models/User');
const Session = require('../models/Session');
const Expert = require('../models/Expert');
const AiUsage = require('../models/AiUsage');
const AccountTombstone = require('../models/AccountTombstone');
const { getDatabaseUri } = require('../config/database');
const { accessTokenFor } = require('./helpers/auth');
const {
  ensureAccountActiveGuard,
  markAccountDeleted,
  reconcileDeletedAccount,
  reconcileOrphanedSummariesForDeletedAccounts,
  resetTransactionSupportCache,
  runInTransaction,
  supportsTransactions,
} = require('../services/accountLifecycle');

function reportFixture() {
  return {
    essentialSkills: { technicalSkills: ['React'], transferableSkills: ['Communication'], learningPriorities: ['Practice'] },
    roadmap: [{ title: 'Step One', stage: 'Education', milestones: ['Learn'], institutions: ['Public university'], entranceExams: [], eligibility: [], qualifications: [], verificationNotes: ['Verify with official sources.'] }],
    careerSummary: { overview: 'A safe report.', nextActions: ['Review'], alternativeDirections: ['Explore'] },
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

async function userFixture(email) { return User.create({ name: 'Tx User', email, password: 'Fixture123', role: 'student' }); }
async function node(label, category, parentId = null) { return Node.create({ label, category, description: `${label} description`, icon: 'X', tags: [label], parentId }); }

let mongo;
before(async () => {
  process.env.JWT_SECRET = 'isolated-phase-5d2-tx-secret';
  mongo = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: 'wiredTiger' } });
  const testUri = getDatabaseUri({ NODE_ENV: 'test' }, { testUri: mongo.getUri('phase5d2_tx_test') });
  await mongoose.connect(testUri);
  await Promise.all([Node.init(), Summary.init(), User.init(), Session.init(), Expert.init(), AiUsage.init(), AccountTombstone.init()]);
  resetTransactionSupportCache();
});
after(async () => { await mongoose.disconnect(); if (mongo) await mongo.stop(); });
beforeEach(async () => {
  await Promise.all([
    Node.deleteMany({}), Summary.deleteMany({}), User.deleteMany({}),
    Session.deleteMany({}), Expert.deleteMany({}), AiUsage.deleteMany({}),
    AccountTombstone.deleteMany({}),
  ]);
  providerCalls = [];
  providerImpl = async () => reportFixture();
  resetTransactionSupportCache();
});

test('transactions are supported on replica set and production mode does not silently fall back', async () => {
  assert.equal(await supportsTransactions(), true);
  // Even if a caller asks for fallback, production must not downgrade.
  resetTransactionSupportCache();
  const original = supportsTransactions;
  // Simulate unsupported transactions in production: should fail closed.
  const originalStartSession = mongoose.startSession;
  mongoose.startSession = async () => { throw new Error('no transactions'); };
  try {
    resetTransactionSupportCache();
    await assert.rejects(
      () => runInTransaction(async () => {}, { env: { NODE_ENV: 'production' }, allowFallback: true }),
      (error) => error.code === 'TRANSACTIONS_REQUIRED'
    );
  } finally {
    mongoose.startSession = originalStartSession;
    resetTransactionSupportCache();
  }
  const result = await runInTransaction(async () => 'ok', { env: { NODE_ENV: 'production' }, allowFallback: false });
  assert.equal(result, 'ok');
  void original;
});

test('account deletion transaction atomically removes personal records and blocks in-flight summary persistence', async (t) => {
  const call = await api(t);
  const user = await userFixture('tx-delete@example.test');
  const token = await accessTokenFor(user);
  const root = await node('Root', 'branch');
  const child = await node('Job', 'job', root._id);

  let releaseProvider;
  const providerReady = new Promise(resolve => { releaseProvider = resolve; });
  providerImpl = async () => { await providerReady; return reportFixture(); };

  const generation = call('/summary', { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: { nodeIds: [root._id, child._id] } });
  await new Promise(resolve => setTimeout(resolve, 100));

  const deleted = await call('/auth/account', { method: 'DELETE', headers: { Authorization: `Bearer ${token}` }, body: { password: 'Fixture123', confirm: 'DELETE' } });
  assert.equal(deleted.status, 204);
  assert.equal(await User.findById(user._id), null);
  assert.equal(await Session.countDocuments({ userId: user._id }), 0);
  assert.ok(await AccountTombstone.findById(user._id));

  releaseProvider();
  const response = await generation;
  assert.equal(response.status, 401);
  assert.equal(response.body.code, 'SESSION_REVOKED');
  assert.equal(Object.hasOwn(response.body, 'summaryId'), false);
  assert.equal(await Summary.countDocuments({ userId: user._id }), 0);
});

test('lifecycle guard contends on same document (creation guard held, deletion conflicts)', async () => {
  const user = await userFixture('tx-order@example.test');

  // Simulate report persistence transaction holding lifecycle guard.
  const createSession = await mongoose.startSession();
  createSession.startTransaction();
  const active = await ensureAccountActiveGuard(user._id, createSession);
  assert.equal(active, true);

  // Deletion attempts to write the same lifecycle doc in another transaction.
  const deleteSession = await mongoose.startSession();
  deleteSession.startTransaction();
  let deletionError;
  try {
    await markAccountDeleted(user._id, new Date(), deleteSession);
    await deleteSession.commitTransaction();
  } catch (error) {
    deletionError = error;
    try { if (deleteSession.inTransaction()) await deleteSession.abortTransaction(); } catch {}
  } finally {
    await deleteSession.endSession();
  }

  // One side must observe contention; creation side is still holding guard.
  // Abort creation to release lock, then confirm deletion can succeed.
  await createSession.abortTransaction();
  await createSession.endSession();

  if (deletionError) {
    // Expected write conflict: deletion lost the race.
    await runInTransaction(async (s) => {
      await markAccountDeleted(user._id, new Date(), s);
      await reconcileDeletedAccount(user._id, { session: s });
    }, { env: { NODE_ENV: 'production' }, allowFallback: false });
  } else {
    // Deletion won; creation must not commit an active report after deletion.
    // (guard was already acquired before delete committed in this manual case
    // would be impossible with real write conflict; treat as unexpected.)
    assert.fail('Expected write conflict when deletion wrote same lifecycle doc');
  }

  assert.ok(await AccountTombstone.findById(user._id));
  assert.equal(await User.findById(user._id), null);
});

test('deletion marker blocks guarded report persistence (opposite ordering)', async () => {
  const user = await userFixture('tx-order-2@example.test');
  await runInTransaction(async (session) => {
    await markAccountDeleted(user._id, new Date(), session);
  }, { env: { NODE_ENV: 'production' }, allowFallback: false });

  await assert.rejects(async () => {
    await runInTransaction(async (session) => {
      const active = await ensureAccountActiveGuard(user._id, session);
      if (!active) {
        const err = new Error('SESSION_REVOKED');
        err.code = 'SESSION_REVOKED';
        throw err;
      }
      await Summary.create([{ userId: user._id, nodePath: [], pathLabel: 'x', essentialSkills: { technicalSkills: [], transferableSkills: [], learningPriorities: [] }, roadmap: [{ title: 't', stage: 's', milestones: ['m'], institutions: ['i'], entranceExams: [], eligibility: [], qualifications: [], verificationNotes: ['v'] }], careerSummary: { overview: 'o', nextActions: ['a'], alternativeDirections: [] }, estimatedTimeline: '1 year' }], { session });
    }, { env: { NODE_ENV: 'production' }, allowFallback: false });
  }, (error) => error.code === 'SESSION_REVOKED');
  assert.equal(await Summary.countDocuments({ userId: user._id }), 0);
});

test('interrupted cleanup/orphaned summary is reconciled idempotently', async () => {
  const user = await userFixture('tx-reconcile@example.test');
  const root = await node('Root', 'branch');
  await markAccountDeleted(user._id);
  // Simulate crash window: summary exists but user/tombstone cleanup reconciliation was interrupted.
  await Summary.create({
    userId: user._id, nodePath: [root._id], pathLabel: 'orphan',
    ...reportFixture(),
  });
  assert.equal(await Summary.countDocuments({ userId: user._id }), 1);
  const first = await reconcileOrphanedSummariesForDeletedAccounts();
  assert.equal(first.deletedSummaries, 1);
  assert.equal(await Summary.countDocuments({ userId: user._id }), 0);
  const second = await reconcileOrphanedSummariesForDeletedAccounts();
  assert.equal(second.deletedSummaries, 0);
  assert.equal(await Summary.countDocuments({ userId: user._id }), 0);
});

test('production transaction-required mode fails closed when transactions are unavailable', async () => {
  resetTransactionSupportCache();
  const original = mongoose.startSession;
  mongoose.startSession = async () => { throw new Error('sessions unavailable'); };
  try {
    resetTransactionSupportCache();
    await assert.rejects(
      () => runInTransaction(async () => {}, { env: { NODE_ENV: 'production' }, allowFallback: false }),
      (error) => error.code === 'TRANSACTIONS_REQUIRED'
    );
  } finally {
    mongoose.startSession = original;
    resetTransactionSupportCache();
  }
});
