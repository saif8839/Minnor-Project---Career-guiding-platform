import test from 'node:test';
import assert from 'node:assert/strict';

function memoryStorage() {
  const values = new Map();
  return {
    getItem: key => (values.has(key) ? values.get(key) : null),
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: key => values.delete(key),
    clear: () => values.clear(),
    key: index => [...values.keys()][index] ?? null,
    get length() { return values.size; },
    has: key => values.has(key),
  };
}

const localStorageMock = memoryStorage();
const sessionStorageMock = memoryStorage();
globalThis.localStorage = localStorageMock;
globalThis.sessionStorage = sessionStorageMock;

const { default: axiosInstance, getAccessToken, setAccessToken } = await import('../src/api/axios.js');
const { default: store } = await import('../src/store/store.js');
const {
  deleteAccount, setCredentials, logoutUser, LOGOUT_PENDING_KEY,
} = await import('../src/store/slices/authSlice.js');
const {
  deleteSummary, fetchSummaryById, LAST_SUMMARY_KEY, REPORT_TOKEN_PREFIX,
} = await import('../src/store/slices/summarySlice.js');
const { toggleSkill } = await import('../src/store/slices/skillSetSlice.js');
const { aiErrorDetail, aiErrorShort, aiErrorTitle } = await import('../src/utils/aiErrors.js');
const { PRIVACY_SECTIONS, PRIVACY_TEXT } = await import('../src/utils/privacyContent.js');

function respond(config, data, status = 200) {
  return { data, status, statusText: 'OK', headers: {}, config };
}

function httpError(config, status, data) {
  const error = new Error(`Request failed with status ${status}`);
  error.config = config;
  error.response = { status, data, headers: {}, config };
  return error;
}

function reset() {
  localStorageMock.clear();
  sessionStorageMock.clear();
  setAccessToken(null);
  store.dispatch(logoutUser({ localOnly: true }));
}

const sampleReport = {
  summaryId: 'report-1',
  pathLabel: 'Root',
  essentialSkills: { technicalSkills: ['React'], transferableSkills: [], learningPriorities: [] },
  roadmap: [],
  careerSummary: { overview: 'Safe report.', nextActions: [], alternativeDirections: [] },
  estimatedTimeline: '1 year',
  path: [{ _id: 'root', label: 'Root', category: 'branch' }],
};

test('privacy notice covers data, AI processing, retention, cookies, deletion, younger users and open review', () => {
  assert.ok(PRIVACY_SECTIONS.length >= 6);
  const ids = new Set(PRIVACY_SECTIONS.map(section => section.id));
  for (const id of [
    'what-we-collect', 'ai-processing', 'storage-and-retention',
    'cookies-and-browser-storage', 'deleting-your-data', 'younger-users',
  ]) {
    assert.ok(ids.has(id), id);
  }
  for (const pattern of [
    /name, email/i,
    /hashed password/i,
    /Groq or Gemini/i,
    /provider credentials stay on the server/i,
    /30 days by default/i,
    /GUEST_REPORT_TTL_DAYS/,
    /pf_refresh/,
    /does not use advertising/i,
    /analytics/i,
    /under 18/i,
    /addresses, phone numbers, passwords/i,
    /school ID/i,
    /current password and typing DELETE/i,
    /revokes all sessions/i,
    /shared career-map nodes/i,
    /not a legal-compliance certification/i,
    /legal review/i,
    /not guaranteed to be accurate/i,
    /Prompt-injection resistance reduces risk but cannot guarantee/i,
  ]) {
    assert.match(PRIVACY_TEXT, pattern);
  }
  assert.equal(/we comply with|guaranteed accuracy|fully compliant/i.test(PRIVACY_TEXT), false);
});

test('quota exhaustion errors get sanitized, distinct client copy', () => {
  assert.equal(aiErrorTitle('AI_QUOTA_EXCEEDED'), 'AI usage limit reached');
  assert.match(aiErrorShort('AI_QUOTA_EXCEEDED'), /AI limit reached/i);
  assert.match(aiErrorDetail('AI_QUOTA_EXCEEDED'), /Saved paths and existing reports still work/i);
  assert.match(aiErrorDetail('AI_QUOTA_EXCEEDED'), /quota window resets/i);
  assert.doesNotMatch(aiErrorDetail('AI_QUOTA_EXCEEDED'), /provider key|secret|stack/i);
});

