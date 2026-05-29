const mongoose = require('mongoose');

const expertSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    field: { type: String, required: true },
    bio: { type: String, default: '' },
    videoUrl: { type: String, required: true },
    avatar: { type: String, default: '' },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Expert', expertSchema);
