import test from 'node:test';
import assert from 'node:assert/strict';

const storage = new Map();
globalThis.localStorage = {
  getItem: (key) => (storage.has(key) ? storage.get(key) : null),
  setItem: (key, value) => storage.set(key, String(value)),
  removeItem: (key) => storage.delete(key),
};

const { default: axiosInstance } = await import('../src/api/axios.js');
const { default: store } = await import('../src/store/store.js');
const { loginUser, restoreSession, setCredentials, logout, logoutUser } = await import('../src/store/slices/authSlice.js');
const { fetchSummary, LAST_SUMMARY_KEY } = await import('../src/store/slices/summarySlice.js');
const { toggleSkill } = await import('../src/store/slices/skillSetSlice.js');
const { selectCategory } = await import('../src/store/slices/exploreSlice.js');

function httpError(config, status, data) {
  const error = new Error(`Request failed with status ${status}`);
  error.config = config;
  error.response = { status, data, headers: {}, config };
  return error;
}

function resetSession() {
  storage.clear();
  store.dispatch(logout());
}

test('a failed login displays its error and does not clear an existing session', async () => {
  resetSession();
  store.dispatch(setCredentials({
    user: { id: 'u1', name: 'Existing Student', role: 'student', expertStatus: 'none' },
    token: 'existing-token',
  }));
  axiosInstance.defaults.adapter = async (config) => {
    throw httpError(config, 401, { error: 'Invalid email or password.', code: 'INVALID_CREDENTIALS' });
  };

  const result = await store.dispatch(loginUser({ email: 'student@example.com', password: 'wrong' }));

  assert.equal(result.type, 'auth/login/rejected');
  const auth = store.getState().auth;
  assert.equal(auth.error, 'Invalid email or password.');
  assert.equal(auth.errorCode, 'INVALID_CREDENTIALS');
  assert.equal(auth.isAuthenticated, true);
  assert.equal(auth.token, 'existing-token');
  assert.equal(auth.user.name, 'Existing Student');
  assert.equal(storage.get('pf_token'), 'existing-token');
});

test('a failed login while signed out surfaces the server error', async () => {
  resetSession();
  axiosInstance.defaults.adapter = async (config) => {
    throw httpError(config, 401, { error: 'Invalid email or password.', code: 'INVALID_CREDENTIALS' });
  };

  await store.dispatch(loginUser({ email: 'student@example.com', password: 'wrong' }));

  const auth = store.getState().auth;
  assert.equal(auth.error, 'Invalid email or password.');
  assert.equal(auth.isAuthenticated, false);
  assert.equal(auth.status, 'ready');
  assert.equal(storage.has('pf_token'), false);
});

test('an outdated 401 does not invalidate a newly established session', async () => {
  resetSession();
  storage.set('pf_token', 'old-token');

  let release;
  let startedResolve;
  const started = new Promise((resolve) => { startedResolve = resolve; });
  axiosInstance.defaults.adapter = (config) => {
    startedResolve();
    return new Promise((_, reject) => {
      release = () => reject(httpError(config, 401, { error: 'Session expired.', code: 'TOKEN_EXPIRED' }));
    });
  };

  const oldRequest = axiosInstance.get('/nodes');
  oldRequest.catch(() => {});
  await started;

  // A new login completes while the old request is still in flight.
  store.dispatch(setCredentials({
    user: { id: 'u2', name: 'New User', role: 'student', expertStatus: 'none' },
    token: 'new-token',
  }));
  release();
  await assert.rejects(oldRequest);

  const auth = store.getState().auth;
  assert.equal(auth.isAuthenticated, true);
  assert.equal(auth.token, 'new-token');
  assert.equal(auth.user.name, 'New User');
  assert.equal(storage.get('pf_token'), 'new-token');
});

test('a 401 for the current token clears the session and stored credentials', async () => {
  resetSession();
  store.dispatch(setCredentials({
    user: { id: 'u3', name: 'Current Expert', role: 'expert', expertStatus: 'approved' },
    token: 'current-token',
  }));
  axiosInstance.defaults.adapter = async (config) => {
    throw httpError(config, 401, { error: 'Your session has expired.', code: 'TOKEN_EXPIRED' });
  };

  await assert.rejects(axiosInstance.get('/nodes'));

  const auth = store.getState().auth;
  assert.equal(auth.isAuthenticated, false);
  assert.equal(auth.token, null);
  assert.equal(auth.user, null);
  assert.equal(auth.role, null);
  assert.equal(storage.has('pf_token'), false);
});

test('network failures are not treated as invalid credentials', async () => {
  resetSession();
  store.dispatch(setCredentials({
    user: { id: 'u4', name: 'Online User', role: 'student', expertStatus: 'none' },
    token: 'valid-token',
  }));
  axiosInstance.defaults.adapter = async (config) => {
    const error = new Error('Network Error');
    error.config = config;
    error.code = 'ERR_NETWORK';
    throw error;
  };

  await assert.rejects(axiosInstance.get('/nodes'));

  const auth = store.getState().auth;
  assert.equal(auth.isAuthenticated, true);
  assert.equal(auth.token, 'valid-token');
  assert.equal(storage.get('pf_token'), 'valid-token');
});

