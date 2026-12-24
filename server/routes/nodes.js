const router = require('express').Router();
const Node = require('../models/Node');
const { generateChildNodes } = require('../utils/ai');
const { AIRequestError } = require('../utils/aiRequest');
const { isObjectId, ValidationError, validateFields } = require('../utils/validation');
const { insertGeneratedNodes, expansionPolicy } = require('../utils/generatedNodes');
const { validateSuggestions, labelKey } = require('../utils/aiOutput');
const { limitGeneration } = require('../middleware/rateLimits');
const { optionalAuth } = require('../middleware/authMiddleware');
const { reserveAiQuota } = require('../services/aiQuota');

router.param('id', async (req, res, next, id) => {
  if (!isObjectId(id)) throw new ValidationError('Invalid node ID.', 'INVALID_OBJECT_ID');
  res.locals.node = await Node.findById(id).lean();
  if (!res.locals.node) return res.status(404).json({ error: 'Node not found.', code: 'NODE_NOT_FOUND' });
  next();
});

router.get('/', async (req, res) => {
  res.json(await Node.find({ parentId: null, origin: { $ne: 'search' } }).sort({ label: 1 }).lean());
});

router.get('/single/:id', (req, res) => res.json(res.locals.node));

async function storedChildren(req, res, next) {
  if (req.method === 'POST') validateFields(req.body ?? {}, []);
  const parent = res.locals.node;
  const children = await Node.find({ parentId: parent._id }).sort({ label: 1 }).lean();
  // A branch may receive at most one AI generation batch. Supplemental
  // generation is allowed when the branch only has predefined children.
  const hasGeneratedChildren = children.some(child => child.origin === 'expansion');
  const policy = hasGeneratedChildren ? null : await expansionPolicy(parent);
  const eligible = Boolean(policy);
  res.set('X-Can-Generate', String(eligible && Boolean(req.app.locals.nodeGenerationReady)));
  res.locals.children = children;
  if (req.method !== 'POST' || !eligible) return res.json(children);
  if (!req.app.locals.nodeGenerationReady) throw new AIRequestError('AI_UNAVAILABLE');
  res.locals.policy = policy;
  next();
}

router.get('/:id', storedChildren);
router.post('/:id/generate', storedChildren, optionalAuth, limitGeneration, async (req, res) => {
  const parent = res.locals.node;
  const existingChildren = res.locals.children;
  const { categories, excluded } = res.locals.policy;
  const excludedKeys = [...new Set([
    ...excluded,
    ...existingChildren.map(child => labelKey(child.label)),
  ])];
  const existingForPrompt = existingChildren.map(child => ({ label: child.label, category: child.category }));
  const snapshot = existingChildren
    .map(child => `${child._id}:${labelKey(child.label)}:${child.category}`)
    .sort()
    .join('|');
  const nodes = await req.app.locals.generate(`children:${parent._id}:${snapshot}`, async () => {
    const output = await generateChildNodes(parent, categories, existingForPrompt);
    return insertGeneratedNodes(validateSuggestions(output, categories, excludedKeys), parent._id);
  }, () => reserveAiQuota(req));
  res.json(nodes);
});

module.exports = router;
