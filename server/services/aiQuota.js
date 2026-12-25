const crypto = require('node:crypto');
const AiUsage = require('../models/AiUsage');
const { AIRequestError } = require('../utils/aiRequest');

const DEFAULT_QUOTA = {
  userLimit: 50,
  guestLimit: 15,
  globalLimit: 500,
  windowHours: 24,
};

// Unrelated test suites make many AI calls from one loopback address. Quota
// tests pass explicit AI_QUOTA_* values, so isolated tests stay deterministic
// while production/development defaults remain meaningful limits.
const TEST_QUOTA = {
  userLimit: 100_000,
  guestLimit: 100_000,
  globalLimit: 1_000_000,
  windowHours: 24,
};

function positiveInteger(value, fallback, name) {
  if (value === undefined || value === null || value === '') return fallback;
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 1) {
    throw new Error(`${name} must be a positive integer.`);
  }
  return parsed;
}

function quotaConfig(env = process.env) {
  const defaults = env.NODE_ENV === 'test' ? TEST_QUOTA : DEFAULT_QUOTA;
  const windowHours = positiveInteger(env.AI_QUOTA_WINDOW_HOURS, defaults.windowHours, 'AI_QUOTA_WINDOW_HOURS');
  return {
    userLimit: positiveInteger(env.AI_QUOTA_USER_LIMIT, defaults.userLimit, 'AI_QUOTA_USER_LIMIT'),
    guestLimit: positiveInteger(env.AI_QUOTA_GUEST_LIMIT, defaults.guestLimit, 'AI_QUOTA_GUEST_LIMIT'),
    globalLimit: positiveInteger(env.AI_QUOTA_GLOBAL_LIMIT, defaults.globalLimit, 'AI_QUOTA_GLOBAL_LIMIT'),
    windowHours,
    windowMs: windowHours * 3_600_000,
  };
}

// Authenticated users get an account-scoped counter; guests share a counter
// derived from a one-way hash of the client IP. No raw IP is persisted.
function quotaIdentity(req) {
  if (req.user?._id) return { type: 'user', scope: `user:${req.user._id}` };
  const address = req.ip || req.socket?.remoteAddress || 'unknown';
  const digest = crypto.createHash('sha256').update(String(address)).digest('hex').slice(0, 32);
  return { type: 'guest', scope: `guest:${digest}` };
}

// Atomically increment a counter; callers treat a returned value above the
// limit as rejected and decrement their own reservation. Concurrent requests
// therefore cannot all pass a shared limit.
async function incrementCounter(key, windowStart, expiresAt, now) {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const doc = await AiUsage.findOneAndUpdate(
        { _id: key },
        {
          $inc: { count: 1 },
          $setOnInsert: { windowStart, expiresAt },
          $set: { updatedAt: now },
        },
        { upsert: true, returnDocument: 'after' },
      );
      return doc?.count ?? 1;
    } catch (error) {
      // Two first requests can race to create the same counter document.
      if (error?.code === 11000) continue;
      throw error;
    }
  }
  throw new Error('Could not update AI quota.');
}

async function releaseCounter(key) {
  const result = await AiUsage.updateOne({ _id: key, count: { $gt: 0 } }, { $inc: { count: -1 } });
  // Remove counters that return to zero so rejected/abandoned reservations do
  // not accumulate empty documents. The count filter prevents removing a slot
  // reserved by a concurrent request between the decrement and cleanup.
  if (result.modifiedCount) await AiUsage.deleteOne({ _id: key, count: 0 });
}

/**
 * Reserve one provider-call slot for this request before any AI work begins.
 * Throws a sanitized AI_QUOTA_EXCEEDED error when the identity or global limit
 * is exhausted; a failed reservation is rolled back immediately.
 */
function quotaExceededError(nowMs, resetAtMs) {
  const error = new AIRequestError('AI_QUOTA_EXCEEDED');
  // Fixed-window reset time, expressed as whole seconds for Retry-After. No
  // quota counts, identities or window internals are exposed to the client.
  error.retryAfterSeconds = Math.max(1, Math.ceil((resetAtMs - nowMs) / 1000));
  return error;
}

async function reserveAiQuota(req, config = req.app.locals.aiQuota ?? quotaConfig(process.env)) {
  const now = new Date();
  const windowStartMs = Math.floor(now.getTime() / config.windowMs) * config.windowMs;
  const resetAtMs = windowStartMs + config.windowMs;
  const windowStart = new Date(windowStartMs);
  // Keep one extra window so in-flight requests and clock skew cannot drop a
  // counter early; MongoDB TTL cleanup is asynchronous.
  const expiresAt = new Date(windowStartMs + config.windowMs * 2);
  const prefix = `ai:${windowStartMs}:`;
  const identity = quotaIdentity(req);
  const identityLimit = identity.type === 'user' ? config.userLimit : config.guestLimit;
  const identityKey = `${prefix}${identity.scope}`;
  const identityCount = await incrementCounter(identityKey, windowStart, expiresAt, now);
  if (identityCount > identityLimit) {
    await releaseCounter(identityKey);
    throw quotaExceededError(now.getTime(), resetAtMs);
  }
  const globalKey = `${prefix}global`;
  const globalCount = await incrementCounter(globalKey, windowStart, expiresAt, now);
  if (globalCount > config.globalLimit) {
    await releaseCounter(globalKey);
    await releaseCounter(identityKey);
    throw quotaExceededError(now.getTime(), resetAtMs);
  }
}

module.exports = { DEFAULT_QUOTA, quotaConfig, reserveAiQuota, quotaIdentity };
