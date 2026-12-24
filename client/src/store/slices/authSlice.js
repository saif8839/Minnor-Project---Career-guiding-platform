import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import axiosInstance, { getAuthEpoch, setAccessToken } from '../../api/axios.js';
import { resetTree } from './treeSlice.js';
import { clearSummary, LAST_SUMMARY_KEY, REPORT_TOKEN_PREFIX } from './summarySlice.js';
import { clearSearch } from './searchSlice.js';
import { resetExperts } from './expertSlice.js';
import { clearSkills } from './skillSetSlice.js';
import { resetExplore } from './exploreSlice.js';

export const LOGOUT_PENDING_KEY = 'pf_logout_pending';

const authError = (err, fallback) => ({
  message: err.response?.data?.error || fallback,
  code: err.response?.data?.code || null,
  status: err.response?.status || null,
});

function storage() {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

export function hasPendingLogout() {
  try {
    return Boolean(storage()?.getItem(LOGOUT_PENDING_KEY));
  } catch {
    return false;
  }
}

function markPendingLogout() {
  try {
    storage()?.setItem(LOGOUT_PENDING_KEY, '1');
  } catch {
    // Storage can be unavailable; the in-memory logout still happens.
  }
}

export function clearPendingLogoutMarker() {
  try {
    storage()?.removeItem(LOGOUT_PENDING_KEY);
  } catch {
    // Ignore storage failures.
  }
}

// One in-flight logout/revocation request at a time (multiple tabs/retries can
// otherwise race while the same cookie is being revoked).
let logoutRequest = null;
function revokeServerSession() {
  if (!logoutRequest) {
    logoutRequest = axiosInstance
      .post('/auth/logout', {}, { headers: { 'X-CSRF': '1' } })
      .finally(() => { logoutRequest = null; });
  }
  return logoutRequest;
}

export const loginUser = createAsyncThunk('auth/login', async (credentials, { rejectWithValue }) => {
  try {
    const { data } = await axiosInstance.post('/auth/login', credentials);
    clearPendingLogoutMarker();
    setAccessToken(data.token);
    return data;
  } catch (err) {
    return rejectWithValue(authError(err, 'Sign in failed. Please try again.'));
  }
});

export const registerUser = createAsyncThunk('auth/register', async (userData, { rejectWithValue }) => {
  try {
    const { data } = await axiosInstance.post('/auth/register', userData);
    clearPendingLogoutMarker();
    setAccessToken(data.token);
    return data;
  } catch (err) {
    return rejectWithValue(authError(err, 'Registration failed. Please try again.'));
  }
});

export const restoreSession = createAsyncThunk('auth/restoreSession', async (_, { rejectWithValue }) => {
  // An explicit logout whose server revocation failed must not silently sign
  // the user back in from the still-present HttpOnly refresh cookie.
  if (hasPendingLogout()) {
    return rejectWithValue({
      message: 'Signed out on this device. Server revocation will retry when online.',
      code: 'LOGOUT_PENDING',
      status: null,
    });
  }
  const epoch = getAuthEpoch();
  try {
    // The HttpOnly refresh cookie is the only persisted credential.
    const { data } = await axiosInstance.post('/auth/refresh', {}, { headers: { 'X-CSRF': '1' } });
    if (epoch !== getAuthEpoch() || hasPendingLogout()) {
      return rejectWithValue({
        message: 'Session changed while restoring.',
        code: 'SESSION_SUPERSEDED',
        status: null,
      });
    }
    setAccessToken(data.token);
    return { user: data.user, token: data.token };
  } catch (err) {
    return rejectWithValue(authError(err, 'Could not verify your session.'));
  }
});

export const retryLogoutRevocation = createAsyncThunk('auth/retryLogout', async (_, { dispatch }) => {
  if (!hasPendingLogout()) return { revoked: false, pending: false };
  try {
    await revokeServerSession();
    clearPendingLogoutMarker();
    dispatch(logoutRevocationConfirmed());
    return { revoked: true, pending: false };
  } catch {
    dispatch(logoutRevocationPending());
    return { revoked: false, pending: true };
  }
});

export const requestExpert = createAsyncThunk('auth/requestExpert', async (_, { rejectWithValue }) => {
  try {
    const { data } = await axiosInstance.post('/auth/request-expert');
    return data;
  } catch (err) {
    return rejectWithValue(authError(err, 'Could not submit your mentor request.'));
  }
});

export const deleteAccount = createAsyncThunk(
  'auth/deleteAccount',
  async ({ password, confirm }, { dispatch, rejectWithValue }) => {
    try {
      await axiosInstance.delete('/auth/account', { data: { password, confirm } });
      clearPendingLogoutMarker();
      // The server already removed every session for this account, so local
      // logout clears user-specific Redux state and stored report capability
      // keys without attempting to revoke the deleted session again.
      await dispatch(logoutUser({ localOnly: true }));
      return { deleted: true };
    } catch (err) {
      return rejectWithValue(authError(err, 'Account deletion failed. Please try again.'));
    }
  },
);

const authSlice = createSlice({
  name: 'auth',
  initialState: {
    user: null,
    token: null,
    role: null,
    isAuthenticated: false,
    status: 'idle',
    initialized: false,
    restoreFailed: false,
    loading: false,
    error: null,
    errorCode: null,
    restoreRequestId: null,
    logoutState: 'idle', // idle | local | confirmed
    logoutPending: false,
    deleting: false,
    deleteError: null,
    deleteErrorCode: null,
  },
  reducers: {
    setCredentials: (state, action) => {
      state.user = action.payload.user;
      state.token = action.payload.token;
      state.role = action.payload.user?.role;
      state.isAuthenticated = true;
      state.status = 'ready';
      state.initialized = true;
      state.restoreFailed = false;
      state.restoreRequestId = null;
      state.logoutState = 'idle';
      state.logoutPending = false;
      state.deleting = false;
      state.deleteError = null;
      state.deleteErrorCode = null;
    },
    logout: (state, action) => {
      state.user = null;
      state.token = null;
      state.role = null;
      state.isAuthenticated = false;
      state.status = 'ready';
      state.initialized = true;
      state.restoreFailed = false;
      state.loading = false;
      state.error = null;
      state.errorCode = null;
      state.restoreRequestId = null;
      state.logoutState = action.payload?.logoutState || 'local';
      state.logoutPending = Boolean(action.payload?.pending);
      state.deleting = false;
      state.deleteError = null;
      state.deleteErrorCode = null;
    },
    logoutRevocationConfirmed: (state) => {
      state.logoutState = 'confirmed';
      state.logoutPending = false;
    },
    logoutRevocationPending: (state) => {
      state.logoutState = 'local';
      state.logoutPending = true;
    },
    clearError: (state) => { state.error = null; state.errorCode = null; },
    clearDeleteError: (state) => { state.deleteError = null; state.deleteErrorCode = null; },
  },
  extraReducers: (builder) => {
    builder
      .addCase(loginUser.pending, (state) => { state.loading = true; state.error = null; state.errorCode = null; })
      .addCase(loginUser.fulfilled, (state, action) => {
        state.loading = false;
        state.error = null;
        state.errorCode = null;
        state.restoreFailed = false;
        state.restoreRequestId = null;
        state.user = action.payload.user;
        state.token = action.payload.token;
        state.role = action.payload.user?.role;
        state.isAuthenticated = true;
        state.status = 'ready';
        state.initialized = true;
        state.logoutState = 'idle';
        state.logoutPending = false;
        state.deleting = false;
        state.deleteError = null;
        state.deleteErrorCode = null;
      })
      .addCase(loginUser.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload?.message || 'Sign in failed.';
        state.errorCode = action.payload?.code || null;
        state.status = 'ready';
        state.initialized = true;
      })
      .addCase(registerUser.pending, (state) => { state.loading = true; state.error = null; state.errorCode = null; })
      .addCase(registerUser.fulfilled, (state, action) => {
        state.loading = false;
        state.error = null;
        state.errorCode = null;
        state.restoreFailed = false;
        state.restoreRequestId = null;
        state.user = action.payload.user;
        state.token = action.payload.token;
        state.role = action.payload.user?.role;
        state.isAuthenticated = true;
        state.status = 'ready';
        state.initialized = true;
        state.logoutState = 'idle';
        state.logoutPending = false;
        state.deleting = false;
        state.deleteError = null;
        state.deleteErrorCode = null;
      })
      .addCase(registerUser.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload?.message || 'Registration failed.';
        state.errorCode = action.payload?.code || null;
        state.status = 'ready';
        state.initialized = true;
      })
      .addCase(restoreSession.pending, (state, action) => {
        state.status = 'restoring';
        state.restoreFailed = false;
        state.error = null;
        state.errorCode = null;
        state.restoreRequestId = action.meta.requestId;
      })
      .addCase(restoreSession.fulfilled, (state, action) => {
        if (action.meta.requestId !== state.restoreRequestId) return;
        state.restoreRequestId = null;
        state.user = action.payload.user;
        state.token = action.payload.token;
        state.role = action.payload.user?.role;
        state.isAuthenticated = true;
        state.status = 'ready';
        state.initialized = true;
        state.restoreFailed = false;
        state.error = null;
        state.errorCode = null;
        state.logoutState = 'idle';
        state.logoutPending = false;
        state.deleting = false;
        state.deleteError = null;
        state.deleteErrorCode = null;
      })
      .addCase(restoreSession.rejected, (state, action) => {
        if (action.meta.requestId !== state.restoreRequestId) return;
        state.restoreRequestId = null;
        const payload = action.payload || {};
        state.initialized = true;
        if (payload.code === 'LOGOUT_PENDING') {
          state.user = null;
          state.role = null;
          state.token = null;
          state.isAuthenticated = false;
          state.status = 'ready';
          state.restoreFailed = false;
          state.error = null;
          state.errorCode = null;
          state.logoutState = 'local';
          state.logoutPending = true;
        } else if (payload.status === 401 || payload.code === 'TOKEN_MISSING') {
          state.user = null;
          state.role = null;
          state.token = null;
          state.isAuthenticated = false;
          state.status = 'ready';
          state.restoreFailed = false;
          state.error = null;
          state.errorCode = null;
        } else {
          // Temporary failure (network/5xx): the refresh cookie may still be valid.
          state.user = null;
          state.role = null;
          state.isAuthenticated = false;
          state.status = 'ready';
          state.restoreFailed = true;
          state.error = payload.message || 'Could not verify your session.';
          state.errorCode = payload.code || 'SESSION_CHECK_FAILED';
        }
      })
      .addCase(requestExpert.pending, (state) => { state.loading = true; state.error = null; state.errorCode = null; })
      .addCase(requestExpert.fulfilled, (state, action) => {
        state.loading = false;
        state.user = action.payload.user;
        state.role = action.payload.user?.role;
      })
      .addCase(requestExpert.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload?.message || 'Could not submit your mentor request.';
        state.errorCode = action.payload?.code || null;
      })
      .addCase(deleteAccount.pending, (state) => {
        state.deleting = true;
        state.deleteError = null;
        state.deleteErrorCode = null;
      })
      .addCase(deleteAccount.fulfilled, (state) => {
        state.deleting = false;
        state.deleteError = null;
        state.deleteErrorCode = null;
      })
      .addCase(deleteAccount.rejected, (state, action) => {
        state.deleting = false;
        state.deleteError = action.payload?.message || 'Account deletion failed. Please try again.';
        state.deleteErrorCode = action.payload?.code || null;
      });
  },
});

