import test from 'node:test';
import assert from 'node:assert/strict';
import { layoutGraph, projectGraph, NODE_WIDTH, NODE_HEIGHT } from '../src/components/graph/graphLayout.js';

const root = { _id: 'r', label: 'Root', category: 'class', parentId: null };
const a = { _id: 'a', label: 'A', category: 'stream', parentId: 'r' };
const b = { _id: 'b', label: 'B', category: 'subject', parentId: 'r' };
const leaf = { _id: 'c', label: 'C', category: 'branch', parentId: 'a' };

test('projects only stored parentId links and highlights only a continuous selected path', () => {
  const wrong = { _id: 'wrong', label: 'Wrong', parentId: 'other' };
  const projected = projectGraph(root, { r: [a, b, wrong], a: [leaf] }, [root, a, leaf]);
  assert.deepEqual(projected.nodes.map(n => n._id), ['r', 'a', 'c', 'b']);
  assert.deepEqual(projected.edges.map(e => [e.source, e.target, e.data.selected]),
    [['r', 'a', true], ['a', 'c', true], ['r', 'b', false]]);
  assert.deepEqual([...projectGraph(root, { r: [a], a: [leaf] }, [root, a, b, leaf]).selected], ['r', 'a']);
});

test('layout is deterministic, left-to-right, with separated siblings and centered parents', () => {
  const graph = projectGraph(root, { r: [a, b], a: [leaf] });
  const first = layoutGraph(graph);
  assert.deepEqual(first, layoutGraph(graph));
  const pos = Object.fromEntries(first.nodes.map(n => [n.id, n.position]));
  assert.ok(pos.a.x >= pos.r.x + NODE_WIDTH);
  assert.ok(pos.c.x >= pos.a.x + NODE_WIDTH);
  assert.ok(Math.abs(pos.b.y - pos.c.y) >= NODE_HEIGHT);
  assert.equal(pos.r.y, (pos.c.y + pos.b.y) / 2);
  const tall = layoutGraph(graph, { b: 280 });
  const adjusted = Object.fromEntries(tall.nodes.map(n => [n.id, n.position]));
  assert.ok(adjusted.b.y >= adjusted.c.y + NODE_HEIGHT + 48);
  assert.equal(tall.nodes.find(n => n.id === 'b').data.node._id, 'b');
});

test('handles separate roots and cycles without inventing edges', () => {
  const orphan = { _id: 'o', parentId: null, category: 'skill' };
  const graph = layoutGraph(projectGraph([root, orphan], { r: [{ ...root, parentId: 'r' }] }));
  assert.equal(graph.nodes.length, 2);
  assert.equal(graph.edges.length, 0);
  assert.notEqual(graph.nodes[0].position.y, graph.nodes[1].position.y);
  const cyclic = { ...root, parentId: 'c' };
  const cycleGraph = layoutGraph(projectGraph(cyclic, { r: [{ ...leaf, parentId: 'r' }], c: [cyclic] }));
  assert.equal(cycleGraph.nodes.length, 2);
  assert.deepEqual(cycleGraph.edges.map(edge => [edge.source, edge.target]), [['r', 'c']]);
});

test('keeps all six stored categories distinct while presenting branch as Degree', () => {
  const categories = ['class', 'stream', 'subject', 'branch', 'job', 'skill'];
  for (const category of categories) {
    const node = { _id: category, category, label: category, parentId: null };
    const projected = layoutGraph(projectGraph(node));
    assert.equal(projected.nodes[0].type, category);
    assert.match(projected.nodes[0].ariaLabel, new RegExp(category === 'branch' ? 'Degree' : category));
    assert.equal(projected.nodes[0].data.node.category, category);
  }
});
