// Existing responses expose initials (or a short text avatar) rather than image files.
export function expertInitials(expert) {
  const avatar = typeof expert?.avatar === 'string' ? expert.avatar.trim() : '';
  if (avatar && avatar.length <= 3) return avatar.toUpperCase();

  const initials = (expert?.name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
  return initials || 'M';
}

// Uploads store the approving mentor's account id. Seeded/demonstration profiles have none.
export function expertProfileSource(expert) {
  return expert?.userId ? 'mentor' : 'demo';
}

export const PROFILE_SOURCE_LABELS = {
  demo: 'Demonstration profile',
  mentor: 'Approved mentor upload',
};

export function expertProfileLabel(expert) {
  return PROFILE_SOURCE_LABELS[expertProfileSource(expert)];
}
