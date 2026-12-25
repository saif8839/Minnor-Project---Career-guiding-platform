const Node = require('../models/Node');
const { labelKey, transitions } = require('./aiOutput');
const { AIRequestError } = require('./aiRequest');
const { sanitizeSuggestionForWrite, collectNodePiiContext, toPublicNode } = require('./generatedContent');
const {
  GENERATED_POLICY_VERSION,
  hashTokens,
  uniqueTokens,
} = require('./pii');

async function generationIndexReady(production) {
  if (!production) await Node.init();
  try {
    const indexes = await Node.collection.indexes();
    return indexes.some(index => index.unique &&
      Object.keys(index.key).length === 2 && index.key.parentId === 1 && index.key.generatedKey === 1 &&
      Object.keys(index.partialFilterExpression ?? {}).length === 1 &&
      index.partialFilterExpression?.generatedKey?.$type === 'string');
  } catch (error) {
    if (error.code === 26) return false;
    throw error;
  }
}

const MAX_TREE_DEPTH = 6;
// A root node has depth 1; generated children may reach depth 6 (matching seeded paths).
async function expansionPolicy(parent) {
  const categories = transitions[parent.category];
  if (!categories?.length) return null;
  const excluded = [];
  let node = parent;
  for (let depth = 1; depth <= MAX_TREE_DEPTH; depth++) {
    if (!node) return null;
    excluded.push(labelKey(node.label));
    if (!node.parentId) return depth < MAX_TREE_DEPTH ? { categories, excluded } : null;
    node = await Node.findById(node.parentId).select('parentId label').lean();
  }
  return null;
}

// Collect hashed PII fingerprints from the parent and every generated
// ancestor, plus raw tokens extracted from any legacy parent's own fields.
async function lineageForParent(parent) {
  const tokens = [];
  const fingerprints = new Set();
  let node = parent;
  for (let depth = 0; depth < MAX_TREE_DEPTH && node; depth++) {
    const context = collectNodePiiContext(node);
    tokens.push(...context.tokens);
    for (const hash of context.fingerprints) fingerprints.add(hash);
    for (const hash of hashTokens(context.tokens)) fingerprints.add(hash);
    if (!node.parentId) break;
    node = await Node.findById(node.parentId)
      .select('parentId label description icon tags origin sensitiveTokenHashes')
      .lean();
  }
  return { tokens: uniqueTokens(tokens), fingerprints };
}

const LEGACY_SIBLING = { $or: [{ generatedKey: { $exists: false } }, { generatedKey: null }] };

async function insertGeneratedNodes(nodes, parentId, options = {}) {
  const origin = options.origin || (parentId ? 'expansion' : 'search');
  const contextTokens = uniqueTokens(options.tokens ?? []);
  const contextFingerprints = options.fingerprints instanceof Set
    ? new Set(options.fingerprints)
    : hashTokens(options.fingerprints ?? []);
  for (const hash of hashTokens(contextTokens)) contextFingerprints.add(hash);

  const sanitized = [];
  for (const node of nodes) {
    const result = sanitizeSuggestionForWrite(node, {
      tokens: contextTokens,
      fingerprints: contextFingerprints,
    });
    if (!result) continue;
    sanitized.push(result);
  }
  if (!sanitized.length) throw new AIRequestError('AI_INVALID_RESPONSE');

  // Reuse unmarked legacy siblings without backfilling a normalization key.
  const legacy = await Node.find({ parentId, ...LEGACY_SIBLING }).lean();
  const existing = new Map(legacy.map(node => [labelKey(node.label), node]));
  const inserted = await Promise.all(sanitized.map(async ({ node, tokens }) => {
    const generatedKey = labelKey(node.label);
    if (existing.has(generatedKey)) return existing.get(generatedKey);
    const tokenHashes = new Set(contextFingerprints);
    for (const hash of hashTokens([...contextTokens, ...tokens])) tokenHashes.add(hash);
    const now = new Date();
    const normalized = {
      ...node,
      generatedKey,
      reviewStatus: 'pending',
      safetyStatus: tokenHashes.size > contextFingerprints.size ? 'flagged' : 'auto_sanitized',
      sensitiveTokenHashes: [...tokenHashes].sort(),
      contentPolicyVersion: GENERATED_POLICY_VERSION,
      sanitizedAt: now,
    };
    const filter = { parentId, generatedKey };
    try {
      return await Node.findOneAndUpdate(filter, { $setOnInsert: {
        ...normalized, parentId, origin, createdAt: now, updatedAt: now,
      } }, { upsert: true, returnDocument: 'after', timestamps: false, runValidators: true }).lean();
    } catch (error) {
      if (error.code !== 11000) throw error;
      const winner = await Node.findOne(filter).lean();
      if (!winner) throw error;
      return winner;
    }
  }));

  // Never expose internal metadata. Pending generated nodes are returned only
  // through explicit generation responses (with scoped capability), not as
  // public-by-ID resources.
  return inserted
    .map(node => {
      if (!node) return null;
      if (node.origin === 'search' || node.origin === 'expansion') {
        return toPublicNode(node, { allowPending: true });
      }
      // Legacy curated sibling reuse: strip internal fields only.
      return toPublicNode(node);
    })
    .filter(Boolean);
}

module.exports = {
  MAX_TREE_DEPTH,
  insertGeneratedNodes,
  expansionPolicy,
  generationIndexReady,
  lineageForParent,
};
