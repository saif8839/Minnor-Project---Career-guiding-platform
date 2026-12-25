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
    // Internal generated-content privacy metadata. Never serialized publicly.
    // reviewStatus separates automatic sanitization from operator approval.
    // Newly generated nodes start pending and are not publicly listable/browsable.
    sensitiveTokenHashes: { type: [String], default: undefined },
    contentPolicyVersion: { type: Number, default: undefined },
    reviewStatus: { type: String, enum: ['pending', 'approved', 'rejected'], default: undefined },
    safetyStatus: { type: String, enum: ['auto_sanitized', 'flagged'], default: undefined },
    sanitizedAt: { type: Date, default: undefined },
    quarantined: { type: Boolean, default: undefined },
    quarantinedAt: { type: Date, default: undefined },
    quarantineReason: { type: String, default: undefined },
  },
  { timestamps: true }
);

nodeSchema.index({ label: 'text', tags: 'text' });
nodeSchema.index({ parentId: 1, label: 1 });
nodeSchema.index({ parentId: 1, generatedKey: 1 }, {
  name: 'unique_generated_sibling', unique: true, partialFilterExpression: { generatedKey: { $type: 'string' } },
});

module.exports = mongoose.model('Node', nodeSchema);
