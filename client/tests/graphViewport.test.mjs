import test from 'node:test';
import assert from 'node:assert/strict';
import { startingViewport, selectedCenter, resizedViewport } from '../src/components/graph/graphViewport.js';

const roots = [0, 158, 316, 474].map(y => ({
  position: { x: 0, y }, measured: { width: 224, height: 118 },
}));

test('initial viewport centers measured roots and keeps every node above the toolbar', () => {
  for (const [width, height] of [[1200, 585], [358, 608]]) {
    const view = startingViewport(roots, width, height);
    assert.ok(view.zoom > .75);
    const left = view.x;
    const right = left + 224 * view.zoom;
    const top = view.y;
    const bottom = view.y + 592 * view.zoom;
    assert.ok(left >= 24 - .001 && right <= width - 24 + .001);
    assert.ok(top >= 28 - .001 && bottom <= height - 88 + .001);
    assert.ok(Math.abs((left + right) / 2 - width / 2) < .001);
  }
});

test('focus retains full selected node and a visible slice of its child on mobile without reducing zoom', () => {
  const selected = { position: { x: 0, y: 158 }, measured: { width: 224, height: 118 } };
  const child = { position: { x: 330, y: 158 }, measured: { width: 224, height: 118 } };
  const zoom = .82;
  const center = selectedCenter(selected, [child], 358, zoom);
  const selectedLeft = 358 / 2 + (selected.position.x - center.x) * zoom;
  const childLeft = 358 / 2 + (child.position.x - center.x) * zoom;
  assert.ok(selectedLeft >= 20 - .001);
  assert.ok(childLeft < 358);
  assert.equal(center.y, 217);
});

test('resizing into and out of fullscreen preserves zoom and restores pan', () => {
  const viewport = { x: 42, y: -18, zoom: .82 };
  const normal = { width: 760, height: 585 };
  const fullscreen = { width: 1440, height: 900 };
  assert.equal(resizedViewport(viewport, normal, normal), null);
  assert.equal(resizedViewport(viewport, { width: 0, height: 585 }, fullscreen), null);
  const entered = resizedViewport(viewport, normal, fullscreen);
  assert.equal(entered.zoom, viewport.zoom);
  assert.equal(entered.x, 42 + (1440 - 760) / 2);
  assert.equal(entered.y, -18 + (900 - 585) / 2);
  const exited = resizedViewport(entered, fullscreen, normal);
  assert.deepEqual(exited, viewport);
});
