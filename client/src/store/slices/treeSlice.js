import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import axiosInstance from '../../api/axios.js';
import { ancestorPath } from '../graphPath.js';
import { validatePathIds } from '../../utils/pathUrl.js';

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
      Object.hasOwn(tree.graphChildren, nodeId);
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

export const restorePath = createAsyncThunk('tree/restorePath', async (values, { getState, rejectWithValue }) => {
  const { ids, error } = validatePathIds(values);
  if (error) return rejectWithValue(error);
  if (!ids.length) {
    return rejectWithValue({ code: 'PATH_EMPTY', message: 'This link does not contain a career path.' });
  }
  const tree = getState().tree;
  const nodes = [];
  for (const id of ids) {
    const cached = tree.graphNodes[id];
    if (cached) {
      nodes.push(cached);
      continue;
    }
    try {
      const { data } = await axiosInstance.get(`/nodes/single/${id}`);
      nodes.push(data);
    } catch (err) {
      const missing = err.response?.status === 404;
      return rejectWithValue({
        code: missing ? 'PATH_NODE_MISSING' : 'PATH_FETCH_FAILED',
        message: missing
          ? 'One of the career steps in this link no longer exists.'
          : err.response?.data?.error || 'The shared path could not be loaded.',
        nodeId: id,
      });
    }
  }
  for (let index = 1; index < nodes.length; index++) {
    if (String(nodes[index].parentId) !== String(nodes[index - 1]._id)) {
      return rejectWithValue({
        code: 'PATH_NOT_CONTIGUOUS',
        message: 'This link contains career steps that are not connected in order.',
      });
    }
  }
  const ancestors = nodes.slice(0, -1)
    .filter(node => !Object.hasOwn(tree.graphChildren, String(node._id)) && !tree.branches[String(node._id)]?.loading);
  const results = await Promise.allSettled(ancestors.map(async node => {
    const id = String(node._id);
    const { data, headers } = await axiosInstance.get(`/nodes/${id}`);
    return { id, children: data, canGenerate: String(headers?.['x-can-generate']).toLowerCase() === 'true' };
  }));
  const failed = results.find(result => result.status === 'rejected');
  if (failed) {
    return rejectWithValue({
      code: 'PATH_FETCH_FAILED',
      message: failed.reason?.response?.data?.error || 'The shared path could not be loaded.',
    });
  }
  return { nodes, children: results.map(result => result.value) };
}, {
  condition: (values, { getState }) => !getState().tree.restore?.loading || getState().tree.restore?.ids?.join(',') !== values.map(String).join(','),
});

