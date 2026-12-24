const router = require('express').Router();
const Node = require('../models/Node');
const Summary = require('../models/Summary');
const User = require('../models/User');
const { generatePathSummary, generateReportTranslation } = require('../utils/ai');
const { validateReport, validateReportTranslation, normalizeReport } = require('../utils/aiOutput');
const { AIRequestError } = require('../utils/aiRequest');
const { optionalAuth } = require('../middleware/authMiddleware');
const { limitGeneration } = require('../middleware/rateLimits');
const { isObjectId, validateFields, ValidationError } = require('../utils/validation');
const { guestTokenExpiry, hashToken, randomToken, tokensMatch } = require('../utils/session');
const { reserveAiQuota } = require('../services/aiQuota');

// POST /api/summary
router.post('/', optionalAuth, async (req, res, next) => {
  validateFields(req.body, ['nodeIds', 'userId']); // Older clients send userId; ignore it.
  const { nodeIds } = req.body;
  if (!Array.isArray(nodeIds) || nodeIds.length < 1 || nodeIds.length > 32 || !nodeIds.every(isObjectId)) {
    throw new ValidationError('Provide 1 to 32 valid node IDs.', 'INVALID_PATH');
  }
  const ids = nodeIds.map(id => id.toLowerCase());
  if (new Set(ids).size !== ids.length) throw new ValidationError('Path contains a repeated node.', 'INVALID_PATH');
  const nodes = await Node.find({ _id: { $in: ids } }).select('label category description parentId').lean();
  if (nodes.length !== ids.length) {
    return res.status(404).json({ error: 'A path node was not found.', code: 'NODE_NOT_FOUND' });
  }
  const byId = new Map(nodes.map(node => [String(node._id), node]));
  const ordered = ids.map(id => byId.get(id));
  if (ordered.some((node, i) => i > 0 && !node.parentId?.equals(ordered[i - 1]._id))) {
    throw new ValidationError('Path nodes must follow parent–child links.', 'INVALID_PATH');
  }
  res.locals.path = ordered;
  next();
}, limitGeneration, async (req, res) => {
  const ordered = res.locals.path;
  const pathLabel = ordered.map(n => n.label).join(' → ');
  let report;
  let fallback;
  try {
    const key = JSON.stringify(ordered.map(n => [n._id, n.label, n.category, n.description]));
    const result = await req.app.locals.generate(`summary:${key}`, async () =>
      validateReport(normalizeReport(await generatePathSummary(ordered))),
      () => reserveAiQuota(req));
    // Re-validate cached values so summaries cached before plain-text normalization stay safe.
    report = validateReport(normalizeReport(result));
  } catch (error) {
    // Quota exhaustion is a request-level 429, not a provider failure to mask
    // with a new fallback report (which would keep growing the database).
    if (error?.code === 'AI_QUOTA_EXCEEDED') throw error;
    fallback = error instanceof AIRequestError ? error.code : 'AI_UNAVAILABLE';
    if (error?.diagnostics) {
      // Sanitized metadata only: never provider text, prompts or report content.
      console.warn('[summary] generation failed', JSON.stringify({ code: fallback, diagnostics: error.diagnostics }));
    }
    report = generateFallbackReport(ordered);
  }
  // Re-verify the account still exists before persisting a report. An account
  // (or its sessions) deleted while generation was in flight must not resurrect
  // personal records: the authenticated `req.user` was validated when the
  // request started, but the account can vanish while the AI call is in flight.
  if (req.user) {
    const current = await User.findById(req.user._id).select('_id').lean();
    if (!current) {
      return res.status(401).json({ error: 'Your session has ended. Please sign in again.', code: 'SESSION_REVOKED' });
    }
  }
  const { legacyFormat, ...sections } = report;
  const guestToken = req.user ? null : randomToken();
  const summary = await Summary.create({
    userId: req.user?._id ?? null, nodePath: ordered.map(node => node._id),
    pathLabel, ...sections, legacyFormat: Boolean(legacyFormat), fallback: fallback || null,
    guestTokenHash: guestToken ? hashToken(guestToken) : null,
    guestTokenExpiresAt: guestToken ? guestTokenExpiry() : null,
  });
  res.json({
    pathLabel, ...sections, ...(legacyFormat && { legacyFormat: true }),
    summaryId: summary._id, contentVersion: summary.contentVersion ?? 1,
    ...(guestToken && { guestToken }),
    ...(fallback && { fallback }),
  });
});

const TRANSLATION_FIELDS = ['essentialSkills', 'roadmap', 'careerSummary', 'estimatedTimeline'];

function translationPayload(report) {
  const plain = typeof report?.toObject === 'function' ? report.toObject() : report ?? {};
  return Object.fromEntries(TRANSLATION_FIELDS.map(field => [field, plain[field]]));
}

function storedTranslation(summary, language, contentVersion) {
  return (summary?.translations ?? []).find(item =>
    item.language === language && item.contentVersion === contentVersion);
}

