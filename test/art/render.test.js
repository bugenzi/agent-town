import test from 'node:test';
import assert from 'node:assert/strict';
import { createRenderer } from '../../web/world/render.js';
import { depthOrder } from '../../web/art/scene.js';
import { fakeCanvas, fakeContext, smallLayout } from './helpers.js';

const agent = (id, extra = {}) => ({ id, rootId: id, parentId: null, kind: 'session', type: null, tag: id, name: id, ...extra });
const actor = (id, x, y, extra = {}) => ({ id, agent: agent(id, extra.agent), x, y, dir: 'down', moving: false, step: 0, seated: false, room: 'repo:alpha', status: 'working', bubble: null, alpha: 1, scale: 1, ...extra, ...(extra.agent && { agent: agent(id, extra.agent) }) });
const simOf = (actors, talks = []) => ({ actors: new Map(actors.map(a => [a.id, a])), talks });

function setup() {
  const ctx = fakeContext();
  const renderer = createRenderer(fakeCanvas(ctx), smallLayout());
  Object.assign(renderer.camera, { x: 10, y: 7, zoom: 1 });
  const texts = () => ctx.calls.filter(c => c.name === 'fillText').map(c => c.args[0]);
  return { ctx, renderer, texts };
}

test('order on screen: a seated actor is in front of the desk and the chair, a walker behind a desk is hidden by it', () => {
  const props = [{ kind: 'desk', x: 12, y: 6, w: 3, h: 1 }, { kind: 'chair', x: 13, y: 7, w: 1, h: 1, dir: 'up' }];
  const order = depthOrder(props, [actor('sits', 13, 7, { seated: true }), actor('behind', 13, 5)]).map(item => item.actor?.id || item.prop.kind);
  assert.deepEqual(order, ['behind', 'desk', 'chair', 'sits']);
});

test('screenToTile and roomAt read the canvas middle as the camera position', () => {
  const { renderer } = setup();
  assert.deepEqual(renderer.screenToTile(400, 300), { x: 10, y: 7 });
  assert.equal(renderer.roomAt(400 + 3 * 32, 300).id, 'repo:alpha');
  assert.equal(renderer.roomAt(400 - 5 * 32, 300).id, 'special:home');
  assert.equal(renderer.roomAt(400, 300 + 6 * 32), null);
});

test('actorAt finds the actor under the pointer, also at its head, and the front one of two', () => {
  const { renderer } = setup();
  renderer.draw(simOf([actor('a', 10, 7), actor('b', 10, 8)]), { nowMs: 0, dtSeconds: 0.016 });
  const feet = { x: 400 + 16, y: 300 + 28 };
  assert.equal(renderer.actorAt(feet.x, feet.y - 34).id, 'a');
  assert.equal(renderer.actorAt(feet.x, feet.y + 16).id, 'b');
  assert.equal(renderer.actorAt(feet.x + 60, feet.y), null);
});

test('an actor that has faded out cannot be picked', () => {
  const { renderer } = setup();
  renderer.draw(simOf([actor('gone', 10, 7, { alpha: 0 })]), { nowMs: 0 });
  assert.equal(renderer.actorAt(416, 320), null);
});

test('name tags and area names are written on the map', () => {
  const { renderer, texts } = setup();
  renderer.draw(simOf([actor('a', 10, 7, { agent: { tag: 'ABC-12' } })]), { nowMs: 0 });
  assert.ok(texts().includes('ABC-12'));
  assert.ok(texts().includes('alpha'));
});

test('a bubble shows its text up close and only dots from far away', () => {
  const { renderer, texts, ctx } = setup();
  const sim = simOf([actor('a', 10, 7, { status: 'talking', bubble: { text: 'Please check the tests', kind: 'say', until: 9e15 } })]);
  renderer.draw(sim, { nowMs: 0 });
  assert.ok(texts().some(t => t.startsWith('Please')));
  ctx.calls.length = 0;
  renderer.camera.zoom = 0.4;
  renderer.draw(sim, { nowMs: 0 });
  assert.ok(!texts().some(t => t.startsWith('Please')));
  assert.ok(texts().includes('•••'));
});

