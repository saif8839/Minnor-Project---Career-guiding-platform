const mongoose = require('mongoose');

const nodeSchema = new mongoose.Schema(
  {
    label: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
    icon: { type: String, default: '📌' },
    category: {
      type: String,
      enum: ['class', 'stream', 'subject', 'branch', 'job', 'skill'],
      required: true,
    },
    tags: [{ type: String }],
    parentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Node', default: null },
  },
  { timestamps: true }
);

nodeSchema.index({ label: 'text', tags: 'text' });

module.exports = mongoose.model('Node', nodeSchema);
