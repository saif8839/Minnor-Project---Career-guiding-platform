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
    get: key => values.get(key),
  };
}

const localStorageMock = memoryStorage();
const sessionStorageMock = memoryStorage();
globalThis.localStorage = localStorageMock;
globalThis.sessionStorage = sessionStorageMock;

const { default: axiosInstance, getAccessToken, setAccessToken } = await import('../src/api/axios.js');
const { default: store, bindLogoutReconnect } = await import('../src/store/store.js');
const {
  loginUser, restoreSession, setCredentials, logoutUser, retryLogoutRevocation,
  hasPendingLogout, LOGOUT_PENDING_KEY,
} = await import('../src/store/slices/authSlice.js');
const { fetchSummary, LAST_SUMMARY_KEY, REPORT_TOKEN_PREFIX } = await import('../src/store/slices/summarySlice.js');
const { toggleSkill } = await import('../src/store/slices/skillSetSlice.js');
const { selectCategory } = await import('../src/store/slices/exploreSlice.js');

const user = (id = 'u1', name = 'Student') => ({ id, name, role: 'student', expertStatus: 'none' });

function respond(config, data, status = 200) {
  return { data, status, statusText: 'OK', headers: {}, config };
}

function httpError(config, status, data) {
  const error = new Error(`Request failed with status ${status}`);
  error.config = config;
  error.response = { status, data, headers: {}, config };
  return error;
}

function resetSession() {
  localStorageMock.clear();
  sessionStorageMock.clear();
  setAccessToken(null);
  store.dispatch(logoutUser({ localOnly: true }));
}

test('a failed login keeps an existing in-memory session', async () => {
  resetSession();
  setAccessToken('existing-token');
  store.dispatch(setCredentials({ user: user(), token: 'existing-token' }));
  axiosInstance.defaults.adapter = async config => {
    throw httpError(config, 401, { error: 'Invalid email or password.', code: 'INVALID_CREDENTIALS' });
  };
  const result = await store.dispatch(loginUser({ email: 'student@example.com', password: 'wrong' }));
  assert.equal(result.type, 'auth/login/rejected');
  const auth = store.getState().auth;
  assert.equal(auth.isAuthenticated, true);
  assert.equal(auth.token, 'existing-token');
  assert.equal(auth.user.name, 'Student');
  assert.equal(getAccessToken(), 'existing-token');
  assert.equal(localStorageMock.has('pf_token'), false);
});

test('a failed login while signed out surfaces the server error', async () => {
  resetSession();
  axiosInstance.defaults.adapter = async config => {
    throw httpError(config, 401, { error: 'Invalid email or password.', code: 'INVALID_CREDENTIALS' });
  };
  await store.dispatch(loginUser({ email: 'student@example.com', password: 'wrong' }));
  const auth = store.getState().auth;
  assert.equal(auth.error, 'Invalid email or password.');
  assert.equal(auth.isAuthenticated, false);
  assert.equal(getAccessToken(), null);
});

test('a successful login keeps the access token in memory only', async () => {
  resetSession();
  axiosInstance.defaults.adapter = async config =>
    respond(config, { token: 'memory-token', user: user('u2', 'Mentor') });
  await store.dispatch(loginUser({ email: 'mentor@example.com', password: 'Fixture123' }));
  assert.equal(getAccessToken(), 'memory-token');
  assert.equal(store.getState().auth.token, 'memory-token');
  assert.equal(localStorageMock.has('pf_token'), false);
});

test('an outdated 401 does not invalidate a newer session', async () => {
  resetSession();
  setAccessToken('old-token');
  let calls = 0;
  let release;
  let startedResolve;
  const started = new Promise(resolve => { startedResolve = resolve; });
  axiosInstance.defaults.adapter = config => {
    calls++;
    startedResolve();
    return new Promise((_, reject) => {
      release = () => reject(httpError(config, 401, { error: 'Session expired.', code: 'TOKEN_EXPIRED' }));
    });
  };
  const oldRequest = axiosInstance.get('/nodes');
  oldRequest.catch(() => {});
  await started;
  setAccessToken('new-token');
  store.dispatch(setCredentials({ user: user('u3', 'New User'), token: 'new-token' }));
  release();
  await assert.rejects(oldRequest);
  assert.equal(calls, 1, 'stale 401 must not trigger a refresh');
  assert.equal(store.getState().auth.token, 'new-token');
  assert.equal(getAccessToken(), 'new-token');
});

