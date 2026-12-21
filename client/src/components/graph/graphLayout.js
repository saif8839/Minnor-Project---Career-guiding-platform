import { categoryLabel } from '../../utils/categoryLabel.js';

export const NODE_WIDTH = 224;
export const NODE_HEIGHT = 118;
const COLUMN_GAP = 106;
const ROW_GAP = 48;

export function visibleGraph(rootNode, graphNodes, graphChildIds, expanded) {
  const roots = rootNode
    ? [graphNodes[String(rootNode._id)] ?? rootNode]
    : (graphChildIds.root ?? []).map(id => graphNodes[id]).filter(Boolean);
  const children = {};
  for (const id of Object.keys(expanded)) {
    if (expanded[id]) children[id] = (graphChildIds[id] ?? []).map(childId => graphNodes[childId]).filter(Boolean);
  }
  return { roots, children };
}

// Only project records returned by the API; never infer an edge from category or order.
export function projectGraph(root, childrenByParent = {}, selectedPath = []) {
  const roots = Array.isArray(root) ? root : root ? [root] : [];
  const records = new Map();
  const linked = new Set();
  const visit = (node, ancestors = new Set()) => {
    if (!node?._id || records.has(String(node._id)) || ancestors.has(String(node._id))) return false;
    const id = String(node._id);
    records.set(id, node);
    const next = new Set(ancestors);
    next.add(id);
    for (const child of childrenByParent[id] ?? []) {
      if (String(child.parentId) === id && visit(child, next)) {
        linked.add(`${id}:${child._id}`);
      }
    }
    return true;
  };
  roots.forEach(node => visit(node));

  const selected = new Set();
  const selectedLinks = new Set();
  selectedPath.forEach((node, index) => {
    const id = String(node._id);
    if (!records.has(id)) return;
    if (index === 0 || (selected.has(String(node.parentId)) &&
      String(node.parentId) === String(selectedPath[index - 1]._id))) {
      selected.add(id);
      if (index > 0) selectedLinks.add(`${node.parentId}:${id}`);
    }
  });
  const nodes = [...records.values()];
  const edges = nodes.filter(n => linked.has(`${n.parentId}:${n._id}`))
    .map(n => ({
      id: `${n.parentId}:${n._id}`,
      source: String(n.parentId),
      target: String(n._id),
      type: 'pathway',
      data: { selected: selectedLinks.has(`${n.parentId}:${n._id}`) },
    }));
  return { nodes, edges, selected };
}

export function layoutGraph(projected, heights = {}) {
  const children = new Map(projected.nodes.map(n => [String(n._id), []]));
  for (const edge of projected.edges) children.get(edge.source).push(edge.target);
  const positions = new Map();
  const sizes = new Map();
  const height = id => Math.max(NODE_HEIGHT, heights[id] ?? NODE_HEIGHT);
  const size = id => {
    if (sizes.has(id)) return sizes.get(id);
    const descendants = children.get(id) ?? [];
    const childHeight = descendants.reduce((sum, child) => sum + size(child), 0) +
      Math.max(0, descendants.length - 1) * ROW_GAP;
    const result = Math.max(height(id), childHeight);
    sizes.set(id, result);
    return result;
  };
  const place = (id, depth, start) => {
    const descendants = children.get(id) ?? [];
    const total = descendants.reduce((sum, child) => sum + size(child), 0) +
      Math.max(0, descendants.length - 1) * ROW_GAP;
    let next = start + (size(id) - total) / 2;
    for (const child of descendants) {
      place(child, depth + 1, next);
      next += size(child) + ROW_GAP;
    }
    positions.set(id, {
      x: depth * (NODE_WIDTH + COLUMN_GAP),
      y: start + (size(id) - height(id)) / 2,
    });
  };
  let next = 0;
  projected.nodes.filter(n => !projected.edges.some(e => e.target === String(n._id)))
    .forEach(n => {
      const id = String(n._id);
      place(id, 0, next);
      next += size(id) + ROW_GAP;
    });
  return {
    nodes: projected.nodes.map(n => ({
      id: String(n._id),
      type: ['class', 'stream', 'subject', 'branch', 'job', 'skill'].includes(n.category) ? n.category : 'career',
      position: positions.get(String(n._id)),
      data: { node: n, selected: projected.selected.has(String(n._id)) },
      ariaLabel: `${n.label}, ${categoryLabel(n.category) || 'career'}, ${projected.selected.has(String(n._id)) ? 'selected' : 'not selected'}`,
      draggable: false,
    })),
    edges: projected.edges,
  };
}
