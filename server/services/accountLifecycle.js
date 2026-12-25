const mongoose = require('mongoose');
const User = require('../models/User');
const AccountTombstone = require('../models/AccountTombstone');
const Summary = require('../models/Summary');
const Session = require('../models/Session');
const Expert = require('../models/Expert');
const AiUsage = require('../models/AiUsage');

let transactionSupport;

function transactionsRequired(env = process.env) {
  return env.NODE_ENV === 'production';
}

async function supportsTransactions() {
  if (transactionSupport !== undefined) return transactionSupport;
  let session;
  try {
    session = await mongoose.startSession();
    session.startTransaction();
    // Read command is transaction-safe; ping is not supported inside tx.
    await mongoose.connection.db.collection('__lifecycle_tx_probe__').findOne({}, { session });
    await session.abortTransaction();
    transactionSupport = true;
  } catch {
    try { if (session?.inTransaction()) await session.abortTransaction(); } catch {}
    transactionSupport = false;
  } finally {
    try { await session?.endSession(); } catch {}
  }
  return transactionSupport;
}

function resetTransactionSupportCache() {
  transactionSupport = undefined;
}

async function runInTransaction(work, { env = process.env, allowFallback = !transactionsRequired(env) } = {}) {
  const production = transactionsRequired(env);
  const supported = await supportsTransactions();
  if (!supported) {
    if (production || !allowFallback) {
      const error = new Error('MongoDB transactions are required for account lifecycle safety in production.');
      error.code = 'TRANSACTIONS_REQUIRED';
      throw error;
    }
    return work(null);
  }
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await work(session);
    });
    return result;
  } finally {
    await session.endSession();
  }
}

// Guarded lifecycle write: touches the same lifecycle document used by deletion.
// In a transaction this creates a write/write contention with deletion.
async function ensureAccountActiveGuard(userId, session = null) {
  const query = AccountTombstone.findOneAndUpdate(
    { _id: userId },
    { $setOnInsert: { status: 'active', deletedAt: null } },
    { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true, session }
  );
  const doc = await query;
  if (doc?.status === 'deleted') return false;
  if (doc) return true;
  // Fallback read when upsert+returnDocument behaves unexpectedly.
  const existing = await AccountTombstone.findById(userId).session(session);
  return !existing || existing.status !== 'deleted';
}

async function markAccountDeleted(userId, now = new Date(), session = null) {
  await AccountTombstone.findOneAndUpdate(
    { _id: userId },
    { $set: { status: 'deleted', deletedAt: now } },
    { upsert: true, session, setDefaultsOnInsert: true }
  );
}

async function isAccountActive(userId, session = null) {
  const userQuery = User.exists({ _id: userId });
  const tombQuery = AccountTombstone.findById(userId).select('status');
  if (session) { userQuery.session(session); tombQuery.session(session); }
  const [user, tombstone] = await Promise.all([userQuery, tombQuery]);
  return Boolean(user) && !(tombstone && tombstone.status === 'deleted');
}

async function isAccountDeleted(userId, session = null) {
  const q = AccountTombstone.findById(userId).select('status');
  if (session) q.session(session);
  const tombstone = await q;
  return Boolean(tombstone && tombstone.status === 'deleted');
}

// Idempotent reconciliation for standalone/interrupted-cleanup fallback.
// Removes owned personal records for accounts already marked deleted.
async function reconcileDeletedAccount(userId, { session = null } = {}) {
  const filter = { userId };
  const opts = session ? { session } : {};
  await Summary.deleteMany(filter, opts);
  await Session.deleteMany(filter, opts);
  await Expert.deleteMany(filter, opts);
  await AiUsage.deleteMany({ _id: { $regex: `:user:${userId}$` } }, opts);
  await User.deleteOne({ _id: userId }, opts);
}

async function reconcileOrphanedSummariesForDeletedAccounts() {
  const tombstones = await AccountTombstone.find({ status: 'deleted' }).select('_id').lean();
  const ids = tombstones.map(doc => doc._id);
  if (ids.length === 0) return { deletedSummaries: 0, accounts: 0 };
  const result = await Summary.deleteMany({ userId: { $in: ids } });
  return { deletedSummaries: result.deletedCount ?? 0, accounts: ids.length };
}

module.exports = {
  ensureAccountActiveGuard,
  markAccountDeleted,
  isAccountActive,
  isAccountDeleted,
  reconcileDeletedAccount,
  reconcileOrphanedSummariesForDeletedAccounts,
  supportsTransactions,
  resetTransactionSupportCache,
  runInTransaction,
  transactionsRequired,
};
