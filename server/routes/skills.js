const router = require('express').Router();
const Node = require('../models/Node');
const { generateSkillCareers } = require('../utils/ai');
const { validateSkillDiscovery, labelKey } = require('../utils/aiOutput');
const { isObjectId, validateFields, ValidationError } = require('../utils/validation');
const { limitGeneration } = require('../middleware/rateLimits');
const { optionalAuth } = require('../middleware/authMiddleware');
const { reserveAiQuota } = require('../services/aiQuota');
const { canAccessPendingGeneratedNode } = require('../utils/nodeAccess');
const {
  PUBLIC_READ_FILTER, toPublicNode, nodeForAI, collectNodePiiContext, sanitizeDiscoveryResult,
} = require('../utils/generatedContent');
const { uniqueTokens } = require('../utils/pii');

const MAX_SELECTED_SKILLS = 8;
const MAX_CANDIDATE_JOBS = 80;
const MAX_STORED_MATCHES = 10;
const MAX_AI_MATCHES = 5;
// Internal policy/lineage metadata needed by `nodeForAI` and PII context
// collection. These fields are never serialized by the skills endpoints; the
// public text itself always comes from `toPublicNode`.
const INTERNAL_METADATA_FIELDS = [
  'contentPolicyVersion', 'sensitiveTokenHashes', 'sanitizedAt',
  'quarantined', 'quarantinedAt', 'quarantineReason',
];

function withInternalMetadata(raw, safe) {
  if (!raw || !safe) return safe;
  const copy = { ...safe };
  for (const field of INTERNAL_METADATA_FIELDS) {
    if (raw[field] !== undefined) copy[field] = raw[field];
  }
  return copy;
}

async function loadSelection(body, req) {
  validateFields(body ?? {}, ['skillIds']);
  const { skillIds } = body ?? {};
  if (!Array.isArray(skillIds) || skillIds.length < 1 || skillIds.length > MAX_SELECTED_SKILLS ||
    !skillIds.every(isObjectId)) {
    throw new ValidationError(`Select 1 to ${MAX_SELECTED_SKILLS} valid skill IDs.`, 'INVALID_SKILLS');
  }
  const ids = skillIds.map(id => id.toLowerCase());
  if (new Set(ids).size !== ids.length) {
    throw new ValidationError('Skill selection contains a repeated skill.', 'INVALID_SKILLS');
  }
  const found = await Node.find({ _id: { $in: ids } })
    .select('label category description parentId icon tags origin contentPolicyVersion reviewStatus quarantined sensitiveTokenHashes')
    .lean();
  if (found.length !== ids.length) {
    throw new ValidationError('One or more selected skills were not found.', 'SKILL_NOT_FOUND');
  }
  if (found.some(node => node.category !== 'skill')) {
    throw new ValidationError('Only skill nodes can be selected.', 'INVALID_SKILLS');
  }
  const byId = new Map();
  for (const node of found) {
    const allowPending = canAccessPendingGeneratedNode(node._id, req);
    const safe = toPublicNode(node, { allowPending });
    if (safe) byId.set(String(safe._id), withInternalMetadata(node, safe));
  }
  if (ids.some(id => !byId.has(id))) {
    throw new ValidationError('One or more selected skills were not found.', 'SKILL_NOT_FOUND');
  }
  return ids.map(id => byId.get(id));
}

async function loadJobs() {
  const jobFields = 'label description parentId icon tags origin contentPolicyVersion reviewStatus quarantined sensitiveTokenHashes';
  const childFields = 'label category parentId icon tags origin contentPolicyVersion reviewStatus quarantined sensitiveTokenHashes';
  const rawJobs = await Node.find({ ...PUBLIC_READ_FILTER, category: 'job' }).sort({ label: 1 })
    .limit(MAX_CANDIDATE_JOBS).select(jobFields).lean();
  const jobs = rawJobs
    .map(node => withInternalMetadata(node, toPublicNode(node)))
    .filter(Boolean);
  const rawChildren = await Node.find({
    ...PUBLIC_READ_FILTER,
    parentId: { $in: jobs.map(job => job._id) },
    category: 'skill',
  }).sort({ label: 1 }).select(childFields).lean();
  const children = rawChildren
    .map(node => withInternalMetadata(node, toPublicNode(node)))
    .filter(Boolean);
  const byParent = new Map();
  for (const child of children) {
    const key = String(child.parentId);
    if (!byParent.has(key)) byParent.set(key, []);
    byParent.get(key).push(child);
  }
  return jobs.map(job => ({ ...job, skills: byParent.get(String(job._id)) ?? [] }));
}

