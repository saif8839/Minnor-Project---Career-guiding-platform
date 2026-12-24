// Explicit retention command for expired guest reports and embedded translations.
// Run from cron or a scheduler after reviewing the dry run. No destructive
// migration runs automatically at startup.
const mongoose = require('mongoose');
const dotenv = require('dotenv');
dotenv.config();

const { getDatabaseUri } = require('../config/database');
const { purgeExpiredGuestReports } = require('../services/retention');

const USAGE = `Usage:
  npm run purge-expired -- --dry-run
  npm run purge-expired

Deletes guest reports whose capability expired (or legacy guest reports older
than GUEST_REPORT_TTL_DAYS) and their embedded translations. Owned reports and
shared career nodes are never touched.`;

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
    const result = await purgeExpiredGuestReports({ dryRun });
    console.log(dryRun
      ? `Retention purge dry run: ${result.matched} expired guest report(s) would be deleted.`
      : `Retention purge: deleted ${result.deleted} expired guest report(s).`);
  } finally {
    await mongoose.disconnect();
  }
}

main().catch(() => {
  console.error('Retention purge failed. Check database configuration; credentials are not logged.');
  process.exitCode = 1;
});
