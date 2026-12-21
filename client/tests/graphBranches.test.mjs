import test from 'node:test';
import assert from 'node:assert/strict';
import { configureStore } from '@reduxjs/toolkit';
import axiosInstance from '../src/api/axios.js';
import treeReducer, {
  addToPath, chooseGraphNode, fetchChildren, generateChildren, resetTree,
  selectPathStep, setRootNode, toggleBranch, toggleBranchAndLoad,
} from '../src/store/slices/treeSlice.js';
import summaryReducer, { fetchSummary } from '../src/store/slices/summarySlice.js';
import { ancestorPath, validSelectedPath } from '../src/store/graphPath.js';
import { layoutGraph, projectGraph, visibleGraph } from '../src/components/graph/graphLayout.js';

const root = { _id: 'r', parentId: null, label: 'Root' };
const a = { _id: 'a', parentId: 'r', label: 'A' };
const b = { _id: 'b', parentId: 'r', label: 'B' };
const a1 = { _id: 'a1', parentId: 'a', label: 'A1' };
const b1 = { _id: 'b1', parentId: 'b', label: 'B1' };
const makeStore = () => configureStore({ reducer: { tree: treeReducer, summary: summaryReducer } });
const response = (config, data, headers = {}) => ({ data, headers, config, status: 200 });
const graph = tree => layoutGraph(projectGraph(
  ...Object.values(visibleGraph(tree.rootNode, tree.graphNodes, tree.graphChildIds, tree.expanded)),
  tree.selectedPath,
));

test('detail and graph expansion share one cached direct-child request', async () => {
  const store = makeStore();
  const calls = [];
  axiosInstance.defaults.adapter = async config => {
    calls.push(config.url);
    return response(config, [a, b]);
  };
  store.dispatch(setRootNode(root));
  await store.dispatch(toggleBranchAndLoad('r'));
  store.dispatch(toggleBranchAndLoad('r'));
  await store.dispatch(toggleBranchAndLoad('r'));
  assert.deepEqual(calls, ['/nodes/r']);
  assert.deepEqual(graph(store.getState().tree).nodes.map(node => node.id), ['r', 'a', 'b']);
});

test('expansion, collapse and cached re-expansion share state across graph and list', async () => {
  const store = makeStore();
  const calls = [];
  axiosInstance.defaults.adapter = async config => {
    calls.push(config.url);
    return response(config, config.url === '/nodes/r' ? [a, b] : [a1]);
  };
  store.dispatch(setRootNode(root));
  store.dispatch(toggleBranch('r'));
  await store.dispatch(fetchChildren('r'));
  assert.deepEqual(graph(store.getState().tree).nodes.map(n => n.id), ['r', 'a', 'b']);
  store.dispatch(toggleBranch('a'));
  await store.dispatch(fetchChildren('a'));
  store.dispatch(chooseGraphNode(a1));
  assert.deepEqual(store.getState().tree.selectedPath.map(n => n._id), ['r', 'a', 'a1']);
  store.dispatch(toggleBranch('r'));
  assert.deepEqual(graph(store.getState().tree).nodes.map(n => n.id), ['r']);
  assert.deepEqual(store.getState().tree.selectedPath.map(n => n._id), ['r']);
  assert.equal(store.getState().tree.expanded.a, true);
  store.dispatch(toggleBranch('r'));
  await store.dispatch(fetchChildren('r'));
  assert.deepEqual(graph(store.getState().tree).nodes.map(n => n.id), ['r', 'a', 'a1', 'b']);
  assert.deepEqual(calls, ['/nodes/r', '/nodes/a']);
  store.dispatch(addToPath(b)); // List selection uses the same state.
  assert.deepEqual(store.getState().tree.selectedPath.map(n => n._id), ['r', 'b']);
  store.dispatch(chooseGraphNode(a1)); // Graph can cross to another expanded branch.
  assert.deepEqual(store.getState().tree.selectedPath.map(n => n._id), ['r', 'a', 'a1']);
  store.dispatch(selectPathStep('a'));
  assert.deepEqual(store.getState().tree.selectedPath.map(n => n._id), ['r', 'a']);
});

test('concurrent branch requests resolve independently and a reset ignores late responses', async () => {
  const store = makeStore();
  const releases = {};
  axiosInstance.defaults.adapter = config => new Promise(resolve => {
    releases[config.url] = data => resolve(response(config, data));
  });
  store.dispatch(setRootNode(root));
  store.dispatch(toggleBranch('r'));
  const parentRequest = store.dispatch(fetchChildren('r'));
  await new Promise(resolve => setImmediate(resolve));
  releases['/nodes/r']([a, b]);
  await parentRequest;
  store.dispatch(toggleBranch('a'));
  store.dispatch(toggleBranch('b'));
  const first = store.dispatch(fetchChildren('a'));
  const second = store.dispatch(fetchChildren('b'));
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(store.getState().tree.branches.a.loading, true);
  assert.equal(store.getState().tree.branches.b.loading, true);
  releases['/nodes/b']([b1]);
  await second;
  assert.equal(store.getState().tree.branches.a.loading, true);
  assert.deepEqual(store.getState().tree.graphChildIds.b, ['b1']);
  store.dispatch(setRootNode({ _id: 'new', parentId: null, label: 'New' }));
  releases['/nodes/a']([a1]);
  await first;
  assert.deepEqual(store.getState().tree.graphNodes, { new: { _id: 'new', parentId: null, label: 'New' } });
  assert.equal(store.getState().tree.graphChildren.a, undefined);
  const stale = store.dispatch(fetchChildren('new'));
  await new Promise(resolve => setImmediate(resolve));
  store.dispatch(resetTree());
  releases['/nodes/new']([]);
  await stale;
  assert.deepEqual(store.getState().tree.graphChildren, {});
});

