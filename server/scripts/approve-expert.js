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

Refuses to run when NODE_ENV=production or ENABLE_MENTORSHIP is not true.`;

async function audit() {
  const [pending, legacy, approved, rejected] = await Promise.all([
    User.countDocuments({ expertStatus: 'pending' }),
    User.countDocuments({
      role: 'expert',
      $or: [{ expertStatus: 'none' }, { expertStatus: { $exists: false } }],
    }),
    User.countDocuments({ role: 'expert', expertStatus: 'approved' }),
    User.countDocuments({ expertStatus: 'rejected' }),
  ]);
  console.log(`Approved experts: ${approved}`);
  console.log(`Rejected requests: ${rejected}`);
  console.log(`Pending requests: ${pending}`);
  console.log(`Legacy experts without approval (uploads blocked until reviewed): ${legacy}`);
}

async function main() {
  if (process.env.NODE_ENV === 'production') {
    console.error('Refused: expert approval is disabled in production.');
    process.exitCode = 1;
    return;
  }
  if (process.env.ENABLE_MENTORSHIP !== 'true') {
    console.error('Refused: mentorship is disabled (set ENABLE_MENTORSHIP=true to enable).');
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
    console.error('No matching account found.');
    process.exitCode = 1;
    return;
  }

  if (reject) {
    await rejectExpertUser(user);
    console.log('Rejected mentor access.');
  } else {
    await approveExpertUser(user);
    console.log('Approved mentor account.');
  }
}

main()
  .catch(() => {
    console.error('Expert approval failed. Check development database configuration; credentials are not logged.');
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