test('concurrent 401 responses share one refresh and retry both requests', async () => {
  resetSession();
  setAccessToken('expired-token');
  store.dispatch(setCredentials({ user: user(), token: 'expired-token' }));
  let refreshCalls = 0;
  let unauthorized = 0;
  let releaseRefresh;
  let refreshStartedResolve;
  let bothUnauthorizedResolve;
  const refreshStarted = new Promise(resolve => { refreshStartedResolve = resolve; });
  const bothUnauthorized = new Promise(resolve => { bothUnauthorizedResolve = resolve; });
  const refreshGate = new Promise(resolve => { releaseRefresh = resolve; });
  axiosInstance.defaults.adapter = async config => {
    if (config.url === '/auth/refresh') {
      refreshCalls++;
      refreshStartedResolve();
      await refreshGate;
      return respond(config, { token: 'fresh-token', user: user() });
    }
    if (config.headers.Authorization === 'Bearer fresh-token') return respond(config, { ok: config.url });
    unauthorized++;
    if (unauthorized === 2) bothUnauthorizedResolve();
    throw httpError(config, 401, { error: 'Session expired.', code: 'TOKEN_EXPIRED' });
  };
  const first = axiosInstance.get('/nodes');
  const second = axiosInstance.get('/experts');
  await refreshStarted;
  await bothUnauthorized;
  releaseRefresh();
  const [a, b] = await Promise.all([first, second]);
  assert.equal(refreshCalls, 1);
  assert.equal(a.data.ok, '/nodes');
  assert.equal(b.data.ok, '/experts');
  assert.equal(getAccessToken(), 'fresh-token');
  assert.equal(store.getState().auth.token, 'fresh-token');
});

test('network failures are not treated as invalid credentials', async () => {
  resetSession();
  setAccessToken('valid-token');
  store.dispatch(setCredentials({ user: user(), token: 'valid-token' }));
  axiosInstance.defaults.adapter = async config => {
    const error = new Error('Network Error');
    error.config = config;
    error.code = 'ERR_NETWORK';
    throw error;
  };
  await assert.rejects(axiosInstance.get('/nodes'));
  assert.equal(store.getState().auth.isAuthenticated, true);
  assert.equal(getAccessToken(), 'valid-token');
});

test('session restoration uses the refresh cookie, retries after network failure and clears a 401', async () => {
  resetSession();
  axiosInstance.defaults.adapter = async config => {
    const error = new Error('timeout of 40000ms exceeded');
    error.config = config;
    error.code = 'ECONNABORTED';
    throw error;
  };
  let result = await store.dispatch(restoreSession());
  assert.equal(result.type, 'auth/restoreSession/rejected');
  let auth = store.getState().auth;
  assert.equal(auth.initialized, true);
  assert.equal(auth.isAuthenticated, false);
  assert.equal(auth.token, null);
  assert.equal(auth.restoreFailed, true);

  axiosInstance.defaults.adapter = async config =>
    respond(config, { token: 'restored-token', user: user('u5', 'Offline User') });
  result = await store.dispatch(restoreSession());
  assert.equal(result.type, 'auth/restoreSession/fulfilled');
  auth = store.getState().auth;
  assert.equal(auth.isAuthenticated, true);
  assert.equal(auth.token, 'restored-token');
  assert.equal(auth.user.name, 'Offline User');
  assert.equal(getAccessToken(), 'restored-token');

  axiosInstance.defaults.adapter = async config => {
    throw httpError(config, 401, { error: 'Your session has expired.', code: 'TOKEN_EXPIRED' });
  };
  result = await store.dispatch(restoreSession());
  assert.equal(result.type, 'auth/restoreSession/rejected');
  auth = store.getState().auth;
  assert.equal(auth.isAuthenticated, false);
  assert.equal(auth.token, null);
  assert.equal(auth.user, null);
});