test('guest report deletion sends the capability token and clears stored report state and keys', async () => {
  reset();
  const guestToken = 'guest-capability-token';
  let request;
  axiosInstance.defaults.adapter = async (config) => {
    if (config.method === 'get') return respond(config, { ...sampleReport, guestToken });
    request = config;
    return respond(config, '', 204);
  };
  await store.dispatch(fetchSummaryById({ summaryId: 'report-1', guestToken }));
  assert.equal(store.getState().summary.data.summaryId, 'report-1');
  assert.equal(store.getState().summary.guestToken, guestToken);
  localStorageMock.setItem(LAST_SUMMARY_KEY, 'report-1');
  sessionStorageMock.setItem(REPORT_TOKEN_PREFIX + 'report-1', guestToken);

  const result = await store.dispatch(deleteSummary({ summaryId: 'report-1', guestToken }));
  assert.equal(result.type, 'summary/delete/fulfilled');
  assert.equal(request.method, 'delete');
  assert.equal(request.url, '/summary/report-1');
  assert.equal(request.headers['X-Report-Token'], guestToken);
  assert.equal(store.getState().summary.data, null);
  assert.equal(store.getState().summary.guestToken, null);
  assert.equal(store.getState().summary.deleting, false);
  assert.equal(localStorageMock.has(LAST_SUMMARY_KEY), false);
  assert.equal(sessionStorageMock.has(REPORT_TOKEN_PREFIX + 'report-1'), false);
});

test('owner report deletion uses the bearer session and never sends a stale guest token', async () => {
  reset();
  setAccessToken('owner-access-token');
  let request;
  axiosInstance.defaults.adapter = async (config) => {
    if (config.method === 'get') return respond(config, sampleReport);
    request = config;
    return respond(config, '', 204);
  };
  await store.dispatch(fetchSummaryById({ summaryId: 'report-1' }));
  assert.equal(store.getState().summary.data.summaryId, 'report-1');

  const result = await store.dispatch(deleteSummary({ summaryId: 'report-1', guestToken: null }));
  assert.equal(result.type, 'summary/delete/fulfilled');
  assert.equal(request.method, 'delete');
  assert.equal(request.headers.Authorization, 'Bearer owner-access-token');
  assert.equal(request.headers['X-Report-Token'], undefined);
  assert.equal(store.getState().summary.data, null);
});

test('failed report deletion keeps the current report and exposes a sanitized error', async () => {
  reset();
  axiosInstance.defaults.adapter = async (config) => {
    if (config.method === 'get') return respond(config, sampleReport);
    throw httpError(config, 404, { error: 'Summary not found.', code: 'SUMMARY_NOT_FOUND' });
  };
  await store.dispatch(fetchSummaryById({ summaryId: 'report-1' }));
  localStorageMock.setItem(LAST_SUMMARY_KEY, 'report-1');
  const result = await store.dispatch(deleteSummary({ summaryId: 'report-1', guestToken: 'wrong' }));
  assert.equal(result.type, 'summary/delete/rejected');
  const summary = store.getState().summary;
  assert.equal(summary.data.summaryId, 'report-1');
  assert.equal(summary.deleting, false);
  assert.equal(summary.deleteError, 'Summary not found.');
  assert.equal(summary.deleteErrorCode, 'SUMMARY_NOT_FOUND');
  assert.equal(localStorageMock.getItem(LAST_SUMMARY_KEY), 'report-1');
});