// Provider copies of selected skills and candidate jobs are sanitized even
// when an older unmarked legacy record is being browsed as-is.
function providerSelection(selected, jobs) {
  return {
    selected: selected.map(nodeForAI).filter(Boolean),
    jobs: jobs.map(job => {
      const safe = nodeForAI(job) ?? {};
      return { ...safe, skills: (job.skills ?? []).map(skill => nodeForAI(skill)).filter(Boolean) };
    }),
  };
}

function selectionPiiContext(selected, jobs) {
  const tokens = [];
  const fingerprints = new Set();
  const all = [...selected];
  for (const job of jobs) all.push(job, ...(job.skills ?? []));
  for (const node of all) {
    const context = collectNodePiiContext(node);
    tokens.push(...context.tokens);
    for (const fingerprint of context.fingerprints) fingerprints.add(fingerprint);
  }
  return { tokens: uniqueTokens(tokens), fingerprints };
}

const brief = node => ({ _id: node._id, label: node.label });
const briefJob = job => ({
  _id: job._id, label: job.label, category: job.category,
  description: job.description, parentId: job.parentId,
});

function coverageLevel(matched, total) {
  if (matched >= total) return 'strong';
  if (matched > 1) return 'combined';
  if (matched === 1) return 'partial';
  return 'none';
}

function coverage(matched, total) {
  return { matched, total, level: coverageLevel(matched, total) };
}

// Coverage counts selected skills, not stored child rows: a selected skill is
// covered by an exact stored link or by an equal normalized label.
function coverageForSelected(selected, job) {
  const childIds = new Set((job.skills ?? []).map(skill => String(skill._id)));
  const childLabels = new Set((job.skills ?? []).map(skill => labelKey(skill.label)));
  const matched = selected.filter(skill =>
    childIds.has(String(skill._id)) || childLabels.has(labelKey(skill.label))).length;
  return coverage(matched, selected.length);
}

function coverageForLabels(selected, labels) {
  const keys = new Set((labels ?? []).map(labelKey));
  return coverage(selected.filter(skill => keys.has(labelKey(skill.label))).length, selected.length);
}

// Exact links are skill records whose stored parent is this job. Label matches
// are equivalent skill names stored under a different branch: related, but not
// a stored link from the selected skill.
function classifyJob(job, selected) {
  const selectedIds = new Set(selected.map(skill => String(skill._id)));
  const selectedLabels = new Set(selected.map(skill => labelKey(skill.label)));
  const exactMatchingSkills = [];
  const labelMatchingSkills = [];
  const additionalSkills = [];
  for (const skill of job.skills ?? []) {
    if (selectedIds.has(String(skill._id))) exactMatchingSkills.push(brief(skill));
    else if (selectedLabels.has(labelKey(skill.label))) labelMatchingSkills.push(brief(skill));
    else additionalSkills.push(brief(skill));
  }
  if (!exactMatchingSkills.length && !labelMatchingSkills.length) return null;
  const reasons = [];
  if (exactMatchingSkills.length) {
    reasons.push(`Stored link: this career is the direct parent of ${exactMatchingSkills.map(skill => skill.label).join(', ')}.`);
  }
  if (labelMatchingSkills.length) {
    reasons.push(`Shared label only: ${labelMatchingSkills.map(skill => skill.label).join(', ')} also appear under this career in another branch. This is label-based relevance, not a stored link from your selected skill.`);
  }
  if (additionalSkills.length) {
    reasons.push(`${additionalSkills.length} additional stored skill${additionalSkills.length === 1 ? '' : 's'} to explore.`);
  }
  return {
    job: briefJob(job),
    relationship: exactMatchingSkills.length ? 'stored-link' : 'label-only',
    coverage: coverageForSelected(selected, job),
    exactMatchingSkills,
    labelMatchingSkills,
    additionalSkills,
    reasons,
  };
}

