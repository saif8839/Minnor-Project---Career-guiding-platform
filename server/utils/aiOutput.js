const { AIRequestError } = require('./aiRequest');
const { collectReportStrings, rebuildReport } = require('./reportTranslation');

const transitions = {
  class: ['stream', 'subject', 'branch', 'job', 'skill'],
  stream: ['subject', 'branch', 'job', 'skill'],
  subject: ['branch', 'job', 'skill'],
  branch: ['job', 'skill'],
  job: ['skill'],
  skill: [],
};
const normalizeLabel = value => value.normalize('NFKC').trim().replace(/\s+/gu, ' ');
const labelKey = value => normalizeLabel(value).toLowerCase();

function text(value, max) {
  if (typeof value !== 'string' || !value.trim() || value.length > max) throw new AIRequestError('AI_INVALID_RESPONSE');
  return value.trim();
}

// Model guidance is stored and rendered as plain text only. Strip common
// Markdown/HTML syntax instead of rendering HTML or adding a Markdown renderer.
function plainText(value) {
  if (typeof value !== 'string') return value;
  return value
    .replace(/\r\n?/g, '\n')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, '')
    .replace(/<((?:https?:\/\/|mailto:)[^>\s]+)>/gi, '$1')
    .replace(/<\/?[a-z][a-z0-9-]*(?:\s[^<>]*)?\/?>/gi, '')
    .replace(/```[^\n]*\n?/g, '')
    .replace(/`([^`\n]+)`/g, '$1')
    .replace(/`/g, '')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/^[ \t]{0,3}#{1,6}[ \t]+/gm, '')
    .replace(/^[ \t]{0,3}>[ \t]?/gm, '')
    .replace(/^[ \t]*([-*_])(?:[ \t]*\1){2,}[ \t]*$/gm, '')
    .replace(/^([ \t]*)[-*+][ \t]+/gm, '$1• ')
    .replace(/\\([\\`*_{}\[\]()#+\-.!>~])/g, '$1')
    .replace(/(\*\*\*|___)(?=\S)([^\n]*?\S)\1/g, '$2')
    .replace(/(\*\*|__)(?=\S)([^\n]*?\S)\1/g, '$2')
    .replace(/(^|[^\w*])\*(?=\S)([^*\n]*?\S)\*(?=$|[^\w*])/g, '$1$2')
    .replace(/(^|[^\w])_(?=\S)([^_\n]*?\S)_(?=$|[^\w])/g, '$1$2')
    .replace(/~~(?=\S)([^~\n]*?\S)~~/g, '$1')
    .replace(/\*\*|__/g, '')
    .replace(/[ \t]+$/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function reportText(value, max) {
  if (typeof value !== 'string' || !value.trim() || value.length > max) throw new AIRequestError('AI_INVALID_RESPONSE');
  return text(plainText(value), max);
}

function validateSuggestions(value, categories = Object.keys(transitions), excluded = []) {
  if (!Array.isArray(value) || !value.length || value.length > 5) throw new AIRequestError('AI_INVALID_RESPONSE');
  const seen = new Set(excluded);
  const nodes = [];
  for (const item of value) {
    const label = normalizeLabel(text(item?.label, 120));
    const category = text(item.category, 16).toLowerCase();
    if (!Object.hasOwn(transitions, category)) throw new AIRequestError('AI_INVALID_RESPONSE');
    const description = text(item.description, 2000);
    const icon = text(item.icon, 32);
    if (!Array.isArray(item.tags) || item.tags.length > 16) throw new AIRequestError('AI_INVALID_RESPONSE');
    const tags = item.tags.map(tag => text(tag, 100));
    const generatedKey = labelKey(label);
    if (!categories.includes(category) || seen.has(generatedKey)) continue;
    seen.add(generatedKey);
    nodes.push({ label, category, description, icon, tags, generatedKey });
  }
  if (!nodes.length) throw new AIRequestError('AI_INVALID_RESPONSE');
  return nodes;
}

function reportList(value, { min = 0, max = 8, length = 500 } = {}) {
  if (!Array.isArray(value) || value.length < min || value.length > max) {
    throw new AIRequestError('AI_INVALID_RESPONSE');
  }
  const seen = new Set();
  const items = [];
  for (const item of value) {
    const normalized = reportText(item, length);
    const key = labelKey(normalized);
    if (seen.has(key)) continue;
    seen.add(key);
    items.push(normalized);
  }
  if (items.length < min) throw new AIRequestError('AI_INVALID_RESPONSE');
  return items;
}

function legacyReport(value) {
  return {
    essentialSkills: { technicalSkills: [], transferableSkills: [], learningPriorities: [] },
    roadmap: [],
    careerSummary: {
      overview: value.advice === undefined ? '' : reportText(value.advice, 8000),
      nextActions: [],
      alternativeDirections: value.outcomes === undefined ? [] : reportList(value.outcomes, { max: 5 }),
    },
    estimatedTimeline: reportText(value.estimatedTimeline, 500),
    legacyFormat: true,
  };
}

function withPath(path, work) {
  try {
    return work();
  } catch (error) {
    if (error instanceof AIRequestError && error.code === 'AI_INVALID_RESPONSE' && !error.diagnostics) {
      error.diagnostics = {
        stage: 'validation',
        path,
        reason: 'type, length, required value or item count',
      };
    }
    throw error;
  }
}

function invalid(path, reason) {
  const error = new AIRequestError('AI_INVALID_RESPONSE');
  error.diagnostics = { stage: 'validation', path, reason };
  throw error;
}

function validateReport(value) {
  // Reports cached before the three-section redesign are normalized into the
  // new shape instead of being trusted or crashing the route.
  if (value && typeof value === 'object' && !Array.isArray(value) && value.legacyFormat === true) {
    return legacyReport({
      advice: value.careerSummary?.overview,
      outcomes: value.careerSummary?.alternativeDirections,
      estimatedTimeline: value.estimatedTimeline,
    });
  }
  if (value && typeof value === 'object' && !Array.isArray(value) &&
    !('essentialSkills' in value) && !('roadmap' in value) && !('careerSummary' in value) &&
    ('advice' in value || 'outcomes' in value)) {
    return legacyReport(value);
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) invalid('report', 'not an object');
  const skills = value.essentialSkills;
  const roadmap = value.roadmap;
  const summary = value.careerSummary;
  if (!skills || typeof skills !== 'object' || Array.isArray(skills)) invalid('essentialSkills', 'missing or not an object');
  if (!Array.isArray(roadmap) || roadmap.length < 1 || roadmap.length > 8) invalid('roadmap', 'expected 1 to 8 items');
  if (!summary || typeof summary !== 'object' || Array.isArray(summary)) invalid('careerSummary', 'missing or not an object');
  return {
    essentialSkills: {
      technicalSkills: withPath('essentialSkills.technicalSkills', () => reportList(skills.technicalSkills, { min: 1, length: 300 })),
      transferableSkills: withPath('essentialSkills.transferableSkills', () => reportList(skills.transferableSkills, { min: 1, length: 300 })),
      learningPriorities: withPath('essentialSkills.learningPriorities', () => reportList(skills.learningPriorities, { min: 1, length: 300 })),
    },
    roadmap: roadmap.map((item, index) => {
      if (!item || typeof item !== 'object' || Array.isArray(item)) invalid(`roadmap[${index}]`, 'not an object');
      return {
        title: withPath(`roadmap[${index}].title`, () => reportText(item.title, 200)),
        stage: withPath(`roadmap[${index}].stage`, () => reportText(item.stage, 100)),
        milestones: withPath(`roadmap[${index}].milestones`, () => reportList(item.milestones, { min: 1 })),
        institutions: withPath(`roadmap[${index}].institutions`, () => reportList(item.institutions)),
        entranceExams: withPath(`roadmap[${index}].entranceExams`, () => reportList(item.entranceExams)),
        eligibility: withPath(`roadmap[${index}].eligibility`, () => reportList(item.eligibility)),
        qualifications: withPath(`roadmap[${index}].qualifications`, () => reportList(item.qualifications)),
        verificationNotes: withPath(`roadmap[${index}].verificationNotes`, () => reportList(item.verificationNotes)),
      };
    }),
    careerSummary: {
      overview: withPath('careerSummary.overview', () => reportText(summary.overview, 4000)),
      nextActions: withPath('careerSummary.nextActions', () => reportList(summary.nextActions, { min: 1 })),
      alternativeDirections: withPath('careerSummary.alternativeDirections', () => reportList(summary.alternativeDirections)),
    },
    estimatedTimeline: withPath('estimatedTimeline', () => reportText(value.estimatedTimeline, 500)),
  };
}

// The provider schema cannot express every count limit enforced above.
// Normalizing only slices over-long lists; it never fills missing fields or
// invents content, and the normalized result is still fully validated.
function normalizeReport(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return value;
  const clone = JSON.parse(JSON.stringify(value));
  const cap = (list, max) => (Array.isArray(list) ? list.slice(0, max) : list);
  if (clone.essentialSkills && typeof clone.essentialSkills === 'object') {
    for (const field of ['technicalSkills', 'transferableSkills', 'learningPriorities']) {
      clone.essentialSkills[field] = cap(clone.essentialSkills[field], 8);
    }
  }
  if (Array.isArray(clone.roadmap)) {
    clone.roadmap = clone.roadmap.slice(0, 8).map(step => {
      if (!step || typeof step !== 'object' || Array.isArray(step)) return step;
      for (const field of ['milestones', 'institutions', 'entranceExams', 'eligibility', 'qualifications', 'verificationNotes']) {
        step[field] = cap(step[field], 8);
      }
      return step;
    });
  }
  if (clone.careerSummary && typeof clone.careerSummary === 'object') {
    clone.careerSummary.nextActions = cap(clone.careerSummary.nextActions, 8);
    clone.careerSummary.alternativeDirections = cap(clone.careerSummary.alternativeDirections, 8);
  }
  return clone;
}

function validateSkillDiscovery(value, selectedSkills = [], candidates = []) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new AIRequestError('AI_INVALID_RESPONSE');
  const candidateMap = new Map(candidates.map(job => [String(job._id), job]));
  const candidateLabels = new Set(candidates.map(job => labelKey(job.label)));
  const selectedIds = new Set(selectedSkills.map(skill => String(skill._id)));
  const selectedLabels = new Set(selectedSkills.map(skill => labelKey(skill.label)));

  if (!Array.isArray(value.storedMatches) || value.storedMatches.length > 5) {
    throw new AIRequestError('AI_INVALID_RESPONSE');
  }
  const storedMatches = [];
  const seenJobs = new Set();
  for (const item of value.storedMatches) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) throw new AIRequestError('AI_INVALID_RESPONSE');
    const jobId = text(item.jobId, 24).toLowerCase();
    const candidate = candidateMap.get(jobId);
    if (!candidate || seenJobs.has(jobId)) throw new AIRequestError('AI_INVALID_RESPONSE');
    // The model may only claim a stored job when an actual stored skill link
    // or an equal skill label exists for the selected skills.
    const overlaps = (candidate.skills ?? []).some(skill =>
      selectedIds.has(String(skill._id)) || selectedLabels.has(labelKey(skill.label)));
    if (!overlaps) throw new AIRequestError('AI_INVALID_RESPONSE');
    seenJobs.add(jobId);
    storedMatches.push({
      jobId,
      reasons: reportList(item.reasons, { min: 1, max: 3, length: 300 }),
    });
  }

  if (!Array.isArray(value.newCareers) || value.newCareers.length > 3) {
    throw new AIRequestError('AI_INVALID_RESPONSE');
  }
  const newCareers = [];
  const seenTitles = new Set();
  for (const item of value.newCareers) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) throw new AIRequestError('AI_INVALID_RESPONSE');
    const title = reportText(item.title, 120);
    const titleKey = labelKey(title);
    // A stored career belongs in storedMatches by ID, never as a duplicate "new" idea.
    if (candidateLabels.has(titleKey) || seenTitles.has(titleKey)) continue;
    seenTitles.add(titleKey);
    const matchingSkills = reportList(item.matchingSkills, { min: 1, max: 8, length: 120 });
    // The model may only say a selected skill matches; it cannot invent one.
    if (matchingSkills.some(label => !selectedLabels.has(labelKey(label)))) {
      throw new AIRequestError('AI_INVALID_RESPONSE');
    }
    newCareers.push({
      title,
      summary: reportText(item.summary, 500),
      matchingSkills,
      additionalSkills: reportList(item.additionalSkills, { max: 6, length: 120 }),
      reasons: reportList(item.reasons, { min: 1, max: 3, length: 300 }),
    });
  }
  if (!storedMatches.length && !newCareers.length) throw new AIRequestError('AI_INVALID_RESPONSE');
  return { storedMatches, newCareers };
}

