export const COVERAGE_GROUPS = [
  { id: 'strong', title: 'Strong matches', description: 'All selected skills are represented.' },
  { id: 'combined', title: 'Combined matches', description: 'More than one selected skill is represented.' },
  { id: 'partial', title: 'Partial matches', description: 'One selected skill is represented.' },
];

export const isVerifiedStoredRelationship = match => match?.relationship === 'stored-link';

export function coverageLabel(coverage) {
  if (!coverage) return '';
  const total = Number(coverage.total) || 0;
  return `${coverage.matched} of ${total} selected skill${total === 1 ? '' : 's'}`;
}

// Coverage groups always render in strength order; the server has already
// sorted within each group by coverage and then contextual relevance.
export function groupByCoverage(items = []) {
  const groups = COVERAGE_GROUPS.map(group => ({
    ...group,
    items: items.filter(item => item?.coverage?.level === group.id),
  })).filter(group => group.items.length);
  const known = new Set(COVERAGE_GROUPS.map(group => group.id));
  const rest = items.filter(item => !known.has(item?.coverage?.level));
  if (rest.length) {
    groups.push({ id: 'other', title: 'More matches', description: 'Additional relevant careers.', items: rest });
  }
  return groups;
}
