// A path must be made entirely of records returned by the server. A search
// result may be the starting point even when its own parent is outside the map.
export function ancestorPath(nodeId, rootId, nodesById) {
  const path = [];
  const visited = new Set();
  let id = String(nodeId);
  while (id && !visited.has(id)) {
    visited.add(id);
    const node = nodesById[id];
    if (!node) return null;
    path.unshift(node);
    if (id === String(rootId)) return path;
    if (rootId == null && node.parentId == null) return path;
    if (node.parentId == null) return null;
    id = String(node.parentId);
  }
  return null;
}

export function validSelectedPath(path, rootId, nodesById) {
  if (!path.length) return [];
  const connected = ancestorPath(path.at(-1)._id, rootId, nodesById);
  return connected?.length === path.length &&
    connected.every((node, index) => String(node._id) === String(path[index]._id))
    ? connected : [];
}
