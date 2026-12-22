import test from 'node:test';
import assert from 'node:assert/strict';
import { configureStore } from '@reduxjs/toolkit';
import axiosInstance from '../src/api/axios.js';
import treeReducer, {
  fetchChildren, generateChildren, restorePath, setRootNode, toggleBranch,
} from '../src/store/slices/treeSlice.js';
import summaryReducer from '../src/store/slices/summarySlice.js';
import { layoutGraph, projectGraph, visibleGraph } from '../src/components/graph/graphLayout.js';

const makeStore = () => configureStore({ reducer: { tree: treeReducer, summary: summaryReducer } });
const response = (config, data, headers = {}) => ({ data, headers, config, status: 200 });
const httpError = (config, status, data) => {
  const error = new Error(`Request failed with status ${status}`);
  error.config = config;
  error.response = { status, data, headers: {}, config };
  return error;
};
const graph = tree => layoutGraph(projectGraph(
  ...Object.values(visibleGraph(tree.rootNode, tree.graphNodes, tree.graphChildIds, tree.expanded)),
  tree.selectedPath,
));

const root = { _id: 'r', parentId: null, label: 'Design Branch', category: 'branch' };
const predefined = [
  { _id: 'p1', parentId: 'r', label: 'Civil Engineer', category: 'job' },
  { _id: 'p2', parentId: 'r', label: 'AutoCAD', category: 'skill' },
];
const generated = [
  { _id: 'ai1', parentId: 'r', label: 'Structural Design', category: 'skill', origin: 'expansion' },
  { _id: 'ai2', parentId: 'r', label: 'Urban Planning', category: 'job', origin: 'expansion' },
];

test('supplemental AI options append to predefined children in graph and list and survive refresh', async () => {
  const store = makeStore();
  const calls = [];
  axiosInstance.defaults.adapter = async config => {
    calls.push({ method: String(config.method).toLowerCase(), url: config.url });
    if (config.method === 'get' && config.url === '/nodes/r') {
      return response(config, predefined, { 'x-can-generate': 'true' });
    }
    if (config.method === 'post' && config.url === '/nodes/r/generate') {
      // Include a stored child in the response to verify client-side deduplication.
      return response(config, [...generated, predefined[0]]);
    }
    throw new Error(`Unexpected request: ${config.method} ${config.url}`);
  };
  store.dispatch(setRootNode(root));
  store.dispatch(toggleBranch('r'));
  await store.dispatch(fetchChildren('r'));
  let tree = store.getState().tree;
  assert.deepEqual(tree.graphChildren.r, predefined);
  assert.deepEqual(tree.currentChildren, predefined);
  assert.equal(tree.branches.r.canGenerate, true);
  assert.equal(calls.filter(call => call.method === 'post').length, 0);
  assert.deepEqual(graph(tree).nodes.map(node => node.id), ['r', 'p1', 'p2']);

  await store.dispatch(generateChildren('r'));
  tree = store.getState().tree;
  assert.equal(calls.filter(call => call.method === 'post').length, 1);
  assert.deepEqual(tree.graphChildren.r, [...predefined, ...generated]);
  assert.deepEqual(tree.currentChildren, [...predefined, ...generated]);
  assert.deepEqual(tree.graphChildIds.r, ['p1', 'p2', 'ai1', 'ai2']);
  assert.equal(tree.graphNodes.ai1.origin, 'expansion');
  assert.equal(tree.graphNodes.ai2.origin, 'expansion');
  assert.equal(tree.branches.r.canGenerate, false);
  assert.equal(tree.expanded.r, true);
  assert.deepEqual(graph(tree).nodes.map(node => node.id), ['r', 'p1', 'p2', 'ai1', 'ai2']);

  // A refresh loads all stored children from the server without dropping either set.
  const refreshed = makeStore();
  axiosInstance.defaults.adapter = async config =>
    response(config, [...predefined, ...generated], { 'x-can-generate': 'false' });
  refreshed.dispatch(setRootNode(root));
  await refreshed.dispatch(fetchChildren('r'));
  refreshed.dispatch(toggleBranch('r'));
  const reloaded = refreshed.getState().tree;
  assert.deepEqual(reloaded.graphChildren.r, [...predefined, ...generated]);
  assert.equal(reloaded.branches.r.canGenerate, false);
  assert.deepEqual(graph(reloaded).nodes.map(node => node.id), ['r', 'p1', 'p2', 'ai1', 'ai2']);
});