function canAccessSummary(summary, user, guestToken) {
  if (summary?.userId) return String(summary.userId) === String(user?._id);
  // Legacy guest reports without a hashed token are not made public again.
  if (!summary?.guestTokenHash || !guestToken) return false;
  if (summary.guestTokenExpiresAt && summary.guestTokenExpiresAt <= new Date()) return false;
  return tokensMatch(guestToken, summary.guestTokenHash);
}

function reportToken(req) {
  return typeof req.headers['x-report-token'] === 'string' ? req.headers['x-report-token'] : null;
}

function summaryPayload(summary, path = []) {
  const contentVersion = summary.contentVersion ?? 1;
  return {
    pathLabel: summary.pathLabel,
    ...translationPayload(summary),
    summaryId: summary._id,
    contentVersion,
    legacyFormat: Boolean(summary.legacyFormat),
    fallback: summary.fallback ?? null,
    path,
    translations: (summary.translations ?? [])
      .filter(item => item.contentVersion === contentVersion)
      .map(item => ({
        language: item.language,
        contentVersion: item.contentVersion,
        ...translationPayload(item),
      })),
  };
}

// Translation reuses the stored report: same facts, same structure, one AI
// request for the whole report. English remains the default and needs no call.
router.post('/:id/translate', optionalAuth, async (req, res, next) => {
  validateFields(req.body ?? {}, ['language']);
  const { language } = req.body ?? {};
  if (language !== 'hi') throw new ValidationError('Only Hindi translation is supported.', 'UNSUPPORTED_LANGUAGE');
  if (!isObjectId(req.params.id)) throw new ValidationError('Invalid summary ID.', 'INVALID_OBJECT_ID');
  const summary = await Summary.findById(req.params.id).select('+guestTokenHash');
  if (!summary) return res.status(404).json({ error: 'Summary not found.', code: 'SUMMARY_NOT_FOUND' });
  // Guest summaries remain capability-accessible; owned summaries require their owner.
  if (!canAccessSummary(summary, req.user, reportToken(req))) {
    return res.status(404).json({ error: 'Summary not found.', code: 'SUMMARY_NOT_FOUND' });
  }
  const contentVersion = summary.contentVersion ?? 1;
  const cached = storedTranslation(summary, language, contentVersion);
  if (cached) {
    return res.json({
      summaryId: summary._id, contentVersion, language,
      ...translationPayload(cached), cached: true,
    });
  }
  Object.assign(res.locals, { summary, language, contentVersion });
  return next();
}, limitGeneration, async (req, res) => {
  const { summary, language, contentVersion } = res.locals;
  const source = translationPayload(summary);
  const key = `translation:${summary._id}:${contentVersion}:${language}`;
  const translated = await req.app.locals.generate(key, async () =>
    validateReportTranslation(await generateReportTranslation(source, language), source),
  () => reserveAiQuota(req));
  const entry = { language, contentVersion, ...translated, translatedAt: new Date() };
  const saved = await Summary.findOneAndUpdate(
    { _id: summary._id, translations: { $not: { $elemMatch: { language, contentVersion } } } },
    { $push: { translations: entry } },
    { returnDocument: 'after' },
  );
  if (!saved) {
    const current = await Summary.findById(summary._id);
    const existing = storedTranslation(current, language, contentVersion);
    if (existing) {
      return res.json({
        summaryId: summary._id, contentVersion, language,
        ...translationPayload(existing), cached: true,
      });
    }
  }
  return res.json({ summaryId: summary._id, contentVersion, language, ...translated, cached: false });
});

// Direct report access. This returns stored content only and never regenerates.
router.get('/:id', optionalAuth, async (req, res) => {
  if (!isObjectId(req.params.id)) throw new ValidationError('Invalid summary ID.', 'INVALID_OBJECT_ID');
  const summary = await Summary.findById(req.params.id).select('+guestTokenHash');
  if (!summary || !canAccessSummary(summary, req.user, reportToken(req))) {
    return res.status(404).json({ error: 'Summary not found.', code: 'SUMMARY_NOT_FOUND' });
  }
  const nodeIds = summary.nodePath.map(String);
  const nodes = nodeIds.length
    ? await Node.find({ _id: { $in: nodeIds } }).select('label category').lean()
    : [];
  const byId = new Map(nodes.map(node => [String(node._id), node]));
  const path = nodeIds.map(id => byId.get(id)).filter(Boolean)
    .map(node => ({ _id: node._id, label: node.label, category: node.category }));
  return res.json(summaryPayload(summary, path));
});

// Owner or valid guest capability may delete a report. Unauthorized callers get
// the same 404 as a missing report so report IDs cannot be probed.
router.delete('/:id', optionalAuth, async (req, res) => {
  validateFields(req.body ?? {}, []);
  if (!isObjectId(req.params.id)) throw new ValidationError('Invalid summary ID.', 'INVALID_OBJECT_ID');
  const summary = await Summary.findById(req.params.id).select('+guestTokenHash');
  if (!summary || !canAccessSummary(summary, req.user, reportToken(req))) {
    return res.status(404).json({ error: 'Summary not found.', code: 'SUMMARY_NOT_FOUND' });
  }
  // Embedded translations are removed with the summary document.
  await Summary.deleteOne({ _id: summary._id });
  return res.status(204).end();
});

