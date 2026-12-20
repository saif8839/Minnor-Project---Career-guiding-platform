const router = require('express').Router();
const Expert = require('../models/Expert');
const { authMiddleware, expertOnly } = require('../middleware/authMiddleware');
const { validateFields, textField, ValidationError } = require('../utils/validation');
const { youtubeEmbedUrl } = require('../utils/youtube');

router.get('/', async (req, res) => {
  const experts = await Expert.find().sort({ createdAt: -1 }).lean();
  res.json(experts.map(expert => ({ ...expert, videoUrl: youtubeEmbedUrl(expert.videoUrl) || '' })));
});

router.post('/upload', authMiddleware, expertOnly, async (req, res) => {
  validateFields(req.body, ['name', 'field', 'bio', 'avatar', 'videoUrl']);
  const videoUrl = youtubeEmbedUrl(req.body.videoUrl);
  if (!videoUrl) throw new ValidationError('Enter a supported YouTube link or video ID.', 'INVALID_VIDEO');
  const expert = await Expert.create({
    name: textField(req.body.name, 'name', 100),
    field: textField(req.body.field, 'field', 120),
    avatar: textField(req.body.avatar, 'avatar', 200, true),
    bio: textField(req.body.bio, 'bio', 2000, true),
    videoUrl,
    userId: req.user._id,
  });
  res.status(201).json(expert);
});

module.exports = router;
