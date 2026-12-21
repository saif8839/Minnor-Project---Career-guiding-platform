const mongoose = require('mongoose');
const dotenv = require('dotenv');
if (require.main === module) dotenv.config();

const Node = require('./models/Node');
const Expert = require('./models/Expert');
const { getDatabaseUri } = require('./config/database');

async function createNode(label, description, icon, category, tags, parentId = null) {
  const now = new Date();
  return Node.findOneAndUpdate(
    { label, parentId },
    { $setOnInsert: { label, description, icon, category, tags, parentId, createdAt: now, updatedAt: now } },
    { upsert: true, returnDocument: 'after', runValidators: true, timestamps: false }
  );
}

async function seed({ env = process.env, testUri } = {}) {
  if (env.NODE_ENV === 'production') {
    throw new Error('Seeding is disabled in production.');
  }
  if (mongoose.connection.readyState !== 0) {
    throw new Error('Seed requires a disconnected database connection.');
  }
  const uri = getDatabaseUri(env, { testUri });
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });
  // Add missing fixtures only. Never clear collections or replace existing records.

  // ============================================
  // ROOT: 10th Class
  // ============================================
  const c10 = await createNode('10th Class', 'Foundation level - Secondary Education', '🏫', 'class', ['10th', 'SSC', 'secondary', 'school']);

  // STREAMS (Children of 10th)
  const sci = await createNode('Science Stream', 'Physics, Chemistry, Maths/Bio', '🔬', 'stream', ['science', 'PCM', 'PCB', '11th', '12th'], c10._id);
  const com = await createNode('Commerce Stream', 'Accounts, Economics, Business', '📊', 'stream', ['commerce', 'accounts', '11th', '12th'], c10._id);
  const arts = await createNode('Arts / Humanities', 'History, Pol Science, Geography', '🎨', 'stream', ['arts', 'humanities', '11th', '12th'], c10._id);
  const dip = await createNode('Polytechnic Diploma', '3-year technical diploma after 10th', '🏗️', 'stream', ['diploma', 'polytechnic', 'engineering'], c10._id);

  // ============================================
  // SCIENCE PATHS
  // ============================================
  const pcm = await createNode('PCM (Engineering)', 'Physics, Chemistry, Maths', '📐', 'subject', ['PCM', 'JEE', 'engineering'], sci._id);
  const pcb = await createNode('PCB (Medical)', 'Physics, Chemistry, Biology', '🧬', 'subject', ['PCB', 'NEET', 'medical'], sci._id);
  const pcmb = await createNode('PCMB', 'Physics, Chemistry, Maths, Biology', '🧪', 'subject', ['PCMB', 'both'], sci._id);
  
  // PCM Branches
  const btechCse = await createNode('B.Tech CSE', 'Computer Science Engineering', '💻', 'branch', ['BTech', 'CSE', 'software'], pcm._id);
  const btechEce = await createNode('B.Tech ECE', 'Electronics & Comm. Engineering', '📡', 'branch', ['ECE', 'electronics'], pcm._id);
  const btechMech = await createNode('B.Tech Mechanical', 'Mechanical Engineering', '⚙️', 'branch', ['Mechanical', 'core'], pcm._id);
  const barch = await createNode('B.Arch', 'Bachelor of Architecture', '🏛️', 'branch', ['Architecture', 'NATA'], pcm._id);
  const nda = await createNode('NDA (Defence)', 'National Defence Academy', '🪖', 'branch', ['NDA', 'army', 'navy', 'airforce'], pcm._id);

  // PCB Branches
  const mbbs = await createNode('MBBS', 'Bachelor of Medicine', '🩺', 'branch', ['MBBS', 'Doctor'], pcb._id);
  const bds = await createNode('BDS', 'Bachelor of Dental Surgery', '🦷', 'branch', ['Dentist', 'dental'], pcb._id);
  const bpharm = await createNode('B.Pharm', 'Pharmacy', '💊', 'branch', ['Pharmacy', 'medicine'], pcb._id);
  const bscAgri = await createNode('B.Sc Agriculture', 'Agricultural Sciences', '🌾', 'branch', ['Agriculture', 'farming'], pcb._id);

  // ============================================
  // COMMERCE PATHS
  // ============================================
  const bcom = await createNode('B.Com', 'Bachelor of Commerce', '📒', 'branch', ['BCom', 'accounting'], com._id);
  const bba = await createNode('BBA', 'Bachelor of Business Admin', '🏢', 'branch', ['BBA', 'management'], com._id);
  const baf = await createNode('B.A.F', 'Accounting & Finance', '💹', 'branch', ['BAF', 'finance'], com._id);
  const bms = await createNode('BMS', 'Management Studies', '📈', 'branch', ['BMS', 'corporate'], com._id);

  // ============================================
  // ARTS PATHS
  // ============================================
  const ba = await createNode('B.A.', 'Bachelor of Arts', '📚', 'branch', ['BA', 'humanities'], arts._id);
  const bfa = await createNode('BFA', 'Bachelor of Fine Arts', '🖌️', 'branch', ['BFA', 'creative'], arts._id);
  const law = await createNode('BA LLB', 'Integrated Law (5 years)', '⚖️', 'branch', ['Law', 'LLB', 'CLAT'], arts._id);
  const bmm = await createNode('BMM', 'Mass Media & Journalism', '🎥', 'branch', ['Media', 'journalism'], arts._id);

  // ============================================
  // DIPLOMA PATHS
  // ============================================
  const dipMech = await createNode('Diploma in Mechanical', 'Automobile & Machinery', '🔧', 'branch', ['Mechanical', 'auto'], dip._id);
  const dipCs = await createNode('Diploma in CS', 'Software & IT', '⌨️', 'branch', ['Computer', 'IT'], dip._id);
  const dipCivil = await createNode('Diploma in Civil', 'Construction', '🏗️', 'branch', ['Civil', 'construction'], dip._id);

  // ============================================
  // JOBS / CAREERS
  // ============================================
  
  // From B.Tech CSE
  const sde = await createNode('Software Engineer', 'Build web & mobile applications', '👨‍💻', 'job', ['Software', 'developer', 'coding'], btechCse._id);
  const dataSci = await createNode('Data Scientist', 'Analyze data, build ML models', '📊', 'job', ['Data', 'ML', 'AI'], btechCse._id);
  const cyberSec = await createNode('Cybersecurity Analyst', 'Protect networks and data', '🔐', 'job', ['Security', 'hacking'], btechCse._id);

  // From B.Tech ECE / Mech
  const vlsi = await createNode('VLSI Engineer', 'Chip design and semiconductors', '🔌', 'job', ['VLSI', 'hardware'], btechEce._id);
  const autoEng = await createNode('Automobile Engineer', 'Design vehicles and engines', '🏎️', 'job', ['Automobile', 'cars'], btechMech._id);

  // From Medical (MBBS)
  const surgeon = await createNode('Surgeon', 'Perform life-saving surgeries', '🏥', 'job', ['Surgeon', 'operation'], mbbs._id);
  const pediatrician = await createNode('Pediatrician', 'Child specialist', '👶', 'job', ['Pediatrician', 'child'], mbbs._id);

  // From Commerce
  const ca = await createNode('Chartered Accountant', 'Audit, tax, and financial advisory', '🧾', 'job', ['CA', 'audit', 'tax'], bcom._id);
  const investmentBanker = await createNode('Investment Banker', 'Corporate finance, M&A', '🏦', 'job', ['Finance', 'banking', 'wall street'], bba._id);
  const hrManager = await createNode('HR Manager', 'Manage company personnel', '👥', 'job', ['HR', 'human resources'], bms._id);

  // From Arts
  const ias = await createNode('IAS / IPS Officer', 'Civil Services, Government admin', '🇮🇳', 'job', ['UPSC', 'IAS', 'IPS', 'Govt'], ba._id);
  const designer = await createNode('Graphic Designer', 'Visual Design, Branding', '🎨', 'job', ['Design', 'UI', 'UX'], bfa._id);
  const lawyer = await createNode('Corporate Lawyer', 'Legal counsel for companies', '👨‍⚖️', 'job', ['Lawyer', 'corporate law'], law._id);
  const journalist = await createNode('Journalist / Anchor', 'News reporting, media', '🎙️', 'job', ['Journalist', 'news', 'anchor'], bmm._id);

  // ============================================
  // SKILLS
  // ============================================
  // Software
  await createNode('React & Node.js', 'Full-stack web development', '⚛️', 'skill', ['React', 'Node'], sde._id);
  await createNode('Python & TensorFlow', 'Machine learning stack', '🐍', 'skill', ['Python', 'AI'], dataSci._id);
  await createNode('Ethical Hacking', 'Penetration testing', '🏴‍☠️', 'skill', ['Hacking', 'network'], cyberSec._id);

  // Finance
  await createNode('Financial Modeling', 'Analyze company valuation', '💹', 'skill', ['Excel', 'finance'], investmentBanker._id);
  await createNode('Tax Laws & Auditing', 'Knowledge of corporate tax', '📋', 'skill', ['Tax', 'laws'], ca._id);

  // Creative & Others
  await createNode('Adobe Creative Suite', 'Photoshop, Illustrator, Figma', '🖌️', 'skill', ['Adobe', 'Figma'], designer._id);
  await createNode('Public Speaking', 'Effective communication & debates', '🎤', 'skill', ['Communication', 'speaking'], lawyer._id);

  // ============================================
  // ALTERNATE ROOTS (For those searching directly)
  // ============================================
  const c12sci = await createNode('12th Science', 'Completed Senior Secondary in Science', '🎓', 'class', ['12th', 'Science', 'HSC']);
  await createNode('Engineering (B.Tech/BE)', 'Pursue Engineering', '💻', 'branch', ['BTech', 'engineering'], c12sci._id);
  await createNode('Medical (MBBS/BDS)', 'Pursue Medical Sciences', '🩺', 'branch', ['MBBS', 'medical'], c12sci._id);
  await createNode('Pure Sciences (B.Sc)', 'Pursue research and academia', '🔭', 'branch', ['BSc', 'research'], c12sci._id);

  const c12com = await createNode('12th Commerce', 'Completed Senior Secondary in Commerce', '🎓', 'class', ['12th', 'Commerce', 'HSC']);
  await createNode('B.Com / CA / CS', 'Core Finance & Accounting', '📒', 'branch', ['BCom', 'CA'], c12com._id);
  await createNode('BBA / BMS', 'Business Administration', '🏢', 'branch', ['BBA', 'management'], c12com._id);

  const c12arts = await createNode('12th Arts', 'Completed Senior Secondary in Humanities', '🎓', 'class', ['12th', 'Arts', 'HSC']);
  await createNode('B.A. / Civil Services', 'Humanities & Govt Jobs', '📚', 'branch', ['BA', 'UPSC'], c12arts._id);
  await createNode('Law (BA LLB)', 'Legal Studies', '⚖️', 'branch', ['Law', 'LLB'], c12arts._id);
  await createNode('Design / Fine Arts', 'Creative Fields', '🎨', 'branch', ['Design', 'BFA'], c12arts._id);


  // ============================================
  // EXPERTS
  // ============================================
  const experts = [
    {
      name: 'Dr. Priya Sharma',
      field: 'Data Science & AI',
      bio: 'IIT Delhi alumna, 10+ years in ML research at Google Brain. Guides students on cracking top AI roles.',
      videoUrl: 'https://www.youtube.com/embed/ua-CiDNNj30',
      avatar: 'PS',
    },
    {
      name: 'Arjun Mehta',
      field: 'Software Engineering',
      bio: 'Senior SDE at Amazon. Expert in system design, full-stack and cracking FAANG interviews.',
      videoUrl: 'https://www.youtube.com/embed/8hly31xKli0',
      avatar: 'AM',
    },
    {
      name: 'CA Neha Gupta',
      field: 'Finance & Chartered Accountancy',
      bio: 'Cleared CA in first attempt. Helps commerce students navigate the CA journey and finance careers.',
      videoUrl: 'https://www.youtube.com/embed/eyXKvOrDoqw',
      avatar: 'NG',
    },
    {
      name: 'Dr. Rohan Verma',
      field: 'Medical & MBBS',
      bio: 'AIIMS graduate, now a cardiologist. Mentors NEET aspirants and medical students.',
      videoUrl: 'https://www.youtube.com/embed/c_Eutci7ack',
      avatar: 'RV',
    },
    {
      name: 'Sneha Patel',
      field: 'UI/UX & Graphic Design',
      bio: 'Product designer at Figma. Has helped 500+ students break into design roles at top startups.',
      videoUrl: 'https://www.youtube.com/embed/c9Wg6Cb_YlU',
      avatar: 'SP',
    },
    {
      name: 'Prof. Amit Das',
      field: 'Civil Engineering & GATE',
      bio: 'IIT professor and GATE expert. Specialises in infrastructure and government engineering careers.',
      videoUrl: 'https://www.youtube.com/embed/7qfaXbH9_7A',
      avatar: 'AD',
    },
  ];
  for (const expert of experts) {
    const now = new Date();
    await Expert.updateOne(
      { name: expert.name, videoUrl: expert.videoUrl },
      { $setOnInsert: { ...expert, createdAt: now, updatedAt: now } },
      { upsert: true, runValidators: true, timestamps: false }
    );
  }

  console.log('🌱 Seed complete!');
  console.log(`   - Total nodes: ${await Node.countDocuments()}`);
  console.log(`   - Total experts: ${await Expert.countDocuments()}`);
}

if (require.main === module) {
  if (process.argv.length > 2) {
    console.error('Seed accepts no flags. Destructive seeding is not supported.');
    process.exit(1);
  }
  seed().then(() => mongoose.disconnect()).catch((err) => {
    console.error('❌ Seed refused or failed. Check the documented database requirements; credentials are not logged.');
    mongoose.disconnect().finally(() => { process.exitCode = 1; });
  });
}

module.exports = seed;
