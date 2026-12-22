import { configureStore } from '@reduxjs/toolkit';
import authReducer, { logoutUser } from './slices/authSlice.js';
import treeReducer from './slices/treeSlice.js';
import searchReducer from './slices/searchSlice.js';
import summaryReducer from './slices/summarySlice.js';
import expertReducer from './slices/expertSlice.js';
import skillSetReducer from './slices/skillSetSlice.js';
import exploreReducer from './slices/exploreSlice.js';
import { setUnauthorizedHandler } from '../api/axios.js';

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
setUnauthorizedHandler(() => store.dispatch(logoutUser()));

export default store;
