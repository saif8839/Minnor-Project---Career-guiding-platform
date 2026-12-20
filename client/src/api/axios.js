import axios from 'axios';

const TOKEN_KEY = 'pf_token';
// Credential failures on these routes are form errors, not expired sessions.
const CREDENTIAL_ROUTES = ['/auth/login', '/auth/register'];

function readToken() {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

function clearToken() {
  try {
    if (typeof localStorage !== 'undefined') localStorage.removeItem(TOKEN_KEY);
  } catch {
    // Ignore storage failures; the in-memory session is still cleared by the handler.
  }
}

export function isCredentialRequest(url = '') {
  const path = String(url).split(/[?#]/)[0].replace(/\/+$/, '');
  return CREDENTIAL_ROUTES.some((route) => path.endsWith(route));
}

const axiosInstance = axios.create({
  baseURL: import.meta.env?.VITE_API_URL || '/api',
  timeout: 40000,
  headers: { 'Content-Type': 'application/json' },
});

let unauthorizedHandler = null;

// Registered once by the store so a 401 can clear both the token and Redux state.
export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = handler;
}

// Attach JWT token to every request, remembering which token it used.
axiosInstance.interceptors.request.use(
  (config) => {
    const token = readToken();
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    config._authToken = token || null;
    return config;
  },
  (error) => Promise.reject(error)
);

// Handle 401 globally
axiosInstance.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      const config = error.config || {};
      const usedToken = config._authToken || null;
      // Only a 401 for a request that carried the *current* session token invalidates the session.
      // This ignores failed logins, outdated requests from an earlier session, and unauthenticated calls.
      if (!isCredentialRequest(config.url) && usedToken && readToken() === usedToken) {
        clearToken();
        if (unauthorizedHandler) unauthorizedHandler(usedToken);
      }
    }
    return Promise.reject(error);
  }
);

export default axiosInstance;
