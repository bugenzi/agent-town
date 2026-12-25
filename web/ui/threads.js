import { t } from '../strings.js';
import { SHARED_KINDS } from './feed.js';

// A thread is the exchange between one unordered pair; a is whoever spoke first.
export function buildThreads(events) {
  const threads = new Map();
  for (const event of events) {
    if (!SHARED_KINDS.has(event.k)) continue;
    const key = [event.a, event.o ?? '?'].sort().join('|');
    let thread = threads.get(key);
    if (!thread) threads.set(key, thread = { key, a: event.a, b: event.o, events: [], last: 0 });
    thread.events.push(event);
    thread.last = Math.max(thread.last, event.t);
  }
  return [...threads.values()].sort((x, y) => y.last - x.last);
}

export function threadTitle({ a, b }, agents) {
  const name = id => agents.get(id)?.name ?? t('conversations.unknown');
  return b ? t('sidebar.pair', { a: name(a), b: name(b) }) : t('conversations.toUnknown', { a: name(a) });
}

// A scene needs a portrait and a name on both sides.
// A talk on the map, in the shape of the event it came from.
export const asEvent = ({ id, from, to, kind, text }) => ({ id, a: from, o: to, k: kind, s: text });

export const canListen = (event, agents) => event.k !== 'file' && agents.has(event.a) && agents.has(event.o);

export const FILTERS = ['all', 'spawns', 'messages', 'reports', 'files', 'peer'];
const KIND_OF_FILTER = { spawns: 'spawn', messages: 'msg', reports: 'report', files: 'file' };

export function filterThreads(threads, filter, agents) {
  if (filter === 'all') return threads;
  if (filter === 'peer') {
    return threads.filter(th => agents.get(th.a)?.kind === 'session' && agents.get(th.b)?.kind === 'session');
  }
  const kind = KIND_OF_FILTER[filter];
  return threads
    .map(th => ({ ...th, events: th.events.filter(e => e.k === kind) }))
    .filter(th => th.events.length)
    .map(th => ({ ...th, last: th.events.at(-1).t }))
    .sort((x, y) => y.last - x.last);
}