test('follow keeps the actor in the middle, panning lets go', () => {
  const { renderer } = setup();
  const walker = actor('a', 3, 6);
  const sim = simOf([walker]);
  renderer.draw(sim, { nowMs: 0 });
  renderer.follow('a');
  for (let i = 0; i < 200; i++) renderer.draw(sim, { nowMs: 0, dtSeconds: 0.05 });
  assert.ok(Math.abs(renderer.camera.x - 3.5) < 0.05);
  renderer.panBy(320, 0);
  for (let i = 0; i < 20; i++) renderer.draw(sim, { nowMs: 0, dtSeconds: 0.05 });
  assert.ok(renderer.camera.x < 0.5);
});

test('centerOn jumps without animation and glides with it', () => {
  const { renderer } = setup();
  renderer.centerOn(4, 4, { animate: false });
  assert.deepEqual([renderer.camera.x, renderer.camera.y], [4, 4]);
  renderer.centerOn(14, 9, { animate: true });
  renderer.draw(simOf([]), { nowMs: 0, dtSeconds: 0.05 });
  assert.ok(renderer.camera.x > 4 && renderer.camera.x < 14);
});

test('only what is visible is drawn', () => {
  const { renderer, ctx } = setup();
  Object.assign(renderer.camera, { x: 10, y: 7, zoom: 4 });
  const count = sim => { ctx.calls.length = 0; renderer.draw(sim, { nowMs: 0 }); return ctx.calls.filter(c => c.name === 'drawImage').length; };
  assert.equal(count(simOf([actor('far', 1, 12)])), count(simOf([])));
  assert.ok(count(simOf([actor('near', 10, 7)])) > count(simOf([])));
});

test('a selected actor gets dotted lines to its parent and children', () => {
  const { renderer, ctx } = setup();
  const family = [actor('root', 10, 7), actor('kid', 12, 8, { agent: { parentId: 'root', rootId: 'root', kind: 'subagent' } }), actor('stranger', 7, 7)];
  const dashed = selectedId => { ctx.calls.length = 0; renderer.draw(simOf(family), { nowMs: 0, selectedId }); return ctx.calls.filter(c => c.name === 'setLineDash' && c.args[0].length).length; };
  assert.equal(dashed(null), 0);
  assert.equal(dashed('root'), 1);
  assert.equal(dashed('kid'), 1);
  assert.equal(dashed('stranger'), 0);
});

test('a talk whose partner is not on the map is skipped', () => {
  const { renderer } = setup();
  renderer.draw(simOf([actor('a', 10, 7)], [{ id: 't', from: 'a', to: 'nobody', kind: 'msg', text: 'hi', progress: 0.5, walk: false }]), { nowMs: 0 });
});

test('a hidden canvas of size zero does not break drawing or the camera', () => {
  const canvas = { ...fakeCanvas(), clientWidth: 0, clientHeight: 0 };
  const renderer = createRenderer(canvas, smallLayout());
  renderer.resize();
  renderer.fit();
  renderer.draw(simOf([]), { nowMs: 0 });
  assert.ok(Number.isFinite(renderer.camera.zoom) && renderer.camera.zoom > 0);
});

test('fit called before the canvas has a size is applied once it gets one', () => {
  const canvas = { ...fakeCanvas(), clientWidth: 0, clientHeight: 0 };
  const renderer = createRenderer(canvas, smallLayout());
  renderer.fit();
  Object.assign(canvas, { clientWidth: 800, clientHeight: 600 });
  renderer.resize();
  assert.ok(renderer.camera.zoom > 1);
  assert.equal(renderer.camera.x, 10);
});

test('ground covers the whole canvas, also past the edge of the map', () => {
  const { renderer, ctx } = setup();
  for (const [x, y, zoom] of [[0, 0, 1], [20, 14, 1], [10, 7, 0.4]]) {
    Object.assign(renderer.camera, { x, y, zoom });
    ctx.calls.length = 0;
    renderer.draw(simOf([]), { nowMs: 0 });
    const pieces = ctx.calls.filter(c => c.name === 'drawImage' && c.args.length === 5 && Math.abs(c.args[3] - 512 * zoom) <= 1 && Math.abs(c.args[4] - 512 * zoom) <= 1).map(c => c.args);
    for (const [px, py] of [[0, 0], [799, 0], [0, 599], [799, 599], [400, 300]]) {
      assert.ok(pieces.some(([, dx, dy, w, h]) => px >= dx && px < dx + w && py >= dy && py < dy + h), `${px},${py} at zoom ${zoom}`);
    }
  }
});

