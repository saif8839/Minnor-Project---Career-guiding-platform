const Summary = require('../models/Summary');
const { DAY_MS, guestDays } = require('../utils/session');

// Guest reports expire logically at `guestTokenExpiresAt` (default 30 days).
// Legacy guest reports created before expiry timestamps existed are eligible
// after the configured guest retention period based on `createdAt`.
// Owned reports are retained until the owner deletes them or their account.
function guestPurgeFilter(now = new Date()) {
  const legacyCutoff = new Date(now.getTime() - guestDays() * DAY_MS);
  return {
    userId: null,
    $or: [
      { guestTokenExpiresAt: { $ne: null, $lte: now } },
      { guestTokenExpiresAt: null, createdAt: { $lte: legacyCutoff } },
    ],
  };
}

/**
 * Physically delete expired guest reports. Translations are embedded in the
 * summary document, so they are removed in the same delete operation.
 * This is an explicit operator/scheduler action; no automatic migration runs it.
 */
async function purgeExpiredGuestReports({ now = new Date(), dryRun = false } = {}) {
  const filter = guestPurgeFilter(now);
  if (dryRun) {
    const matched = await Summary.countDocuments(filter);
    return { matched, deleted: 0, dryRun: true };
  }
  const result = await Summary.deleteMany(filter);
  const deleted = result.deletedCount ?? 0;
  return { matched: deleted, deleted, dryRun: false };
}

module.exports = { guestPurgeFilter, purgeExpiredGuestReports };
