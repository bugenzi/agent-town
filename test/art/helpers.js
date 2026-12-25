import { GROUND } from '../../web/world/layout.js';

// Records every call, so tests can check what would have been painted.
export function fakeContext() {
  const calls = [];
  const target = { calls, canvas: { width: 800, height: 600 } };
  return new Proxy(target, {
    get(obj, name) {
      if (name in obj) return obj[name];
      if (name === 'measureText') return text => ({ width: text.length * 7 });
      return (...args) => { calls.push({ name, args }); };
    },
    set(obj, name, value) { obj[name] = value; return true; },
  });
}

export const fakeCanvas = (ctx = fakeContext()) => ({ width: 0, height: 0, clientWidth: 800, clientHeight: 600, style: {}, getContext: () => ctx });

// The art code creates canvases on first use only, so tests can stand in for the browser.
globalThis.document = { createElement: () => fakeCanvas() };
globalThis.ImageData = class { constructor(data, width, height) { Object.assign(this, { data, width, height }); } };

// A hand-written map: one walled room, one open area, a little garden.
export function smallLayout() {
  const w = 20, h = 14;
  const ground = new Uint8Array(w * h).fill(GROUND.plank);
  const solid = new Uint8Array(w * h);
  const fill = (map, x, y, rw, rh, v) => { for (let j = y; j < y + rh; j++) for (let i = x; i < x + rw; i++) map[j * w + i] = v; };
  fill(ground, 0, 0, w, 2, GROUND.grass);
  fill(ground, 1, 4, 8, 5, GROUND.tileLight);
  fill(ground, 11, 6, 7, 5, GROUND.carpetSlate);
  fill(solid, 1, 2, 5, 2, 1);
  const rooms = [
    { id: 'special:home', name: 'Home', kind: 'special', x: 1, y: 2, w: 8, h: 7, walled: true, style: 'tileLight', seats: [], stands: [{ x: 3, y: 6 }], label: { x: 5, y: 2 } },
    { id: 'repo:alpha', name: 'alpha', kind: 'repo', x: 11, y: 6, w: 7, h: 5, walled: false, style: 'carpetSlate', seats: [{ x: 13, y: 7, dir: 'up', kind: 'desk' }], stands: [], label: { x: 14.5, y: 5 } },
  ];
  return {
    w, h, ground, solid, rooms,
    walls: [{ x: 1, y: 2, w: 5, side: 'top', color: 'purple' }, { x: 1, y: 2, w: 7, side: 'left', color: 'purple' }],
    props: [
      { kind: 'desk', x: 12, y: 6, w: 3, h: 1, variant: 'monitor', room: 'repo:alpha' },
      { kind: 'chair', x: 13, y: 7, w: 1, h: 1, variant: 'up', dir: 'up', room: 'repo:alpha' },
      { kind: 'rug', x: 3, y: 5, w: 4, h: 3, variant: null, room: 'special:home' },
      { kind: 'tree', x: 14, y: 1, w: 3, h: 1, variant: 'oak', room: null },
    ],
    roomFor: id => rooms.find(r => r.id === id) || rooms[0],
    entrance: { x: 10, y: 13 },
  };
}
