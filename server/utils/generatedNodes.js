const Node = require('../models/Node');
const { labelKey, transitions } = require('./aiOutput');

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

const LEGACY_SIBLING = { $or: [{ generatedKey: { $exists: false } }, { generatedKey: null }] };

async function insertGeneratedNodes(nodes, parentId) {
  // Reuse unmarked legacy siblings without backfilling a normalization key.
  const legacy = await Node.find({ parentId, ...LEGACY_SIBLING }).lean();
  const existing = new Map(legacy.map(node => [labelKey(node.label), node]));
  return Promise.all(nodes.map(async node => {
    const normalized = { ...node, generatedKey: node.generatedKey || labelKey(node.label) };
    if (existing.has(normalized.generatedKey)) return existing.get(normalized.generatedKey);
    const filter = { parentId, generatedKey: normalized.generatedKey };
    const now = new Date();
    try {
      return await Node.findOneAndUpdate(filter, { $setOnInsert: {
        ...normalized, parentId, origin: parentId ? 'expansion' : 'search', createdAt: now, updatedAt: now,
      } }, { upsert: true, returnDocument: 'after', timestamps: false, runValidators: true }).lean();
    } catch (error) {
      if (error.code !== 11000) throw error;
      const winner = await Node.findOne(filter).lean();
      if (!winner) throw error;
      return winner;
    }
  }));
}

module.exports = { MAX_TREE_DEPTH, insertGeneratedNodes, expansionPolicy, generationIndexReady };
