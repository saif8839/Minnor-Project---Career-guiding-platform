const { setTimeout: delay } = require('node:timers/promises');

class AIRequestError extends Error {
  constructor(reason = 'AI_UNAVAILABLE') {
    const code = reason === true ? 'AI_TIMEOUT' : reason || 'AI_UNAVAILABLE';
    const errors = {
      AI_TIMEOUT: [504, 'AI request timed out. Please try again.'],
      AI_AUTH_FAILED: [503, 'AI is unavailable because the provider credentials are not accepted.'],
      AI_RATE_LIMITED: [503, 'The AI provider is busy. Try again later.'],
      AI_INVALID_RESPONSE: [502, 'AI returned unusable suggestions. Please try again.'],
      AI_UNAVAILABLE: [503, 'AI service is temporarily unavailable. Please try again.'],
    };
    super(errors[code][1]);
    this.code = code;
    this.status = errors[code][0];
  }
}

// One deadline covers all attempts and retry delays, independent of SDK retries.
async function requestAI(generate, { timeoutMs = 30000, retryDelayMs = 1000 } = {}) {
  const controller = new AbortController();
  let timer;
  const deadline = new Promise((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new AIRequestError(true));
    }, timeoutMs);
  });
  const work = async () => {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        return await generate(controller.signal);
      } catch (error) {
        if (error instanceof AIRequestError) throw error;
        const status = Number(error.status);
        if (status === 401 || status === 403) throw new AIRequestError('AI_AUTH_FAILED');
        const timedOut = controller.signal.aborted ||
          ['AbortError', 'TimeoutError'].includes(error.name) ||
          ['ETIMEDOUT', 'ECONNABORTED'].includes(error.code) ||
          [408, 504].includes(Number(error.status));
        if (timedOut) throw new AIRequestError(true);
        const retryable = [429, 503].includes(status);
        if (!retryable || attempt === 2) throw new AIRequestError(status === 429 ? 'AI_RATE_LIMITED' : 'AI_UNAVAILABLE');
        await delay(retryDelayMs * (2 ** attempt), undefined, { signal: controller.signal });
      }
    }
  };
  try {
    return await Promise.race([work(), deadline]);
  } catch (error) {
    if (error instanceof AIRequestError) throw error;
    throw new AIRequestError(controller.signal.aborted);
  } finally {
    clearTimeout(timer);
  }
}

module.exports = { requestAI, AIRequestError };
