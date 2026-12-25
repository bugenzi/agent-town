import { TILE } from '../world/layout.js';
import { pixToCanvas } from './canvas.js';
import { bubbleLines, clip, declutter, keepInView, labelText, overlaps, partLabels, statusColor } from './labels.js';
import { INK, RAMP } from './palette.js';
import { Pix } from './pix.js';
import { feetOf, heightOf, spriteScale } from './scene.js';

const FONT = 'Inter, system-ui, sans-serif';
const PILL = '#1b1c22';
const ACCENT = '#4b4acf';
const FAR = 0.62;
const NEAR = 120;                   // up to here the name tags of two people cover the space above both heads
const TALK = { spawn: '#f0a01f', msg: ACCENT, report: '#1fa35c', file: '#1f8fa8' };

const SPRITES = {
  msg: { rows: ['eeeeeeeeeeeeee', 'ewwwwwwwwwwwwe', 'edwwwwwwwwwwde', 'ewdwwwwwwwwdwe', 'ewwdwwwwwwdwwe', 'ewwwddwwddwwwe', 'ewwdwwddwwdwwe', 'ewdwwwwwwwwdwe', 'eddddddddddde.', 'eeeeeeeeeeeee.'], tones: { e: ACCENT, w: '#ffffff', d: '#c3c4f3' } },
  report: { rows: ['.eeeeeeee...', '.ewwwwwwee..', '.ewggggwwde.', '.ewwwwwwwwe.', '.ewggggggwe.', '.ewwwwwwwwe.', '.ewgggwwwse.', '.ewwwwwswse.', '.ewwwwwwsww.', '.ewwwwwwwwe.', '.eeeeeeeeee.'], tones: { e: '#14784a', w: '#ffffff', g: '#a9b4ce', d: '#cfe9da', s: '#1fa35c' } },
  file: { rows: ['.eeeee........', 'ebbbbbe.......', 'ebbbbbeeeeeee.', 'ewwwwwwwwwwwwe', 'ewddddddddddwe', 'ecccccccccccce', 'ecccccccccccce', 'ecccccccccccce', 'ecccccccccccce', '.eeeeeeeeeeee.'], tones: { e: '#146478', b: '#3fb4cc', c: '#5fcde2', w: '#ffffff', d: '#c9dfe6' } },
  spawn: { rows: ['.....ee.....', '.....ee.....', '....eyye....', '....eyye....', 'eeeeyyyyeeee', '.eyyywwyyye.', '..eyywwyye..', '..eyyyyyye..', '..eyyeeyye..', '.eyee..eeye.', '.ee......ee.'], tones: { e: '#b86a14', y: RAMP.yellow[1], w: '#ffffff' } },
};
const spriteCache = new Map();
function sprite(kind) {
  if (!spriteCache.has(kind)) {
    const { rows, tones } = SPRITES[kind] || SPRITES.msg;
    const pix = new Pix(16, 13).art(1, 1, rows, tones).outline('#ffffff');
    spriteCache.set(kind, pixToCanvas(pix));
  }
  return spriteCache.get(kind);
}

