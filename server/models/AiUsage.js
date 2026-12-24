const mongoose = require('mongoose');

// One fixed-window counter document per scope and window, e.g.
// `ai:<windowStartMs>:user:<id>`, `ai:<windowStartMs>:guest:<hash>` and
// `ai:<windowStartMs>:global`. Counters are shared across processes through
// MongoDB, bounded by a TTL index and never contain raw IP addresses.
const aiUsageSchema = new mongoose.Schema(
  {
    _id: { type: String },
    count: { type: Number, default: 0, required: true },
    windowStart: { type: Date, required: true },
    expiresAt: { type: Date, required: true },
    updatedAt: { type: Date, required: true },
  },
  { versionKey: false }
);

aiUsageSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.model('AiUsage', aiUsageSchema);
