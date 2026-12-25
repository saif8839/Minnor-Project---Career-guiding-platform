const router = require('express').Router();
const Node = require('../models/Node');
const { escapeRegex } = require('../utils/searchQuery');
const { ValidationError } = require('../utils/validation');
const { PUBLIC_BROWSE_FILTER, toPublicNode } = require('../utils/generatedContent');

const DEFAULT_LIMIT = 8;
const MAX_LIMIT = 20;
const MAX_PAGE = 100;

const STARTING_CATEGORIES = {
  education: { label: 'Education', filter: { parentId: null } },
  degrees: { label: 'Degrees', filter: { category: 'branch' } },
  subjects: { label: 'Subjects', filter: { category: 'subject' } },
  skills: { label: 'Skills', filter: { category: 'skill' } },
  careers: { label: 'Careers', filter: { category: 'job' } },
};

const INTERESTS = {
  technology: {
    label: 'Technology & Computers',
    terms: ['technology', 'computer', 'software', 'programming', 'data', 'web', 'digital', 'cyber', 'AI', 'machine learning', 'developer', 'cloud', 'network'],
  },
  engineering: {
    label: 'Engineering',
    terms: ['engineering', 'mechanical', 'civil', 'electrical', 'electronics', 'aerospace', 'automobile', 'robotics', 'structural', 'manufacturing'],
  },
  healthcare: {
    label: 'Healthcare & Medicine',
    terms: ['health', 'medical', 'medicine', 'doctor', 'nurse', 'surgery', 'dental', 'pharmacy', 'physiotherapy', 'biology', 'clinical'],
  },
  business: {
    label: 'Business & Finance',
    terms: ['business', 'finance', 'commerce', 'accounting', 'economics', 'marketing', 'management', 'entrepreneur', 'banking', 'investment', 'tax'],
  },
  creative: {
    label: 'Creative Arts & Design',
    terms: ['art', 'design', 'creative', 'drawing', 'animation', 'fashion', 'photography', 'architecture', 'graphic', 'UI', 'UX'],
  },
  law: {
    label: 'Law & Public Services',
    terms: ['law', 'legal', 'lawyer', 'justice', 'civil services', 'government', 'policy', 'administration', 'defence', 'police', 'public'],
  },
  education: {
    label: 'Education & Research',
    terms: ['education', 'teaching', 'teacher', 'research', 'professor', 'academic', 'science', 'training', 'curriculum'],
  },
  agriculture: {
    label: 'Agriculture & Environment',
    terms: ['agriculture', 'environment', 'farming', 'crop', 'soil', 'horticulture', 'forestry', 'sustainability', 'climate', 'ecology'],
  },
  media: {
    label: 'Media & Entertainment',
    terms: ['media', 'film', 'entertainment', 'journalism', 'animation', 'gaming', 'content', 'broadcast', 'video', 'music'],
  },
  sports: {
    label: 'Sports & Fitness',
    terms: ['sports', 'fitness', 'physical', 'athletics', 'coach', 'gym', 'recreation'],
  },
  trades: {
    label: 'Trades & Vocational Careers',
    terms: ['trade', 'vocational', 'technician', 'electrician', 'plumber', 'carpenter', 'welding', 'mechanic', 'diploma', 'ITI'],
  },
};

function positiveInteger(value, name, { fallback, min, max }) {
  if (value === undefined) return fallback;
  if (!/^\d+$/.test(String(value))) throw new ValidationError(`Invalid ${name}.`, 'INVALID_PAGINATION');
  const number = Number(value);
  if (number < min || number > max) throw new ValidationError(`Invalid ${name}.`, 'INVALID_PAGINATION');
  return number;
}

router.get('/interests', (req, res) => {
  res.json(Object.entries(INTERESTS).map(([id, interest]) => ({ id, label: interest.label })));
});

