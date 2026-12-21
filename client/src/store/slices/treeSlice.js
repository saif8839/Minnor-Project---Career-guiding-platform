import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import axiosInstance from '../../api/axios.js';
import { ancestorPath } from '../graphPath.js';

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
}, {
  condition: (nodeId, { getState }) => {
    const tree = getState().tree;
    return !Object.hasOwn(tree.graphChildren, nodeId) && !tree.branches[nodeId]?.loading;
  },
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
}, {
  condition: (nodeId, { getState }) => {
    const tree = getState().tree;
    const status = tree.branches[nodeId];
    return !!status?.canGenerate && !status.loading && !status.generating &&
      Object.hasOwn(tree.graphChildren, nodeId) && tree.graphChildren[nodeId].length === 0;
  },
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

const initialGraph = () => ({
  graphChildren: {},
  graphNodes: {},
  graphChildIds: {},
  expanded: {},
  branches: {},
});

const branch = (state, id) => {
  state.branches[id] ??= {
    loading: false, error: null, canGenerate: false, generating: false,
    generationError: null, generationCode: null, requestId: null, generateRequestId: null,
  };
  return state.branches[id];
};

function saveChildren(state, parentId, children) {
  state.graphChildren[parentId] = children;
  const valid = children.filter(child => child?._id && (parentId === 'root'
    ? child.parentId == null : String(child.parentId) === String(parentId)));
  state.graphChildIds[parentId] = valid.map(child => String(child._id));
  for (const child of valid) state.graphNodes[String(child._id)] = child;
}

const treeSlice = createSlice({
  name: 'tree',
  initialState: {
    rootNode: null,
    selectedPath: [],
    currentChildren: [],
    ...initialGraph(),
    loading: false,
    ...emptyChildrenState,
  },
  reducers: {
    setRootNode: (state, action) => {
      state.rootNode = action.payload;
      state.selectedPath = [action.payload];
      state.currentChildren = [];
      Object.assign(state, initialGraph());
      state.graphNodes[String(action.payload._id)] = action.payload;
      state.loading = false;
      Object.assign(state, emptyChildrenState);
    },
    addToPath: (state, action) => {
      const node = action.payload;
      if (node?._id && String(node.parentId) === String(state.selectedPath.at(-1)?._id)) {
        state.graphNodes[String(node._id)] = node;
      }
      const path = ancestorPath(node?._id, state.rootNode?._id, state.graphNodes);
      if (path) {
        if (!state.rootNode) state.rootNode = path[0];
        state.selectedPath = path;
        for (const ancestor of path.slice(0, -1)) state.expanded[String(ancestor._id)] = true;
      }
    },
    chooseGraphNode: (state, action) => {
      const node = action.payload;
      if (!node?._id || !state.graphNodes[String(node._id)]) return;
      const path = ancestorPath(node._id, state.rootNode?._id, state.graphNodes);
      if (!path) return;
      if (!state.rootNode) state.rootNode = path[0];
      state.selectedPath = path;
    },
    selectPathStep: (state, action) => {
      const index = state.selectedPath.findIndex(node => String(node._id) === String(action.payload));
      if (index !== -1) state.selectedPath = state.selectedPath.slice(0, index + 1);
    },
    toggleBranch: (state, action) => {
      const id = String(action.payload);
      if (!state.graphNodes[id]) return;
      if (state.expanded[id]) {
        delete state.expanded[id];
        const index = state.selectedPath.findIndex(node => String(node._id) === id);
        if (index !== -1) state.selectedPath = state.selectedPath.slice(0, index + 1);
      } else {
        state.expanded[id] = true;
      }
    },
    resetTree: (state) => {
      state.rootNode = null;
      state.selectedPath = [];
      state.currentChildren = [];
      Object.assign(state, initialGraph());
      state.loading = false;
      Object.assign(state, emptyChildrenState);
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchChildren.pending, (state, action) => {
        const id = action.meta.arg;
        const status = branch(state, id);
        status.loading = true;
        status.error = null;
        status.requestId = action.meta.requestId;
        state.loading = true;
        state.error = null;
        state.generationError = null;
        state.canGenerate = false;
        state.generating = false;
        state.generateRequestId = null;
        state.childrenRequestId = action.meta.requestId;
      })
      .addCase(fetchChildren.fulfilled, (state, action) => {
        const id = action.meta.arg;
        const status = state.branches[id];
        if (status?.requestId === action.meta.requestId) {
          status.requestId = null;
          status.loading = false;
          status.error = null;
          status.canGenerate = action.payload.canGenerate && !action.payload.children.length;
          saveChildren(state, id, action.payload.children);
        }
        if (action.meta.requestId !== state.childrenRequestId) return;
        state.loading = false;
        state.currentChildren = action.payload.children;
        state.canGenerate = action.payload.canGenerate;
      })
      .addCase(fetchChildren.rejected, (state, action) => {
        const status = state.branches[action.meta.arg];
        if (status?.requestId === action.meta.requestId) {
          status.loading = false;
          status.error = action.payload?.message || 'Failed to fetch children';
          status.requestId = null;
        }
        if (action.meta.requestId !== state.childrenRequestId) return;
        state.loading = false;
        state.error = action.payload?.message || 'Failed to fetch children';
        state.currentChildren = [];
        state.canGenerate = false;
      })
      .addCase(generateChildren.pending, (state, action) => {
        const status = branch(state, action.meta.arg);
        status.generating = true;
        status.generationError = null;
        status.generationCode = null;
        status.generateRequestId = action.meta.requestId;
        state.generating = true;
        state.generationError = null;
        state.generateRequestId = action.meta.requestId;
      })
      .addCase(generateChildren.fulfilled, (state, action) => {
        const id = action.meta.arg;
        const status = state.branches[id];
        if (status?.generateRequestId === action.meta.requestId) {
          status.generating = false;
          status.generateRequestId = null;
          status.generationError = null;
          status.generationCode = null;
          status.canGenerate = false;
          // A slower GET for the same branch cannot replace generated children.
          status.requestId = null;
          status.loading = false;
          saveChildren(state, id, action.payload.children);
          state.expanded[id] = true;
        }
        if (action.meta.requestId !== state.generateRequestId) return;
        state.generating = false;
        state.generationError = null;
        state.error = null;
        state.currentChildren = action.payload.children;
        state.canGenerate = false;
      })
      .addCase(generateChildren.rejected, (state, action) => {
        const status = state.branches[action.meta.arg];
        if (status?.generateRequestId === action.meta.requestId) {
          status.generating = false;
          status.generateRequestId = null;
          status.generationError = action.payload?.message || 'AI suggestions are unavailable right now.';
          status.generationCode = action.payload?.code || null;
        }
        if (action.meta.requestId !== state.generateRequestId) return;
        state.generating = false;
        state.generationError = action.payload?.message || 'AI suggestions are unavailable right now.';
      })
      .addCase(fetchRootNode.pending, (state) => { state.loading = true; })
      .addCase(fetchRootNode.fulfilled, (state, action) => {
        state.loading = false;
        state.rootNode = action.payload;
        state.graphNodes[String(action.payload._id)] = action.payload;
      })
      .addCase(fetchRootNode.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      });
  },
});

export const { setRootNode, addToPath, chooseGraphNode, selectPathStep, toggleBranch, resetTree } = treeSlice.actions;

export const toggleBranchAndLoad = id => (dispatch, getState) => {
  const tree = getState().tree;
  if (!tree.graphNodes[String(id)]) return;
  const opening = !tree.expanded[id];
  dispatch(toggleBranch(id));
  if (opening) return dispatch(fetchChildren(id));
};

export default treeSlice.reducer;
