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

const summarySchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    nodePath: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Node' }],
    pathLabel: { type: String },
    essentialSkills: {
      technicalSkills: [{ type: String }],
      transferableSkills: [{ type: String }],
      learningPriorities: [{ type: String }],
    },
    roadmap: [roadmapStepSchema],
    careerSummary: {
      overview: { type: String },
      nextActions: [{ type: String }],
      alternativeDirections: [{ type: String }],
    },
    estimatedTimeline: { type: String },
    legacyFormat: { type: Boolean, default: false },
    // Retained so summaries saved before the three-section redesign stay readable.
    outcomes: [{ type: String }],
    advice: { type: String },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Summary', summarySchema);
