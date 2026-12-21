import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import axiosInstance from '../../api/axios.js';

export const fetchChildren = createAsyncThunk('tree/fetchChildren', async (nodeId, { rejectWithValue }) => {
  try {
    const url = nodeId === 'root' ? '/nodes' : `/nodes/${nodeId}`;
    const { data, headers } = await axiosInstance.get(url);
    const canGenerate = nodeId !== 'root' &&
      String(headers?.['x-can-generate']).toLowerCase() === 'true';
    return { nodeId, children: data, canGenerate };
  } catch (err) {
    return rejectWithValue({
      nodeId,
      message: err.response?.data?.error || 'Failed to fetch children',
    });
  }
});

export const generateChildren = createAsyncThunk('tree/generateChildren', async (nodeId, { rejectWithValue }) => {
  try {
    const { data } = await axiosInstance.post(`/nodes/${nodeId}/generate`, {});
    return { nodeId, children: data };
  } catch (err) {
    return rejectWithValue({
      nodeId,
      message: err.response?.data?.error || 'AI suggestions are unavailable right now.',
      code: err.response?.data?.code || null,
    });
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

const emptyChildrenState = {
  error: null,
  generationError: null,
  canGenerate: false,
  generating: false,
  childrenRequestId: null,
  generateRequestId: null,
};

const treeSlice = createSlice({
  name: 'tree',
  initialState: {
    rootNode: null,
    selectedPath: [],
    currentChildren: [],
    graphChildren: {},
    loading: false,
    ...emptyChildrenState,
  },
  reducers: {
    setRootNode: (state, action) => {
      state.rootNode = action.payload;
      state.selectedPath = [action.payload];
      state.currentChildren = [];
      state.graphChildren = {};
      state.loading = false;
      Object.assign(state, emptyChildrenState);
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
    chooseGraphNode: (state, action) => {
      const node = action.payload;
      const parentIndex = state.selectedPath.findIndex(n => String(n._id) === String(node.parentId));
      const existingIndex = state.selectedPath.findIndex(n => String(n._id) === String(node._id));
      if (existingIndex !== -1) state.selectedPath = state.selectedPath.slice(0, existingIndex + 1);
      else if (parentIndex !== -1) state.selectedPath = [...state.selectedPath.slice(0, parentIndex + 1), node];
      else if (!state.rootNode) {
        state.rootNode = node;
        state.selectedPath = [node];
        state.graphChildren = {};
      }
    },
    resetTree: (state) => {
      state.rootNode = null;
      state.selectedPath = [];
      state.currentChildren = [];
      state.graphChildren = {};
      state.loading = false;
      Object.assign(state, emptyChildrenState);
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchChildren.pending, (state, action) => {
        state.loading = true;
        state.error = null;
        state.generationError = null;
        state.canGenerate = false;
        state.generating = false;
        state.generateRequestId = null;
        state.childrenRequestId = action.meta.requestId;
      })
      .addCase(fetchChildren.fulfilled, (state, action) => {
        if (action.meta.requestId !== state.childrenRequestId) return;
        state.loading = false;
        state.currentChildren = action.payload.children;
        state.graphChildren[action.payload.nodeId] = action.payload.children;
        state.canGenerate = action.payload.canGenerate;
      })
      .addCase(fetchChildren.rejected, (state, action) => {
        if (action.meta.requestId !== state.childrenRequestId) return;
        state.loading = false;
        state.error = action.payload?.message || 'Failed to fetch children';
        state.currentChildren = [];
        state.canGenerate = false;
      })
      .addCase(generateChildren.pending, (state, action) => {
        state.generating = true;
        state.generationError = null;
        state.generateRequestId = action.meta.requestId;
      })
      .addCase(generateChildren.fulfilled, (state, action) => {
        if (action.meta.requestId !== state.generateRequestId) return;
        state.generating = false;
        state.generationError = null;
        state.error = null;
        state.currentChildren = action.payload.children;
        state.graphChildren[action.payload.nodeId] = action.payload.children;
        state.canGenerate = false;
      })
      .addCase(generateChildren.rejected, (state, action) => {
        if (action.meta.requestId !== state.generateRequestId) return;
        state.generating = false;
        state.generationError = action.payload?.message || 'AI suggestions are unavailable right now.';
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

export const { setRootNode, addToPath, chooseGraphNode, resetTree } = treeSlice.actions;
export default treeSlice.reducer;
