import { configureStore } from '@reduxjs/toolkit';
import authReducer from './slices/authSlice.js';
import treeReducer from './slices/treeSlice.js';
import searchReducer from './slices/searchSlice.js';
import summaryReducer from './slices/summarySlice.js';
import expertReducer from './slices/expertSlice.js';
import skillSetReducer from './slices/skillSetSlice.js';
import exploreReducer from './slices/exploreSlice.js';
import { setSessionRefreshHandler, setUnauthorizedHandler } from '../api/axios.js';
import { logoutUser, retryLogoutRevocation, setCredentials } from './slices/authSlice.js';

const store = configureStore({
  reducer: {
    auth: authReducer,
    tree: treeReducer,
    search: searchReducer,
    summary: summaryReducer,
    experts: expertReducer,
    skillSet: skillSetReducer,
    explore: exploreReducer,
  },
});

// A rejected or expired token clears stored credentials and user-specific state.
setUnauthorizedHandler(() => store.dispatch(logoutUser({ localOnly: true })));
setSessionRefreshHandler(data => store.dispatch(setCredentials(data)));

// Retry an unconfirmed server logout as soon as the browser reconnects.
export function bindLogoutReconnect(target) {
  if (!target || typeof target.addEventListener !== 'function') return () => {};
  const listener = () => { store.dispatch(retryLogoutRevocation()); };
  target.addEventListener('online', listener);
  return () => target.removeEventListener('online', listener);
}

if (typeof window !== 'undefined') bindLogoutReconnect(window);

export default store;
