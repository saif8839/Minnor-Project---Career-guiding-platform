// Non-destructive audit/quarantine/approval helper for AI-generated nodes.
// Default mode is read-only. Mutating actions require --confirm and only update
// additive moderation metadata. Never deletes records, never edits content, and
// never prints node text/PII.
const mongoose = require('mongoose');
const dotenv = require('dotenv');
dotenv.config();

const { getDatabaseUri } = require('../config/database');
const { auditGeneratedNodes, quarantineGeneratedNodes, approveGeneratedNodes } = require('../services/generatedNodeAudit');

const USAGE = `Usage:
  npm run audit-generated-nodes -- [--list]
  npm run audit-generated-nodes -- --quarantine <id>[,<id>...] [--confirm]
  npm run audit-generated-nodes -- --approve <id>[,<id>...] [--confirm]

Default: read-only audit summary (counts). --list adds per-node metadata
(IDs/flags only, never text or PII).
--quarantine/--approve without --confirm is a dry run. With --confirm they only
set moderation metadata on supplied generated-node IDs. No content is deleted
or edited.`;

async function main() {
  const args = process.argv.slice(2);
  const qIndex = args.indexOf('--quarantine');
  const aIndex = args.indexOf('--approve');
  const known = new Set(['--list', '--confirm', '--quarantine', '--approve']);
  const valueIndex = qIndex !== -1 ? qIndex + 1 : aIndex !== -1 ? aIndex + 1 : -1;
  if (args.some((arg, index) => {
    if (known.has(arg)) return false;
    return index !== valueIndex;
  }) || (qIndex !== -1 && aIndex !== -1) || ((qIndex !== -1 || aIndex !== -1) && args.includes('--list'))) {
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
    if (qIndex !== -1 || aIndex !== -1) {
      const index = qIndex !== -1 ? qIndex : aIndex;
      const raw = args[index + 1];
      if (!raw || raw.startsWith('--')) { console.error(USAGE); process.exitCode = 1; return; }
      const ids = raw.split(',').map(v => v.trim()).filter(Boolean);
      const fn = qIndex !== -1 ? quarantineGeneratedNodes : approveGeneratedNodes;
      const result = await fn(ids, { dryRun: !args.includes('--confirm') });
      console.log(JSON.stringify(result, null, 2));
      return;
    }
    const report = await auditGeneratedNodes();
    const { items, ...summary } = report;
    console.log(JSON.stringify(args.includes('--list') ? { ...summary, items } : summary, null, 2));
  } finally {
    await mongoose.disconnect();
  }
}

main().catch(() => {
  console.error('Generated-node audit failed. Check database configuration; credentials and node text are not logged.');
  process.exitCode = 1;
});
