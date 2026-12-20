// Development-only expert approval tool.
// Production is refused deliberately: production changes require an explicit,
// separately reviewed migration (see README "Expert approval and migration").
const mongoose = require('mongoose');
const dotenv = require('dotenv');
dotenv.config();

const { getDatabaseUri } = require('../config/database');
const User = require('../models/User');
const { approveExpertUser, rejectExpertUser } = require('../services/expertAccess');
const { normalizeEmail } = require('../utils/validation');

const USAGE = `Usage:
  npm run approve-expert -- --audit
  npm run approve-expert -- <email>
  npm run approve-expert -- --reject <email>

Refuses to run when NODE_ENV=production.`;

async function audit() {
  const [pending, legacy, approved, rejected] = await Promise.all([
    User.find({ expertStatus: 'pending' }).select('name email').sort({ createdAt: 1 }),
    User.find({
      role: 'expert',
      $or: [{ expertStatus: 'none' }, { expertStatus: { $exists: false } }],
    }).select('name email').sort({ createdAt: 1 }),
    User.countDocuments({ role: 'expert', expertStatus: 'approved' }),
    User.countDocuments({ expertStatus: 'rejected' }),
  ]);
  console.log(`Approved experts: ${approved}`);
  console.log(`Rejected requests: ${rejected}`);
  console.log(`Pending requests: ${pending.length}`);
  for (const user of pending) console.log(`  pending: ${user.email}`);
  console.log(`Legacy experts without approval (uploads blocked until reviewed): ${legacy.length}`);
  for (const user of legacy) console.log(`  legacy: ${user.email}`);
}

async function main() {
  if (process.env.NODE_ENV === 'production') {
    console.error('Refused: expert approval is disabled in production.');
    process.exitCode = 1;
    return;
  }

  const args = process.argv.slice(2);
  if (args.includes('--audit')) {
    await mongoose.connect(getDatabaseUri(process.env), { serverSelectionTimeoutMS: 10000 });
    await audit();
    return;
  }

  const reject = args.includes('--reject');
  const email = normalizeEmail(args.find((arg) => !arg.startsWith('--')));
  if (!email) {
    console.error(USAGE);
    process.exitCode = 1;
    return;
  }

  await mongoose.connect(getDatabaseUri(process.env), { serverSelectionTimeoutMS: 10000 });
  const user = await User.findOne({ email });
  if (!user) {
    console.error(`No account found for ${email}.`);
    process.exitCode = 1;
    return;
  }

  if (reject) {
    await rejectExpertUser(user);
    console.log(`Rejected mentor access for ${user.email}.`);
  } else {
    await approveExpertUser(user);
    console.log(`Approved ${user.email} as a mentor.`);
  }
}

main()
  .catch(() => {
    console.error('Expert approval failed. Check development database configuration; credentials are not logged.');
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
