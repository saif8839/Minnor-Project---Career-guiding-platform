const router = require('express').Router();
const Node = require('../models/Node');
const { generateSearchNodes } = require('../utils/ai');
const { parseSearchQuery, escapeRegex } = require('../utils/searchQuery');

// GET /api/search?q=query
router.get('/', async (req, res) => {
  try {
    const query = parseSearchQuery(req.query.q);
    if (!query) return res.json([]);
    let results = [];

    // Try text search first
    try {
      results = await Node.find(
        { $text: { $search: query } },
        { score: { $meta: 'textScore' } }
      )
        .sort({ score: { $meta: 'textScore' } })
        .limit(10);
    } catch (_) {
      // fallback to regex if text index not ready
    }

    // Regex fallback / supplement
    if (results.length < 5) {
      const regex = new RegExp(escapeRegex(query), 'i');
      const regexResults = await Node.find({
        $or: [{ label: regex }, { tags: regex }, { category: regex }, { description: regex }],
      }).limit(10);

      // Merge without duplicates
      const ids = new Set(results.map((r) => r._id.toString()));
      for (const r of regexResults) {
        if (!ids.has(r._id.toString())) {
          results.push(r);
          ids.add(r._id.toString());
        }
      }
    }

    // AI Fallback / Supplement
    if (results.length < 3) {
      try {
        const aiNodes = await generateSearchNodes(query);
        if (aiNodes && aiNodes.length > 0) {
          const validCategories = ['class', 'stream', 'subject', 'branch', 'job', 'skill'];
          const cleanedNodes = aiNodes.map(n => {
            let cat = n.category?.toLowerCase() || 'skill';
            if (!validCategories.includes(cat)) cat = 'skill';
            return { ...n, category: cat, parentId: null };
          });
          const insertedNodes = await Node.insertMany(cleanedNodes);
          const ids = new Set(results.map((r) => r._id.toString()));
          for (const n of insertedNodes) {
             if (!ids.has(n._id.toString())) {
               results.push(n);
               ids.add(n._id.toString());
             }
          }
        }
      } catch (aiErr) {
        console.warn('AI search unavailable; returning existing matches.');
      }
    }

    res.json(results.slice(0, 10));
  } catch (err) {
    res.status(err.status === 400 ? 400 : 500).json({
      error: err.status === 400 ? err.message : 'Search failed. Please try again.',
    });
  }
});

module.exports = router;