test('the minimap keeps the shape of the map and centres it', () => {
  const { renderer } = setup();
  const ctx = fakeContext();
  const mini = { ...fakeCanvas(ctx), width: 160, height: 160, clientWidth: 160, clientHeight: 160 };
  renderer.drawMinimap(mini, simOf([actor('a', 10, 7)]));
  const [, x, y, w, h] = ctx.calls.find(c => c.name === 'drawImage').args;
  const scale = Math.min(mini.width / 20, mini.height / 14);
  assert.deepEqual([w, h], [20 * scale, 14 * scale]);
  assert.deepEqual([x, y], [(mini.width - w) / 2, (mini.height - h) / 2]);
});

test('a canvas only a few pixels wide still draws and keeps a usable zoom', () => {
  for (const [clientWidth, clientHeight] of [[10, 600], [800, 6], [1, 1], [24, 24]]) {
    const canvas = { ...fakeCanvas(), clientWidth, clientHeight };
    const renderer = createRenderer(canvas, smallLayout());
    renderer.fit();
    assert.ok(renderer.camera.zoom > 0.01, `${clientWidth}x${clientHeight} gives zoom ${renderer.camera.zoom}`);
    renderer.zoomBy(0.0001);
    assert.ok(renderer.camera.zoom > 0.01, `${clientWidth}x${clientHeight} zooms out to ${renderer.camera.zoom}`);
    renderer.draw(simOf([actor('a', 10, 7)]), { nowMs: 0 });
  }
});

test('the name tag marks where a session was started, for its sub-agents too', () => {
  const { renderer, ctx } = setup();
  const strokes = extra => { ctx.calls.length = 0; renderer.draw(simOf([actor('a', 10, 7, { agent: extra })]), { nowMs: 0 }); return ctx.calls.filter(c => c.name === 'stroke').length; };
  const none = strokes({ via: 'other' });
  for (const via of ['terminal', 'app', 't3']) {
    assert.equal(strokes({ via }), none + 1);
    assert.equal(strokes({ via, kind: 'subagent', parentId: 'gone' }), none + 1);
  }
});

test('area names are written in full from far away when there is room, and cut only where they would collide', () => {
  const ctx = fakeContext();
  const layout = smallLayout();
  layout.rooms[1].name = 'billing-worker';
  const renderer = createRenderer(fakeCanvas(ctx), layout);
  const names = () => { ctx.calls.length = 0; renderer.draw(simOf([]), { nowMs: 0 }); return ctx.calls.filter(c => c.name === 'fillText').map(c => c.args[0]); };
  Object.assign(renderer.camera, { x: 10, y: 7, zoom: 0.35 });
  assert.ok(names().includes('billing-worker'), names().join());
  layout.rooms.push({ ...layout.rooms[1], id: 'repo:beta', name: 'warehouse-robots', x: 2, label: { x: 6, y: 5 } });
  assert.equal(names().length, 3);
  assert.equal(names().filter(name => name.endsWith('…')).length, 2);
});

test('two people talking side by side both show their name', () => {
  const { renderer, texts } = setup();
  const pair = [actor('Paint the shelf', 10, 7, { status: 'talking' }), actor('Check the shelf', 11, 7, { status: 'talking' })];
  renderer.draw(simOf(pair, [{ id: 't', from: 'Paint the shelf', to: 'Check the shelf', kind: 'spawn', text: 'hi', progress: 0.5, walk: true }]), { nowMs: 0 });
  assert.ok(texts().includes('Paint the shelf') && texts().includes('Check the shelf'), texts().join());
});

test('fit can glide to the whole town', () => {
  const { renderer } = setup();
  const goal = { ...renderer.camera };
  renderer.fit();
  Object.assign(goal, renderer.camera);
  Object.assign(renderer.camera, { x: 2, y: 2, zoom: 3 });
  renderer.fit({ animate: true });
  assert.equal(renderer.camera.zoom, 3);
  for (let i = 0; i < 200; i++) renderer.draw(simOf([]), { nowMs: 0, dtSeconds: 0.05 });
  assert.deepEqual({ ...renderer.camera }, goal);
});
