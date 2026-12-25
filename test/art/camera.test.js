import test from 'node:test';
import assert from 'node:assert/strict';
import { above, approach, clampCamera, fitCamera, toScreen, toTile, zoomAt } from '../../web/art/camera.js';

const view = { w: 800, h: 600 };
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} is not ${b}`);

test('the camera position is the tile in the middle of the canvas', () => {
  assert.deepEqual(toTile({ x: 10, y: 5, zoom: 2 }, view, 400, 300), { x: 10, y: 5 });
  assert.equal(toTile({ x: 10, y: 5, zoom: 2 }, view, 400 + 64, 300).x, 11);
});

test('toScreen is the inverse of toTile', () => {
  const camera = { x: 12.5, y: 7.25, zoom: 1.3 };
  const tile = toTile(camera, view, 123, 456);
  const back = toScreen(camera, view, tile.x, tile.y);
  near(back.x, 123);
  near(back.y, 456);
});

test('zooming keeps the tile under the pointer in place', () => {
  const camera = { x: 20, y: 15, zoom: 1 };
  const before = toTile(camera, view, 100, 500);
  const after = toTile(zoomAt(camera, view, 1.7, 100, 500, { min: 0.2, max: 6 }), view, 100, 500);
  near(after.x, before.x);
  near(after.y, before.y);
});

test('a covered strip at the bottom moves the wanted tile to the middle of what is left', () => {
  const camera = above({ x: 20, y: 15, zoom: 2 }, 100);
  near(toScreen(camera, view, 20, 15).x, 400);
  near(toScreen(camera, view, 20, 15).y, 250);
});

test('zoom stops at its limits', () => {
  assert.equal(zoomAt({ x: 0, y: 0, zoom: 5 }, view, 100, 0, 0, { min: 0.2, max: 6 }).zoom, 6);
  assert.equal(zoomAt({ x: 0, y: 0, zoom: 1 }, view, 0.001, 0, 0, { min: 0.2, max: 6 }).zoom, 0.2);
});

test('fit shows the whole map, centred', () => {
  const camera = fitCamera({ w: 100, h: 50 }, view);
  assert.equal(camera.x, 50);
  assert.equal(camera.y, 25);
  assert.ok(100 * 32 * camera.zoom <= 800 && 50 * 32 * camera.zoom <= 600);
  assert.ok(100 * 32 * camera.zoom > 700);
});

test('the camera centre cannot leave the map', () => {
  assert.deepEqual(clampCamera({ x: -9, y: 999, zoom: 1 }, { w: 100, h: 50 }), { x: 0, y: 50, zoom: 1 });
});

test('approach moves towards the target at the same pace for any frame rate', () => {
  const once = approach(0, 100, 0.2, 6);
  const twice = approach(approach(0, 100, 0.1, 6), 100, 0.1, 6);
  near(once, twice);
  assert.ok(once > 50 && once < 100);
});