const widths = new Map();
function measurer(ctx, font) {
  return text => {
    const key = `${font}|${text}`;
    let w = widths.get(key);
    if (w === undefined) {
      if (widths.size > 4000) widths.clear();
      ctx.font = font;
      w = ctx.measureText(text).width;
      widths.set(key, w);
    }
    return w;
  };
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function write(ctx, text, x, y, font, color) {
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

// Small marks for where a session was started.
const ORIGINS = {
  terminal(ctx, x, y) { ctx.moveTo(x, y + 2); ctx.lineTo(x + 3.5, y + 5); ctx.lineTo(x, y + 8); ctx.moveTo(x + 5.5, y + 8.5); ctx.lineTo(x + 10, y + 8.5); },
  app(ctx, x, y) { ctx.roundRect(x, y + 1, 10, 8.5, 2); ctx.moveTo(x, y + 4); ctx.lineTo(x + 10, y + 4); },
  t3(ctx, x, y) { ctx.moveTo(x, y + 2); ctx.lineTo(x + 4.5, y + 2); ctx.moveTo(x + 2.2, y + 2); ctx.lineTo(x + 2.2, y + 9); ctx.moveTo(x + 6, y + 2); ctx.lineTo(x + 10, y + 2); ctx.lineTo(x + 7.8, y + 5); ctx.arc(x + 7.8, y + 7, 2, -Math.PI / 2, Math.PI * 0.8); },
};

function tagBox(ctx, actor, at) {
  const child = actor.agent.kind === 'subagent';
  const font = `600 ${child ? 11 : 12}px ${FONT}`;
  const text = labelText(actor.agent);
  const mark = ORIGINS[actor.agent.via] ? actor.agent.via : null;
  const h = child ? 19 : 22;
  const w = Math.ceil(measurer(ctx, font)(text)) + 27 + (mark ? 15 : 0);
  return { font, text, mark, w, h, x: Math.round(at.x - w / 2), y: Math.round(at.y - h - 6) };
}

function drawTag(ctx, box, at, status, selected) {
  const fill = selected ? ACCENT : PILL;
  ctx.fillStyle = fill;
  roundRect(ctx, box.x, box.y, box.w, box.h, 7);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(at.x - 4.5, box.y + box.h - 0.5);
  ctx.lineTo(at.x, box.y + box.h + 4.5);
  ctx.lineTo(at.x + 4.5, box.y + box.h - 0.5);
  ctx.fill();
  const middle = box.y + box.h / 2;
  ctx.beginPath();
  ctx.fillStyle = statusColor(status);
  ctx.arc(box.x + 11.5, middle, 3.5, 0, 7);
  ctx.fill();
  write(ctx, box.text, box.x + 19, middle + 0.5, box.font, '#ffffff');
  if (box.mark) {
    ctx.beginPath();
    ctx.strokeStyle = selected ? '#d5d5ff' : '#9fa3b5';
    ctx.lineWidth = 1.2;
    ORIGINS[box.mark](ctx, box.x + box.w - 18, Math.round(middle) - 5);
    ctx.stroke();
  }
}

function drawDot(ctx, at, status, selected) {
  ctx.beginPath();
  ctx.fillStyle = selected ? ACCENT : PILL;
  ctx.arc(at.x, at.y - 7, 4.5, 0, 7);
  ctx.fill();
  ctx.beginPath();
  ctx.fillStyle = statusColor(status);
  ctx.arc(at.x, at.y - 7, 2.8, 0, 7);
  ctx.fill();
}

const BUBBLE_FONT = `500 12px ${FONT}`;

function bubbleBox(ctx, bubble, at, bottom, small) {
  if (small) return { small, w: 32, h: 18, x: Math.round(at.x + 9), y: Math.round(at.y - 17) };
  const lines = bubbleLines(bubble.text, 190, measurer(ctx, BUBBLE_FONT));
  const w = Math.ceil(Math.max(...lines.map(measurer(ctx, BUBBLE_FONT)))) + 20;
  const h = lines.length * 16 + 12;
  return { lines, w, h, x: Math.round(at.x - w / 2), y: Math.round(bottom - h - 7) };
}

function drawBubble(ctx, box, at, kind) {
  const edge = kind === 'prompt' ? ACCENT : kind === 'file' ? TALK.file : INK;
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = edge;
  ctx.lineWidth = 1.5;
  roundRect(ctx, box.x + 0.5, box.y + 0.5, box.w - 1, box.h - 1, box.small ? 9 : 10);
  ctx.fill();
  ctx.stroke();
  const tail = box.small ? box.x + 8 : at.x, low = box.y + box.h;
  ctx.beginPath();
  ctx.moveTo(tail - 4, low - 1.5);
  ctx.lineTo(tail - (box.small ? 4 : 0), low + 4);
  ctx.lineTo(tail + 4, low - 1.5);
  ctx.fill();
  ctx.stroke();
  ctx.fillRect(tail - 3.5, low - 3, 7, 2);
  if (box.small) write(ctx, '•••', box.x + 8, box.y + box.h / 2 + 0.5, `700 10px ${FONT}`, INK);
  else box.lines.forEach((line, i) => write(ctx, line, box.x + 10, box.y + 14 + i * 16, BUBBLE_FONT, '#1f2233'));
  if (kind === 'file' && !box.small) ctx.drawImage(sprite('file'), box.x - 9, box.y - 8, 16, 13);
}

// The arc bows at a right angle to the line between the two heads, upwards where it can. Bowing straight up
// would fold the trail back over itself when one head is above the other.
const curve = (a, b, lift, t) => {
  const dx = b.x - a.x, dy = b.y - a.y, length = Math.hypot(dx, dy) || 1, u = 1 - t;
  const side = dx < 0 ? -lift / length : lift / length;
  const cx = (a.x + b.x) / 2 + dy * side, cy = (a.y + b.y) / 2 - dx * side;
  return { x: u * u * a.x + 2 * u * t * cx + t * t * b.x, y: u * u * a.y + 2 * u * t * cy + t * t * b.y };
};

// Equal steps of t would crowd the dots at the ends of the curve, so they are placed by distance.
export function trailDots(a, b, lift, gap) {
  const dots = [{ ...a, t: 0 }];
  const samples = Math.ceil((Math.hypot(b.x - a.x, b.y - a.y) + Math.abs(lift) * 2) * 2);
  let last = a, walked = 0;
  for (let i = 1; i <= samples; i++) {
    const t = i / samples, p = curve(a, b, lift, t);
    walked += Math.hypot(p.x - last.x, p.y - last.y);
    last = p;
    if (walked < gap) continue;
    dots.push({ ...p, t });
    walked -= gap;
  }
  return dots;
}

// A talk flies over the heads. Between neighbours it runs below the feet instead, where no label hides it.
export function talkCourse(a, b) {
  const distance = Math.hypot(b.head.x - a.head.x, b.head.y - a.head.y);
  const lift = Math.min(150, 26 + distance * 0.24);
  return distance < NEAR ? { from: a.feet, to: b.feet, lift: -lift } : { from: a.head, to: b.head, lift };
}

function drawTalk(ctx, talk, { from: a, to: b, lift }, zoom) {
  const color = TALK[talk.kind] || TALK.msg;
  const done = Math.max(0, Math.min(1, talk.progress));
  // The way still to go is a faint white trail, the way already travelled has the colour of the talk.
  const dot = (p, r, ink) => { ctx.fillStyle = ink; ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, 7); ctx.fill(); };
  for (const p of trailDots(a, b, lift, 9)) {
    const passed = p.t <= done;
    ctx.globalAlpha = passed ? 0.95 : 0.7;
    dot(p, passed ? 3.4 : 1.6, '#ffffff');
    if (passed) dot(p, 2.2, color);
  }
  ctx.globalAlpha = 1;
  const at = curve(a, b, lift, done), size = Math.max(1, Math.min(3, Math.round(zoom + 0.6)));
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(sprite(talk.kind), Math.round(at.x - 8 * size), Math.round(at.y - 7 * size), 16 * size, 13 * size);
}

function drawFamily(ctx, selected, actors, project) {
  const links = [];
  for (const actor of actors) {
    if (actor.agent.parentId === selected.id || actor.id === selected.agent.parentId) links.push(actor);
  }
  if (!links.length) return;
  const middle = actor => { const feet = feetOf(actor); return project(feet.x, feet.y - 10); };
  const from = middle(selected);
  ctx.strokeStyle = ACCENT;
  ctx.lineWidth = 1.6;
  ctx.lineCap = 'round';
  ctx.globalAlpha = 0.75;
  ctx.setLineDash([1, 6]);
  ctx.beginPath();
  for (const actor of links) {
    const to = middle(actor);
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
  }
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;
}

const NAME_MAX = 180;

function drawRoomNames(ctx, layout, project, zoom, onScreen) {
  const font = `500 ${zoom < FAR ? 11 : 13}px ${FONT}`, measure = measurer(ctx, font), h = zoom < FAR ? 18 : 24;
  const label = (room, widest) => {
    const at = project(room.label.x * TILE, (room.label.y + 0.1) * TILE);
    const text = clip(room.name, widest, measure);
    const w = Math.ceil(measure(text)) + (zoom < FAR ? 12 : 20);
    return { id: room.id, text, x: Math.round(at.x - w / 2), y: Math.round(at.y - h / 2), w, h, priority: room.w * room.h };
  };
  const rooms = layout.rooms.filter(room => onScreen(project(room.label.x * TILE, (room.label.y + 0.1) * TILE)));
  const own = room => Math.max(56, room.w * TILE * zoom - 8);
  const whole = rooms.map(room => label(room, Math.max(NAME_MAX, own(room))));
  // Names that would run into each other are cut to the width of their own area.
  const items = rooms.map((room, i) => (whole.some((other, j) => j !== i && overlaps(whole[i], other)) ? label(room, own(room)) : whole[i]));
  const kept = declutter(items);
  for (const item of items) if (kept.has(item.id)) {
    ctx.fillStyle = 'rgba(255,255,255,0.84)';
    roundRect(ctx, item.x, item.y, item.w, item.h, item.h / 2);
    ctx.fill();
    write(ctx, item.text, item.x + (zoom < FAR ? 6 : 10), item.y + item.h / 2 + 0.5, font, '#5f6375');
  }
}

// Everything that stays sharp at any zoom. ctx works in CSS pixels here, `project` maps art pixels to them.
export function drawOverlay(ctx, { layout, sim, actors, project, zoom, view, selectedId, hoverId }) {
  const onScreen = ({ x, y }, pad = 120) => x > -pad && y > -pad && x < view.w + pad && y < view.h + pad;
  const headOf = actor => {
    const feet = feetOf(actor);
    return project(feet.x, feet.y - heightOf(actor) * spriteScale(actor));
  };
  const standing = actor => { const feet = feetOf(actor); return { head: headOf(actor), feet: project(feet.x, feet.y) }; };
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  drawRoomNames(ctx, layout, project, zoom, onScreen);

  const selected = selectedId ? sim.actors.get(selectedId) : null;
  if (selected) drawFamily(ctx, selected, sim.actors.values(), project);

  for (const talk of sim.talks) {
    const from = sim.actors.get(talk.from), to = sim.actors.get(talk.to);
    if (!from || !to) continue;
    const course = talkCourse(standing(from), standing(to));
    if (onScreen(course.from, 300) || onScreen(course.to, 300)) drawTalk(ctx, talk, course, zoom);
  }

  const items = [], boxes = new Map();
  for (const actor of actors) {
    if (actor.alpha < 0.15) continue;
    const at = headOf(actor);
    if (!onScreen(at, 80)) continue;
    boxes.set(actor.id, { actor, at, box: tagBox(ctx, actor, at), special: actor.id === selectedId ? 6 : actor.id === hoverId ? 5 : 0 });
  }
  for (const talk of sim.talks) {
    const from = boxes.get(talk.from), to = boxes.get(talk.to);
    if (from && to) partLabels(from, to);
  }
  for (const entry of boxes.values()) {
    const { actor, at, special } = entry;
    const talking = actor.status === 'talking';
    const priority = special || (talking ? 4 : actor.status === 'working' ? 2 : 1) + (actor.agent.kind === 'session' ? 0.5 : 0);
    const tag = entry.tag = keepInView(entry.box, at, view.w);
    const plain = zoom < FAR && !special && !talking;
    if (!plain) items.push({ id: `tag:${actor.id}`, x: tag.x, y: tag.y, w: tag.w, h: tag.h + 4, priority: priority + 10 });
    if (actor.bubble && !(plain && !talking)) {
      const small = zoom < 0.9 && !special;
      const bubble = keepInView(bubbleBox(ctx, actor.bubble, plain ? { x: at.x, y: at.y - 6 } : at, tag.y, small), at, view.w);
      entry.bubble = bubble;
      if (!small) items.push({ id: `bubble:${actor.id}`, ...bubble, priority });
    }
  }
  const kept = declutter(items);
  const front = [...boxes.values()].sort((a, b) => a.special - b.special || a.at.y - b.at.y);
  for (const { actor, at, tag, bubble } of front) {
    ctx.globalAlpha = Math.min(1, actor.alpha);
    const chosen = actor.id === selectedId;
    const tagged = kept.has(`tag:${actor.id}`);
    if (tagged) drawTag(ctx, tag, at, actor.status, chosen);
    else drawDot(ctx, at, actor.status, chosen);
    if (bubble) {
      if (kept.has(`bubble:${actor.id}`)) drawBubble(ctx, bubble, at, actor.bubble.kind);
      else {
        const dots = bubbleBox(ctx, actor.bubble, at, 0, true);
        if (tagged) Object.assign(dots, { x: tag.x + tag.w - 14, y: tag.y - 21 });
        drawBubble(ctx, dots, at, actor.bubble.kind);
      }
    }
  }
  ctx.globalAlpha = 1;
}
