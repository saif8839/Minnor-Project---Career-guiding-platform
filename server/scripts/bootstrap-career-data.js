// Explicit, production-safe bootstrap for approved non-personal career nodes.
// Never creates users or mentor accounts. Never overwrites existing records.
const mongoose = require('mongoose');
const dotenv = require('dotenv');
dotenv.config();

const Node = require('../models/Node');
const { getDatabaseUri, databaseTarget } = require('../config/database');
const { validateRuntimeConfig, ConfigurationError } = require('../config/runtime');
const { supportsTransactions } = require('../services/accountLifecycle');
const { requiredIndexStatus } = require('../services/readiness');

const USAGE = `Usage:
  npm run db:bootstrap -- --dry-run --database-name <name>
  npm run db:bootstrap -- --confirm --database-name <name>

Seeds only approved, non-personal career nodes into the configured DB.
Never creates demo users/mentor accounts. Never overwrites existing records.
--database-name must match the configured database name (safety guard).`;

function argValue(args, name) {
  const i = args.indexOf(name);
  if (i === -1) return null;
  return args[i + 1] ?? null;
}

async function createNode(stats, dryRun, label, description, icon, category, tags, parentId = null) {
  const existing = await Node.findOne({ label, parentId }).select('_id').lean();
  if (existing) { stats.existing += 1; return existing; }
  if (dryRun) { stats.wouldCreate += 1; return { _id: new mongoose.Types.ObjectId() }; }
  const now = new Date();
  const node = await Node.findOneAndUpdate(
    { label, parentId },
    { $setOnInsert: { label, description, icon, category, tags, parentId, createdAt: now, updatedAt: now } },
    { upsert: true, returnDocument: 'after', runValidators: true, timestamps: false }
  ).select('_id').lean();
  stats.created += 1;
  return node;
}

