// Explicit, idempotent database initialization/verification.
// Creates missing required indexes and verifies transaction readiness.
// Never drops collections or indexes. Never modifies existing records.
const mongoose = require('mongoose');
const dotenv = require('dotenv');
dotenv.config();

const { getDatabaseUri } = require('../config/database');
const { validateRuntimeConfig, ConfigurationError } = require('../config/runtime');
const { supportsTransactions } = require('../services/accountLifecycle');
const { MODELS, declaredIndexes, requiredIndexStatus } = require('../services/readiness');

const USAGE = `Usage:
  npm run db:init -- --dry-run
  npm run db:init -- --apply

Verifies MongoDB connectivity, transaction capability, and required indexes.
--dry-run reports missing indexes and transaction readiness only.
--apply creates missing indexes after duplicate checks (never drops data/indexes).`;

function hasFlag(args, name) {
  return args.includes(name);
}

async function findDuplicates(collection, keys) {
  const fields = Object.keys(keys);
  const groupId = Object.fromEntries(fields.map(field => [field.replace(/\./g, '_'), `$${field}`]));
  const pipeline = [
    { $group: { _id: groupId, count: { $sum: 1 }, ids: { $push: '$_id' } } },
    { $match: { count: { $gt: 1 } } },
    { $limit: 5 },
  ];
  return collection.aggregate(pipeline).toArray();
}

async function ensureIndexes({ apply }) {
  const result = { applied: apply, created: [], existing: [], missing: [], duplicateConflicts: [] };
  for (const model of MODELS) {
    let actual = [];
    try {
      actual = await model.collection.indexes();
    } catch (error) {
      if (error?.code !== 26) throw error;
      actual = [];
    }
    for (const [keys, options = {}] of model.schema.indexes()) {
      const expected = { keys, options };
      const found = actual.some(index => {
        const isText = Object.values(keys).some(v => v === 'text');
        if (isText) return Boolean(index.key && index.key._fts === 'text');
        const sameKeys = JSON.stringify(index.key) === JSON.stringify(keys);
        if (!sameKeys) return false;
        if (options.unique && !index.unique) return false;
        if (options.expireAfterSeconds !== undefined && index.expireAfterSeconds !== options.expireAfterSeconds) return false;
        if (options.partialFilterExpression && JSON.stringify(index.partialFilterExpression ?? null) !== JSON.stringify(options.partialFilterExpression)) return false;
        return true;
      });
      const meta = { collection: model.collection.collectionName, keys, name: options.name || null, unique: Boolean(options.unique) };
      if (found) {
        result.existing.push(meta);
        continue;
      }
      result.missing.push(meta);
      if (!apply) continue;
      if (options.unique) {
        // Ensure collection exists for duplicate check; no-op if it exists.
        const exists = actual.length > 0 || (await model.db.db.listCollections({ name: model.collection.collectionName }).toArray()).length > 0;
        if (exists) {
          const duplicates = await findDuplicates(model.collection, keys);
          if (duplicates.length > 0) {
            result.duplicateConflicts.push({ ...meta, duplicateGroups: duplicates.length });
            continue;
          }
        }
      }
      await model.collection.createIndex(keys, options);
      result.created.push(meta);
    }
  }
  return result;
}

async function main() {
  const args = process.argv.slice(2);
  const apply = hasFlag(args, '--apply');
  const dryRun = hasFlag(args, '--dry-run');
  const known = new Set(['--apply', '--dry-run']);
  if (args.some(arg => !known.has(arg)) || (apply && dryRun) || (!apply && !dryRun)) {
    console.error(USAGE);
    process.exitCode = 1;
    return;
  }
  const production = process.env.NODE_ENV === 'production';
  validateRuntimeConfig(process.env);
  await mongoose.connect(getDatabaseUri(process.env), {
    serverSelectionTimeoutMS: 10000,
    autoIndex: false,
    autoCreate: false,
  });
  try {
    const txSupported = await supportsTransactions();
    if (production && !txSupported) {
      throw new ConfigurationError('MongoDB transactions are required in production but are not supported by this deployment.');
    }
    const indexResult = await ensureIndexes({ apply });
    const status = await requiredIndexStatus();
    const ok = status.ok && (!production || txSupported) && indexResult.duplicateConflicts.length === 0;
    const report = {
      ok,
      mode: apply ? 'apply' : 'dry-run',
      nodeEnv: process.env.NODE_ENV || 'development',
      transactions: { supported: txSupported, requiredInProduction: true },
      indexes: {
        existing: indexResult.existing.length,
        missing: indexResult.missing,
        created: indexResult.created,
        duplicateConflicts: indexResult.duplicateConflicts,
        verifiedReady: status.ok,
      },
    };
    console.log(JSON.stringify(report, null, 2));
    if (!ok) process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

main().catch((err) => {
  if (err instanceof ConfigurationError) {
    console.error(`Database initialization failed: ${err.message}`);
  } else {
    console.error('Database initialization failed. Check database configuration; credentials and data are not logged.');
  }
  process.exitCode = 1;
});
