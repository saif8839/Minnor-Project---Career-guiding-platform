const router = require('express').Router();
const Expert = require('../models/Expert');
const { authMiddleware, expertOnly } = require('../middleware/authMiddleware');

// GET /api/experts
router.get('/', async (req, res) => {
  try {
    const experts = await Expert.find().sort({ createdAt: -1 });
    res.json(experts);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/experts/upload  (approved experts only)
router.post('/upload', authMiddleware, expertOnly, async (req, res) => {
  try {
    const { name, field, bio, videoUrl, avatar } = req.body;
    if (!name || !field || !videoUrl) {
      return res.status(400).json({ error: 'Name, field and videoUrl are required', code: 'VALIDATION_ERROR' });
    }
    const expert = await Expert.create({
      name,
      field,
      bio: bio || '',
      videoUrl,
      avatar: avatar || '',
      userId: req.user._id,
    });
    res.status(201).json(expert);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