test('generation failures keep predefined options, allow retry and concurrent dispatches make one request', async () => {
  const store = makeStore();
  let posts = 0;
  let fail = true;
  axiosInstance.defaults.adapter = async config => {
    if (config.method === 'get' && config.url === '/nodes/r') {
      return response(config, predefined, { 'x-can-generate': 'true' });
    }
    if (config.method === 'post' && config.url === '/nodes/r/generate') {
      posts++;
      if (fail) throw httpError(config, 503, { error: 'AI service is temporarily unavailable. Please try again.', code: 'AI_UNAVAILABLE' });
      return response(config, generated);
    }
    throw new Error(`Unexpected request: ${config.method} ${config.url}`);
  };
  store.dispatch(setRootNode(root));
  await store.dispatch(fetchChildren('r'));
  await store.dispatch(generateChildren('r'));
  let tree = store.getState().tree;
  assert.equal(posts, 1);
  assert.deepEqual(tree.graphChildren.r, predefined);
  assert.deepEqual(tree.currentChildren, predefined);
  assert.equal(tree.branches.r.canGenerate, true);
  assert.equal(tree.branches.r.generationCode, 'AI_UNAVAILABLE');
  assert.deepEqual(tree.selectedPath, [root]);

  fail = false;
  let release;
  let startedResolve;
  const started = new Promise(resolve => { startedResolve = resolve; });
  const gate = new Promise(resolve => { release = resolve; });
  const original = axiosInstance.defaults.adapter;
  axiosInstance.defaults.adapter = async config => {
    if (config.method === 'post' && config.url === '/nodes/r/generate') {
      startedResolve();
      await gate;
    }
    return original(config);
  };
  const first = store.dispatch(generateChildren('r'));
  await started;
  const duplicate = await store.dispatch(generateChildren('r'));
  assert.equal(duplicate.meta.condition, true);
  release();
  await first;
  tree = store.getState().tree;
  assert.equal(posts, 2);
  assert.deepEqual(tree.graphChildren.r, [...predefined, ...generated]);
  assert.equal(tree.branches.r.canGenerate, false);
  assert.equal(tree.branches.r.generationError, null);
  assert.deepEqual(graph(tree).nodes.map(node => node.id), ['r', 'p1', 'p2', 'ai1', 'ai2']);
});

test('branches without children still generate and restored shared paths keep supplemental eligibility', async () => {
  const store = makeStore();
  const parent = { _id: 'j', parentId: null, label: 'Open Job', category: 'job' };
  const child = { _id: 's', parentId: 'j', label: 'Communication', category: 'skill', origin: 'expansion' };
  let posts = 0;
  axiosInstance.defaults.adapter = async config => {
    if (config.method === 'get' && config.url === '/nodes/j') {
      return response(config, [], { 'x-can-generate': 'true' });
    }
    if (config.method === 'post' && config.url === '/nodes/j/generate') {
      posts++;
      return response(config, [child]);
    }
    throw new Error(`Unexpected request: ${config.method} ${config.url}`);
  };
  store.dispatch(setRootNode(parent));
  await store.dispatch(fetchChildren('j'));
  assert.equal(store.getState().tree.branches.j.canGenerate, true);
  assert.equal(posts, 0);
  await store.dispatch(generateChildren('j'));
  assert.equal(posts, 1);
  assert.deepEqual(store.getState().tree.graphChildren.j, [child]);
  assert.deepEqual(graph(store.getState().tree).nodes.map(node => node.id), ['j', 's']);

  const A = 'a'.repeat(24);
  const B = 'b'.repeat(24);
  const sharedParent = { _id: A, parentId: null, label: 'Shared Parent', category: 'branch' };
  const sharedChild = { _id: B, parentId: A, label: 'Predefined Child', category: 'job' };
  const sharedStore = makeStore();
  axiosInstance.defaults.adapter = async config => {
    if (config.url === `/nodes/single/${A}`) return response(config, sharedParent);
    if (config.url === `/nodes/single/${B}`) return response(config, sharedChild);
    if (config.url === `/nodes/${A}`) return response(config, [sharedChild], { 'x-can-generate': 'true' });
    throw new Error(`Unexpected request: ${config.url}`);
  };
  await sharedStore.dispatch(restorePath([A, B]));
  const tree = sharedStore.getState().tree;
  assert.deepEqual(tree.graphChildren[A], [sharedChild]);
  assert.equal(tree.branches[A].canGenerate, true);
});
