import { hash } from './brush.js';
import { pixToCanvas } from './canvas.js';
import { bookshelf, cabinet, coffee, desk, meetingTable } from './props/desk.js';
import { aquarium, container, crate, globe, lamp, painting, pingpong, roundTable, rug, serverRack, sign, waterCooler, whiteboard, windowPane } from './props/gear.js';
import { plant, pond, rock, tree } from './props/nature.js';
import { armchair, bench, chair, sofa } from './props/seating.js';

const TILE = 32;

const PAINTERS = {
  desk, chair, sofa, armchair, roundTable, meetingTable, plant, bookshelf, rug, lamp, whiteboard, painting,
  window: windowPane, waterCooler, coffee, cabinet, pingpong, serverRack, container, globe, aquarium, tree, rock, pond, bench, sign,
};

export const PROP_KINDS = Object.keys(PAINTERS);

export const VARIANTS = {
  desk: ['monitor', 'dual', 'laptop', 'plants', 'retro'],
  chair: ['office', 'wood', 'blue', 'red'],
  sofa: ['coral', 'blue', 'sand', 'teal'],
  armchair: ['orange', 'purple', 'beanbag'],
  plant: ['tall', 'bush', 'cactus', 'flower', 'bamboo', 'shrub', 'wildflowers'],
  lamp: ['shade', 'bulbs'],
  painting: ['landscape', 'abstract', 'botanical', 'ship', 'map'],
  cabinet: ['drawers', 'tall'],
  container: ['blue', 'teal', 'orange', 'red'],
  globe: ['globe', 'telescope'],
  tree: ['oak', 'pine', 'blossom', 'autumn'],
  rug: ['coral', 'teal', 'indigo', 'cream', 'round'],
};

// Kinds with moving parts and how many frames they have.
export const FRAMES = { serverRack: 3, aquarium: 3, pond: 2, globe: 22 };

const FLAT = new Set(['rug', 'pond', 'painting', 'window']);
const SEATS = new Set(['chair', 'sofa', 'armchair', 'bench']);

export const isFlat = prop => FLAT.has(prop.kind);

// Order on screen: the row of the prop's front edge. An actor whose feet are on row y has depth y + 1.
export function propDepth(prop) {
  if (isFlat(prop)) return prop.y - 1000;
  if (!SEATS.has(prop.kind)) return prop.y + prop.h;
  return prop.dir === 'up' && prop.kind !== 'chair' ? prop.y + prop.h + 0.02 : prop.y + 0.5;
}

const sprites = new Map();
const canvases = new Map();

const keyOf = (prop, frame) => {
  const seed = hash(`${prop.kind}:${prop.x}:${prop.y}`);
  return [`${prop.kind}|${prop.variant}|${prop.w}|${prop.h}|${prop.dir}|${seed}|${frame}`, seed];
};

export function propSprite(prop, frame = 0) {
  const [key, seed] = keyOf(prop, frame);
  let sprite = sprites.get(key);
  if (!sprite) {
    const { w = 1, h = 1, dir } = prop;
    const variant = prop.variant ?? undefined;
    sprite = (PAINTERS[prop.kind] || crate)({ w, h, variant, dir, seed, frame });
    sprites.set(key, sprite);
  }
  return sprite;
}

// Sprite as { image, ox, oy, w, h }: draw `image` at (x * 32 - ox, y * 32 - oy).
export function propImage(prop, frame = 0) {
  const [key] = keyOf(prop, frame);
  let made = canvases.get(key);
  if (!made) {
    const { pix, ox, oy } = propSprite(prop, frame);
    made = { image: pixToCanvas(pix), ox, oy, w: pix.w, h: pix.h };
    canvases.set(key, made);
  }
  return made;
}

export function drawProp(ctx, prop, frame = 0) {
  const { image, ox, oy } = propImage(prop, frame);
  ctx.drawImage(image, Math.round(prop.x * TILE) - ox, Math.round(prop.y * TILE) - oy);
}
