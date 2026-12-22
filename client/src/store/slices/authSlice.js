import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import axiosInstance from '../../api/axios.js';
import { resetTree } from './treeSlice.js';
import { clearSummary, LAST_SUMMARY_KEY } from './summarySlice.js';
import { clearSearch } from './searchSlice.js';
import { resetExperts } from './expertSlice.js';
import { clearSkills } from './skillSetSlice.js';
import { resetExplore } from './exploreSlice.js';

const TOKEN_KEY = 'pf_token';

function readStoredToken() {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

function storeToken(token) {
  try {
    if (typeof localStorage === 'undefined') return;
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    // Storage can be unavailable (private mode); the session then lives in memory only.
  }
}

const authError = (err, fallback) => ({
  message: err.response?.data?.error || fallback,
  code: err.response?.data?.code || null,
  status: err.response?.status || null,
});

export const loginUser = createAsyncThunk('auth/login', async (credentials, { rejectWithValue }) => {
  try {
    const { data } = await axiosInstance.post('/auth/login', credentials);
    storeToken(data.token);
    return data;
  } catch (err) {
    return rejectWithValue(authError(err, 'Sign in failed. Please try again.'));
  }
});

export const registerUser = createAsyncThunk('auth/register', async (userData, { rejectWithValue }) => {
  try {
    const { data } = await axiosInstance.post('/auth/register', userData);
    storeToken(data.token);
    return data;
  } catch (err) {
    return rejectWithValue(authError(err, 'Registration failed. Please try again.'));
  }
});

export const restoreSession = createAsyncThunk('auth/restoreSession', async (_, { rejectWithValue }) => {
  const token = readStoredToken();
  if (!token) return rejectWithValue({ code: 'TOKEN_MISSING', status: null, usedToken: null });
  try {
    const { data } = await axiosInstance.get('/auth/me');
    return { user: data.user, token };
  } catch (err) {
    return rejectWithValue({ ...authError(err, 'Could not verify your session.'), usedToken: token });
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

const authSlice = createSlice({
  name: 'auth',
  initialState: {
    user: null,
    token: readStoredToken(),
    role: null,
    isAuthenticated: !!readStoredToken(),
    status: 'idle',
    initialized: false,
    restoreFailed: false,
    loading: false,
    error: null,
    errorCode: null,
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
      storeToken(action.payload.token);
    },
    logout: (state) => {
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
      storeToken(null);
    },
    clearError: (state) => { state.error = null; state.errorCode = null; },
  },
  extraReducers: (builder) => {
    builder
      .addCase(loginUser.pending, (state) => { state.loading = true; state.error = null; state.errorCode = null; })
      .addCase(loginUser.fulfilled, (state, action) => {
        state.loading = false;
        state.error = null;
        state.errorCode = null;
        state.restoreFailed = false;
        state.user = action.payload.user;
        state.token = action.payload.token;
        state.role = action.payload.user?.role;
        state.isAuthenticated = true;
        state.status = 'ready';
        state.initialized = true;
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
        state.user = action.payload.user;
        state.token = action.payload.token;
        state.role = action.payload.user?.role;
        state.isAuthenticated = true;
        state.status = 'ready';
        state.initialized = true;
      })
      .addCase(registerUser.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload?.message || 'Registration failed.';
        state.errorCode = action.payload?.code || null;
        state.status = 'ready';
        state.initialized = true;
      })
      .addCase(restoreSession.pending, (state) => {
        state.status = 'restoring';
        state.restoreFailed = false;
        state.error = null;
        state.errorCode = null;
      })
      .addCase(restoreSession.fulfilled, (state, action) => {
        // Ignore a stale restore that finished after the session changed.
        if (state.token !== action.payload.token) return;
        state.user = action.payload.user;
        state.token = action.payload.token;
        state.role = action.payload.user?.role;
        state.isAuthenticated = true;
        state.status = 'ready';
        state.initialized = true;
        state.restoreFailed = false;
        state.error = null;
        state.errorCode = null;
      })
      .addCase(restoreSession.rejected, (state, action) => {
        const payload = action.payload || {};
        // Ignore results belonging to a superseded or already-cleared session
        // (including tokenless restores that raced with a newer login).
        if (
          Object.prototype.hasOwnProperty.call(payload, 'usedToken') &&
          state.token !== payload.usedToken
        ) {
          return;
        }
        state.initialized = true;
        if (payload.status === 401 || payload.code === 'TOKEN_MISSING') {
          state.user = null;
          state.role = null;
          state.token = null;
          state.isAuthenticated = false;
          state.status = 'ready';
          state.restoreFailed = false;
          state.error = null;
          state.errorCode = null;
          storeToken(null);
        } else {
          // Temporary failure (network/5xx): keep the token and let the user retry.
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
      });
  },
});

// Clears every user-specific slice, not just the token.
export const logoutUser = () => (dispatch) => {
  dispatch(logout());
  dispatch(resetTree());
  dispatch(clearSummary());
  dispatch(clearSearch());
  dispatch(resetExperts());
  dispatch(clearSkills());
  dispatch(resetExplore());
  try {
    localStorage.removeItem(LAST_SUMMARY_KEY);
  } catch {
    // Storage may be unavailable; in-memory state is still cleared.
  }
};

export const { setCredentials, logout, clearError } = authSlice.actions;
export default authSlice.reducer;