const unique = values => [...new Set(values.filter(Boolean))];

function stageFor(category) {
  return {
    class: 'Foundation',
    stream: 'Stream choice',
    subject: 'Subject focus',
    branch: 'Degree or programme',
    job: 'Career entry',
    skill: 'Skill development',
  }[category] || 'Exploration';
}

function institutionTypes(category) {
  if (category === 'branch') {
    return ['Public and private universities', 'Technical and community colleges', 'Specialised institutes where relevant'];
  }
  if (category === 'job') {
    return ['Employers offering entry-level roles', 'Professional associations', 'Training providers'];
  }
  if (category === 'skill') {
    return ['Training providers', 'Online learning platforms', 'Employers offering practice opportunities'];
  }
  return ['Schools and colleges', 'Public and private universities'];
}

function generateSkills(nodes) {
  const last = nodes.at(-1);
  const storedSkills = nodes.filter(n => n.category === 'skill').map(n => n.label);
  return {
    technicalSkills: unique([
      ...storedSkills,
      `Core concepts and methods in ${last.label}`,
      'Hands-on projects and portfolio evidence',
      'Research and digital tools relevant to this path',
    ]).slice(0, 5),
    transferableSkills: [
      'Communication and explanation',
      'Problem solving',
      'Teamwork and collaboration',
      'Time management and planning',
    ],
    learningPriorities: unique([
      `Build a strong foundation in ${nodes[0].label}.`,
      `Connect each stage to practical work around ${last.label}.`,
      'Verify current requirements before choosing institutions or exams.',
      'Review the plan with a mentor, counsellor or practitioner.',
    ]),
  };
}

function generateRoadmapStep(node, index, nodes) {
  const next = nodes[index + 1];
  const isLast = index === nodes.length - 1;
  return {
    title: node.label,
    stage: stageFor(node.category),
    milestones: [
      `Complete or strengthen your preparation in ${node.label}.`,
      next ? `Confirm this step keeps the pathway to ${next.label} open.`
        : 'Build evidence of this capability through a project, portfolio or supervised practice.',
    ],
    institutions: institutionTypes(node.category),
    entranceExams: node.category === 'job' || node.category === 'skill'
      ? ['No single entrance exam applies to every role; verify certification or employer requirements.']
      : [`Check the entrance exams currently required for ${node.label} admissions; requirements vary by institution and year.`],
    eligibility: ['Confirm current eligibility criteria with each institution or employer.'],
    qualifications: node.category === 'job'
      ? ['Verify the qualifications employers currently require for this role.']
      : node.category === 'skill'
        ? ['Verify certification or training prerequisites.']
        : ['Verify recognised programme qualifications and prerequisites.'],
    verificationNotes: isLast || node.category === 'branch'
      ? ['Institution names, admission cutoffs, fees, rankings and official requirements must be verified with official sources.']
      : ['Entrance exams, eligibility and deadlines change; verify with official sources.'],
  };
}

function alternativeDirections(category) {
  return {
    job: ['Adjacent roles in the same field', 'Further study or certification', 'Freelance or entrepreneurial work'],
    skill: ['Apply this skill in a related job', 'Advanced training in the same area', 'Teaching or freelance work'],
    branch: ['Specialise through a related degree', 'Enter the workforce after graduation', 'Explore an interdisciplinary route'],
    subject: ['Related degree programmes', 'Applied vocational routes', 'Interdisciplinary study'],
    stream: ['Related streams or subject combinations', 'Vocational and diploma routes', 'Direct skill-building options'],
    class: ['Explore different streams', 'Vocational and diploma routes', 'Skill-building alongside school'],
  }[category] || ['Related roles', 'Further study', 'Skill-building options'];
}

function generateFallbackReport(nodes) {
  const last = nodes.at(-1);
  const labels = nodes.map(n => n.label);
  return {
    essentialSkills: generateSkills(nodes),
    roadmap: nodes.map((node, index) => generateRoadmapStep(node, index, nodes)),
    careerSummary: {
      overview: `This pathway runs through ${labels.join(' to ')}. Each step narrows the focus toward ${last?.label || 'the next stage'}. Treat it as a planning map rather than a guarantee: requirements and opportunities change, so verify details before committing.`,
      nextActions: [
        'Review each roadmap step and note the requirements that need verification.',
        `Explore official programme and employer sources for ${last?.label || 'the next stage'}.`,
        'Build one small project or portfolio piece that demonstrates your interest.',
        'Compare at least two alternative routes before deciding.',
        'Discuss the plan with a mentor, counsellor or practitioner.',
      ],
      alternativeDirections: alternativeDirections(last?.category),
    },
    estimatedTimeline: generateTimeline(nodes),
  };
}

function generateTimeline(nodes) {
  const hasJob = nodes.some((n) => n.category === 'job');
  const hasBranch = nodes.some((n) => n.category === 'branch');
  if (hasJob && hasBranch) return '4–5 years (Degree + Entry level)';
  if (hasBranch) return '3–4 years (Degree program)';
  if (hasJob) return '1–2 years (Skill building + Job search)';
  return '6–12 months (Foundation building)';
}

module.exports = router;
