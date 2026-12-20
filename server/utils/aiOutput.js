const { AIRequestError } = require('./aiRequest');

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

function validateReport(value) {
  if (!Array.isArray(value?.outcomes) || !value.outcomes.length || value.outcomes.length > 5) {
    throw new AIRequestError('AI_INVALID_RESPONSE');
  }
  return { outcomes: value.outcomes.map(outcome => text(outcome, 500)), advice: text(value.advice, 8000),
    estimatedTimeline: text(value.estimatedTimeline, 500) };
}

module.exports = { transitions, labelKey, validateSuggestions, validateReport };