test('account deletion sends password and explicit DELETE confirmation then clears all client state and cache', async () => {
  reset();
  const user = { id: 'u1', name: 'Delete Me', email: 'delete@example.test', role: 'expert', expertStatus: 'approved' };
  setAccessToken('owner-token');
  store.dispatch(setCredentials({ user, token: 'owner-token' }));
  store.dispatch(toggleSkill({ _id: 'skill-1', label: 'React', category: 'skill' }));
  localStorageMock.setItem(LAST_SUMMARY_KEY, 'report-9');
  localStorageMock.setItem('pf_token', 'legacy-token');
  sessionStorageMock.setItem(REPORT_TOKEN_PREFIX + 'report-9', 'guest-token-9');
  let request;
  axiosInstance.defaults.adapter = async (config) => {
    if (config.method === 'get') return respond(config, { ...sampleReport, guestToken: 'guest-token-9' });
    request = config;
    return respond(config, '', 204);
  };
  await store.dispatch(fetchSummaryById({ summaryId: 'report-9', guestToken: 'guest-token-9' }));

  const result = await store.dispatch(deleteAccount({ password: 'Fixture123', confirm: 'DELETE' }));
  assert.equal(result.type, 'auth/deleteAccount/fulfilled');
  assert.equal(request.method, 'delete');
  assert.equal(request.url, '/auth/account');
  assert.deepEqual(JSON.parse(request.data), { password: 'Fixture123', confirm: 'DELETE' });
  const state = store.getState();
  assert.equal(state.auth.isAuthenticated, false);
  assert.equal(state.auth.user, null);
  assert.equal(state.auth.token, null);
  assert.equal(state.auth.deleting, false);
  assert.equal(state.auth.deleteError, null);
  assert.equal(getAccessToken(), null);
  assert.equal(state.summary.data, null);
  assert.equal(state.summary.guestToken, null);
  assert.equal(state.tree.rootNode, null);
  assert.equal(state.skillSet.selected.length, 0);
  assert.equal(localStorageMock.has(LAST_SUMMARY_KEY), false);
  assert.equal(localStorageMock.has('pf_token'), false);
  assert.equal(localStorageMock.has(LOGOUT_PENDING_KEY), false);
  assert.equal(sessionStorageMock.has(REPORT_TOKEN_PREFIX + 'report-9'), false);
});

test('failed account re-authentication or confirmation keeps the session and client cache intact', async () => {
  reset();
  const user = { id: 'u2', name: 'Keep Me', email: 'keep@example.test', role: 'student', expertStatus: 'none' };
  setAccessToken('keep-token');
  store.dispatch(setCredentials({ user, token: 'keep-token' }));
  localStorageMock.setItem(LAST_SUMMARY_KEY, 'report-keep');
  sessionStorageMock.setItem(REPORT_TOKEN_PREFIX + 'report-keep', 'guest-keep');
  let calls = 0;
  axiosInstance.defaults.adapter = async (config) => {
    calls++;
    if (calls === 1) throw httpError(config, 403, { error: 'Password is incorrect.', code: 'INVALID_CREDENTIALS' });
    throw httpError(config, 400, { error: 'Type DELETE to confirm account deletion.', code: 'CONFIRMATION_REQUIRED' });
  };

  let result = await store.dispatch(deleteAccount({ password: 'WrongPassword1', confirm: 'DELETE' }));
  assert.equal(result.type, 'auth/deleteAccount/rejected');
  let state = store.getState();
  assert.equal(state.auth.isAuthenticated, true);
  assert.equal(state.auth.user.email, user.email);
  assert.equal(state.auth.token, 'keep-token');
  assert.equal(getAccessToken(), 'keep-token');
  assert.equal(state.auth.deleting, false);
  assert.equal(state.auth.deleteError, 'Password is incorrect.');
  assert.equal(state.auth.deleteErrorCode, 'INVALID_CREDENTIALS');
  assert.equal(localStorageMock.getItem(LAST_SUMMARY_KEY), 'report-keep');
  assert.equal(sessionStorageMock.getItem(REPORT_TOKEN_PREFIX + 'report-keep'), 'guest-keep');

  result = await store.dispatch(deleteAccount({ password: 'Fixture123', confirm: 'delete' }));
  assert.equal(result.type, 'auth/deleteAccount/rejected');
  state = store.getState();
  assert.equal(state.auth.isAuthenticated, true);
  assert.equal(state.auth.deleteError, 'Type DELETE to confirm account deletion.');
  assert.equal(state.auth.deleteErrorCode, 'CONFIRMATION_REQUIRED');
  assert.equal(calls, 2, '403/400 responses never trigger token refresh retries');
});
