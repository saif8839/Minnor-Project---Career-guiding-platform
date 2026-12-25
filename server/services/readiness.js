const mongoose = require('mongoose');
const Node = require('../models/Node');
const Summary = require('../models/Summary');
const Session = require('../models/Session');
const User = require('../models/User');
const Expert = require('../models/Expert');
const AiUsage = require('../models/AiUsage');
const AccountTombstone = require('../models/AccountTombstone');
const { supportsTransactions } = require('./accountLifecycle');

const MODELS = [Node, Summary, Session, User, Expert, AiUsage, AccountTombstone];

function normalizeIndex(index) {
  const keys = index.key || {};
  const options = {};
  if (index.unique) options.unique = true;
  if (index.name) options.name = index.name;
  if (index.partialFilterExpression) options.partialFilterExpression = index.partialFilterExpression;
  if (index.expireAfterSeconds !== undefined) options.expireAfterSeconds = index.expireAfterSeconds;
  return { keys, options };
}

function sameKeys(a, b) {
  const ak = Object.keys(a);
  const bk = Object.keys(b);
  return ak.length === bk.length && ak.every((k, i) => k === bk[i] && a[k] === b[k]);
}

function sameValue(a, b) {
  return JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
}

function isTextIndexSpec(keys) {
  return keys && Object.values(keys).some(v => v === 'text');
}

function indexMatches(actual, expected) {
  // Text indexes are stored by MongoDB with internal _fts/_ftsx keys.
  if (isTextIndexSpec(expected.keys)) {
    return Boolean(actual.key && actual.key._fts === 'text');
  }
  if (!sameKeys(actual.key || {}, expected.keys)) return false;
  if (expected.options.unique && !actual.unique) return false;
  if (expected.options.expireAfterSeconds !== undefined &&
    actual.expireAfterSeconds !== expected.options.expireAfterSeconds) return false;
  if (expected.options.partialFilterExpression &&
    !sameValue(actual.partialFilterExpression, expected.options.partialFilterExpression)) return false;
  return true;
}

function declaredIndexes(model) {
  return model.schema.indexes().map(([keys, options = {}]) => ({
    keys,
    options: {
      ...options,
      name: options.name || model.schema.indexes().length ? options.name : undefined,
    },
  }));
}

async function requiredIndexStatus() {
  const missing = [];
  for (const model of MODELS) {
    let actual = [];
    try {
      actual = await model.collection.indexes();
    } catch (error) {
      // Missing collection means no indexes exist yet.
      if (error?.code !== 26) throw error;
      actual = [];
    }
    for (const expected of declaredIndexes(model)) {
      const found = actual.some(index => indexMatches(index, expected));
      if (!found) {
        missing.push({
          collection: model.collection.collectionName,
          keys: expected.keys,
          name: expected.options.name || null,
        });
      }
    }
  }
  return { ok: missing.length === 0, missing };
}

function withTimeout(promise, ms, label) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(label || 'timeout')), ms);
    timer.unref?.();
  });
  return Promise.race([promise.finally(() => clearTimeout(timer)), timeout]);
}

async function checkDatabaseConnection(timeoutMs = 2000) {
  if (mongoose.connection.readyState !== 1) return { ok: false, reason: 'not_connected' };
  await withTimeout(mongoose.connection.db.admin().ping(), timeoutMs, 'db_ping_timeout');
  return { ok: true };
}

async function checkReadiness({ production = false, timeoutMs = 3000 } = {}) {
  const db = await checkDatabaseConnection(Math.min(timeoutMs, 2000)).catch(() => ({ ok: false, reason: 'ping_failed' }));
  if (!db.ok) return { ok: false, checks: { database: db, transactions: { ok: false, skipped: true }, indexes: { ok: false, skipped: true } } };

  const transactionsRequired = production;
  let transactions = { ok: true, required: transactionsRequired };
  if (transactionsRequired) {
    const supported = await withTimeout(supportsTransactions(), timeoutMs, 'tx_check_timeout').catch(() => false);
    transactions = { ok: supported, required: true, supported };
  } else {
    transactions = { ok: true, required: false, skipped: true };
  }

  const indexes = await withTimeout(requiredIndexStatus(), timeoutMs, 'index_check_timeout').catch(() => ({ ok: false, missing: [] }));
  return {
    ok: db.ok && transactions.ok && indexes.ok,
    checks: { database: db, transactions, indexes },
  };
}

module.exports = {
  MODELS,
  declaredIndexes,
  requiredIndexStatus,
  checkDatabaseConnection,
  checkReadiness,
};
