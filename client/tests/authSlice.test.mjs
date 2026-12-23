import test from 'node:test';
import assert from 'node:assert/strict';

const {
  default: reducer,
  restoreSession,
  loginUser,
  logout,
  logoutRevocationConfirmed,
  logoutRevocationPending,
  setCredentials,
} = await import('../src/store/slices/authSlice.js');

const initial = () => reducer(undefined, { type: '@@init' });

test('authentication starts uninitialized with no persisted token', () => {
  const state = initial();
  assert.equal(state.initialized, false);
  assert.equal(state.status, 'idle');
  assert.equal(state.isAuthenticated, false);
  assert.equal(state.token, null);
  assert.equal(state.user, null);
  assert.equal(state.restoreFailed, false);
  assert.equal(state.logoutState, 'idle');
  assert.equal(state.logoutPending, false);
});

test('session restoration exposes a loading status then restores the profile', () => {
  const restoring = reducer(initial(), restoreSession.pending('request-1'));
  assert.equal(restoring.status, 'restoring');
  assert.equal(restoring.initialized, false);

  const restored = reducer(restoring, restoreSession.fulfilled({
    user: { id: 'u1', name: 'Restored User', email: 'a@b.co', role: 'student', expertStatus: 'none' },
    token: 'token-1',
  }, 'request-1', undefined));
  assert.equal(restored.status, 'ready');
  assert.equal(restored.initialized, true);
  assert.equal(restored.isAuthenticated, true);
  assert.equal(restored.user.name, 'Restored User');
  assert.equal(restored.role, 'student');
  assert.equal(restored.restoreFailed, false);
});

test('an invalid session clears the token and user state', () => {
  const restoring = reducer(initial(), restoreSession.pending('request-2'));
  const rejected = reducer(restoring, restoreSession.rejected(null, 'request-2', undefined, {
    status: 401,
    code: 'TOKEN_EXPIRED',
  }));
  assert.equal(rejected.initialized, true);
  assert.equal(rejected.isAuthenticated, false);
  assert.equal(rejected.user, null);
  assert.equal(rejected.token, null);
  assert.equal(rejected.restoreFailed, false);
});

test('a pending explicit logout blocks automatic restoration without showing an error', () => {
  const restoring = reducer(initial(), restoreSession.pending('request-logout'));
  const blocked = reducer(restoring, restoreSession.rejected(null, 'request-logout', undefined, {
    status: null,
    code: 'LOGOUT_PENDING',
    message: 'Signed out on this device.',
  }));
  assert.equal(blocked.initialized, true);
  assert.equal(blocked.status, 'ready');
  assert.equal(blocked.isAuthenticated, false);
  assert.equal(blocked.user, null);
  assert.equal(blocked.token, null);
  assert.equal(blocked.restoreFailed, false);
  assert.equal(blocked.error, null);
  assert.equal(blocked.logoutState, 'local');
  assert.equal(blocked.logoutPending, true);
});

test('a network failure during restoration is retryable without a persisted token', () => {
  const restoring = reducer(initial(), restoreSession.pending('request-3'));
  const rejected = reducer(restoring, restoreSession.rejected(null, 'request-3', undefined, {
    status: 503,
    code: 'SESSION_CHECK_FAILED',
  }));
  assert.equal(rejected.initialized, true);
  assert.equal(rejected.isAuthenticated, false);
  assert.equal(rejected.token, null);
  assert.equal(rejected.restoreFailed, true);
  assert.ok(rejected.error);
});

test('a stale restore cannot overwrite a newer session', () => {
  const restoring = reducer(initial(), restoreSession.pending('old-request'));
  const signedIn = reducer(restoring, setCredentials({
    user: { id: 'u3', name: 'New User', role: 'student' },
    token: 'new-token',
  }));
  const staleRejection = reducer(signedIn, restoreSession.rejected(null, 'old-request', undefined, {
    status: 401,
    code: 'TOKEN_EXPIRED',
  }));
  assert.equal(staleRejection.isAuthenticated, true);
  assert.equal(staleRejection.token, 'new-token');
  assert.equal(staleRejection.user.name, 'New User');

  const staleResponse = reducer(signedIn, restoreSession.fulfilled({
    user: { id: 'u1', name: 'Old User', role: 'expert', expertStatus: 'approved' },
    token: 'old-token',
  }, 'old-request', undefined));
  assert.equal(staleResponse.token, 'new-token');
  assert.equal(staleResponse.user.name, 'New User');
  assert.equal(staleResponse.role, 'student');
});

test('a failed login keeps its authentication error message', () => {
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

test('local logout state is distinct from a confirmed server revocation', () => {
  const loggedIn = reducer(initial(), setCredentials({
    token: 'session-token',
    user: { id: 'u4', name: 'Session User', role: 'student' },
  }));
  const local = reducer(loggedIn, logout({ pending: true }));
  assert.equal(local.isAuthenticated, false);
  assert.equal(local.logoutState, 'local');
  assert.equal(local.logoutPending, true);

  const stillPending = reducer(local, logoutRevocationPending());
  assert.equal(stillPending.logoutState, 'local');
  assert.equal(stillPending.logoutPending, true);

  const confirmed = reducer(stillPending, logoutRevocationConfirmed());
  assert.equal(confirmed.logoutState, 'confirmed');
  assert.equal(confirmed.logoutPending, false);
  assert.equal(confirmed.isAuthenticated, false);

  const localOnly = reducer(loggedIn, logout());
  assert.equal(localOnly.logoutState, 'local');
  assert.equal(localOnly.logoutPending, false);
});

test('a successful login resets local logout state and pending revocation', () => {
  const pending = reducer(initial(), logout({ pending: true }));
  const loggedIn = reducer(pending, loginUser.fulfilled({
    token: 'fresh-token',
    user: { id: 'u5', name: 'Fresh User', role: 'student' },
  }));
  assert.equal(loggedIn.logoutState, 'idle');
  assert.equal(loggedIn.logoutPending, false);
  assert.equal(loggedIn.isAuthenticated, true);
});

test('a late restore rejection cannot overwrite a newer authenticated session', () => {
  const restoring = reducer(initial(), restoreSession.pending('old-request'));
  const newer = reducer(restoring, setCredentials({
    token: 'newer-token',
    user: { id: 'u6', name: 'Newer User', role: 'expert', expertStatus: 'approved' },
  }));
  assert.equal(newer.restoreRequestId, null);
  const staleRejected = reducer(newer, restoreSession.rejected(null, 'old-request', undefined, {
    status: 401,
    code: 'TOKEN_EXPIRED',
  }));
  assert.equal(staleRejected.token, 'newer-token');
  assert.equal(staleRejected.user.name, 'Newer User');
  assert.equal(staleRejected.isAuthenticated, true);
});

test('login sets the role and logout clears the in-memory credentials', () => {
  const loggedIn = reducer(initial(), loginUser.fulfilled({
    token: 'login-token',
    user: { id: 'u2', name: 'Mentor', role: 'expert', expertStatus: 'approved' },
  }));
  assert.equal(loggedIn.isAuthenticated, true);
  assert.equal(loggedIn.role, 'expert');
  assert.equal(loggedIn.user.expertStatus, 'approved');
  assert.equal(loggedIn.token, 'login-token');

  const loggedOut = reducer(loggedIn, logout());
  assert.equal(loggedOut.isAuthenticated, false);
  assert.equal(loggedOut.user, null);
  assert.equal(loggedOut.role, null);
  assert.equal(loggedOut.token, null);
  assert.equal(loggedOut.restoreFailed, false);
});
