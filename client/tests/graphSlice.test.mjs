import test from 'node:test';
import assert from 'node:assert/strict';
import treeReducer, { chooseGraphNode, fetchChildren, setRootNode } from '../src/store/slices/treeSlice.js';

const root = { _id: 'r', parentId: null };
const a = { _id: 'a', parentId: 'r' };
const b = { _id: 'b', parentId: 'r' };
const leaf = { _id: 'leaf', parentId: 'a' };

test('graph navigation branches from a stored parent and preserves loaded sibling options', () => {
  let state = treeReducer(undefined, setRootNode(root));
  state = treeReducer(state, fetchChildren.pending('request', 'r'));
  state = treeReducer(state, fetchChildren.fulfilled({ nodeId: 'r', children: [a, b], canGenerate: false }, 'request', 'r'));
  state = treeReducer(state, fetchChildren.pending('leaf-request', 'a'));
  state = treeReducer(state, fetchChildren.fulfilled({ nodeId: 'a', children: [leaf], canGenerate: false }, 'leaf-request', 'a'));
  state = treeReducer(state, chooseGraphNode(a));
  state = treeReducer(state, chooseGraphNode(leaf));
  state = treeReducer(state, chooseGraphNode(b));
  assert.deepEqual(state.selectedPath.map(n => n._id), ['r', 'b']);
  assert.deepEqual(state.graphChildren.r, [a, b]);
  state = treeReducer(state, chooseGraphNode(root));
  assert.deepEqual(state.selectedPath, [root]);
  state = treeReducer(state, chooseGraphNode({ _id: 'unrelated', parentId: 'elsewhere' }));
  assert.deepEqual(state.selectedPath, [root]);
});
