const router = require('express').Router();
const Node = require('../models/Node');
const Summary = require('../models/Summary');
const { generatePathSummary } = require('../utils/ai');
const { validateReport } = require('../utils/aiOutput');
const { AIRequestError } = require('../utils/aiRequest');
const { optionalAuth } = require('../middleware/authMiddleware');
const { limitGeneration } = require('../middleware/rateLimits');
const { isObjectId, validateFields, ValidationError } = require('../utils/validation');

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
    const result = await req.app.locals.generate(`summary:${key}`, async () => validateReport(await generatePathSummary(ordered)));
    // Re-validate cached values so summaries cached before plain-text normalization stay safe.
    report = validateReport(result);
  } catch (error) {
    fallback = error instanceof AIRequestError ? error.code : 'AI_UNAVAILABLE';
    report = { outcomes: generateOutcomes(ordered.at(-1)), advice: generateAdvice(ordered), estimatedTimeline: generateTimeline(ordered) };
  }
  const { outcomes, advice, estimatedTimeline } = report;
  const summary = await Summary.create({
    userId: req.user?._id ?? null, nodePath: ordered.map(node => node._id),
    pathLabel, outcomes, advice, estimatedTimeline,
  });
  res.json({ pathLabel, careerOutcomes: outcomes, advice, estimatedTimeline, summaryId: summary._id, ...(fallback && { fallback }) });
});

function generateOutcomes(node) {
  if (!node) return ['Explore more options'];
  const map = {
    job: [
      `Work as a ${node.label}`,
      `Freelance ${node.label} opportunities`,
      `Senior ${node.label} roles`,
      'Government sector opportunities',
    ],
    skill: [
      `Apply ${node.label} in industry projects`,
      `Teach ${node.label} online`,
      `Freelance using ${node.label}`,
      'Build portfolio projects',
    ],
    branch: [
      `Graduate with ${node.label} degree`,
      'Campus placements in top firms',
      'Higher studies (M.Tech/MBA)',
      'Government job eligibility',
    ],
    subject: [
      'Master subject fundamentals',
      'Competitive exam preparation',
      'Academic excellence',
      'Research opportunities',
    ],
    stream: [
      'Unlock diverse career paths',
      'Specialised entrance exams',
      'Industry-specific skills',
    ],
    class: ['Foundation for all careers', 'Board exam excellence', 'Scholarship opportunities'],
  };
  return map[node.category] || ['Bright career ahead', 'Multiple growth opportunities'];
}

function generateAdvice(nodes) {
  const labels = nodes.map((n) => n.label).join(', ');
  return `Your journey through ${labels} is a well-structured path. Focus on building strong fundamentals, stay consistent with practice, and seek mentorship early. Build projects that showcase your skills and network actively in your chosen field.`;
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