test('network failure during restoration keeps the token so the user can retry', async () => {
  resetSession();
  storage.set('pf_token', 'persisted-token');
  store.dispatch(setCredentials({
    user: { id: 'u5', name: 'Offline User', role: 'student', expertStatus: 'none' },
    token: 'persisted-token',
  }));
  axiosInstance.defaults.adapter = async (config) => {
    const error = new Error('timeout of 40000ms exceeded');
    error.config = config;
    error.code = 'ECONNABORTED';
    throw error;
  };

  const result = await store.dispatch(restoreSession());

  assert.equal(result.type, 'auth/restoreSession/rejected');
  let auth = store.getState().auth;
  assert.equal(auth.initialized, true);
  assert.equal(auth.isAuthenticated, false);
  assert.equal(auth.token, 'persisted-token');
  assert.equal(auth.restoreFailed, true);
  assert.ok(auth.error);
  assert.equal(storage.get('pf_token'), 'persisted-token');

  // Retrying with the same stored token restores the session once the network is back.
  axiosInstance.defaults.adapter = async (config) => ({
    data: { user: { id: 'u5', name: 'Offline User', email: 'u5@example.com', role: 'student', expertStatus: 'none' } },
    status: 200,
    statusText: 'OK',
    headers: {},
    config,
  });
  const retry = await store.dispatch(restoreSession());
  assert.equal(retry.type, 'auth/restoreSession/fulfilled');
  auth = store.getState().auth;
  assert.equal(auth.isAuthenticated, true);
  assert.equal(auth.token, 'persisted-token');
  assert.equal(auth.restoreFailed, false);
  assert.equal(auth.user.name, 'Offline User');
});

test('a 401 while restoring the current token clears the session', async () => {
  resetSession();
  storage.set('pf_token', 'expired-token');
  store.dispatch(setCredentials({
    user: { id: 'u6', name: 'Expired User', role: 'student', expertStatus: 'none' },
    token: 'expired-token',
  }));
  axiosInstance.defaults.adapter = async (config) => {
    throw httpError(config, 401, { error: 'Your session has expired.', code: 'TOKEN_EXPIRED' });
  };

  const result = await store.dispatch(restoreSession());

  assert.equal(result.type, 'auth/restoreSession/rejected');
  const auth = store.getState().auth;
  assert.equal(auth.initialized, true);
  assert.equal(auth.isAuthenticated, false);
  assert.equal(auth.token, null);
  assert.equal(auth.user, null);
  assert.equal(auth.restoreFailed, false);
  assert.equal(storage.has('pf_token'), false);
});

test('an outdated restore 401 does not invalidate a newer session', async () => {
  resetSession();
  storage.set('pf_token', 'old-token');

  let release;
  let startedResolve;
  const started = new Promise((resolve) => { startedResolve = resolve; });
  axiosInstance.defaults.adapter = (config) => {
    startedResolve();
    return new Promise((_, reject) => {
      release = () => reject(httpError(config, 401, { error: 'Session expired.', code: 'TOKEN_EXPIRED' }));
    });
  };

  const oldRestore = store.dispatch(restoreSession());
  await started;

  store.dispatch(setCredentials({
    user: { id: 'u7', name: 'Newer User', role: 'student', expertStatus: 'none' },
    token: 'new-token',
  }));
  release();
  await oldRestore;

  const auth = store.getState().auth;
  assert.equal(auth.isAuthenticated, true);
  assert.equal(auth.token, 'new-token');
  assert.equal(auth.user.name, 'Newer User');
  assert.equal(storage.get('pf_token'), 'new-token');
});

test('the frontend timeout exceeds the 30-second backend AI deadline', () => {
  assert.ok(axiosInstance.defaults.timeout > 30000);
});

test('logout clears report, skill and discovery state', async () => {
  store.dispatch(logoutUser());
  axiosInstance.defaults.adapter = async config => ({
    data: { summaryId: 's1', contentVersion: 1, estimatedTimeline: '1 year' },
    status: 200,
    headers: {},
    config,
  });
  await store.dispatch(fetchSummary({ nodeIds: ['a'] }));
  store.dispatch(toggleSkill({ _id: 'sk1', label: 'React', category: 'skill' }));
  store.dispatch(selectCategory('skills'));
  localStorage.setItem(LAST_SUMMARY_KEY, 's1');

  store.dispatch(logoutUser());

  assert.equal(store.getState().summary.data, null);
  assert.deepEqual(store.getState().skillSet.selected, []);
  assert.equal(store.getState().explore.category, 'education');
  assert.equal(localStorage.getItem(LAST_SUMMARY_KEY), null);
});
