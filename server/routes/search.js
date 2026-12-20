const router = require('express').Router();
const Node = require('../models/Node');
const { generateSearchNodes } = require('../utils/ai');
const { parseSearchQuery, escapeRegex } = require('../utils/searchQuery');
const { insertGeneratedNodes } = require('../utils/generatedNodes');
const { limitGeneration } = require('../middleware/rateLimits');

router.get('/', async (req, res, next) => {
  const query = parseSearchQuery(req.query.q);
  if (!query) return res.json([]);
  let results = [];
  try {
    results = await Node.find({ $text: { $search: query } }, { score: { $meta: 'textScore' } })
      .sort({ score: { $meta: 'textScore' } }).limit(10);
  } catch {
    // Regex search also works before the text index is ready.
  }
  if (results.length < 5) {
    const regex = new RegExp(escapeRegex(query), 'i');
    const matches = await Node.find({
      $or: [{ label: regex }, { tags: regex }, { category: regex }, { description: regex }],
    }).limit(10);
    const ids = new Set(results.map(n => String(n._id)));
    results.push(...matches.filter(n => !ids.has(String(n._id))));
  }
  if (results.length >= 3) return res.json(results.slice(0, 10));
  res.locals.results = results;
  res.locals.query = query;
  next();
}, limitGeneration, async (req, res) => {
  const { results, query } = res.locals;
  try {
    const suggestions = await generateSearchNodes(query);
    if (suggestions?.length) results.push(...await insertGeneratedNodes(suggestions, null));
  } catch {
    console.warn('AI search unavailable; returning existing matches.');
  }
  res.json(results.slice(0, 10));
});

module.exports = router;