test('invalid, missing and cyclic parents cannot form a selected or submitted chain', async () => {
  const store = makeStore();
  store.dispatch(setRootNode(root));
  const invalid = { _id: 'wrong', parentId: 'missing', label: 'Wrong' };
  assert.equal(ancestorPath('wrong', 'r', { r: root, wrong: invalid }), null);
  assert.equal(ancestorPath('x', 'r', {
    r: root, x: { _id: 'x', parentId: 'y' }, y: { _id: 'y', parentId: 'x' },
  }), null);
  axiosInstance.defaults.adapter = config => response(config, [a, b]);
  await store.dispatch(fetchChildren('r'));
  store.dispatch(chooseGraphNode(invalid));
  assert.deepEqual(store.getState().tree.selectedPath, [root]);
  store.dispatch(addToPath(a));
  const state = store.getState().tree;
  const path = validSelectedPath(state.selectedPath, 'r', state.graphNodes);
  assert.deepEqual(path.map(n => n._id), ['r', 'a']);
  assert.deepEqual(validSelectedPath([root, invalid], 'r', state.graphNodes), []);
  let body;
  axiosInstance.defaults.adapter = config => {
    body = JSON.parse(config.data);
    return Promise.resolve(response(config, { pathLabel: 'Root → A' }));
  };
  await store.dispatch(fetchSummary({ nodeIds: path.map(n => n._id), path }));
  assert.deepEqual(body.nodeIds, ['r', 'a']);
});

test('AI generation is explicit, rate-limit errors retain the path, and retries cache only stored children', async () => {
  const store = makeStore();
  let posts = 0;
  let fail = true;
  axiosInstance.defaults.adapter = async config => {
    if (config.method === 'get') return response(config, [], { 'x-can-generate': 'true' });
    posts++;
    if (fail) {
      const error = new Error('Rate limited');
      error.response = { data: { error: 'Retry in 9 seconds.', code: 'RATE_LIMITED' }, status: 429 };
      throw error;
    }
    return response(config, [a, { _id: 'unrelated', parentId: 'elsewhere', label: 'Invalid link' }]);
  };
  store.dispatch(setRootNode(root));
  store.dispatch(toggleBranch('r'));
  await store.dispatch(fetchChildren('r'));
  assert.equal(posts, 0);
  assert.equal(store.getState().tree.branches.r.canGenerate, true);
  await store.dispatch(generateChildren('r'));
  assert.equal(store.getState().tree.branches.r.generationCode, 'RATE_LIMITED');
  assert.deepEqual(store.getState().tree.selectedPath, [root]);
  assert.deepEqual(store.getState().tree.graphChildIds.r, []);
  fail = false;
  await store.dispatch(generateChildren('r'));
  assert.equal(posts, 2);
  assert.deepEqual(store.getState().tree.graphChildIds.r, ['a']);
  assert.equal(store.getState().tree.graphNodes.unrelated, undefined);
  assert.equal(store.getState().tree.branches.r.generationError, null);
  assert.deepEqual(graph(store.getState().tree).nodes.map(n => n.id), ['r', 'a']);
});

test('generation and late branch responses cannot repopulate a reset graph', async () => {
  const store = makeStore();
  let release;
  axiosInstance.defaults.adapter = config => config.method === 'get'
    ? Promise.resolve(response(config, [], { 'x-can-generate': 'true' }))
    : new Promise(resolve => { release = data => resolve(response(config, data)); });
  store.dispatch(setRootNode(root));
  const unpermitted = await store.dispatch(generateChildren('r'));
  assert.equal(unpermitted.meta.condition, true);
  await store.dispatch(fetchChildren('r'));
  const request = store.dispatch(generateChildren('r'));
  await new Promise(resolve => setImmediate(resolve));
  store.dispatch(resetTree());
  release([a]);
  await request;
  assert.deepEqual(store.getState().tree.graphNodes, {});
  assert.deepEqual(store.getState().tree.graphChildren, {});
  assert.equal(store.getState().tree.selectedPath.length, 0);
});

test('a failed branch does not hide a successful sibling and may be retried independently', async () => {
  const store = makeStore();
  let fail = true;
  let attempts = 0;
  axiosInstance.defaults.adapter = async config => {
    if (config.url === '/nodes/r') return response(config, [a, b]);
    if (config.url === '/nodes/b') return response(config, [b1]);
    attempts++;
    if (fail) {
      const error = new Error('Unavailable');
      error.response = { data: { error: 'Try again later.' }, status: 503 };
      throw error;
    }
    return response(config, [a1]);
  };
  store.dispatch(setRootNode(root));
  await store.dispatch(fetchChildren('r'));
  store.dispatch(toggleBranch('r'));
  store.dispatch(toggleBranch('a'));
  store.dispatch(toggleBranch('b'));
  await Promise.all([store.dispatch(fetchChildren('a')), store.dispatch(fetchChildren('b'))]);
  assert.equal(store.getState().tree.branches.a.error, 'Try again later.');
  assert.equal(store.getState().tree.branches.b.error, null);
  assert.deepEqual(graph(store.getState().tree).nodes.map(n => n.id), ['r', 'a', 'b', 'b1']);
  fail = false;
  await store.dispatch(fetchChildren('a'));
  assert.equal(attempts, 2);
  assert.deepEqual(store.getState().tree.graphChildIds.a, ['a1']);
  assert.deepEqual(store.getState().tree.graphChildIds.b, ['b1']);
});