// Weighted keyword matching keeps short terms such as "AI" from matching inside
// unrelated words and puts label/tag relevance ahead of incidental descriptions.
async function interestResults(interest, page, limit) {
  const terms = [...new Set(INTERESTS[interest].terms.map(term => term.toLowerCase()))];
  const combined = terms.map(term => `\\b${escapeRegex(term)}\\b`).join('|');
  const combinedRegex = new RegExp(combined, 'i');
  const tagMatch = regex => ({
    $anyElementTrue: {
      $map: {
        input: { $ifNull: ['$tags', []] },
        as: 'tag',
        in: { $regexMatch: { input: '$$tag', regex, options: 'i' } },
      },
    },
  });
  const termRegex = { $concat: ['\\b', '$$term', '\\b'] };
  const [result] = await Node.aggregate([
    {
      $match: {
        $and: [
          PUBLIC_BROWSE_FILTER,
          { $or: [{ label: combinedRegex }, { tags: combinedRegex }, { description: combinedRegex }] },
        ],
      },
    },
    {
      $addFields: {
        discoveryScore: {
          $add: [
            { $cond: [{ $regexMatch: { input: '$label', regex: combined, options: 'i' } }, 4, 0] },
            { $cond: [tagMatch(combined), 3, 0] },
            { $cond: [{ $regexMatch: { input: '$description', regex: combined, options: 'i' } }, 1, 0] },
          ],
        },
        matchedTerms: {
          $filter: {
            input: terms,
            as: 'term',
            cond: {
              $or: [
                { $regexMatch: { input: '$label', regex: termRegex, options: 'i' } },
                tagMatch(termRegex),
                { $regexMatch: { input: '$description', regex: termRegex, options: 'i' } },
              ],
            },
          },
        },
      },
    },
    {
      $facet: {
        total: [{ $count: 'count' }],
        items: [
          { $sort: { discoveryScore: -1, label: 1, _id: 1 } },
          { $skip: (page - 1) * limit },
          { $limit: limit },
          {
            $project: {
              label: 1, description: 1, icon: 1, category: 1, tags: 1, parentId: 1, matchedTerms: 1,
              origin: 1, contentPolicyVersion: 1, reviewStatus: 1, quarantined: 1, sensitiveTokenHashes: 1,
            },
          },
        ],
      },
    },
  ]);
  const rows = (result?.items ?? []).map(toPublicNode).filter(Boolean);
  return { total: result?.total?.[0]?.count ?? 0, rows };
}

// Stored starting points only. AI suggestions use the separate explicit search action.
router.get('/', async (req, res) => {
  const { category, interest } = req.query;
  if (category !== undefined && interest !== undefined) {
    throw new ValidationError('Choose either a category or an interest.', 'INVALID_DISCOVERY_FILTER');
  }
  if (interest !== undefined && !Object.hasOwn(INTERESTS, interest)) {
    throw new ValidationError('Unknown interest area.', 'INVALID_INTEREST');
  }
  const categoryId = interest === undefined ? (category ?? 'education') : null;
  if (categoryId !== null && !Object.hasOwn(STARTING_CATEGORIES, categoryId)) {
    throw new ValidationError('Unknown starting category.', 'INVALID_CATEGORY');
  }
  const page = positiveInteger(req.query.page, 'page', { fallback: 1, min: 1, max: MAX_PAGE });
  const limit = positiveInteger(req.query.limit, 'limit', { fallback: DEFAULT_LIMIT, min: 1, max: MAX_LIMIT });

  let total;
  let rows;
  if (interest !== undefined) {
    ({ total, rows } = await interestResults(interest, page, limit));
  } else {
    const filter = { ...PUBLIC_BROWSE_FILTER, ...STARTING_CATEGORIES[categoryId].filter };
    total = await Node.countDocuments(filter);
    const docs = await Node.find(filter)
      .sort({ label: 1, _id: 1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .select('label description icon category tags parentId origin contentPolicyVersion reviewStatus quarantined sensitiveTokenHashes')
      .lean();
    rows = docs.map(toPublicNode).filter(Boolean);
  }
  const parentIds = [...new Set(rows.map(row => row.parentId).filter(Boolean).map(String))];
  const parents = parentIds.length
    ? await Node.find({ _id: { $in: parentIds } })
      .select('label category description icon tags origin contentPolicyVersion reviewStatus quarantined sensitiveTokenHashes')
      .lean()
    : [];
  const parentById = new Map();
  for (const parent of parents) {
    const safe = toPublicNode(parent);
    if (safe) parentById.set(String(safe._id), { _id: safe._id, label: safe.label, category: safe.category });
  }
  const items = rows.map(row => ({
    ...row,
    parent: row.parentId ? parentById.get(String(row.parentId)) ?? null : null,
  }));

  res.json({
    category: categoryId,
    categoryLabel: categoryId === null ? null : STARTING_CATEGORIES[categoryId].label,
    interest: interest === undefined ? null : { id: interest, label: INTERESTS[interest].label },
    page,
    limit,
    total,
    hasMore: page * limit < total,
    items,
  });
});

module.exports = router;
module.exports.STARTING_CATEGORIES = STARTING_CATEGORIES;
module.exports.INTERESTS = INTERESTS;