// Clears every user-specific slice, not just the token.
export const logoutUser = ({ localOnly = false } = {}) => async (dispatch) => {
  // Mark an explicit logout before any network call so reloading while offline
  // (or after a failed request) cannot restore the old session.
  if (!localOnly) markPendingLogout();
  const pending = hasPendingLogout();

  // Sensitive client state is cleared synchronously, before awaiting the server.
  setAccessToken(null);
  dispatch(logout({ pending }));
  dispatch(resetTree());
  dispatch(clearSummary());
  dispatch(clearSearch());
  dispatch(resetExperts());
  dispatch(clearSkills());
  dispatch(resetExplore());
  try {
    localStorage.removeItem(LAST_SUMMARY_KEY);
    localStorage.removeItem('pf_token');
  } catch {
    // Storage may be unavailable; in-memory state is still cleared.
  }
  try {
    if (typeof sessionStorage !== 'undefined') {
      for (let index = sessionStorage.length - 1; index >= 0; index--) {
        const key = sessionStorage.key(index);
        if (key?.startsWith(REPORT_TOKEN_PREFIX)) sessionStorage.removeItem(key);
      }
    }
  } catch {
    // Ignore storage failures.
  }

  if (localOnly) return { revoked: false, pending };
  try {
    await revokeServerSession();
    clearPendingLogoutMarker();
    dispatch(logoutRevocationConfirmed());
    return { revoked: true, pending: false };
  } catch {
    // Local logout succeeded; server revocation is pending and retried on reconnect.
    dispatch(logoutRevocationPending());
    return { revoked: false, pending: true };
  }
};

export const {
  setCredentials,
  logout,
  logoutRevocationConfirmed,
  logoutRevocationPending,
  clearError,
  clearDeleteError,
} = authSlice.actions;
export default authSlice.reducer;
