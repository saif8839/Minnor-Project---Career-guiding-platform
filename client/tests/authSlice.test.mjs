import test from 'node:test';
import assert from 'node:assert/strict';

const storage = new Map();
globalThis.localStorage = {
  getItem: (key) => (storage.has(key) ? storage.get(key) : null),
  setItem: (key, value) => storage.set(key, String(value)),
  removeItem: (key) => storage.delete(key),
};

const {
  default: reducer,
  restoreSession,
  loginUser,
  logout,
  setCredentials,
} = await import('../src/store/slices/authSlice.js');

const initial = () => reducer(undefined, { type: '@@init' });

test('authentication starts uninitialized before the session is restored', () => {
  const state = initial();
  assert.equal(state.initialized, false);
  assert.equal(state.status, 'idle');
  assert.equal(state.isAuthenticated, false);
  assert.equal(state.user, null);
  assert.equal(state.restoreFailed, false);
});

test('session restoration exposes a loading status then restores the profile', () => {
  const restoring = reducer(
    { ...initial(), token: 'token-1', isAuthenticated: true },
    restoreSession.pending()
  );
  assert.equal(restoring.status, 'restoring');
  assert.equal(restoring.initialized, false);

  const restored = reducer(restoring, restoreSession.fulfilled({
    user: { id: 'u1', name: 'Restored User', email: 'a@b.co', role: 'student', expertStatus: 'none' },
    token: 'token-1',
  }));
  assert.equal(restored.status, 'ready');
  assert.equal(restored.initialized, true);
  assert.equal(restored.isAuthenticated, true);
  assert.equal(restored.user.name, 'Restored User');
  assert.equal(restored.role, 'student');
  assert.equal(restored.restoreFailed, false);
});

test('an invalid session clears the token, storage and user state', () => {
  storage.set('pf_token', 'expired-token');
  const signedIn = reducer(initial(), setCredentials({
    user: { id: 'u1', name: 'Expired User', role: 'student' },
    token: 'expired-token',
  }));
  assert.equal(storage.get('pf_token'), 'expired-token');

  const rejected = reducer(signedIn, restoreSession.rejected(null, 'test-request', undefined, {
    status: 401,
    code: 'TOKEN_EXPIRED',
    usedToken: 'expired-token',
  }));
  assert.equal(rejected.initialized, true);
  assert.equal(rejected.isAuthenticated, false);
  assert.equal(rejected.user, null);
  assert.equal(rejected.token, null);
  assert.equal(rejected.restoreFailed, false);
  assert.equal(storage.has('pf_token'), false);
});

test('a network failure during restoration keeps the token and marks a retryable failure', () => {
  storage.set('pf_token', 'kept-token');
  const signedIn = reducer(initial(), setCredentials({
    user: { id: 'u1', name: 'Offline User', role: 'student' },
    token: 'kept-token',
  }));
  const rejected = reducer(signedIn, restoreSession.rejected(null, 'test-request', undefined, {
    status: 503,
    code: 'SESSION_CHECK_FAILED',
    usedToken: 'kept-token',
  }));
  assert.equal(rejected.initialized, true);
  assert.equal(rejected.isAuthenticated, false);
  assert.equal(rejected.token, 'kept-token');
  assert.equal(rejected.restoreFailed, true);
  assert.ok(rejected.error);
  assert.equal(storage.get('pf_token'), 'kept-token');
});

test('a stale restore rejection does not clear a newer session', () => {
  storage.set('pf_token', 'new-token');
  const signedIn = reducer(initial(), setCredentials({
    user: { id: 'u3', name: 'New User', role: 'student' },
    token: 'new-token',
  }));
  const stale = reducer(signedIn, restoreSession.rejected(null, 'old-request', undefined, {
    status: 401,
    code: 'TOKEN_EXPIRED',
    usedToken: 'old-token',
  }));
  assert.equal(stale.isAuthenticated, true);
  assert.equal(stale.token, 'new-token');
  assert.equal(stale.user.name, 'New User');
  assert.equal(storage.get('pf_token'), 'new-token');
});

test('a stale tokenless restore does not overwrite a newer authenticated session', () => {
  storage.set('pf_token', 'new-token');
  const signedIn = reducer(initial(), setCredentials({
    user: { id: 'u3', name: 'New User', role: 'student' },
    token: 'new-token',
  }));
  const stale = reducer(signedIn, restoreSession.rejected(null, 'old-request', undefined, {
    code: 'TOKEN_MISSING',
    status: null,
    usedToken: null,
  }));
  assert.equal(stale.isAuthenticated, true);
  assert.equal(stale.token, 'new-token');
  assert.equal(stale.user.name, 'New User');
  assert.equal(storage.get('pf_token'), 'new-token');
});

test('a stale restore response does not overwrite a newer session', () => {
  storage.set('pf_token', 'new-token');
  const signedIn = reducer(initial(), setCredentials({
    user: { id: 'u3', name: 'New User', role: 'student' },
    token: 'new-token',
  }));
  const stale = reducer(signedIn, restoreSession.fulfilled({
    user: { id: 'u1', name: 'Old User', role: 'expert', expertStatus: 'approved' },
    token: 'old-token',
  }));
  assert.equal(stale.token, 'new-token');
  assert.equal(stale.user.name, 'New User');
  assert.equal(stale.role, 'student');
});

test('a failed login keeps its authentication error message', () => {
  storage.clear();
  const failed = reducer(initial(), loginUser.rejected(null, 'test-request', undefined, {
    message: 'Invalid email or password.',
    code: 'INVALID_CREDENTIALS',
    status: 401,
  }));
  assert.equal(failed.loading, false);
  assert.equal(failed.initialized, true);
  assert.equal(failed.isAuthenticated, false);
  assert.equal(failed.error, 'Invalid email or password.');
  assert.equal(failed.errorCode, 'INVALID_CREDENTIALS');
});

test('login sets the role and logout clears stored credentials', () => {
  const loggedIn = reducer(initial(), loginUser.fulfilled({
    token: 'login-token',
    user: { id: 'u2', name: 'Mentor', role: 'expert', expertStatus: 'approved' },
  }));
  assert.equal(loggedIn.isAuthenticated, true);
  assert.equal(loggedIn.role, 'expert');
  assert.equal(loggedIn.user.expertStatus, 'approved');

  storage.set('pf_token', 'login-token');
  const loggedOut = reducer(loggedIn, logout());
  assert.equal(loggedOut.isAuthenticated, false);
  assert.equal(loggedOut.user, null);
  assert.equal(loggedOut.role, null);
  assert.equal(loggedOut.restoreFailed, false);
  assert.equal(storage.has('pf_token'), false);
});
