import test from 'node:test';
import assert from 'node:assert/strict';
import { configureStore } from '@reduxjs/toolkit';
import axiosInstance from '../src/api/axios.js';
import treeReducer, {
  clearRestore, restorePath, setRootNode,
} from '../src/store/slices/treeSlice.js';
import summaryReducer from '../src/store/slices/summarySlice.js';
import { projectGraph } from '../src/components/graph/graphLayout.js';
import {
  copyPathLink, explorerPathForSummary, MAX_PATH_LENGTH, parsePathParam,
  pathShareUrl, serializePathParam, shouldRestorePath,
} from '../src/utils/pathUrl.js';

const A = 'a'.repeat(24);
const B = 'b'.repeat(24);
const C = 'c'.repeat(24);
const X = 'd'.repeat(24);
const root = { _id: A, parentId: null, label: 'Root', category: 'class' };
const child = { _id: B, parentId: A, label: 'Child', category: 'stream' };
const grandchild = { _id: C, parentId: B, label: 'Grandchild', category: 'subject' };
const makeStore = () => configureStore({ reducer: { tree: treeReducer, summary: summaryReducer } });
const response = (config, data, headers = {}) => ({ data, headers, config, status: 200 });

test('path URLs serialize and parse only bounded, unique ObjectIds', () => {
  assert.deepEqual(parsePathParam(null), { ids: [], error: null });
  assert.deepEqual(parsePathParam(''), { ids: [], error: null });
  assert.deepEqual(parsePathParam(`${A},${B}`), { ids: [A, B], error: null });
  assert.equal(serializePathParam([A, B]), `${A},${B}`);
  assert.equal(parsePathParam(`${A},not-an-id`).error.code, 'PATH_MALFORMED');
  assert.equal(parsePathParam(`${A},${A}`).error.code, 'PATH_DUPLICATE');
  assert.equal(parsePathParam(Array.from({ length: MAX_PATH_LENGTH + 1 }, () => A).join(',')).error.code, 'PATH_DUPLICATE');
  const tooLong = Array.from({ length: MAX_PATH_LENGTH + 1 }, (_, i) => i.toString(16).padStart(24, '0')).join(',');
  assert.equal(parsePathParam(tooLong).error.code, 'PATH_TOO_LONG');
});

test('share URLs support guests and summary navigation restores exact node order', () => {
  assert.equal(pathShareUrl([A, B], 'https://pathfinder.example'), `https://pathfinder.example/tree?path=${A},${B}`);
  assert.equal(pathShareUrl([], 'https://pathfinder.example'), 'https://pathfinder.example/tree');
  assert.equal(explorerPathForSummary([B, A]), `/tree?path=${B},${A}`);
  assert.equal(explorerPathForSummary(null), '/tree');
  assert.equal(shouldRestorePath(`${A},${B}`, null), true);
  assert.equal(shouldRestorePath(`${A},${B}`, `${A},${B}`), false);
  assert.equal(shouldRestorePath(null, null), false);
});

test('clipboard success and failure expose accessible feedback data', async () => {
  let copied = null;
  assert.deepEqual(await copyPathLink('https://pathfinder.example/tree?path=a', { writeText: async text => { copied = text; } }),
    { ok: true, url: 'https://pathfinder.example/tree?path=a' });
  assert.equal(copied, 'https://pathfinder.example/tree?path=a');
  const denied = await copyPathLink('https://pathfinder.example/tree?path=b', { writeText: async () => { throw new Error('Denied'); } });
  assert.deepEqual(denied, { ok: false, url: 'https://pathfinder.example/tree?path=b' });
  assert.equal((await copyPathLink('link', null)).ok, false);
});

test('a guest shared path restores nodes, ancestors and only required direct children', async () => {
  const store = makeStore();
  const calls = [];
  const sibling = { _id: X, parentId: A, label: 'Sibling', category: 'stream' };
  axiosInstance.defaults.adapter = async config => {
    calls.push(config.url);
    if (config.url === `/nodes/single/${A}`) return response(config, root);
    if (config.url === `/nodes/single/${B}`) return response(config, child);
    if (config.url === `/nodes/single/${C}`) return response(config, grandchild);
    if (config.url === `/nodes/${A}`) return response(config, [child, sibling], { 'x-can-generate': 'false' });
    if (config.url === `/nodes/${B}`) return response(config, [grandchild], { 'x-can-generate': 'false' });
    throw new Error(`Unexpected request ${config.url}`);
  };
  await store.dispatch(restorePath([A, B, C]));
  const tree = store.getState().tree;
  assert.deepEqual(tree.selectedPath.map(node => node._id), [A, B, C]);
  assert.equal(tree.rootNode._id, A);
  assert.deepEqual(tree.expanded, { [A]: true, [B]: true });
  assert.deepEqual(tree.graphChildIds[A], [B, X]);
  assert.deepEqual(tree.graphChildIds[B], [C]);
  assert.equal(tree.restore.error, null);
  assert.deepEqual(calls, [`/nodes/single/${A}`, `/nodes/single/${B}`, `/nodes/single/${C}`, `/nodes/${A}`, `/nodes/${B}`]);
  const projected = projectGraph(tree.rootNode, tree.graphChildren, tree.selectedPath);
  assert.deepEqual(projected.edges.map(edge => [edge.source, edge.target, edge.data.selected]),
    [[A, B, true], [B, C, true], [A, X, false]]);
});

