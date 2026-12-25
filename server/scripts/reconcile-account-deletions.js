const mongoose = require('mongoose');
const dotenv = require('dotenv');
dotenv.config();

const { getDatabaseUri } = require('../config/database');
const { reconcileOrphanedSummariesForDeletedAccounts } = require('../services/accountLifecycle');

const USAGE = `Usage:
  npm run reconcile-account-deletions -- --dry-run
  npm run reconcile-account-deletions

Reconciles interrupted standalone account-deletion cleanup by removing owned
summaries whose account lifecycle is already marked deleted. Personal records
only; shared career nodes are never touched.`;

async function main() {
  const args = process.argv.slice(2);
  const dryRun = args.includes('--dry-run');
  if (args.some(arg => arg !== '--dry-run')) {
    console.error(USAGE);
    process.exitCode = 1;
    return;
  }
  await mongoose.connect(getDatabaseUri(process.env), {
    serverSelectionTimeoutMS: 10000,
    autoIndex: false,
    autoCreate: false,
  });
  try {
    if (dryRun) {
      const AccountTombstone = require('../models/AccountTombstone');
      const Summary = require('../models/Summary');
      const tombstones = await AccountTombstone.find({ status: 'deleted' }).select('_id').lean();
      const ids = tombstones.map(doc => doc._id);
      const matched = ids.length ? await Summary.countDocuments({ userId: { $in: ids } }) : 0;
      console.log(`Account-deletion reconciliation dry run: ${matched} orphaned owned report(s) would be deleted across ${ids.length} deleted account marker(s).`);
      return;
    }
    const result = await reconcileOrphanedSummariesForDeletedAccounts();
    console.log(`Account-deletion reconciliation: deleted ${result.deletedSummaries} orphaned owned report(s) across ${result.accounts} deleted account marker(s).`);
  } finally {
    await mongoose.disconnect();
  }
}

main().catch(() => {
  console.error('Account-deletion reconciliation failed. Check database configuration; credentials are not logged.');
  process.exitCode = 1;
});
