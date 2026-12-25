// Text and placement of the labels on the map. Pure: text width comes from the caller.

const TAG_MAX = 18;
const BUBBLE_MAX = 60;

const short = (text, max) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text);

export const labelText = agent => short(agent.tag || agent.name || '', TAG_MAX);

export function clip(text, maxWidth, measure) {
  if (measure(text) <= maxWidth) return text;
  let end = text.length - 1;
  while (end > 1 && measure(`${text.slice(0, end)}…`) > maxWidth) end--;
  return `${text.slice(0, end).trimEnd()}…`;
}

export function bubbleLines(text, maxWidth, measure) {
  const clean = text.replace(/\s+/g, ' ').trim();
  const words = short(clean, BUBBLE_MAX).split(' ');
  const lines = [''];
  for (const word of words) {
    const joined = lines.at(-1) ? `${lines.at(-1)} ${word}` : word;
    if (measure(joined) <= maxWidth) lines[lines.length - 1] = joined;
    else if (!lines.at(-1)) lines[lines.length - 1] = clip(word, maxWidth, measure);
    else if (lines.length === 2) {
      lines[1] = clip(`${lines[1]} ${word}…`, maxWidth, measure);
      return lines;
    } else lines.push(clip(word, maxWidth, measure));
  }
  return lines;
}

const POINTER = 12;

// A label near the edge of the view slides inwards, but never so far that its pointer would leave it.
export function keepInView(box, at, viewWidth, margin = 6) {
  if (at.x < 0 || at.x > viewWidth) return box;
  const least = Math.min(margin, at.x - POINTER);
  const most = Math.max(viewWidth - margin, at.x + POINTER) - box.w;
  return { ...box, x: Math.round(Math.max(least, Math.min(most, box.x))) };
}

// Two people side by side would cover each other's name, so the names give way to the left and the right.
export function partLabels(a, b, gap = 6) {
  const [left, right] = a.at.x <= b.at.x ? [a, b] : [b, a];
  const apart = left.box.x + left.box.w + gap <= right.box.x
    || left.box.y + left.box.h + gap <= right.box.y || right.box.y + right.box.h + gap <= left.box.y;
  if (apart || right.at.x - left.at.x < POINTER * 1.5) return;
  const middle = (left.at.x + right.at.x) / 2;
  left.box.x = Math.min(left.box.x, Math.round(middle - gap / 2) - left.box.w);
  right.box.x = Math.max(right.box.x, Math.round(middle + gap / 2));
}

const STATUS = { working: '#22b14c', talking: '#f5a623', idle: '#9a9eac' };
export const statusColor = status => STATUS[status] || STATUS.idle;

const CELL = 128;

export const overlaps = (a, b, gap = 2) => a.x < b.x + b.w + gap && b.x < a.x + a.w + gap && a.y < b.y + b.h + gap && b.y < a.y + a.h + gap;

// Returns the ids of the labels to draw. A label gives way to any more important one it would cover.
export function declutter(items, gap = 2) {
  const grid = new Map();
  const kept = new Set();
  const sorted = [...items].sort((a, b) => b.priority - a.priority || (a.id < b.id ? -1 : 1));
  for (const item of sorted) {
    const cells = [];
    for (let cy = Math.floor(item.y / CELL); cy <= Math.floor((item.y + item.h) / CELL); cy++) {
      for (let cx = Math.floor(item.x / CELL); cx <= Math.floor((item.x + item.w) / CELL); cx++) cells.push(`${cx},${cy}`);
    }
    const hit = cells.some(key => grid.get(key)?.some(other => overlaps(item, other, gap)));
    if (hit) continue;
    kept.add(item.id);
    for (const key of cells) grid.has(key) ? grid.get(key).push(item) : grid.set(key, [item]);
  }
  return kept;
}
