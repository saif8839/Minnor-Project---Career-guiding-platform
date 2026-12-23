const mongoose = require('mongoose');

const rotatedTokenSchema = new mongoose.Schema({
  tokenHash: { type: String, required: true },
  rotatedAt: { type: Date, required: true },
}, { _id: false });

const sessionSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    tokenHash: { type: String, required: true, unique: true },
    // Recent hashes only: enough to serve concurrent/out-of-order refreshes in
    // the grace window and to detect replay of the just-rotated token.
    rotatedTokens: { type: [rotatedTokenSchema], default: [] },
    expiresAt: { type: Date, required: true },
    absoluteExpiresAt: { type: Date, required: true },
    revokedAt: { type: Date, default: null },
    lastUsedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

sessionSchema.index({ 'rotatedTokens.tokenHash': 1 });
// Expired sessions are removed by MongoDB; revoked sessions remain until then
// so refresh-token reuse can be detected.
sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.model('Session', sessionSchema);
