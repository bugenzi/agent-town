import { drawAvatar } from './avatar.js';
import { hash } from './brush.js';
import { pixToCanvas } from './canvas.js';
import { SHADOW } from './palette.js';
import { Pix } from './pix.js';
import { FRAMES, propDepth, propImage } from './props.js';
import { TILE } from '../world/layout.js';

// Art pixels from the lower edge of a tile up to the soles of an actor on it.
const STAND_UP = 4;
const SEAT_UP = 8;

// Sub-agents have scale 0.85 in the simulation. Their sprite is already drawn that small, so only the
// spawn pop is applied as a real scale.
export const spriteScale = actor => actor.scale / (actor.agent.kind === 'subagent' ? 0.85 : 1);

export const feetOf = actor => ({ x: (actor.x + 0.5) * TILE, y: (actor.y + 1) * TILE - (actor.seated ? SEAT_UP : STAND_UP) });

export const heightOf = actor => (actor.agent.kind === 'subagent' ? 31 : 35) - (actor.seated ? 3 : 0);

const actorDepth = actor => actor.y + 1 + (actor.seated ? 0.01 : 0);

// Props must already be sorted by depth. Actors are sorted here, then both lists are merged.
export function depthOrder(props, actors) {
  const people = [...actors].sort((a, b) => actorDepth(a) - actorDepth(b) || (a.id < b.id ? -1 : 1));
  const out = [];
  let i = 0;
  for (const prop of props) {
    const depth = propDepth(prop);
    while (i < people.length && actorDepth(people[i]) < depth) out.push({ actor: people[i++] });
    out.push({ prop });
  }
  while (i < people.length) out.push({ actor: people[i++] });
  return out;
}

let shade = null;
const shadeImage = () => (shade ||= pixToCanvas(new Pix(20, 8).ellipse(0, 0, 20, 8, SHADOW)));

const FRAME_MS = { serverRack: 420, aquarium: 520, pond: 900, globe: 700 };

export function frameOf(prop, timeMs) {
  const count = FRAMES[prop.kind];
  if (!count || prop.variant === 'telescope') return 0;
  return Math.floor(timeMs / FRAME_MS[prop.kind] + (prop.x + prop.y)) % count;
}

// `to` maps art pixels to device pixels: { scale, x, y }.
export function paintProp(ctx, prop, to, timeMs) {
  const { image, ox, oy, w, h } = propImage(prop, frameOf(prop, timeMs));
  ctx.drawImage(image, Math.round(to.x + (prop.x * TILE - ox) * to.scale), Math.round(to.y + (prop.y * TILE - oy) * to.scale), Math.round(w * to.scale), Math.round(h * to.scale));
}

export function paintActor(ctx, actor, to, timeMs, halo) {
  const size = spriteScale(actor);
  if (actor.alpha <= 0 || size < 0.03) return;
  const feet = feetOf(actor), scale = to.scale * size;
  const x = Math.round(to.x + feet.x * to.scale), y = Math.round(to.y + feet.y * to.scale);
  ctx.globalAlpha = Math.min(1, actor.alpha);
  if (!actor.seated) ctx.drawImage(shadeImage(), Math.round(x - 10 * scale), Math.round(y - 5 * scale), Math.round(20 * scale), Math.round(8 * scale));
  const blink = (timeMs + hash(actor.id) % 4000) % 4200 < 130;
  drawAvatar(ctx, actor.agent, { ...actor, blink, halo }, x, y, scale);
  ctx.globalAlpha = 1;
}