const emptyChildrenState = {
  error: null,
  generationError: null,
  generationCode: null,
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

const emptyRestoreState = { ids: [], loading: false, error: null, code: null, requestId: null };
const cancelRestore = (state) => { Object.assign(state.restore, emptyRestoreState); };

const branch = (state, id) => {
  state.branches[id] ??= {
    loading: false, error: null, canGenerate: false, generating: false,
    generationError: null, generationCode: null, requestId: null, generateRequestId: null,
  };
  return state.branches[id];
};

function validChild(parentId, child) {
  if (!child?._id) return false;
  return parentId === 'root'
    ? child.parentId == null
    : String(child.parentId) === String(parentId);
}

function mergeChildren(existing, incoming, parentId) {
  const seen = new Set(existing.map(child => String(child._id)));
  const additions = [];
  for (const child of incoming) {
    if (!validChild(parentId, child)) continue;
    const id = String(child._id);
    if (seen.has(id)) continue;
    seen.add(id);
    additions.push(child);
  }
  return [...existing, ...additions];
}

function saveChildren(state, parentId, children) {
  state.graphChildren[parentId] = children;
  const valid = children.filter(child => validChild(parentId, child));
  state.graphChildIds[parentId] = valid.map(child => String(child._id));
  for (const child of valid) state.graphNodes[String(child._id)] = child;
}

function appendChildren(state, parentId, children) {
  const merged = mergeChildren(state.graphChildren[parentId] ?? [], children, parentId);
  state.graphChildren[parentId] = merged;
  state.graphChildIds[parentId] = merged.map(child => String(child._id));
  for (const child of merged) state.graphNodes[String(child._id)] = child;
}

const treeSlice = createSlice({
  name: 'tree',
  initialState: {
    rootNode: null,
    selectedPath: [],
    currentChildren: [],
    ...initialGraph(),
    restore: { ...emptyRestoreState },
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
      cancelRestore(state);
    },
    addToPath: (state, action) => {
      cancelRestore(state);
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
      cancelRestore(state);
      const node = action.payload;
      if (!node?._id || !state.graphNodes[String(node._id)]) return;
      const path = ancestorPath(node._id, state.rootNode?._id, state.graphNodes);
      if (!path) return;
      if (!state.rootNode) state.rootNode = path[0];
      state.selectedPath = path;
    },
    selectPathStep: (state, action) => {
      cancelRestore(state);
      const index = state.selectedPath.findIndex(node => String(node._id) === String(action.payload));
      if (index !== -1) state.selectedPath = state.selectedPath.slice(0, index + 1);
    },
    toggleBranch: (state, action) => {
      cancelRestore(state);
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
      cancelRestore(state);
    },
    clearRestore: (state) => { cancelRestore(state); },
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
        state.generationCode = null;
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
          status.canGenerate = action.payload.canGenerate;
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
        state.generationCode = null;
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
          appendChildren(state, id, action.payload.children);
          state.expanded[id] = true;
        }
        if (action.meta.requestId !== state.generateRequestId) return;
        state.generating = false;
        state.generationError = null;
        state.generationCode = null;
        state.error = null;
        state.currentChildren = mergeChildren(state.currentChildren, action.payload.children, id);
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
        state.generationCode = action.payload?.code || null;
      })
      .addCase(restorePath.pending, (state, action) => {
        state.restore.loading = true;
        state.restore.error = null;
        state.restore.code = null;
        state.restore.ids = action.meta.arg.map(String);
        state.restore.requestId = action.meta.requestId;
      })
      .addCase(restorePath.fulfilled, (state, action) => {
        if (state.restore.requestId !== action.meta.requestId) return;
        const { nodes, children } = action.payload;
        state.restore.loading = false;
        state.restore.error = null;
        state.restore.code = null;
        state.restore.ids = nodes.map(node => String(node._id));
        state.rootNode = nodes[0];
        state.selectedPath = nodes;
        state.currentChildren = [];
        state.loading = false;
        state.expanded = {};
        for (const node of nodes) state.graphNodes[String(node._id)] = node;
        for (const ancestor of nodes.slice(0, -1)) state.expanded[String(ancestor._id)] = true;
        for (const entry of children) {
          saveChildren(state, entry.id, entry.children);
          const status = branch(state, entry.id);
          status.error = null;
          status.loading = false;
          status.requestId = null;
          status.canGenerate = entry.canGenerate;
        }
      })
      .addCase(restorePath.rejected, (state, action) => {
        if (state.restore.requestId !== action.meta.requestId) return;
        state.restore.loading = false;
        state.restore.error = action.payload?.message || 'The shared path could not be loaded.';
        state.restore.code = action.payload?.code || 'PATH_FETCH_FAILED';
        state.restore.ids = action.meta.arg.map(String);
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

export const { setRootNode, addToPath, chooseGraphNode, selectPathStep, toggleBranch, resetTree, clearRestore } = treeSlice.actions;

export const toggleBranchAndLoad = id => (dispatch, getState) => {
  const tree = getState().tree;
  if (!tree.graphNodes[String(id)]) return;
  const opening = !tree.expanded[id];
  dispatch(toggleBranch(id));
  if (opening) return dispatch(fetchChildren(id));
};

export default treeSlice.reducer;
