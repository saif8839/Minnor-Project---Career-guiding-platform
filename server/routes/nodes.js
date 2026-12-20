const router = require('express').Router();
const Node = require('../models/Node');
const { generateChildNodes } = require('../utils/ai');
const { AIRequestError } = require('../utils/aiRequest');
const { isObjectId, ValidationError } = require('../utils/validation');
const { insertGeneratedNodes } = require('../utils/generatedNodes');
const { limitGeneration } = require('../middleware/rateLimits');

router.param('id', async (req, res, next, id) => {
  if (!isObjectId(id)) throw new ValidationError('Invalid node ID.', 'INVALID_OBJECT_ID');
  res.locals.node = await Node.findById(id);
  if (!res.locals.node) return res.status(404).json({ error: 'Node not found.', code: 'NODE_NOT_FOUND' });
  next();
});

router.get('/', async (req, res) => {
  res.json(await Node.find({ parentId: null }).sort({ label: 1 }));
});

router.get('/single/:id', (req, res) => res.json(res.locals.node));

router.get('/:id', async (req, res, next) => {
  const children = await Node.find({ parentId: res.locals.node._id }).sort({ label: 1 });
  if (children.length) return res.json(children);
  next();
}, limitGeneration, async (req, res) => {
  try {
    const parent = res.locals.node;
    const children = await generateChildNodes(parent);
    if (!children?.length) throw new AIRequestError();
    res.json(await insertGeneratedNodes(children, parent._id));
  } catch (err) {
    const safe = err instanceof AIRequestError ? err : new AIRequestError();
    res.status(safe.status).json({ error: safe.message, code: safe.code });
  }
});

module.exports = router;
