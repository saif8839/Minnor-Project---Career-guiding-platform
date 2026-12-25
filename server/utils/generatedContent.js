const { AIRequestError } = require('./aiRequest');
const {
  GENERATED_POLICY_VERSION,
  hashTokens,
  extractSensitiveTokens,
  sanitizeStringWithTokens,
  sanitizeTags,
  uniqueTokens,
  containsPotentialPii,
} = require('./pii');

const INTERNAL_NODE_FIELDS = [
  'sensitiveTokenHashes',
  'contentPolicyVersion',
  'reviewStatus',
  'safetyStatus',
  'sanitizedAt',
  'quarantined',
  'quarantinedAt',
  'quarantineReason',
  '__v',
];

// Public browse/listing surfaces are fail-closed: only approved, non-quarantined
// generated nodes with the current safety policy version may appear. Pending
// auto-sanitized nodes are never broadly listable/searchable/matchable.
const APPROVED_GENERATED_FILTER = {
  origin: { $in: ['search', 'expansion'] },
  contentPolicyVersion: GENERATED_POLICY_VERSION,
  reviewStatus: 'approved',
  quarantined: { $ne: true },
};

const PUBLIC_BROWSE_FILTER = {
  $or: [
    { origin: { $nin: ['search', 'expansion'] } },
    { ...APPROVED_GENERATED_FILTER, origin: 'expansion' },
  ],
};

// Direct reads of approved generated nodes are public; pending nodes require a
// scoped capability token (not "public by exact ID"). Legacy nodes preserved.
const PUBLIC_READ_FILTER = {
  $or: [
    { origin: { $nin: ['search', 'expansion'] } },
    APPROVED_GENERATED_FILTER,
  ],
};

const PENDING_GENERATED_READ_FILTER = {
  origin: { $in: ['search', 'expansion'] },
  contentPolicyVersion: GENERATED_POLICY_VERSION,
  reviewStatus: 'pending',
  quarantined: { $ne: true },
};

function isGeneratedNode(node) {
  return node?.origin === 'search' || node?.origin === 'expansion';
}

function isApprovedGeneratedNode(node) {
  return isGeneratedNode(node) &&
    node.contentPolicyVersion === GENERATED_POLICY_VERSION &&
    node.reviewStatus === 'approved' &&
    node.quarantined !== true;
}

function isPendingGeneratedNode(node) {
  return isGeneratedNode(node) &&
    node.contentPolicyVersion === GENERATED_POLICY_VERSION &&
    node.reviewStatus === 'pending' &&
    node.quarantined !== true;
}

function isReviewedGeneratedNode(node) {
  return !isGeneratedNode(node) || isApprovedGeneratedNode(node);
}

function stripInternalNodeFields(node) {
  if (!node || typeof node !== 'object') return node;
  const copy = typeof node.toObject === 'function' ? node.toObject() : { ...node };
  for (const field of INTERNAL_NODE_FIELDS) delete copy[field];
  return copy;
}

// Stored `sensitiveTokenHashes` are already SHA-256 fingerprints produced by
// `hashTokens` at write time; they must not be hashed a second time here.
function nodeFingerprints(node) {
  const values = Array.isArray(node?.sensitiveTokenHashes) ? node.sensitiveTokenHashes : [];
  return new Set(values.filter(value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value)));
}

// Public read policy:
// - legacy unmarked nodes are returned unchanged;
// - generated nodes must be approved (broadly public) or pending with an explicit
//   scoped capability (not public by exact ObjectId alone);
// - quarantined/rejected/missing-policy generated nodes fail closed;
// - generated content is sanitized again at read time using stored fingerprints,
//   and any node that still cannot be made safe is hidden.
function toPublicNode(node, { allowPending = false } = {}) {
  if (!node || typeof node !== 'object') return null;
  if (!isGeneratedNode(node)) return stripInternalNodeFields(node);
  const allowed = isApprovedGeneratedNode(node) || (allowPending && isPendingGeneratedNode(node));
  if (!allowed) return null;

  const fingerprints = nodeFingerprints(node);
  const context = { fingerprints };
  const labelResult = sanitizeStringWithTokens(node.label, context);
  const descriptionResult = sanitizeStringWithTokens(node.description ?? '', context);
  const iconResult = sanitizeStringWithTokens(node.icon ?? '', context);
  const tagResult = sanitizeTags(node.tags ?? [], context);
  const label = labelResult.value.trim();
  if (!label) return null;
  const description = descriptionResult.value.trim();
  const icon = iconResult.value.trim() && !iconResult.changed ? iconResult.value.trim() : '📌';
  const safe = {
    ...stripInternalNodeFields(node),
    label,
    description,
    icon,
    tags: tagResult.tags,
  };
  if (containsPotentialPii(safe.label, context) ||
      containsPotentialPii(safe.description, context) ||
      containsPotentialPii(safe.tags, context)) {
    return null;
  }
  return safe;
}

// A provider-safe copy of a stored node. Legacy records stay unchanged in the
// database but obvious PII is removed before it is sent to a provider.
function nodeForAI(node) {
  if (!node || typeof node !== 'object') return null;
  if (isGeneratedNode(node)) return toPublicNode(node, { allowPending: true });
  const options = { bareNames: true };
  const label = sanitizeStringWithTokens(node.label ?? '', options).value;
  const description = sanitizeStringWithTokens(node.description ?? '', options).value;
  const tags = sanitizeTags(node.tags ?? [], options).tags;
  return { ...stripInternalNodeFields(node), label, description, tags };
}