test('restoring the same path again reuses cached nodes and children', async () => {
  const store = makeStore();
  let calls = 0;
  axiosInstance.defaults.adapter = async config => {
    calls++;
    if (config.url === `/nodes/single/${A}`) return response(config, root);
    if (config.url === `/nodes/single/${B}`) return response(config, child);
    if (config.url === `/nodes/${A}`) return response(config, [child]);
    throw new Error(`Unexpected request ${config.url}`);
  };
  await store.dispatch(restorePath([A, B]));
  const afterFirst = calls;
  await store.dispatch(restorePath([A, B]));
  assert.equal(calls, afterFirst);
  assert.deepEqual(store.getState().tree.selectedPath.map(node => node._id), [A, B]);
});

test('stale restoration responses cannot replace a newer shared path', async () => {
  const store = makeStore();
  let release;
  axiosInstance.defaults.adapter = config => {
    if (config.url === `/nodes/single/${A}`) return new Promise(resolve => { release = () => resolve(response(config, root)); });
    if (config.url === `/nodes/single/${B}`) return Promise.resolve(response(config, child));
    return Promise.resolve(response(config, []));
  };
  const first = store.dispatch(restorePath([A]));
  await new Promise(resolve => setImmediate(resolve));
  await store.dispatch(restorePath([B]));
  release();
  await first;
  assert.deepEqual(store.getState().tree.selectedPath.map(node => node._id), [B]);
});

test('invalid shared paths are rejected without fabricating nodes or relationships', async () => {
  const store = makeStore();
  const disconnected = { _id: B, parentId: X, label: 'Disconnected', category: 'stream' };
  axiosInstance.defaults.adapter = async config => {
    if (config.url === `/nodes/single/${A}`) return response(config, root);
    if (config.url === `/nodes/single/${B}`) return response(config, disconnected);
    return response(config, []);
  };
  const result = await store.dispatch(restorePath([A, B]));
  assert.equal(result.payload.code, 'PATH_NOT_CONTIGUOUS');
  assert.deepEqual(store.getState().tree.selectedPath, []);
  assert.deepEqual(store.getState().tree.graphNodes, {});

  const missing = new Error('Missing');
  missing.response = { status: 404, data: { error: 'Node not found.' } };
  axiosInstance.defaults.adapter = async () => { throw missing; };
  const missingResult = await store.dispatch(restorePath([C]));
  assert.equal(missingResult.payload.code, 'PATH_NODE_MISSING');
  assert.equal(store.getState().tree.restore.error, 'One of the career steps in this link no longer exists.');
});

test('network failures during restoration keep the previous selection and are retryable', async () => {
  const store = makeStore();
  store.dispatch(setRootNode(root));
  axiosInstance.defaults.adapter = async config => {
    if (config.url === `/nodes/single/${B}`) return response(config, child);
    if (config.url === `/nodes/single/${C}`) return response(config, grandchild);
    const error = new Error('Offline');
    error.response = { status: 503, data: { error: 'Service unavailable.' } };
    throw error;
  };
  const result = await store.dispatch(restorePath([B, C]));
  assert.equal(result.payload.code, 'PATH_FETCH_FAILED');
  assert.deepEqual(store.getState().tree.selectedPath.map(node => node._id), [A]);
  assert.equal(store.getState().tree.restore.error, 'Service unavailable.');
});

test('clearing restore feedback leaves the explorer usable', async () => {
  const store = makeStore();
  axiosInstance.defaults.adapter = async config => {
    const error = new Error('Offline');
    error.response = { status: 503, data: { error: 'Service unavailable.' } };
    throw error;
  };
  await store.dispatch(restorePath([A]));
  assert.equal(store.getState().tree.restore.error, 'Service unavailable.');
  store.dispatch(clearRestore());
  assert.deepEqual(store.getState().tree.restore, { ids: [], loading: false, error: null, code: null, requestId: null });
});

test('single-node paths and paths starting from a search result are supported', async () => {
  const store = makeStore();
  axiosInstance.defaults.adapter = async config => {
    if (config.url === `/nodes/single/${B}`) return response(config, child);
    throw new Error(`Unexpected request ${config.url}`);
  };
  await store.dispatch(restorePath([B]));
  const tree = store.getState().tree;
  assert.equal(tree.rootNode._id, B);
  assert.deepEqual(tree.selectedPath.map(node => node._id), [B]);
  assert.deepEqual(tree.expanded, {});
});
