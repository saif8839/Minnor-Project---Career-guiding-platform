const { setTimeout: delay } = require('node:timers/promises');

class AIRequestError extends Error {
  constructor(reason = 'AI_UNAVAILABLE') {
    const code = reason === true ? 'AI_TIMEOUT' : reason || 'AI_UNAVAILABLE';
    const errors = {
      AI_TIMEOUT: [504, 'AI request timed out. Please try again.'],
      AI_AUTH_FAILED: [503, 'AI is unavailable because the provider credentials are not accepted.'],
      AI_BILLING_REQUIRED: [503, 'AI is unavailable because the provider account requires billing or has no free-tier access.'],
      AI_RATE_LIMITED: [503, 'The AI provider is busy. Try again later.'],
      AI_QUOTA_EXCEEDED: [429, 'AI request limit reached. Try again later.'],
      AI_INVALID_RESPONSE: [502, 'AI returned unusable suggestions. Please try again.'],
      AI_UNAVAILABLE: [503, 'AI service is temporarily unavailable. Please try again.'],
    };
    const safeCode = Object.hasOwn(errors, code) ? code : 'AI_UNAVAILABLE';
    super(errors[safeCode][1]);
    this.code = safeCode;
    this.status = errors[safeCode][0];
  }
}

const BILLING_PATTERN = /billing|payment required|paid tier|free tier|free-tier|insufficient[_ ]quota|spend limit|credit balance|upgrade to/i;
const AI_REQUEST_DEADLINE_MS = 30000;

function isBillingError(error) {
  if (error?.billing === true) return true;
  const status = Number(error?.status);
  if (status === 402) return true;
  if (status !== 403 && status !== 400) return false;
  return BILLING_PATTERN.test(`${error?.code ?? ''} ${error?.message ?? ''}`);
}

// One deadline covers all attempts and retry delays, independent of SDK retries.
async function requestAI(generate, { timeoutMs = AI_REQUEST_DEADLINE_MS, retryDelayMs = 1000 } = {}) {
  const controller = new AbortController();
  let timer;
  const deadline = new Promise((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new AIRequestError(true));
    }, timeoutMs);
  });
  const work = async () => {
    let attempts = 0;
    const attach = (aiError, providerStatus) => {
      if (aiError.attempts === undefined) aiError.attempts = attempts;
      if (providerStatus !== undefined && aiError.providerStatus === undefined) aiError.providerStatus = providerStatus;
      return aiError;
    };
    for (let attempt = 0; attempt < 3; attempt++) {
      attempts++;
      try {
        return await generate(controller.signal);
      } catch (error) {
        if (error instanceof AIRequestError) throw attach(error);
        const status = Number(error.status);
        const providerStatus = Number.isFinite(status) && status > 0 ? status : undefined;
        if (isBillingError(error)) throw attach(new AIRequestError('AI_BILLING_REQUIRED'), providerStatus);
        if (status === 401 || status === 403) throw attach(new AIRequestError('AI_AUTH_FAILED'), providerStatus);
        const timedOut = controller.signal.aborted ||
          ['AbortError', 'TimeoutError'].includes(error.name) ||
          ['ETIMEDOUT', 'ECONNABORTED', 'UND_ERR_HEADERS_TIMEOUT', 'UND_ERR_BODY_TIMEOUT'].includes(error.code) ||
          [408, 504].includes(status);
        if (timedOut) throw attach(new AIRequestError(true), providerStatus);
        const retryable = [429, 503].includes(status);
        if (!retryable || attempt === 2) {
          throw attach(new AIRequestError(status === 429 ? 'AI_RATE_LIMITED' : 'AI_UNAVAILABLE'), providerStatus);
        }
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

module.exports = { requestAI, AIRequestError, isBillingError, AI_REQUEST_DEADLINE_MS };