function collectNodePiiContext(node) {
  if (!node || typeof node !== 'object') {
    return { tokens: [], fingerprints: new Set() };
  }
  const tokens = [];
  const fields = [node.label, node.description, node.icon, ...(Array.isArray(node.tags) ? node.tags : [])];
  for (const field of fields) {
    if (typeof field === 'string') tokens.push(...extractSensitiveTokens(field));
  }
  const fingerprints = nodeFingerprints(node);
  for (const hash of hashTokens(tokens)) fingerprints.add(hash);
  return { tokens: uniqueTokens(tokens), fingerprints };
}

function sanitizeSuggestionForWrite(suggestion, context = {}) {
  const tokens = uniqueTokens(context.tokens ?? []);
  const fingerprints = context.fingerprints instanceof Set
    ? new Set(context.fingerprints)
    : hashTokens(context.fingerprints ?? []);
  const options = { tokens, fingerprints, bareNames: true };
  const labelResult = sanitizeStringWithTokens(suggestion?.label, options);
  const label = labelResult.value.trim();
  if (!label) return null;
  const descriptionResult = sanitizeStringWithTokens(suggestion?.description ?? '', options);
  const iconResult = sanitizeStringWithTokens(suggestion?.icon ?? '📌', options);
  const icon = iconResult.value.trim() && !iconResult.changed ? iconResult.value.trim() : '📌';
  const tagsResult = sanitizeTags(suggestion?.tags ?? [], options);
  const collected = uniqueTokens([
    ...labelResult.tokens,
    ...descriptionResult.tokens,
    ...tagsResult.tokens,
  ]);
  // Fail closed: if any generic PII pattern or known token still survives,
  // do not persist this suggestion at all.
  const finalFingerprints = new Set([...fingerprints, ...hashTokens([...tokens, ...collected])]);
  const finalOptions = { tokens: [...tokens, ...collected], fingerprints: finalFingerprints, bareNames: true };
  for (const field of [label, descriptionResult.value, ...tagsResult.tags]) {
    if (containsPotentialPii(field, finalOptions)) return null;
  }
  const node = {
    label,
    category: suggestion.category,
    description: descriptionResult.value.trim(),
    icon,
    tags: tagsResult.tags,
  };
  return { node, tokens: collected };
}

function sanitizeRequiredText(value, context, fieldName = 'text') {
  const result = sanitizeStringWithTokens(value, context);
  const cleaned = result.value.trim();
  if (!cleaned) {
    const error = new AIRequestError('AI_INVALID_RESPONSE');
    error.diagnostics = { stage: 'sanitization', path: fieldName, reason: 'empty after PII removal' };
    throw error;
  }
  return result;
}

function sanitizeDiscoveryResult(result, context = {}) {
  const tokens = uniqueTokens(context.tokens ?? []);
  const fingerprints = context.fingerprints instanceof Set
    ? new Set(context.fingerprints)
    : hashTokens(context.fingerprints ?? []);
  const options = { tokens, fingerprints, bareNames: true };
  const collected = [];

  const storedMatches = result.storedMatches.map((match, index) => {
    const reasons = match.reasons.map((reason, reasonIndex) => {
      const sanitized = sanitizeRequiredText(reason, options, `storedMatches[${index}].reasons[${reasonIndex}]`);
      collected.push(...sanitized.tokens);
      return sanitized.value.trim();
    });
    return { ...match, reasons };
  });

  const newCareers = [];
  for (const [index, career] of result.newCareers.entries()) {
    const title = sanitizeRequiredText(career.title, options, `newCareers[${index}].title`);
    const summary = sanitizeRequiredText(career.summary, options, `newCareers[${index}].summary`);
    collected.push(...title.tokens, ...summary.tokens);
    const matchingSkills = career.matchingSkills.map(skill => sanitizeStringWithTokens(skill, options).value);
    const additionalSkills = career.additionalSkills
      .map(skill => sanitizeStringWithTokens(skill, options).value.trim())
      .filter(Boolean);
    const reasons = career.reasons.map((reason, reasonIndex) => {
      const sanitized = sanitizeRequiredText(reason, options, `newCareers[${index}].reasons[${reasonIndex}]`);
      collected.push(...sanitized.tokens);
      return sanitized.value.trim();
    });
    const cleanTitle = title.value.trim();
    if (!cleanTitle || !summary.value.trim() || !reasons.length || !matchingSkills.length) continue;
    newCareers.push({
      ...career,
      title: cleanTitle,
      summary: summary.value.trim(),
      matchingSkills,
      additionalSkills,
      reasons,
    });
  }
  if (!storedMatches.length && !newCareers.length) throw new AIRequestError('AI_INVALID_RESPONSE');
  return {
    result: { storedMatches, newCareers },
    tokens: uniqueTokens(collected),
  };
}

module.exports = {
  GENERATED_POLICY_VERSION,
  INTERNAL_NODE_FIELDS,
  PUBLIC_BROWSE_FILTER,
  PUBLIC_READ_FILTER,
  isGeneratedNode,
  isReviewedGeneratedNode,
  stripInternalNodeFields,
  toPublicNode,
  nodeForAI,
  collectNodePiiContext,
  nodeFingerprints,
  sanitizeSuggestionForWrite,
  sanitizeDiscoveryResult,
};