test('an outdated restore 401 does not invalidate a newer session', async () => {
  resetSession();
  let release;
  let startedResolve;
  const started = new Promise(resolve => { startedResolve = resolve; });
  axiosInstance.defaults.adapter = config => {
    startedResolve();
    return new Promise((_, reject) => {
      release = () => reject(httpError(config, 401, { error: 'Session expired.', code: 'TOKEN_EXPIRED' }));
    });
  };
  const oldRestore = store.dispatch(restoreSession());
  await started;
  setAccessToken('new-token');
  store.dispatch(setCredentials({ user: user('u7', 'Newer User'), token: 'new-token' }));
  release();
  await oldRestore;
  const auth = store.getState().auth;
  assert.equal(auth.isAuthenticated, true);
  assert.equal(auth.token, 'new-token');
  assert.equal(auth.user.name, 'Newer User');
});

test('a 401 for the current token clears the session when refresh is rejected', async () => {
  resetSession();
  setAccessToken('current-token');
  store.dispatch(setCredentials({ user: user(), token: 'current-token' }));
  axiosInstance.defaults.adapter = async config => {
    if (config.url === '/auth/refresh') {
      throw httpError(config, 401, { error: 'Your session has expired.', code: 'REFRESH_INVALID' });
    }
    throw httpError(config, 401, { error: 'Your session has expired.', code: 'TOKEN_EXPIRED' });
  };
  await assert.rejects(axiosInstance.get('/nodes'));
  assert.equal(getAccessToken(), null);
  const auth = store.getState().auth;
  assert.equal(auth.isAuthenticated, false);
  assert.equal(auth.user, null);
  assert.equal(auth.token, null);
});

test('an offline logout clears sensitive state immediately and retries server revocation later', async () => {
  resetSession();
  setAccessToken('session-token');
  store.dispatch(setCredentials({ user: user(), token: 'session-token' }));
  localStorageMock.setItem(LAST_SUMMARY_KEY, 's1');
  sessionStorageMock.setItem(`${REPORT_TOKEN_PREFIX}s1`, 'guest-capability');
  sessionStorageMock.setItem('other-app-key', 'keep');

  let rejectLogout;
  const gate = new Promise((_, reject) => { rejectLogout = reject; });
  axiosInstance.defaults.adapter = async config => {
    if (config.url === '/auth/logout') return gate;
    throw new Error(`Unexpected request: ${config.url}`);
  };
  const pendingLogout = store.dispatch(logoutUser());

  // Everything sensitive is gone before the server request settles.
  assert.equal(store.getState().auth.isAuthenticated, false);
  assert.equal(store.getState().auth.user, null);
  assert.equal(store.getState().auth.logoutState, 'local');
  assert.equal(store.getState().auth.logoutPending, true);
  assert.equal(getAccessToken(), null);
  assert.equal(localStorageMock.has(LOGOUT_PENDING_KEY), true);
  assert.equal(localStorageMock.getItem(LAST_SUMMARY_KEY), null);
  assert.equal(sessionStorageMock.getItem(`${REPORT_TOKEN_PREFIX}s1`), null);
  assert.equal(sessionStorageMock.getItem('other-app-key'), 'keep');

  rejectLogout(new Error('Network Error'));
  const result = await pendingLogout;
  assert.deepEqual(result, { revoked: false, pending: true });
  assert.equal(hasPendingLogout(), true);
  assert.equal(store.getState().auth.logoutState, 'local');
  assert.equal(store.getState().auth.logoutPending, true);

  // Automatic restoration is blocked while server revocation is unconfirmed.
  let refreshCalls = 0;
  axiosInstance.defaults.adapter = async config => {
    if (config.url === '/auth/refresh') refreshCalls++;
    throw new Error('offline');
  };
  const restore = await store.dispatch(restoreSession());
  assert.equal(restore.type, 'auth/restoreSession/rejected');
  assert.equal(restore.payload.code, 'LOGOUT_PENDING');
  assert.equal(refreshCalls, 0);
  let auth = store.getState().auth;
  assert.equal(auth.initialized, true);
  assert.equal(auth.isAuthenticated, false);
  assert.equal(auth.restoreFailed, false);
  assert.equal(auth.error, null);
  assert.equal(auth.logoutState, 'local');
  assert.equal(auth.logoutPending, true);

  // Retrying revocation confirms the server-side logout and clears the marker.
  axiosInstance.defaults.adapter = async config => {
    if (config.url === '/auth/logout') return respond(config, null, 204);
    throw new Error(`Unexpected request: ${config.url}`);
  };
  const retried = await store.dispatch(retryLogoutRevocation());
  assert.deepEqual(retried.payload, { revoked: true, pending: false });
  assert.equal(hasPendingLogout(), false);
  auth = store.getState().auth;
  assert.equal(auth.logoutState, 'confirmed');
  assert.equal(auth.logoutPending, false);
  assert.equal(auth.isAuthenticated, false);
});

