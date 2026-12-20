const { setTimeout: delay } = require('node:timers/promises');

class AIRequestError extends Error {
  constructor(timeout = false) {
    super(timeout ? 'AI request timed out. Please try again.' : 'AI service is temporarily unavailable. Please try again.');
    this.code = timeout ? 'AI_TIMEOUT' : 'AI_UNAVAILABLE';
    this.status = timeout ? 504 : 503;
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
        const timedOut = controller.signal.aborted ||
          ['AbortError', 'TimeoutError'].includes(error.name) ||
          ['ETIMEDOUT', 'ECONNABORTED'].includes(error.code) ||
          [408, 504].includes(Number(error.status));
        if (timedOut) throw new AIRequestError(true);
        const retryable = [429, 503].includes(Number(error.status));
        if (!retryable || attempt === 2) throw new AIRequestError();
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
