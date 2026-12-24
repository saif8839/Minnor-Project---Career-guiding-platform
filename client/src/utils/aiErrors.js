const AI_ERRORS = {
  AI_AUTH_FAILED: {
    title: 'AI credentials rejected',
    short: 'AI sign-in failed',
    detail: 'The AI provider rejected the server credentials. Saved paths still work; ask the operator to check the configured provider key.',
  },
  AI_BILLING_REQUIRED: {
    title: 'AI billing required',
    short: 'AI billing required',
    detail: 'The AI provider account cannot use the free tier or requires billing. No paid provider was tried automatically; saved paths still work.',
  },
  AI_RATE_LIMITED: {
    title: 'AI provider busy',
    short: 'AI busy · Retry',
    detail: 'The AI provider is rate-limiting requests. Wait a moment, then try again. Saved paths still work.',
  },
  AI_QUOTA_EXCEEDED: {
    title: 'AI usage limit reached',
    short: 'AI limit reached - try later',
    detail: 'The configured AI usage limit for this account, guest browser or site has been reached. Saved paths and existing reports still work; try again after the quota window resets.',
  },
  AI_TIMEOUT: {
    title: 'AI timed out',
    short: 'AI timed out · Retry',
    detail: 'The AI provider did not answer in time. Try again; nothing partial was saved.',
  },
  AI_INVALID_RESPONSE: {
    title: 'AI response unusable',
    short: 'AI response invalid · Retry',
    detail: 'The AI provider returned an unusable response, so nothing was saved. Try again.',
  },
  AI_UNAVAILABLE: {
    title: 'AI unavailable',
    short: 'AI unavailable · Retry',
    detail: 'The AI provider is temporarily unavailable or not configured. Saved paths still work.',
  },
  RATE_LIMITED: {
    title: 'Too many AI requests',
    short: 'Too many requests · Retry',
    detail: 'Too many AI requests were sent from this browser. Wait for the quota window to reset, then try again.',
    preferMessage: true,
  },
};

export function aiErrorTitle(code, fallback = 'AI unavailable') {
  return AI_ERRORS[code]?.title ?? fallback;
}

export function aiErrorShort(code, fallback = 'AI unavailable · Retry') {
  return AI_ERRORS[code]?.short ?? fallback;
}

export function aiErrorDetail(code, fallbackMessage) {
  const entry = AI_ERRORS[code];
  if (entry?.preferMessage && fallbackMessage) return fallbackMessage;
  if (entry) return entry.detail;
  return fallbackMessage || 'AI suggestions are unavailable right now.';
}
