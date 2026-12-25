import { hash, pick, random } from '../brush.js';
import { RAMP } from '../palette.js';
import { HAIR_STYLES } from './hair.js';

export const SKIN = [
  ['#ffe9d9', '#fbd0b4', '#eaa98a'], ['#ffdcc0', '#f6bf98', '#dd976f'], ['#f7cba2', '#e6aa7a', '#c5835a'],
  ['#dea77d', '#c78a60', '#a26947'], ['#bd8661', '#a36d4b', '#7e4f3b'], ['#9c6a52', '#82543f', '#613d35'],
];

export const HAIR_COLORS = [
  ['#5a5876', '#3a3850', '#29273b'], ['#7a5648', '#573a35', '#3f2a2b'], ['#a4714f', '#80523d', '#5f3b32'], ['#c08a58', '#9a6843', '#744b36'],
  ['#d9734b', '#b4523a', '#873a32'], ['#ffdc8c', '#eebb62', '#c78f45'], ['#eef0f7', '#ccd3e3', '#9ea8c0'], ['#ffb3d0', '#f883b0', '#cf5c90'],
  ['#8fc6ff', '#5a9be6', '#3f73bb'], ['#c3a4f5', '#9a78dc', '#7455b3'], ['#8fe0cc', '#56bba7', '#3a9087'],
];

const SILVER = 6;                  // the colours after this one are dyed

// Clothes of a family. Each root agent owns one, so a session and all its descendants match.
export const TOP_COLORS = ['blue', 'coral', 'teal', 'purple', 'yellow', 'red', 'leaf', 'pink', 'indigo', 'orange', 'sky', 'pine'];

const TOPS = ['tee', 'hoodie', 'stripes', 'shirt', 'jacket', 'overalls', 'sweater'];
const BOTTOMS = [RAMP.slate, RAMP.indigo, RAMP.walnut, RAMP.stone, RAMP.wood, RAMP.blue];
const SHOES = [RAMP.white, RAMP.red, RAMP.slate, RAMP.walnut, RAMP.yellow, RAMP.pink];

const JOBS = [
  [/explore|search|find|scout/, 'explorer'],
  [/plan|architect|design|art/, 'beret'],
  [/review|critic|judge|audit|verif|test|check|qa/, 'visor'],
  [/research|doc|guide|teach|learn/, 'scholar'],
  [/build|implement|code|develop|engineer|fix|factory/, 'hardhat'],
];
const OTHER_JOBS = ['cap', 'beanie', 'headset', 'bow'];

function jobFor(type) {
  if (!type || type === 'general-purpose') return 'cap';
  const name = type.toLowerCase();
  const known = JOBS.find(([re]) => re.test(name));
  return known ? known[1] : OTHER_JOBS[hash(name) % OTHER_JOBS.length];
}

export function lookFor(agent) {
  const rand = random(hash(agent.id));
  const sub = agent.kind === 'subagent';
  const natural = rand() < 0.78;
  const hair = pick(rand, HAIR_STYLES);
  const hairColor = natural ? pick(rand, [0, 0, 1, 1, 2, 3, 4, 5]) : SILVER + Math.floor(rand() * 5);
  return {
    hair,
    hairColor,
    skin: Math.floor(rand() * SKIN.length),
    top: pick(rand, TOPS),
    topColor: TOP_COLORS[hash(`family:${agent.rootId}`) % TOP_COLORS.length],
    bottom: pick(rand, BOTTOMS),
    skirt: rand() < 0.22,
    shoes: pick(rand, SHOES),
    glasses: rand() < 0.24 ? pick(rand, ['round', 'square', 'shades']) : null,
    beard: rand() < 0.18 && hairColor <= SILVER ? pick(rand, ['full', 'stubble', 'moustache']) : null,
    extra: sub ? null : pick(rand, [null, null, null, null, 'headphones', 'scarf', 'beanie', 'flower']),
    badge: sub,
    job: sub ? jobFor(agent.type) : null,
  };
}
