import { t } from '../strings.js';
import { h, face } from './dom.js';
import { icon } from './icons.js';
import { buildThreads, canListen, filterThreads, threadTitle, FILTERS } from './threads.js';
import { callName } from './people.js';
import { rangeButtons } from './ranges.js';
import { createBodies } from './card.js';
import { stamp, clockTime } from './format.js';

const PAGE = 40;
const SHOWN = 4;

export function createConversations(root, { api, agents, bounds, onRange, onWatch, onListen }) {
  const bodies = createBodies(api);
  const expanded = new Set();
  let filter = 'all';
  let limit = PAGE;
  let threads = [];
  let truncated = false;
  let loading = false;
  let request = 0;
  let range = 'all';


  function bubble(thread, event) {
    const agent = agents.get(event.a);
    const open = bodies.open.has(event.id);
    return h('li', { class: `chat ${event.a === thread.a ? 'left' : 'right'}` },
      face(agent, 30),
      h('button', { class: `bubble kind-${event.k}`, 'data-key': event.id, 'aria-expanded': String(open), title: t('card.readAll'), onclick: () => bodies.toggle(event.id, draw) },
        h('span', { class: 'meta' }, h('strong', {}, agent ? callName(agent) : t('conversations.unknown')), h('span', {}, t(`talk.${event.k}`)), h('time', {}, clockTime(event.t))),
        h('span', { class: open ? 'full' : 'short' }, open ? bodies.texts.get(event.id) ?? t('card.loading') : event.s)));
  }

  function card(thread) {
    const all = expanded.has(thread.key);
    const hidden = all ? 0 : Math.max(0, thread.events.length - SHOWN);
    const n = thread.events.length;
    const chosen = thread.events.at(-Math.min(n, SHOWN));
    return h('article', { class: 'thread' },
      h('header', {},
        h('div', { class: 'thread-names' },
          h('h2', {}, threadTitle(thread, agents)),
          h('span', { class: 'muted' }, t('conversations.meta', { exchanges: n === 1 ? t('conversations.one') : t('conversations.count', { n }), when: stamp(thread.last) }))),
        h('div', { class: 'thread-actions' },
          canListen(chosen, agents) && h('button', { class: 'button', 'data-key': `listen-${thread.key}`, onclick: () => onListen(chosen) },
            icon('listen', 15), t('dialogue.listen')),
          h('button', { class: 'button', 'data-key': `watch-${thread.key}`, onclick: () => onWatch(chosen) },
            icon('watch', 15), t('conversations.watch')))),
      hidden > 0 && h('button', { class: 'link', 'data-key': `more-${thread.key}`, onclick: () => { expanded.add(thread.key); draw(); } },
        t('conversations.more', { n: hidden })),
      h('ol', {}, thread.events.slice(hidden).map(e => bubble(thread, e))));
  }

  function draw() {
    const top = root.scrollTop;
    const focused = root.contains(document.activeElement) ? document.activeElement.dataset.key : null;
    const visible = filterThreads(threads, filter, agents);
    root.replaceChildren(h('div', { class: 'page narrow' },
      h('header', { class: 'page-head' },
        h('div', {}, h('h1', {}, t('conversations.title')), h('p', { class: 'muted' }, t('conversations.lead'))),
        rangeButtons(range, onRange)),
      h('div', { class: 'chips', role: 'group', 'aria-label': t('conversations.filters') },
        FILTERS.map(key => h('button', {
          class: 'chip', 'data-key': `filter-${key}`, 'aria-pressed': String(key === filter),
          onclick: () => { filter = key; limit = PAGE; draw(); },
        }, t(`conversations.${key}`)))),
      truncated && h('p', { class: 'muted' }, t('conversations.truncated')),
      loading ? h('p', { class: 'muted empty' }, t('conversations.loading'))
        : visible.length ? visible.slice(0, limit).map(card) : h('p', { class: 'muted empty' }, t('conversations.empty')),
      visible.length > limit && h('button', { class: 'button', 'data-key': 'page', onclick: () => { limit += PAGE; draw(); } }, t('conversations.moreThreads'))));
    root.scrollTop = top;
    if (focused) root.querySelector(`[data-key="${CSS.escape(focused)}"]`)?.focus({ preventScroll: true });
  }

  return {
    async open(selected) {
      range = selected;
      limit = PAGE;
      loading = true;
      draw();
      const mine = ++request;
      const result = await api.events({ ...bounds(), limit: 50_000 });
      if (mine !== request) return;
      threads = buildThreads(result.events);
      truncated = result.truncated;
      loading = false;
      draw();
    },
  };
}
