const { rateLimit } = require('express-rate-limit');

function createLimit(identifier, value, defaultLimit, minutes) {
  const limit = Number(value ?? defaultLimit);
  if (!Number.isSafeInteger(limit) || limit < 1) {
    throw new Error(`Invalid ${identifier} rate limit.`);
  }
  return rateLimit({
    identifier,
    windowMs: minutes * 60_000,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler(req, res) {
      const retryAfter = Number(res.get('Retry-After'));
      res.status(429).json({
        error: `Too many ${identifier} requests. Retry in ${retryAfter} seconds.`,
        code: 'RATE_LIMITED',
        retryAfter,
      });
    },
  });
}

// The same per-app generation budget is shared by search, expansion and summaries.
function limitGeneration(req, res, next) {
  return req.app.locals.aiLimiter(req, res, next);
}

module.exports = { createLimit, limitGeneration };