const IGNORED_ABBREVIATIONS = new Set(['e.g', 'i.e', 'etc', 'vs', 'approx']);

function preservedTokens(value) {
  const numbers = value.match(/\d+(?:[.,]\d+)*/g) ?? [];
  const words = value.match(/\b[A-Za-z][A-Za-z0-9]*(?:[.&+#-][A-Za-z0-9]+)*\b/g) ?? [];
  // Enforce numbers and substantive acronyms/degree names; short uppercase
  // tokens such as AI or IT may legitimately appear transliterated in Hindi.
  const terms = words.filter(word => word.length > 1 && !IGNORED_ABBREVIATIONS.has(word.toLowerCase()) &&
    ((word === word.toUpperCase() && word.length >= 3) || /[.&+#0-9]/.test(word)));
  return [...new Set([...numbers, ...terms])];
}

function pairText(source, translated) {
  if (typeof source !== 'string' || typeof translated !== 'string') {
    throw new AIRequestError('AI_INVALID_RESPONSE');
  }
  // Official acronyms, technical terms and numeric values must survive translation.
  for (const token of preservedTokens(source)) {
    if (!translated.includes(token)) throw new AIRequestError('AI_INVALID_RESPONSE');
  }
}

function validateReportTranslation(value, source) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || !Array.isArray(value.translations)) {
    throw new AIRequestError('AI_INVALID_RESPONSE');
  }
  const entries = collectReportStrings(source);
  if (value.translations.length !== entries.length) throw new AIRequestError('AI_INVALID_RESPONSE');
  const translations = value.translations.map(item => reportText(item, 8000));
  entries.forEach((entry, index) => pairText(entry.value, translations[index]));
  return validateReport(rebuildReport(source, entries,
    new Map(entries.map((entry, index) => [entry.id, translations[index]]))));
}

module.exports = {
  transitions, labelKey, validateSuggestions, validateReport, normalizeReport,
  validateSkillDiscovery, validateReportTranslation, plainText,
};
