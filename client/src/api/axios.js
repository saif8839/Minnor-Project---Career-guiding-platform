import axios from 'axios';

// Access tokens live in memory only. The refresh token is an HttpOnly cookie.
let accessToken = null;
let refreshPromise = null;
let unauthorizedHandler = null;
let sessionRefreshHandler = null;
// Incremented whenever the in-memory session identity changes (login, logout,
// refresh, forced clear). Responses started under an older epoch are ignored.
let authEpoch = 0;
// Scoped capability for pending (unapproved) generated nodes. Not an auth token;
// it only allows access to specific node IDs returned by generation endpoints.
let nodeAccessTokens = [];
export function setNodeAccessToken(token) {
  if (!token) return;
  const parts = String(token).split(',').map(v => v.trim()).filter(Boolean);
  for (const p of parts) if (!nodeAccessTokens.includes(p)) nodeAccessTokens.push(p);
  if (nodeAccessTokens.length > 20) nodeAccessTokens = nodeAccessTokens.slice(-20);
}
export function getNodeAccessToken() { return nodeAccessTokens.join(',') || null; }
export function clearNodeAccessToken() { nodeAccessTokens = []; }

const CREDENTIAL_ROUTES = ['/auth/login', '/auth/register', '/auth/refresh', '/auth/logout'];

export function setAccessToken(token) {
  accessToken = token || null;
  authEpoch++;
  if (!token) clearNodeAccessToken();
}

export function getAccessToken() {
  return accessToken;
}

export function getAuthEpoch() {
  return authEpoch;
}

export function isCredentialRequest(url = '') {
  const path = String(url).split(/[?#]/)[0].replace(/\/+$/, '');
  return CREDENTIAL_ROUTES.some((route) => path.endsWith(route));
}

const axiosInstance = axios.create({
  baseURL: import.meta.env?.VITE_API_URL || '/api',
  timeout: 40000,
  withCredentials: true,
  headers: { 'Content-Type': 'application/json' },
});

// Registered once by the store so a 401 can clear Redux state.
export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = handler;
}

// Registered once by the store so a silent refresh updates the profile.
export function setSessionRefreshHandler(handler) {
  sessionRefreshHandler = handler;
}

export async function refreshAccessToken() {
  if (!refreshPromise) {
    const epoch = authEpoch;
    refreshPromise = axiosInstance.post('/auth/refresh', {}, { headers: { 'X-CSRF': '1' } })
      .then(({ data }) => {
        if (epoch !== authEpoch) {
          // Logout or a newer sign-in happened while the refresh was in flight.
          const error = new Error('Session changed while refreshing.');
          error.code = 'SESSION_SUPERSEDED';
          throw error;
        }
        setAccessToken(data.token);
        sessionRefreshHandler?.(data);
        return data;
      })
      .finally(() => { refreshPromise = null; });
  }
  return refreshPromise;
}

axiosInstance.interceptors.request.use(
  (config) => {
    if (!isCredentialRequest(config.url) && accessToken) {
      config.headers.Authorization = `Bearer ${accessToken}`;
    }
    const nodeAccess = getNodeAccessToken();
    if (!isCredentialRequest(config.url) && nodeAccess) {
      config.headers['X-Node-Access'] = nodeAccess;
    }
    config._authToken = accessToken;
    return config;
  },
  (error) => Promise.reject(error)
);

axiosInstance.interceptors.response.use(
  (response) => {
    const token = response.headers?.['x-node-access'];
    if (token) setNodeAccessToken(token);
    return response;
  },
  async (error) => {
    const config = error.config || {};
    const status = error.response?.status;
    const usedToken = config._authToken || null;
    if (status !== 401 || config._retry || isCredentialRequest(config.url) ||
      !usedToken || usedToken !== accessToken) {
      return Promise.reject(error);
    }
    config._retry = true;
    try {
      const data = await refreshAccessToken();
      config.headers = { ...config.headers, Authorization: `Bearer ${data.token}` };
      return axiosInstance(config);
    } catch (refreshError) {
      // A stale refresh must not clear a session established after it started.
      if (refreshError?.code !== 'SESSION_SUPERSEDED') {
        setAccessToken(null);
        unauthorizedHandler?.();
      }
      return Promise.reject(refreshError);
    }
  }
);

export default axiosInstance;
