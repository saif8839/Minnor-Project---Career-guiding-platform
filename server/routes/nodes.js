const router = require('express').Router();
const Node = require('../models/Node');
const { generateChildNodes } = require('../utils/ai');
const { AIRequestError } = require('../utils/aiRequest');
const { isObjectId, ValidationError, validateFields } = require('../utils/validation');
const { insertGeneratedNodes, expansionPolicy, lineageForParent } = require('../utils/generatedNodes');
const {
  PUBLIC_BROWSE_FILTER,
  toPublicNode,
  nodeForAI,
} = require('../utils/generatedContent');
const { validateSuggestions, labelKey } = require('../utils/aiOutput');
const { limitGeneration } = require('../middleware/rateLimits');
const { optionalAuth } = require('../middleware/authMiddleware');
const { reserveAiQuota } = require('../services/aiQuota');
const { canAccessPendingGeneratedNode, signNodeAccess } = require('../utils/nodeAccess');

router.param('id', async (req, res, next, id) => {
  if (!isObjectId(id)) throw new ValidationError('Invalid node ID.', 'INVALID_OBJECT_ID');
  const node = await Node.findById(id).lean();
  const allowPending = node ? canAccessPendingGeneratedNode(node._id, req) : false;
  const publicNode = node ? toPublicNode(node, { allowPending }) : null;
  if (!publicNode) return res.status(404).json({ error: 'Node not found.', code: 'NODE_NOT_FOUND' });
  res.locals.node = node;
  res.locals.publicNode = publicNode;
  res.locals.allowPending = allowPending;
  next();
});

router.get('/', async (req, res) => {
  const nodes = await Node.find({ ...PUBLIC_BROWSE_FILTER, parentId: null }).sort({ label: 1 }).lean();
  res.json(nodes.map(node => toPublicNode(node)).filter(Boolean));
});

router.get('/single/:id', (req, res) => res.json(res.locals.publicNode));

async function storedChildren(req, res, next) {
  if (req.method === 'POST') validateFields(req.body ?? {}, []);
  const parent = res.locals.node;
  const allowPending = Boolean(res.locals.allowPending);
  const allChildren = await Node.find({ parentId: parent._id }).sort({ label: 1 }).lean();
  const children = allChildren
    .map(node => {
      const allowThis = allowPending || canAccessPendingGeneratedNode(node._id, req);
      return toPublicNode(node, { allowPending: allowThis });
    })
    .filter(Boolean);
  // A branch may receive at most one AI generation batch. Supplemental
  // generation is allowed when the branch only has predefined children.
  const hasGeneratedChildren = allChildren.some(child => child.origin === 'expansion');
  const policy = hasGeneratedChildren ? null : await expansionPolicy(parent);
  const eligible = Boolean(policy);
  res.set('X-Can-Generate', String(eligible && Boolean(req.app.locals.nodeGenerationReady)));
  // Issue scoped capability for any pending generated nodes actually returned so
  // the client can continue exploration/restore without making them public by ID.
  const pendingIds = children
    .filter(n => n && (n.origin === 'search' || n.origin === 'expansion'))
    .map(n => n._id);
  const accessToken = signNodeAccess(pendingIds);
  if (accessToken) res.set('X-Node-Access', accessToken);
  res.locals.children = children;
  res.locals.allChildren = allChildren;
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
  const lineage = await lineageForParent(parent);
  const nodes = await req.app.locals.generate(`children:${parent._id}:${snapshot}`, async () => {
    const output = await generateChildNodes(nodeForAI(parent), categories, existingForPrompt);
    const inserted = await insertGeneratedNodes(
      validateSuggestions(output, categories, excludedKeys),
      parent._id,
      { ...lineage, origin: 'expansion' },
    );
    return inserted;
  }, () => reserveAiQuota(req));
  const accessToken = signNodeAccess(nodes.map(n => n?._id));
  const existing = res.get('X-Node-Access');
  if (accessToken) res.set('X-Node-Access', existing ? existing + ',' + accessToken : accessToken);
  res.json(nodes);
});

module.exports = router;
