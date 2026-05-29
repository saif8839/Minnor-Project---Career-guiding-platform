import { configureStore } from '@reduxjs/toolkit';
import authReducer from './slices/authSlice';
import treeReducer from './slices/treeSlice';
import searchReducer from './slices/searchSlice';
import summaryReducer from './slices/summarySlice';
import expertReducer from './slices/expertSlice';

const store = configureStore({
  reducer: {
    auth: authReducer,
    tree: treeReducer,
    search: searchReducer,
    summary: summaryReducer,
    experts: expertReducer,
  },
});

export default store;
