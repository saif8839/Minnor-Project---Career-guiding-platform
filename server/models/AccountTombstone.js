const mongoose = require('mongoose');

// Durable account lifecycle marker keyed by account id. It is the guarded
// lifecycle document used for deletion/report-persistence contention:
// - deletion marks the doc deleted (transactionally in production)
// - owned report persistence checks/writes this same doc before creating data
// The doc is additive metadata only (no personal content).
const accountTombstoneSchema = new mongoose.Schema(
  {
    _id: { type: mongoose.Schema.Types.ObjectId, auto: false },
    status: { type: String, enum: ['active', 'deleted'], default: 'deleted' },
    deletedAt: { type: Date, default: null },
  },
  { versionKey: false, timestamps: false }
);

module.exports = mongoose.model('AccountTombstone', accountTombstoneSchema);
