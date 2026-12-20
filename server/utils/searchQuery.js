function parseSearchQuery(q) {
  if (q === undefined) return '';
  if (typeof q !== 'string' || q.length > 100) {
    const error = new Error('q must be a string of at most 100 characters.');
    error.status = 400;
    throw error;
  }
  return q.trim();
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

module.exports = { parseSearchQuery, escapeRegex };
