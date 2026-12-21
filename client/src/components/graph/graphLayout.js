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

export function layoutGraph(projected) {
  const children = new Map(projected.nodes.map(n => [String(n._id), []]));
  for (const edge of projected.edges) children.get(edge.source).push(edge.target);
  const positions = new Map();
  let row = 0;
  const place = (id, depth) => {
    const descendants = children.get(id) ?? [];
    let y;
    if (!descendants.length) {
      y = row * (NODE_HEIGHT + ROW_GAP);
      row++;
    } else {
      const ys = descendants.map(child => place(child, depth + 1));
      y = (ys[0] + ys.at(-1)) / 2;
    }
    positions.set(id, { x: depth * (NODE_WIDTH + COLUMN_GAP), y });
    return y;
  };
  projected.nodes.filter(n => !projected.edges.some(e => e.target === String(n._id)))
    .forEach(n => place(String(n._id), 0));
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
