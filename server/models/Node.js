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
    generatedKey: String,
    origin: { type: String, enum: ['search', 'expansion'] },
  },
  { timestamps: true }
);

nodeSchema.index({ label: 'text', tags: 'text' });
nodeSchema.index({ parentId: 1, label: 1 });
nodeSchema.index({ parentId: 1, generatedKey: 1 }, {
  name: 'unique_generated_sibling', unique: true, partialFilterExpression: { generatedKey: { $type: 'string' } },
});

module.exports = mongoose.model('Node', nodeSchema);
