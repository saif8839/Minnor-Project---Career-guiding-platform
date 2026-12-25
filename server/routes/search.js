const router = require('express').Router();
const Node = require('../models/Node');
const { generateSearchNodes } = require('../utils/ai');
const { parseSearchQuery, escapeRegex } = require('../utils/searchQuery');
const { insertGeneratedNodes } = require('../utils/generatedNodes');
const { PUBLIC_READ_FILTER, toPublicNode } = require('../utils/generatedContent');
const { sanitizeSearchInput } = require('../utils/pii');
const { limitGeneration } = require('../middleware/rateLimits');
const { validateFields, ValidationError } = require('../utils/validation');
const { validateSuggestions, labelKey } = require('../utils/aiOutput');
const { AIRequestError } = require('../utils/aiRequest');
const { optionalAuth } = require('../middleware/authMiddleware');
const { reserveAiQuota } = require('../services/aiQuota');
const { signNodeAccess } = require('../utils/nodeAccess');

async function storedResults(req, res, next) {
  const generate = req.method === 'POST';
  if (generate) validateFields(req.body, ['q', 'supplement']);
  const supplement = generate && req.body.supplement === true;
  if (generate && req.body.supplement !== undefined && typeof req.body.supplement !== 'boolean') {
    throw new ValidationError('supplement must be true or false.');
  }
  const parsed = parseSearchQuery(generate ? req.body.q : req.query.q);
  if (generate && parsed.length < 2) throw new ValidationError('Enter at least two characters.');
  if (!parsed) return res.json([]);
  const sanitized = sanitizeSearchInput(parsed);
  const query = sanitized.value.trim();
  if (!query) return res.json([]);

  const results = [];
  const seen = new Set();
  const addPublic = docs => {
    for (const doc of docs) {
      const id = String(doc._id);
      if (seen.has(id)) continue;
      const safe = toPublicNode(doc);
      if (!safe) continue;
      seen.add(id);
      results.push(safe);
    }
  };
  try {
    const matches = await Node.find({
      ...PUBLIC_READ_FILTER,
      $text: { $search: query },
    }, { score: { $meta: 'textScore' } })
      .sort({ score: { $meta: 'textScore' } }).limit(30).lean();
    addPublic(matches);
  } catch {
    // Regex search also works before the text index is ready.
  }
  if (results.length < 5) {
    const regex = new RegExp(escapeRegex(query), 'i');
    const matches = await Node.find({
      $and: [
        PUBLIC_READ_FILTER,
        { $or: [{ label: regex }, { tags: regex }, { category: regex }, { description: regex }] },
      ],
    }).limit(30).lean();
    addPublic(matches);
  }
  if (!generate || (!supplement && results.length >= 3)) return res.json(results.slice(0, 10));
  if (!req.app.locals.nodeGenerationReady) throw new AIRequestError();
  res.locals.results = results;
  res.locals.query = query;
  res.locals.tokens = sanitized.tokens;
  res.locals.supplement = supplement;
  next();
}
router.get('/', storedResults);
router.post('/generate', storedResults, optionalAuth, limitGeneration, async (req, res) => {
  const { results, query, tokens, supplement } = res.locals;
  const generated = await req.app.locals.generate(`search:${labelKey(query)}`, async () => {
    const suggestions = validateSuggestions(await generateSearchNodes(query));
    return insertGeneratedNodes(suggestions, null, { tokens, origin: 'search' });
  }, () => reserveAiQuota(req));
  const accessToken = signNodeAccess(generated.map(n => n?._id));
  const existing = res.get('X-Node-Access');
  if (accessToken) res.set('X-Node-Access', existing ? existing + ',' + accessToken : accessToken);
  // Supplemental discovery puts generated nodes first so a full stored page
  // cannot truncate them away; ordinary search keeps stored results first.
  const merged = [];
  const seen = new Set();
  for (const node of (supplement ? [...generated, ...results] : [...results, ...generated])) {
    const id = String(node._id);
    if (seen.has(id)) continue;
    seen.add(id);
    merged.push(node);
  }
  res.json(merged.slice(0, 10));
});

module.exports = router;
