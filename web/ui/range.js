import { TALK_KINDS } from './feed.js';

const HOUR = 3_600_000;
export const RANGES = { '1h': HOUR, '24h': 24 * HOUR, '7d': 7 * 24 * HOUR, '30d': 30 * 24 * HOUR, all: null };

export function rangeBounds(key, now, earliest) {
  const span = RANGES[key];
  return { from: span === null ? Math.min(earliest, now - HOUR) : now - span, to: now };
}

export const timeToX = (time, { from, to }, width) => (to > from ? (time - from) / (to - from) * width : 0);
export const xToTime = (x, { from, to }, width) => Math.round(from + Math.min(1, Math.max(0, x / width)) * (to - from));
export const bucketCount = width => Math.max(1, Math.min(600, Math.floor(width / 4)));

export function busiestWindow({ from, to, buckets }) {
  const width = (to - from) / buckets.length;
  const size = Math.max(1, Math.min(buckets.length, Math.round(HOUR / width)));
  let best = 0;
  let at = -1;
  for (let i = 0; i + size <= buckets.length; i++) {
    let sum = 0;
    for (let j = i; j < i + size; j++) sum += buckets[j].n;
    if (sum && sum >= best) {
      best = sum;
      at = i;
    }
  }
  return at < 0 ? null : { from: from + at * width, to: from + (at + size) * width };
}

// Whoever the camera should stay with. The writer of a file has often left by the time it is read.
export const watched = event => (event.k === 'file' ? event.o : event.a);

// The one second of slack keeps a repeated jump from landing on the event it just jumped to.
export function adjacentTalk(events, time, direction) {
  const talk = events.filter(e => TALK_KINDS.has(e.k));
  return (direction > 0 ? talk.find(e => e.t > time + 1000) : talk.findLast(e => e.t < time - 1000)) ?? null;
}