async function bootstrap({ env = process.env, testUri, dryRun = true, expectedDatabaseName } = {}) {
  validateRuntimeConfig(env);
  const uri = getDatabaseUri(env, { testUri });
  const target = databaseTarget(uri);
  const actualDbName = target.split('/').slice(1).join('/');
  if (!expectedDatabaseName || expectedDatabaseName !== actualDbName) {
    throw new ConfigurationError('Expected --database-name to exactly match the configured database name.');
  }
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000, autoIndex: false, autoCreate: false });
  try {
    const production = env.NODE_ENV === 'production';
    if (production) {
      const tx = await supportsTransactions();
      if (!tx) throw new ConfigurationError('MongoDB transactions are required in production but are not supported by this deployment.');
      const indexes = await requiredIndexStatus();
      if (!indexes.ok) throw new ConfigurationError('Required database indexes are missing. Run db:init -- --apply before bootstrap.');
    }
    const stats = { created: 0, existing: 0, wouldCreate: 0 };

  // ============================================
  // ROOT: 10th Class
  // ============================================
  const c10 = await createNode(stats, dryRun, '10th Class', 'Foundation level - Secondary Education', '🏫', 'class', ['10th', 'SSC', 'secondary', 'school']);

  // STREAMS (Children of 10th)
  const sci = await createNode(stats, dryRun, 'Science Stream', 'Physics, Chemistry, Maths/Bio', '🔬', 'stream', ['science', 'PCM', 'PCB', '11th', '12th'], c10._id);
  const com = await createNode(stats, dryRun, 'Commerce Stream', 'Accounts, Economics, Business', '📊', 'stream', ['commerce', 'accounts', '11th', '12th'], c10._id);
  const arts = await createNode(stats, dryRun, 'Arts / Humanities', 'History, Pol Science, Geography', '🎨', 'stream', ['arts', 'humanities', '11th', '12th'], c10._id);
  const dip = await createNode(stats, dryRun, 'Polytechnic Diploma', '3-year technical diploma after 10th', '🏗️', 'stream', ['diploma', 'polytechnic', 'engineering'], c10._id);

  // ============================================
  // SCIENCE PATHS
  // ============================================
  const pcm = await createNode(stats, dryRun, 'PCM (Engineering)', 'Physics, Chemistry, Maths', '📐', 'subject', ['PCM', 'JEE', 'engineering'], sci._id);
  const pcb = await createNode(stats, dryRun, 'PCB (Medical)', 'Physics, Chemistry, Biology', '🧬', 'subject', ['PCB', 'NEET', 'medical'], sci._id);
  const pcmb = await createNode(stats, dryRun, 'PCMB', 'Physics, Chemistry, Maths, Biology', '🧪', 'subject', ['PCMB', 'both'], sci._id);
  
  // PCM Branches
  const btechCse = await createNode(stats, dryRun, 'B.Tech CSE', 'Computer Science Engineering', '💻', 'branch', ['BTech', 'CSE', 'software'], pcm._id);
  const btechEce = await createNode(stats, dryRun, 'B.Tech ECE', 'Electronics & Comm. Engineering', '📡', 'branch', ['ECE', 'electronics'], pcm._id);
  const btechMech = await createNode(stats, dryRun, 'B.Tech Mechanical', 'Mechanical Engineering', '⚙️', 'branch', ['Mechanical', 'core'], pcm._id);
  const barch = await createNode(stats, dryRun, 'B.Arch', 'Bachelor of Architecture', '🏛️', 'branch', ['Architecture', 'NATA'], pcm._id);
  const nda = await createNode(stats, dryRun, 'NDA (Defence)', 'National Defence Academy', '🪖', 'branch', ['NDA', 'army', 'navy', 'airforce'], pcm._id);

  // PCB Branches
  const mbbs = await createNode(stats, dryRun, 'MBBS', 'Bachelor of Medicine', '🩺', 'branch', ['MBBS', 'Doctor'], pcb._id);
  const bds = await createNode(stats, dryRun, 'BDS', 'Bachelor of Dental Surgery', '🦷', 'branch', ['Dentist', 'dental'], pcb._id);
  const bpharm = await createNode(stats, dryRun, 'B.Pharm', 'Pharmacy', '💊', 'branch', ['Pharmacy', 'medicine'], pcb._id);
  const bscAgri = await createNode(stats, dryRun, 'B.Sc Agriculture', 'Agricultural Sciences', '🌾', 'branch', ['Agriculture', 'farming'], pcb._id);

  // ============================================
  // COMMERCE PATHS
  // ============================================
  const bcom = await createNode(stats, dryRun, 'B.Com', 'Bachelor of Commerce', '📒', 'branch', ['BCom', 'accounting'], com._id);
  const bba = await createNode(stats, dryRun, 'BBA', 'Bachelor of Business Admin', '🏢', 'branch', ['BBA', 'management'], com._id);
  const baf = await createNode(stats, dryRun, 'B.A.F', 'Accounting & Finance', '💹', 'branch', ['BAF', 'finance'], com._id);
  const bms = await createNode(stats, dryRun, 'BMS', 'Management Studies', '📈', 'branch', ['BMS', 'corporate'], com._id);

  // ============================================
  // ARTS PATHS
  // ============================================
  const ba = await createNode(stats, dryRun, 'B.A.', 'Bachelor of Arts', '📚', 'branch', ['BA', 'humanities'], arts._id);
  const bfa = await createNode(stats, dryRun, 'BFA', 'Bachelor of Fine Arts', '🖌️', 'branch', ['BFA', 'creative'], arts._id);
  const law = await createNode(stats, dryRun, 'BA LLB', 'Integrated Law (5 years)', '⚖️', 'branch', ['Law', 'LLB', 'CLAT'], arts._id);
  const bmm = await createNode(stats, dryRun, 'BMM', 'Mass Media & Journalism', '🎥', 'branch', ['Media', 'journalism'], arts._id);

  // ============================================
  // DIPLOMA PATHS
  // ============================================
  const dipMech = await createNode(stats, dryRun, 'Diploma in Mechanical', 'Automobile & Machinery', '🔧', 'branch', ['Mechanical', 'auto'], dip._id);
  const dipCs = await createNode(stats, dryRun, 'Diploma in CS', 'Software & IT', '⌨️', 'branch', ['Computer', 'IT'], dip._id);
  const dipCivil = await createNode(stats, dryRun, 'Diploma in Civil', 'Construction', '🏗️', 'branch', ['Civil', 'construction'], dip._id);

  // ============================================
  // JOBS / CAREERS
  // ============================================
  
  // From B.Tech CSE
  const sde = await createNode(stats, dryRun, 'Software Engineer', 'Build web & mobile applications', '👨‍💻', 'job', ['Software', 'developer', 'coding'], btechCse._id);
  const dataSci = await createNode(stats, dryRun, 'Data Scientist', 'Analyze data, build ML models', '📊', 'job', ['Data', 'ML', 'AI'], btechCse._id);
  const cyberSec = await createNode(stats, dryRun, 'Cybersecurity Analyst', 'Protect networks and data', '🔐', 'job', ['Security', 'hacking'], btechCse._id);

  // From B.Tech ECE / Mech
  const vlsi = await createNode(stats, dryRun, 'VLSI Engineer', 'Chip design and semiconductors', '🔌', 'job', ['VLSI', 'hardware'], btechEce._id);
  const autoEng = await createNode(stats, dryRun, 'Automobile Engineer', 'Design vehicles and engines', '🏎️', 'job', ['Automobile', 'cars'], btechMech._id);

  // From Medical (MBBS)
  const surgeon = await createNode(stats, dryRun, 'Surgeon', 'Perform life-saving surgeries', '🏥', 'job', ['Surgeon', 'operation'], mbbs._id);
  const pediatrician = await createNode(stats, dryRun, 'Pediatrician', 'Child specialist', '👶', 'job', ['Pediatrician', 'child'], mbbs._id);

  // From Commerce
  const ca = await createNode(stats, dryRun, 'Chartered Accountant', 'Audit, tax, and financial advisory', '🧾', 'job', ['CA', 'audit', 'tax'], bcom._id);
  const investmentBanker = await createNode(stats, dryRun, 'Investment Banker', 'Corporate finance, M&A', '🏦', 'job', ['Finance', 'banking', 'wall street'], bba._id);
  const hrManager = await createNode(stats, dryRun, 'HR Manager', 'Manage company personnel', '👥', 'job', ['HR', 'human resources'], bms._id);

  // From Arts
  const ias = await createNode(stats, dryRun, 'IAS / IPS Officer', 'Civil Services, Government admin', '🇮🇳', 'job', ['UPSC', 'IAS', 'IPS', 'Govt'], ba._id);
  const designer = await createNode(stats, dryRun, 'Graphic Designer', 'Visual Design, Branding', '🎨', 'job', ['Design', 'UI', 'UX'], bfa._id);
  const lawyer = await createNode(stats, dryRun, 'Corporate Lawyer', 'Legal counsel for companies', '👨‍⚖️', 'job', ['Lawyer', 'corporate law'], law._id);
  const journalist = await createNode(stats, dryRun, 'Journalist / Anchor', 'News reporting, media', '🎙️', 'job', ['Journalist', 'news', 'anchor'], bmm._id);

  // ============================================
  // SKILLS
  // ============================================
  // Software
  await createNode(stats, dryRun, 'React & Node.js', 'Full-stack web development', '⚛️', 'skill', ['React', 'Node'], sde._id);
  await createNode(stats, dryRun, 'Python & TensorFlow', 'Machine learning stack', '🐍', 'skill', ['Python', 'AI'], dataSci._id);
  await createNode(stats, dryRun, 'Ethical Hacking', 'Penetration testing', '🏴‍☠️', 'skill', ['Hacking', 'network'], cyberSec._id);

  // Finance
  await createNode(stats, dryRun, 'Financial Modeling', 'Analyze company valuation', '💹', 'skill', ['Excel', 'finance'], investmentBanker._id);
  await createNode(stats, dryRun, 'Tax Laws & Auditing', 'Knowledge of corporate tax', '📋', 'skill', ['Tax', 'laws'], ca._id);

  // Creative & Others
  await createNode(stats, dryRun, 'Adobe Creative Suite', 'Photoshop, Illustrator, Figma', '🖌️', 'skill', ['Adobe', 'Figma'], designer._id);
  await createNode(stats, dryRun, 'Public Speaking', 'Effective communication & debates', '🎤', 'skill', ['Communication', 'speaking'], lawyer._id);

  // ============================================
  // ALTERNATE ROOTS (For those searching directly)
  // ============================================
  const c12sci = await createNode(stats, dryRun, '12th Science', 'Completed Senior Secondary in Science', '🎓', 'class', ['12th', 'Science', 'HSC']);
  await createNode(stats, dryRun, 'Engineering (B.Tech/BE)', 'Pursue Engineering', '💻', 'branch', ['BTech', 'engineering'], c12sci._id);
  await createNode(stats, dryRun, 'Medical (MBBS/BDS)', 'Pursue Medical Sciences', '🩺', 'branch', ['MBBS', 'medical'], c12sci._id);
  await createNode(stats, dryRun, 'Pure Sciences (B.Sc)', 'Pursue research and academia', '🔭', 'branch', ['BSc', 'research'], c12sci._id);

  const c12com = await createNode(stats, dryRun, '12th Commerce', 'Completed Senior Secondary in Commerce', '🎓', 'class', ['12th', 'Commerce', 'HSC']);
  await createNode(stats, dryRun, 'B.Com / CA / CS', 'Core Finance & Accounting', '📒', 'branch', ['BCom', 'CA'], c12com._id);
  await createNode(stats, dryRun, 'BBA / BMS', 'Business Administration', '🏢', 'branch', ['BBA', 'management'], c12com._id);

  const c12arts = await createNode(stats, dryRun, '12th Arts', 'Completed Senior Secondary in Humanities', '🎓', 'class', ['12th', 'Arts', 'HSC']);
  await createNode(stats, dryRun, 'B.A. / Civil Services', 'Humanities & Govt Jobs', '📚', 'branch', ['BA', 'UPSC'], c12arts._id);
  await createNode(stats, dryRun, 'Law (BA LLB)', 'Legal Studies', '⚖️', 'branch', ['Law', 'LLB'], c12arts._id);
  await createNode(stats, dryRun, 'Design / Fine Arts', 'Creative Fields', '🎨', 'branch', ['Design', 'BFA'], c12arts._id);



    return stats;
  } finally {
    await mongoose.disconnect();
  }
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const dryRun = args.includes('--dry-run');
  const confirm = args.includes('--confirm');
  const expectedDatabaseName = argValue(args, '--database-name');
  const known = new Set(['--dry-run', '--confirm', '--database-name', expectedDatabaseName].filter(Boolean));
  if (args.some(arg => !known.has(arg)) || (dryRun && confirm) || (!dryRun && !confirm) || !expectedDatabaseName) {
    console.error(USAGE);
    process.exitCode = 1;
  } else {
    bootstrap({ env: process.env, dryRun, expectedDatabaseName })
      .then((stats) => {
        console.log(JSON.stringify({
          ok: true,
          mode: dryRun ? 'dry-run' : 'apply',
          database: databaseTarget(getDatabaseUri(process.env)).split('/').slice(1).join('/'),
          ...stats,
          note: 'Career nodes only. No users, no mentor accounts, no existing records overwritten.',
        }, null, 2));
      })
      .catch((err) => {
        if (err instanceof ConfigurationError) console.error(`Bootstrap failed: ${err.message}`);
        else console.error('Bootstrap failed. Check database configuration; credentials and data are not logged.');
        process.exitCode = 1;
      });
  }
}

module.exports = { bootstrap, createNode };
