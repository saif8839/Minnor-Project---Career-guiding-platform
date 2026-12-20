import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import axiosInstance from '../../api/axios.js';

export const fetchChildren = createAsyncThunk('tree/fetchChildren', async (nodeId, { rejectWithValue }) => {
  try {
    const url = nodeId === 'root' ? '/nodes' : `/nodes/${nodeId}`;
    const { data } = await axiosInstance.get(url);
    return data;
  } catch (err) {
    return rejectWithValue(err.response?.data?.error || 'Failed to fetch children');
  }
});

export const fetchRootNode = createAsyncThunk('tree/fetchRootNode', async (nodeId, { rejectWithValue }) => {
  try {
    const { data } = await axiosInstance.get(`/nodes/single/${nodeId}`);
    return data;
  } catch (err) {
    return rejectWithValue(err.response?.data?.error || 'Failed to fetch node');
  }
});

const treeSlice = createSlice({
  name: 'tree',
  initialState: {
    rootNode: null,
    selectedPath: [],
    currentChildren: [],
    loading: false,
    error: null,
  },
  reducers: {
    setRootNode: (state, action) => {
      state.rootNode = action.payload;
      state.selectedPath = [action.payload];
      state.currentChildren = [];
    },
    addToPath: (state, action) => {
      const node = action.payload;
      // Find if we're branching from an existing point
      const idx = state.selectedPath.findIndex((n) => n._id === node._id);
      if (idx === -1) {
        state.selectedPath.push(node);
      } else {
        state.selectedPath = state.selectedPath.slice(0, idx + 1);
      }
    },
    resetTree: (state) => {
      state.rootNode = null;
      state.selectedPath = [];
      state.currentChildren = [];
      state.error = null;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchChildren.pending, (state) => { state.loading = true; state.error = null; })
      .addCase(fetchChildren.fulfilled, (state, action) => {
        state.loading = false;
        state.currentChildren = action.payload;
      })
      .addCase(fetchChildren.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
        state.currentChildren = [];
      })
      .addCase(fetchRootNode.pending, (state) => { state.loading = true; })
      .addCase(fetchRootNode.fulfilled, (state, action) => {
        state.loading = false;
        state.rootNode = action.payload;
      })
      .addCase(fetchRootNode.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      });
  },
});

export const { setRootNode, addToPath, resetTree } = treeSlice.actions;
export default treeSlice.reducer;
