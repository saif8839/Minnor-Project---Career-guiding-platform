const NODE_WIDTH = 224;
const NODE_HEIGHT = 118;

// Leave a clear strip beneath the graph for the viewport toolbar.
export function startingViewport(nodes, width, height) {
  if (!nodes.length || !width || !height) return null;
  const left = 24;
  const top = 28;
  const bottom = 88;
  const minX = Math.min(...nodes.map(n => n.position.x));
  const minY = Math.min(...nodes.map(n => n.position.y));
  const maxX = Math.max(...nodes.map(n => n.position.x + n.measured.width));
  const maxY = Math.max(...nodes.map(n => n.position.y + n.measured.height));
  const availableWidth = Math.max(1, width - 2 * left);
  const availableHeight = Math.max(1, height - top - bottom);
  const zoom = Math.min(1, availableWidth / (maxX - minX), availableHeight / (maxY - minY));
  return {
    x: left + (availableWidth - (maxX - minX) * zoom) / 2 - minX * zoom,
    y: top + (availableHeight - (maxY - minY) * zoom) / 2 - minY * zoom,
    zoom,
  };
}

export function selectedCenter(node, children, width, zoom) {
  const nodeWidth = node.measured?.width ?? NODE_WIDTH;
  const nodeHeight = node.measured?.height ?? NODE_HEIGHT;
  const x = node.position.x + nodeWidth / 2;
  const y = node.position.y + nodeHeight / 2;
  const next = children
    .filter(child => child.measured?.width && child.measured?.height)
    .sort((a, b) => Math.abs(a.position.y + a.measured.height / 2 - y) -
      Math.abs(b.position.y + b.measured.height / 2 - y))[0];
  // On narrow screens, show the whole selected node and a slice of the next
  // column rather than shrinking every node until its text becomes unreadable.
  const shift = next
    ? Math.min((next.position.x + next.measured.width / 2 - x) / 2,
      Math.max(0, (width / 2 - 20) / zoom - nodeWidth / 2))
    : 0;
  return { x: x + shift, y };
}

// Keep the same graph-space point centered while the canvas resizes, such as
// when entering or exiting fullscreen, without changing the current zoom.
export function resizedViewport(viewport, previous, next) {
  if (!previous.width || !previous.height || !next.width || !next.height ||
    (previous.width === next.width && previous.height === next.height)) return null;
  return {
    x: viewport.x + (next.width - previous.width) / 2,
    y: viewport.y + (next.height - previous.height) / 2,
    zoom: viewport.zoom,
  };
}
