import { newCanvas } from '../art/canvas.js';
import { above, approach, clampCamera, fitCamera, toTile, zoomAt } from '../art/camera.js';
import { dressProps } from '../art/dress.js';
import { paintMinimap } from '../art/minimap.js';
import { drawOverlay } from '../art/overlay.js';
import { GROUND_COLORS } from '../art/palette.js';
import { drawProp, isFlat, propDepth, propImage } from '../art/props.js';
import { depthOrder, feetOf, heightOf, paintActor, paintProp } from '../art/scene.js';
import { drawGround } from '../art/tiles.js';
import { TILE } from './layout.js';

const CHUNK = 16;
const MAX_ZOOM = 6;
const FOLLOW_ZOOM = 1.5;
const HALO = { selected: '#6d6cf0', hover: '#8fc6ff' };

export function createRenderer(canvas, firstLayout) {
  const ctx = canvas.getContext('2d');
  const camera = { x: 0, y: 0, zoom: 1 };
  const calm = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  let layout, standing, baked, ponds, chunks;
  let view = { w: 0, h: 0, ratio: 1 };
  let target = null;
  let followed = null;
  let waitingFit = false;
  let covered = 0;                  // CSS pixels at the bottom that the playback bar lies over
  let time = 0;
  let sim = { actors: new Map(), talks: [] };
  let chosen = null;

  function setLayout(next) {
    layout = next;
    const props = dressProps(layout);
    ponds = props.filter(p => p.kind === 'pond');
    baked = props.filter(p => isFlat(p) && p.kind !== 'pond').sort((a, b) => (a.kind === 'rug' ? 0 : 1) - (b.kind === 'rug' ? 0 : 1));
    standing = props.filter(p => !isFlat(p)).sort((a, b) => propDepth(a) - propDepth(b));
    chunks = new Map();
    Object.assign(camera, clampCamera(camera, layout));
  }

  function resize() {
    const ratio = globalThis.devicePixelRatio || 1;
    view = { w: canvas.clientWidth, h: canvas.clientHeight, ratio };
    const w = Math.round(view.w * ratio), h = Math.round(view.h * ratio);
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    if (waitingFit && view.w && view.h) fit();
  }

  const minZoom = () => Math.min(1, fitCamera(layout, view).zoom * 0.8);

  function fit({ animate = false } = {}) {
    waitingFit = !view.w || !view.h;
    if (waitingFit) return;
    followed = null;
    const whole = above(fitCamera(layout, { ...view, h: Math.max(view.h / 2, view.h - covered) }), covered);
    target = animate ? whole : null;
    if (!animate) Object.assign(camera, whole);
  }

  const cover = height => { covered = height; };

  function centerOn(tx, ty, { animate = true, zoom = camera.zoom } = {}) {
    followed = null;
    const goal = above(clampCamera({ x: tx, y: ty, zoom }, layout), covered);
    if (animate) target = goal;
    else {
      target = null;
      Object.assign(camera, goal);
    }
  }

  function follow(id) {
    if (id === followed) return;
    followed = id;
    target = null;
    if (id && camera.zoom < 0.9) target = { ...camera, zoom: FOLLOW_ZOOM };
  }

  function zoomBy(factor, sx = view.w / 2, sy = view.h / 2) {
    target = null;
    const middle = followed ? [view.w / 2, view.h / 2] : [sx, sy];
    Object.assign(camera, clampCamera(zoomAt(camera, view, factor, ...middle, { min: minZoom(), max: MAX_ZOOM }), layout));
  }

  function panBy(dx, dy) {
    followed = null;
    target = null;
    Object.assign(camera, clampCamera({ x: camera.x - dx / (camera.zoom * TILE), y: camera.y - dy / (camera.zoom * TILE), zoom: camera.zoom }, layout));
  }

  function moveCamera(dt) {
    const actor = followed && sim.actors.get(followed);
    if (actor) target = above({ x: actor.x + 0.5, y: actor.y + 0.2, zoom: target?.zoom ?? camera.zoom }, covered);
    if (!target) return;
    if (calm?.matches) Object.assign(camera, target);
    else for (const key of ['x', 'y', 'zoom']) camera[key] = approach(camera[key], target[key], dt, actor ? 5 : 6);
    const near = Math.abs(camera.x - target.x) < 0.01 && Math.abs(camera.y - target.y) < 0.01 && Math.abs(camera.zoom - target.zoom) < 0.002;
    if (near && !actor) {
      Object.assign(camera, target);
      target = null;
    }
  }

  // Floors, walls, rugs and pictures never move, so they are painted once into large pieces.
  function chunkAt(cx, cy) {
    // Beyond the map every piece looks the same, so they all share one.
    if (cx < 0 || cy < 0 || cx * CHUNK >= layout.w || cy * CHUNK >= layout.h) cx = cy = -2;
    const key = `${cx},${cy}`;
    let piece = chunks.get(key);
    if (!piece) {
      piece = newCanvas(CHUNK * TILE, CHUNK * TILE);
      const c = piece.getContext('2d');
      const area = { x: cx * CHUNK, y: cy * CHUNK, w: CHUNK, h: CHUNK };
      c.translate(-area.x * TILE, -area.y * TILE);
      drawGround(c, layout, area);
      for (const prop of baked) {
        if (prop.x < area.x + CHUNK + 1 && prop.x + prop.w > area.x - 1 && prop.y < area.y + CHUNK + 1 && prop.y + prop.h > area.y - 1) drawProp(c, prop);
      }
      chunks.set(key, piece);
    }
    return piece;
  }

  function draw(nextSim, { selectedId = null, hoverId = null, dtSeconds = 0 } = {}) {
    sim = nextSim;
    chosen = selectedId;
    if (!view.w) resize();
    if (!view.w || !view.h) return;
    if (!calm?.matches) time += dtSeconds * 1000;
    moveCamera(dtSeconds);

    const scale = camera.zoom * view.ratio;
    const to = { scale, x: Math.round(canvas.width / 2 - camera.x * TILE * scale), y: Math.round(canvas.height / 2 - camera.y * TILE * scale) };
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    // Below one device pixel per art pixel, nearest-neighbour would drop whole outlines.
    ctx.imageSmoothingEnabled = scale < 1;
    ctx.imageSmoothingQuality = 'medium';
    ctx.fillStyle = GROUND_COLORS.grass;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const size = CHUNK * TILE * scale;
    const edge = (origin, i) => Math.round(origin + i * size);
    for (let cy = Math.floor(-to.y / size); edge(to.y, cy) < canvas.height; cy++) {
      for (let cx = Math.floor(-to.x / size); edge(to.x, cx) < canvas.width; cx++) {
        const x = edge(to.x, cx), y = edge(to.y, cy);
        ctx.drawImage(chunkAt(cx, cy), x, y, edge(to.x, cx + 1) - x, edge(to.y, cy + 1) - y);
      }
    }

    const area = { x0: -to.x / scale, y0: -to.y / scale, x1: (canvas.width - to.x) / scale, y1: (canvas.height - to.y) / scale };
    const inView = (x, y, w, h) => x < area.x1 && y < area.y1 && x + w > area.x0 && y + h > area.y0;
    const seen = prop => {
      const { ox, oy, w, h } = propImage(prop);
      return inView(prop.x * TILE - ox, prop.y * TILE - oy, w, h);
    };
    for (const pond of ponds) if (seen(pond)) paintProp(ctx, pond, to, time);
    const actors = [...sim.actors.values()].filter(a => a.alpha > 0 && inView(a.x * TILE - 8, a.y * TILE - 24, 48, 64));
    for (const { prop, actor } of depthOrder(standing.filter(seen), actors)) {
      if (prop) paintProp(ctx, prop, to, time);
      else paintActor(ctx, actor, to, time, actor.id === selectedId ? HALO.selected : actor.id === hoverId ? HALO.hover : null);
    }

    ctx.setTransform(view.ratio, 0, 0, view.ratio, 0, 0);
    const project = (px, py) => ({ x: (to.x + px * scale) / view.ratio, y: (to.y + py * scale) / view.ratio });
    drawOverlay(ctx, { layout, sim, actors, project, zoom: camera.zoom, view, selectedId, hoverId });
  }

  const screenToTile = (sx, sy) => toTile(camera, view, sx, sy);

  function actorAt(sx, sy) {
    const at = screenToTile(sx, sy), px = at.x * TILE, py = at.y * TILE;
    const slack = Math.max(0, 9 / camera.zoom - 12);
    let best = null;
    for (const actor of sim.actors.values()) {
      if (actor.alpha < 0.2) continue;
      const feet = feetOf(actor);
      const hit = Math.abs(px - feet.x) <= 12 + slack && py <= feet.y + 2 + slack && py >= feet.y - heightOf(actor) - 2 - slack;
      if (hit && (!best || actor.y > best.y)) best = actor;
    }
    return best;
  }

  function roomAt(sx, sy) {
    const { x, y } = screenToTile(sx, sy);
    const hits = layout.rooms.filter(r => x >= r.x && y >= r.y && x < r.x + r.w && y < r.y + r.h);
    return hits.sort((a, b) => a.w * a.h - b.w * b.h)[0] ?? null;
  }

  setLayout(firstLayout);
  resize();
  if (view.w && view.h) fit();
  else waitingFit = true;

  return {
    camera, setLayout, resize, draw, screenToTile, actorAt, roomAt, cover, centerOn, follow, fit, zoomBy, panBy,
    drawMinimap: (target2d, minimapSim) => paintMinimap(target2d, layout, minimapSim, camera, view, chosen),
  };
}
