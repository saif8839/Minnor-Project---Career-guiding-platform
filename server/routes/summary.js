const router = require('express').Router();
const Node = require('../models/Node');
const Summary = require('../models/Summary');
const { generatePathSummary } = require('../utils/ai');

// POST /api/summary
router.post('/', async (req, res) => {
  try {
    const { nodeIds, userId } = req.body;
    if (!nodeIds || !Array.isArray(nodeIds) || nodeIds.length === 0) {
      return res.status(400).json({ error: 'nodeIds array required' });
    }

    const nodes = await Node.find({ _id: { $in: nodeIds } });
    // Sort by the order provided
    const ordered = nodeIds.map((id) => nodes.find((n) => n._id.toString() === id)).filter(Boolean);

    const pathLabel = ordered.map((n) => n.label).join(' → ');
    const lastNode = ordered[ordered.length - 1];

    // Generate outcomes & advice based on final node category
    let careerOutcomes, advice, estimatedTimeline;
    try {
      const aiSummary = await generatePathSummary(ordered);
      careerOutcomes = aiSummary.outcomes;
      advice = aiSummary.advice;
      estimatedTimeline = aiSummary.estimatedTimeline;
    } catch (aiErr) {
      console.error('AI Summary generation failed, falling back to static:', aiErr);
      careerOutcomes = generateOutcomes(lastNode);
      advice = generateAdvice(ordered);
      estimatedTimeline = generateTimeline(ordered);
    }

    const summary = await Summary.create({
      userId: userId || null,
      nodePath: nodeIds,
      pathLabel,
      outcomes: careerOutcomes,
      advice,
      estimatedTimeline,
    });

    res.json({
      pathLabel,
      careerOutcomes,
      advice,
      estimatedTimeline,
      summaryId: summary._id,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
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