test('reconnecting triggers retry of a pending logout revocation', async () => {
  resetSession();
  setAccessToken('session-token');
  store.dispatch(setCredentials({ user: user(), token: 'session-token' }));
  axiosInstance.defaults.adapter = async () => { throw new Error('offline'); };
  await store.dispatch(logoutUser());
  assert.equal(hasPendingLogout(), true);
  assert.equal(store.getState().auth.logoutState, 'local');

  let logoutCalls = 0;
  axiosInstance.defaults.adapter = async config => {
    if (config.url === '/auth/logout') {
      logoutCalls++;
      return respond(config, null, 204);
    }
    throw new Error(`Unexpected request: ${config.url}`);
  };
  const listeners = new Map();
  const target = {
    addEventListener: (type, handler) => listeners.set(type, handler),
    removeEventListener: (type, handler) => {
      if (listeners.get(type) === handler) listeners.delete(type);
    },
  };
  const unbind = bindLogoutReconnect(target);
  assert.equal(typeof listeners.get('online'), 'function');
  listeners.get('online')();
  await new Promise(resolve => setTimeout(resolve, 10));
  assert.equal(logoutCalls, 1);
  assert.equal(hasPendingLogout(), false);
  assert.equal(store.getState().auth.logoutState, 'confirmed');
  assert.equal(store.getState().auth.logoutPending, false);
  unbind();
  assert.equal(listeners.has('online'), false);
});

test('an in-flight refresh cannot restore a session after explicit logout', async () => {
  resetSession();
  setAccessToken('expired-token');
  store.dispatch(setCredentials({ user: user('old', 'Old User'), token: 'expired-token' }));
  let releaseRefresh;
  let refreshStartedResolve;
  const refreshStarted = new Promise(resolve => { refreshStartedResolve = resolve; });
  axiosInstance.defaults.adapter = config => {
    if (config.url === '/nodes') {
      return Promise.reject(httpError(config, 401, { error: 'Session expired.', code: 'TOKEN_EXPIRED' }));
    }
    if (config.url === '/auth/refresh') {
      refreshStartedResolve();
      return new Promise(resolve => {
        releaseRefresh = () => resolve(respond(config, {
          token: 'stale-refreshed-token',
          user: user('old', 'Old User'),
        }));
      });
    }
    if (config.url === '/auth/logout') return Promise.resolve(respond(config, null, 204));
    throw new Error(`Unexpected request: ${config.url}`);
  };
  const request = axiosInstance.get('/nodes');
  request.catch(() => {});
  await refreshStarted;
  await store.dispatch(logoutUser());
  assert.equal(getAccessToken(), null);
  assert.equal(store.getState().auth.isAuthenticated, false);
  assert.equal(store.getState().auth.logoutState, 'confirmed');

  releaseRefresh();
  await assert.rejects(request, error => error.code === 'SESSION_SUPERSEDED');
  assert.equal(getAccessToken(), null);
  const auth = store.getState().auth;
  assert.equal(auth.isAuthenticated, false);
  assert.equal(auth.user, null);
  assert.equal(auth.token, null);
  assert.equal(auth.logoutState, 'confirmed');
});

