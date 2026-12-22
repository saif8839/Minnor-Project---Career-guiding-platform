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

function validateReport(value) {
  if (!Array.isArray(value?.outcomes) || !value.outcomes.length || value.outcomes.length > 5) {
    throw new AIRequestError('AI_INVALID_RESPONSE');
  }
  return { outcomes: value.outcomes.map(outcome => reportText(outcome, 500)), advice: reportText(value.advice, 8000),
    estimatedTimeline: reportText(value.estimatedTimeline, 500) };
}

module.exports = { transitions, labelKey, validateSuggestions, validateReport, plainText };