function matchJobs(jobs, selected, allowedIds, rankById) {
  const matches = [];
  for (const job of jobs) {
    if (allowedIds && !allowedIds.has(String(job._id))) continue;
    const match = classifyJob(job, selected);
    if (match) matches.push(match);
  }
  return matches.sort((a, b) => {
    // Coverage always wins; AI rank only breaks ties when both sides have one.
    const coverageDiff = b.coverage.matched - a.coverage.matched;
    if (coverageDiff) return coverageDiff;
    if (rankById) {
      const rankA = rankById.get(String(a.job._id));
      const rankB = rankById.get(String(b.job._id));
      if (rankA !== undefined && rankB !== undefined && rankA !== rankB) return rankA - rankB;
    }
    if (a.relationship !== b.relationship) return a.relationship === 'stored-link' ? -1 : 1;
    return b.exactMatchingSkills.length - a.exactMatchingSkills.length ||
      b.labelMatchingSkills.length - a.labelMatchingSkills.length ||
      a.job.label.localeCompare(b.job.label);
  });
}

// Stored-only matching. Every relationship here comes from parentId links or
// an equal normalized label, never from model output.
router.post('/matches', async (req, res) => {
  const selected = await loadSelection(req.body, req);
  const jobs = await loadJobs();
  const matches = matchJobs(jobs, selected).slice(0, MAX_STORED_MATCHES);
  const exactIds = new Set(matches.flatMap(match => match.exactMatchingSkills.map(skill => String(skill._id))));
  res.json({
    source: 'stored',
    selectedSkills: selected.map(skill => ({ ...brief(skill), category: 'skill' })),
    matches,
    unmatchedSkills: selected.filter(skill => !exactIds.has(String(skill._id))).map(brief),
  });
});

// Explicit AI discovery. The model may rank stored jobs and propose new titles,
// but only stored job IDs and selected-skill labels are trusted afterwards.
router.post('/discover', optionalAuth, limitGeneration, async (req, res) => {
  const selected = await loadSelection(req.body, req);
  const jobs = await loadJobs();
  const key = `skill-discovery:${selected.map(skill => String(skill._id)).sort().join(',')}`;
  const result = await req.app.locals.generate(key, async () => {
    const providerCopy = providerSelection(selected, jobs);
    const validated = validateSkillDiscovery(
      await generateSkillCareers(providerCopy.selected, providerCopy.jobs),
      selected,
      jobs,
    );
    const sanitized = sanitizeDiscoveryResult(validated, selectionPiiContext(selected, jobs));
    return sanitized.result;
  }, () => reserveAiQuota(req));
  const allowed = new Set(result.storedMatches.map(match => match.jobId));
  const reasonsById = new Map(result.storedMatches.map(match => [match.jobId, match.reasons]));
  const rankById = new Map(result.storedMatches.map((match, index) => [match.jobId, index]));
  const storedMatches = matchJobs(jobs, selected, allowed, rankById).slice(0, MAX_AI_MATCHES).map(match => ({
    ...match,
    reasons: [...(reasonsById.get(String(match.job._id)) ?? []), ...match.reasons],
  }));
  const newCareers = result.newCareers.map((career, index) => ({
    ...career,
    coverage: coverageForLabels(selected, career.matchingSkills),
    verified: false,
    rank: index,
  })).sort((a, b) =>
    b.coverage.matched - a.coverage.matched || a.rank - b.rank)
    .map(({ rank, ...career }) => career);
  res.json({
    source: 'ai',
    selectedSkills: selected.map(skill => ({ ...brief(skill), category: 'skill' })),
    storedMatches,
    newCareers,
  });
});

module.exports = router;
module.exports.MAX_SELECTED_SKILLS = MAX_SELECTED_SKILLS;
