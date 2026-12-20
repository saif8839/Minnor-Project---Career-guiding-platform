const mongoose = require('mongoose');

const summarySchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    nodePath: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Node' }],
    pathLabel: { type: String },
    outcomes: [{ type: String }],
    advice: { type: String },
    estimatedTimeline: { type: String },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Summary', summarySchema);
