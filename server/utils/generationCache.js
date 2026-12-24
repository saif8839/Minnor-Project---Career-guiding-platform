const { AIRequestError } = require('./aiRequest');

// Cache only completed successes. Keep active promises separate so eviction never
// starts a second provider call while the first one is still running.
function createGenerationCache({ capacity = 128, ttlMs = 300_000, now = Date.now } = {}) {
  const entries = new Map();
  const pending = new Map();
  // `beforeWork` runs only when this call starts new provider work: never for a
  // cache hit and never for a second caller joining an in-flight request.
  return function generate(key, work, beforeWork) {
    const hit = entries.get(key);
    entries.delete(key);
    if (hit && hit.expires > now()) {
      entries.set(key, hit);
      return Promise.resolve(hit.value);
    }
    if (pending.has(key)) return pending.get(key);
    if (pending.size >= capacity) return Promise.reject(new AIRequestError('AI_RATE_LIMITED'));
    const started = beforeWork
      ? Promise.resolve().then(() => beforeWork()).then(work)
      : Promise.resolve().then(work);
    const result = started.then(value => {
      entries.set(key, { value, expires: now() + ttlMs });
      if (entries.size > capacity) entries.delete(entries.keys().next().value);
      return value;
    }).finally(() => pending.delete(key));
    pending.set(key, result);
    return result;
  };
}

module.exports = { createGenerationCache };
