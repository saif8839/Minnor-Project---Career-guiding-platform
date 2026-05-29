const router = require('express').Router();
const Node = require('../models/Node');
const { generateChildNodes } = require('../utils/ai');

// GET /api/nodes - get all root nodes (parentId = null)
router.get('/', async (req, res) => {
  try {
    const roots = await Node.find({ parentId: null }).sort({ label: 1 });
    res.json(roots);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/nodes/:parentId - get children of a node
router.get('/:parentId', async (req, res) => {
  try {
    const { parentId } = req.params;
    let children = await Node.find({ parentId }).sort({ label: 1 });

    if (children.length === 0) {
      try {
        const parentNode = await Node.findById(parentId);
        if (parentNode) {
          const aiChildren = await generateChildNodes(parentNode);
          if (aiChildren && aiChildren.length > 0) {
            const validCategories = ['class', 'stream', 'subject', 'branch', 'job', 'skill'];
            const cleanedChildren = aiChildren.map(c => {
              let cat = c.category?.toLowerCase() || 'skill';
              if (!validCategories.includes(cat)) cat = 'skill';
              return { ...c, category: cat, parentId: parentNode._id };
            });
            const insertedChildren = await Node.insertMany(cleanedChildren);
            children = insertedChildren;
          } else {
            throw new Error('AI generated no nodes');
          }
        }
      } catch (aiErr) {
        console.error('AI Child node generation failed:', aiErr);
        return res.status(503).json({ error: 'AI generation failed due to high demand. Please try again later.' });
      }
    }

    res.json(children);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/nodes/single/:id - get a single node by id
router.get('/single/:id', async (req, res) => {
  try {
    const node = await Node.findById(req.params.id);
    if (!node) return res.status(404).json({ error: 'Node not found' });
    res.json(node);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
