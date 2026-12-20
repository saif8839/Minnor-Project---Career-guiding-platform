const { ValidationError } = require('./validation');

function parseSearchQuery(q) {
  if (q === undefined) return '';
  if (typeof q !== 'string' || q.length > 100) {
    throw new ValidationError('q must be a string of at most 100 characters.');
  }
  return q.trim();
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

module.exports = { parseSearchQuery, escapeRegex };
