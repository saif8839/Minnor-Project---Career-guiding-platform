const router = require('express').Router();
const Node = require('../models/Node');
const { generateChildNodes } = require('../utils/ai');
const { AIRequestError } = require('../utils/aiRequest');
const { isObjectId, ValidationError, validateFields } = require('../utils/validation');
const { insertGeneratedNodes, expansionPolicy } = require('../utils/generatedNodes');
const { validateSuggestions } = require('../utils/aiOutput');
const { limitGeneration } = require('../middleware/rateLimits');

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
  const children = await Node.find({ parentId: res.locals.node._id }).sort({ label: 1 }).lean();
  if (children.length) {
    res.set('X-Can-Generate', 'false');
    return res.json(children);
  }
  const policy = await expansionPolicy(res.locals.node);
  res.set('X-Can-Generate', String(Boolean(policy) && req.app.locals.nodeGenerationReady));
  if (req.method !== 'POST' || !policy) return res.json([]);
  if (!req.app.locals.nodeGenerationReady) throw new AIRequestError('AI_UNAVAILABLE');
  res.locals.policy = policy;
  next();
}

router.get('/:id', storedChildren);
router.post('/:id/generate', storedChildren, limitGeneration, async (req, res) => {
  const parent = res.locals.node;
  const { categories, excluded } = res.locals.policy;
  const nodes = await req.app.locals.generate(`children:${parent._id}`, async () => {
    const output = await generateChildNodes(parent, categories);
    return insertGeneratedNodes(validateSuggestions(output, categories, excluded), parent._id);
  });
  res.json(nodes);
});

module.exports = router;
