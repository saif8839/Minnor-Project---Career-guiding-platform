const router = require('express').Router();
const Expert = require('../models/Expert');
const { authMiddleware, expertOnly } = require('../middleware/authMiddleware');
const { validateFields, textField, ValidationError } = require('../utils/validation');
const { youtubeEmbedUrl } = require('../utils/youtube');
const { isMentorshipEnabled } = require('../utils/featureFlags');

router.use((req, res, next) => {
  if (!isMentorshipEnabled()) {
    return res.status(404).json({ error: 'Mentorship is not available.', code: 'MENTORSHIP_DISABLED' });
  }
  return next();
});

// Never expose the mentor account identifier; the boolean preserves the public label.
function publicExpert(expert) {
  const value = typeof expert.toObject === 'function' ? expert.toObject() : expert;
  return {
    _id: value._id,
    name: value.name,
    field: value.field,
    bio: value.bio,
    avatar: value.avatar,
    videoUrl: youtubeEmbedUrl(value.videoUrl) || '',
    createdAt: value.createdAt,
    isMentorUpload: Boolean(value.userId),
  };
}

router.get('/', async (req, res) => {
  const experts = await Expert.find()
    .select('name field bio avatar videoUrl userId createdAt')
    .sort({ createdAt: -1 })
    .lean();
  res.json(experts.map(publicExpert));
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
  res.status(201).json(publicExpert(expert));
});

module.exports = router;
