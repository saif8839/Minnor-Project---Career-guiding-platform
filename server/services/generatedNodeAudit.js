const Node = require('../models/Node');
const {
  GENERATED_POLICY_VERSION,
  toPublicNode,
} = require('../utils/generatedContent');
const { sanitizeStringWithTokens } = require('../utils/pii');

const GENERATED_ORIGINS = ['search', 'expansion'];
const REASON = /^[a-z0-9_]{1,40}$/;

// Audit generated nodes without returning or logging their text. The report
// contains identifiers and boolean/count metadata only.
function inspectGeneratedNode(node) {
  const fingerprints = new Set(Array.isArray(node.sensitiveTokenHashes) ? node.sensitiveTokenHashes : []);
  const options = { fingerprints, bareNames: true };
  const label = sanitizeStringWithTokens(node.label ?? '', options);
  const description = sanitizeStringWithTokens(node.description ?? '', options);
  const icon = sanitizeStringWithTokens(node.icon ?? '', options);
  const tags = Array.isArray(node.tags) ? node.tags : [];
  const tagsChanged = tags.some(tag => typeof tag === 'string' && sanitizeStringWithTokens(tag, options).changed);
  const potentialPii = Boolean(label.changed || description.changed || icon.changed || tagsChanged);
  const reviewed = node.reviewStatus === 'approved' && node.quarantined !== true && node.contentPolicyVersion === GENERATED_POLICY_VERSION;
  return {
    id: String(node._id),
    origin: node.origin,
    category: node.category ?? null,
    parentId: node.parentId ? String(node.parentId) : null,
    contentPolicyVersion: node.contentPolicyVersion ?? null,
    reviewStatus: node.reviewStatus ?? null,
    safetyStatus: node.safetyStatus ?? null,
    reviewed,
    quarantined: node.quarantined === true,
    potentialPii,
    publiclyVisible: reviewed && toPublicNode(node) !== null,
  };
}

function normalizeIds(ids) {
  const validIds = [...new Set((ids ?? []).map(id => String(id).toLowerCase()).filter(id => /^[a-f0-9]{24}$/.test(id)))];
  if (validIds.length !== new Set((ids ?? []).map(id => String(id).toLowerCase())).size) {
    throw new Error('One or more node IDs are invalid.');
  }
  return validIds;
}

async function auditGeneratedNodes() {
  const nodes = await Node.find({ origin: { $in: GENERATED_ORIGINS } })
    .select('label description icon category tags parentId origin contentPolicyVersion reviewStatus safetyStatus quarantined sensitiveTokenHashes')
    .sort({ createdAt: 1, _id: 1 })
    .lean();
  const items = nodes.map(inspectGeneratedNode);
  const count = predicate => items.filter(predicate).length;
  return {
    generatedPolicyVersion: GENERATED_POLICY_VERSION,
    scanned: items.length,
    byOrigin: { search: count(item => item.origin === 'search'), expansion: count(item => item.origin === 'expansion') },
    pending: count(item => item.reviewStatus === 'pending'),
    approved: count(item => item.reviewStatus === 'approved'),
    rejected: count(item => item.reviewStatus === 'rejected'),
    reviewed: count(item => item.reviewed),
    unreviewed: count(item => !item.reviewed),
    quarantined: count(item => item.quarantined),
    withPotentialPii: count(item => item.potentialPii),
    publiclyVisible: count(item => item.publiclyVisible),
    items,
  };
}

// Additive, non-destructive quarantine. Never deletes/edits content.
async function quarantineGeneratedNodes(ids, { dryRun = true, reason = 'operator_review', now = new Date() } = {}) {
  const validIds = normalizeIds(ids);
  const safeReason = REASON.test(reason) ? reason : 'operator_review';
  const matches = await Node.find({ _id: { $in: validIds }, origin: { $in: GENERATED_ORIGINS } }).select('_id').lean();
  const matchedIds = matches.map(node => String(node._id));
  if (dryRun || !matchedIds.length) return { dryRun, matched: matchedIds.length, modified: 0, ids: matchedIds };
  const result = await Node.updateMany(
    { _id: { $in: matchedIds }, origin: { $in: GENERATED_ORIGINS } },
    { $set: { quarantined: true, quarantinedAt: now, quarantineReason: safeReason, reviewStatus: 'rejected' } },
  );
  return { dryRun: false, matched: matchedIds.length, modified: result.modifiedCount, ids: matchedIds };
}

// Explicit operator approval. Only non-quarantined generated nodes can be
// approved, and approval is never automatic.
async function approveGeneratedNodes(ids, { dryRun = true, now = new Date() } = {}) {
  const validIds = normalizeIds(ids);
  const matches = await Node.find({
    _id: { $in: validIds }, origin: { $in: GENERATED_ORIGINS }, quarantined: { $ne: true },
    contentPolicyVersion: GENERATED_POLICY_VERSION,
  }).select('_id reviewStatus').lean();
  const matchedIds = matches.map(node => String(node._id));
  if (dryRun || !matchedIds.length) return { dryRun, matched: matchedIds.length, modified: 0, ids: matchedIds };
  const result = await Node.updateMany(
    { _id: { $in: matchedIds }, origin: { $in: GENERATED_ORIGINS }, quarantined: { $ne: true } },
    { $set: { reviewStatus: 'approved', approvedAt: now } },
  );
  return { dryRun: false, matched: matchedIds.length, modified: result.modifiedCount, ids: matchedIds };
}

module.exports = {
  GENERATED_ORIGINS,
  inspectGeneratedNode,
  auditGeneratedNodes,
  quarantineGeneratedNodes,
  approveGeneratedNodes,
};
