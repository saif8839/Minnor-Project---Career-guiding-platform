export const MAX_PATH_LENGTH = 32;
const OBJECT_ID = /^[a-f\d]{24}$/i;

const messages = {
  PATH_MALFORMED: 'This link contains an invalid career step ID.',
  PATH_DUPLICATE: 'This link repeats a career step.',
  PATH_TOO_LONG: `A shared path can contain at most ${MAX_PATH_LENGTH} steps.`,
};

export function validatePathIds(values = []) {
  if (!values.length) return { ids: [], error: null };
  const ids = values.map(String);
  if (ids.some(id => !OBJECT_ID.test(id))) {
    return { ids: [], error: { code: 'PATH_MALFORMED', message: messages.PATH_MALFORMED } };
  }
  if (new Set(ids).size !== ids.length) {
    return { ids: [], error: { code: 'PATH_DUPLICATE', message: messages.PATH_DUPLICATE } };
  }
  if (ids.length > MAX_PATH_LENGTH) {
    return { ids: [], error: { code: 'PATH_TOO_LONG', message: messages.PATH_TOO_LONG } };
  }
  return { ids, error: null };
}

export function parsePathParam(value) {
  if (value == null || value === '') return { ids: [], error: null };
  return validatePathIds(String(value).split(','));
}

export function serializePathParam(ids = []) {
  return ids.map(String).join(',');
}

export function pathShareUrl(ids, origin = typeof window === 'undefined' ? '' : window.location.origin) {
  const base = origin.replace(/\/$/, '');
  return ids.length ? `${base}/tree?path=${serializePathParam(ids)}` : `${base}/tree`;
}

export function explorerPathForSummary(nodeIds) {
  return nodeIds?.length ? `/tree?path=${serializePathParam(nodeIds)}` : '/tree';
}

// A URL change is restored only when it was not written by this explorer.
export function shouldRestorePath(pathParam, lastWritten) {
  return Boolean(pathParam) && pathParam !== lastWritten;
}

export async function copyPathLink(text, clipboard = globalThis.navigator?.clipboard) {
  try {
    if (!clipboard?.writeText) throw new Error('Clipboard unavailable');
    await clipboard.writeText(text);
    return { ok: true, url: text };
  } catch {
    return { ok: false, url: text };
  }
}
