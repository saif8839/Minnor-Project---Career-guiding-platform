const router = require('express').Router();
const Node = require('../models/Node');
const { generateSearchNodes } = require('../utils/ai');
const { parseSearchQuery, escapeRegex } = require('../utils/searchQuery');
const { insertGeneratedNodes } = require('../utils/generatedNodes');
const { limitGeneration } = require('../middleware/rateLimits');
const { validateFields, ValidationError } = require('../utils/validation');
const { validateSuggestions, labelKey } = require('../utils/aiOutput');
const { AIRequestError } = require('../utils/aiRequest');

async function storedResults(req, res, next) {
  const generate = req.method === 'POST';
  if (generate) validateFields(req.body, ['q']);
  const query = parseSearchQuery(generate ? req.body.q : req.query.q);
  if (generate && query.length < 2) throw new ValidationError('Enter at least two characters.');
  if (!query) return res.json([]);
  let results = [];
  try {
    results = await Node.find({ $text: { $search: query } }, { score: { $meta: 'textScore' } })
      .sort({ score: { $meta: 'textScore' } }).limit(10).lean();
  } catch {
    // Regex search also works before the text index is ready.
  }
  if (results.length < 5) {
    const regex = new RegExp(escapeRegex(query), 'i');
    const matches = await Node.find({
      $or: [{ label: regex }, { tags: regex }, { category: regex }, { description: regex }],
    }).limit(10).lean();
    const ids = new Set(results.map(n => String(n._id)));
    results.push(...matches.filter(n => !ids.has(String(n._id))));
  }
  if (!generate || results.length >= 3) return res.json(results.slice(0, 10));
  if (!req.app.locals.nodeGenerationReady) throw new AIRequestError();
  res.locals.results = results;
  res.locals.query = query;
  next();
}
router.get('/', storedResults);
router.post('/generate', storedResults, limitGeneration, async (req, res) => {
  const { results, query } = res.locals;
  const generated = await req.app.locals.generate(`search:${labelKey(query)}`, async () => {
    const suggestions = validateSuggestions(await generateSearchNodes(query));
    return insertGeneratedNodes(suggestions, null);
  });
  const ids = new Set(results.map(node => String(node._id)));
  results.push(...generated.filter(node => !ids.has(String(node._id))));
  res.json(results.slice(0, 10));
});

module.exports = router;
