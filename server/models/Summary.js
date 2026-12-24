const mongoose = require('mongoose');

const roadmapStepSchema = new mongoose.Schema({
  title: { type: String },
  stage: { type: String },
  milestones: [{ type: String }],
  institutions: [{ type: String }],
  entranceExams: [{ type: String }],
  eligibility: [{ type: String }],
  qualifications: [{ type: String }],
  verificationNotes: [{ type: String }],
}, { _id: false });

const essentialSkillsSchema = new mongoose.Schema({
  technicalSkills: [{ type: String }],
  transferableSkills: [{ type: String }],
  learningPriorities: [{ type: String }],
}, { _id: false });

const careerSummarySchema = new mongoose.Schema({
  overview: { type: String },
  nextActions: [{ type: String }],
  alternativeDirections: [{ type: String }],
}, { _id: false });

const translationSchema = new mongoose.Schema({
  language: { type: String, required: true },
  contentVersion: { type: Number, required: true },
  essentialSkills: essentialSkillsSchema,
  roadmap: [roadmapStepSchema],
  careerSummary: careerSummarySchema,
  estimatedTimeline: { type: String },
  translatedAt: { type: Date },
}, { _id: false });

const summarySchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    nodePath: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Node' }],
    pathLabel: { type: String },
    essentialSkills: essentialSkillsSchema,
    roadmap: [roadmapStepSchema],
    careerSummary: careerSummarySchema,
    estimatedTimeline: { type: String },
    contentVersion: { type: Number, default: 1 },
    fallback: { type: String, default: null },
    guestTokenHash: { type: String, default: null, select: false },
    guestTokenExpiresAt: { type: Date, default: null },
    translations: [translationSchema],
    legacyFormat: { type: Boolean, default: false },
    // Retained so summaries saved before the three-section redesign stay readable.
    outcomes: [{ type: String }],
    advice: { type: String },
  },
  { timestamps: true }
);

// Supports the explicit guest-retention purge. Deliberately not a TTL index:
// expired reports stay physically deletable by the documented retention job
// instead of being deleted by an automatic production migration.
summarySchema.index({ userId: 1, guestTokenExpiresAt: 1 });

// Any change to the underlying report invalidates translations keyed to the
// old content version. Pushing a translation is not a report change.
const REPORT_FIELDS = [
  'nodePath', 'pathLabel', 'essentialSkills', 'roadmap', 'careerSummary',
  'estimatedTimeline', 'legacyFormat', 'outcomes', 'advice',
];

summarySchema.pre('save', function invalidateOnSave() {
  if (this.isNew || !REPORT_FIELDS.some(field => this.isModified(field))) return;
  this.contentVersion = (this.contentVersion ?? 1) + 1;
  this.translations = [];
});

for (const hook of ['findOneAndUpdate', 'updateOne']) {
  summarySchema.pre(hook, function invalidateOnUpdate() {
    const update = this.getUpdate();
    if (!update || Array.isArray(update)) return;
    const $set = update.$set ?? {};
    const $unset = update.$unset ?? {};
    const changed = REPORT_FIELDS.some(field =>
      Object.hasOwn(update, field) || Object.hasOwn($set, field) || Object.hasOwn($unset, field));
    if (!changed) return;
    this.setUpdate({
      ...update,
      ...($set.contentVersion === undefined && { $inc: { ...(update.$inc ?? {}), contentVersion: 1 } }),
      $set: { ...$set, translations: [] },
    });
  });
}

module.exports = mongoose.model('Summary', summarySchema);