test('an out-of-order refresh response cannot overwrite a newer login', async () => {
  resetSession();
  setAccessToken('expired-old-token');
  store.dispatch(setCredentials({ user: user('old', 'Old User'), token: 'expired-old-token' }));
  let releaseRefresh;
  let refreshStartedResolve;
  const refreshStarted = new Promise(resolve => { refreshStartedResolve = resolve; });
  axiosInstance.defaults.adapter = config => {
    if (config.url === '/nodes') {
      return Promise.reject(httpError(config, 401, { error: 'Session expired.', code: 'TOKEN_EXPIRED' }));
    }
    if (config.url === '/auth/refresh') {
      refreshStartedResolve();
      return new Promise(resolve => {
        releaseRefresh = () => resolve(respond(config, {
          token: 'stale-refreshed-token',
          user: user('old', 'Old User'),
        }));
      });
    }
    if (config.url === '/auth/login') {
      return Promise.resolve(respond(config, {
        token: 'new-login-token',
        user: user('new', 'New User'),
      }));
    }
    throw new Error(`Unexpected request: ${config.url}`);
  };
  const request = axiosInstance.get('/nodes');
  request.catch(() => {});
  await refreshStarted;
  const login = await store.dispatch(loginUser({ email: 'new@example.com', password: 'Fixture123' }));
  assert.equal(login.type, 'auth/login/fulfilled');
  assert.equal(getAccessToken(), 'new-login-token');
  assert.equal(store.getState().auth.user.name, 'New User');

  releaseRefresh();
  await assert.rejects(request, error => error.code === 'SESSION_SUPERSEDED');
  assert.equal(getAccessToken(), 'new-login-token');
  const auth = store.getState().auth;
  assert.equal(auth.isAuthenticated, true);
  assert.equal(auth.token, 'new-login-token');
  assert.equal(auth.user.name, 'New User');
});

test('a successful login after a failed logout clears the pending marker', async () => {
  resetSession();
  setAccessToken('session-token');
  store.dispatch(setCredentials({ user: user(), token: 'session-token' }));
  axiosInstance.defaults.adapter = async () => { throw new Error('offline'); };
  await store.dispatch(logoutUser());
  assert.equal(hasPendingLogout(), true);

  axiosInstance.defaults.adapter = async config =>
    respond(config, { token: 'fresh-login-token', user: user('u9', 'Fresh User') });
  await store.dispatch(loginUser({ email: 'fresh@example.com', password: 'Fixture123' }));
  assert.equal(hasPendingLogout(), false);
  assert.equal(localStorageMock.has(LOGOUT_PENDING_KEY), false);
  const auth = store.getState().auth;
  assert.equal(auth.isAuthenticated, true);
  assert.equal(auth.logoutState, 'idle');
  assert.equal(auth.logoutPending, false);
});

test('the frontend timeout exceeds the 30-second backend AI deadline', () => {
  assert.ok(axiosInstance.defaults.timeout > 30000);
});

test('logout clears report, skill, discovery and capability state', async () => {
  resetSession();
  setAccessToken('session-token');
  store.dispatch(setCredentials({ user: user(), token: 'session-token' }));
  axiosInstance.defaults.adapter = async config => {
    if (config.url === '/auth/logout') return respond(config, null, 204);
    return respond(config, { summaryId: 's1', contentVersion: 1, estimatedTimeline: '1 year' });
  };
  await store.dispatch(fetchSummary({ nodeIds: ['a'] }));
  store.dispatch(toggleSkill({ _id: 'sk1', label: 'React', category: 'skill' }));
  store.dispatch(selectCategory('skills'));
  localStorageMock.setItem(LAST_SUMMARY_KEY, 's1');
  sessionStorageMock.setItem(`${REPORT_TOKEN_PREFIX}s1`, 'guest-capability');

  await store.dispatch(logoutUser());

  assert.equal(store.getState().summary.data, null);
  assert.deepEqual(store.getState().skillSet.selected, []);
  assert.equal(store.getState().explore.category, 'education');
  assert.equal(localStorageMock.getItem(LAST_SUMMARY_KEY), null);
  assert.equal(sessionStorageMock.getItem(`${REPORT_TOKEN_PREFIX}s1`), null);
  assert.equal(getAccessToken(), null);
  assert.equal(hasPendingLogout(), false);
  const auth = store.getState().auth;
  assert.equal(auth.isAuthenticated, false);
  assert.equal(auth.logoutState, 'confirmed');
  assert.equal(auth.logoutPending, false);
});
