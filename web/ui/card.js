import { t } from '../strings.js';
import { h, face, renderIfChanged } from './dom.js';
import { icon } from './icons.js';
import { buildFeed } from './feed.js';
import { clockTime, stamp, count } from './format.js';
import { callName, livingIn } from './people.js';

export function createBodies(api) {
  const texts = new Map();
  const open = new Set();
  return {
    open,
    texts,
    toggle(id, redraw) {
      if (!open.delete(id)) {
        open.add(id);
        if (!texts.has(id)) {
          api.body(id).then(r => texts.set(id, r.text), () => texts.set(id, t('card.bodyFailed'))).then(redraw);
        }
      }
      redraw();
    },
  };
}

export function createCard(root, { api, agents, placeName, onClose, onFollow, onReplay, onSelect }) {
  const bodies = createBodies(api);
  let agentId = null;
  let events = [];
  let known = new Set();
  let now = Infinity;
  let following = false;
  const head = h('div', { class: 'card-head' });
  const feed = h('ol', { class: 'feed' });
  root.append(head, h('h3', { class: 'section-title' }, t('card.feed')), feed);

  function add(list) {
    for (const event of list) {
      if (known.has(event.id) || (event.a !== agentId && event.o !== agentId)) continue;
      known.add(event.id);
      events.push(event);
    }
    events.sort((a, b) => a.t - b.t);
  }

  function talkItem({ event, incoming, otherId }) {
    const other = agents.get(otherId);
    const name = other ? callName(other) : t('card.someone');
    const [received, sent] = { spawn: ['card.briefedBy', 'card.spawned'], file: ['card.fileFrom', 'card.fileTo'] }[event.k] ?? ['card.from', 'card.sentTo'];
    const key = incoming ? received : sent;
    const expanded = bodies.open.has(event.id);
    return h('li', { class: `feed-talk kind-${event.k}` },
      h('button', { class: 'other', 'aria-label': other?.name ?? name, disabled: !other, onclick: () => onSelect(otherId) }, face(other, 28)),
      h('button', { class: 'bubble', 'data-key': event.id, 'aria-expanded': String(expanded), title: t('card.readAll'), onclick: () => bodies.toggle(event.id, draw) },
        h('span', { class: 'meta' }, h('strong', {}, t(key, { name })), h('time', {}, clockTime(event.t))),
        h('span', { class: expanded ? 'full' : 'short' }, expanded ? bodies.texts.get(event.id) ?? t('card.loading') : event.s)));
  }

  function item(entry) {
    if (entry.type === 'talk') return talkItem(entry);
    if (entry.type === 'activity') {
      const place = entry.place ? placeName(entry.place) : null;
      const n = entry.events.length;
      const title = place ? t(n > 1 ? 'card.toolSteps' : 'card.toolStep', { n, place }) : t(n > 1 ? 'card.deskSteps' : 'card.deskStep', { n });
      return h('li', { class: 'feed-activity' },
        h('span', { class: 'meta' },
          h('strong', {}, title),
          h('time', {}, clockTime(entry.events[0].t))),
        h('ul', {}, entry.events.slice(0, 3).map(e => h('li', {}, e.s))));
    }
    const { event } = entry;
    const expanded = bodies.open.has(event.id);
    return h('li', { class: `feed-${entry.type}` },
      h('button', { class: 'bubble', 'data-key': event.id, 'aria-expanded': String(expanded), title: t('card.readAll'), onclick: () => bodies.toggle(event.id, draw) },
        h('span', { class: 'meta' }, h('strong', {}, t(entry.type === 'prompt' ? 'card.you' : 'card.said')), h('time', {}, clockTime(event.t))),
        h('span', { class: expanded ? 'full' : 'short' }, expanded ? bodies.texts.get(event.id) ?? t('card.loading') : event.s)));
  }

  function fact(label, value) {
    return [h('dt', {}, label), h('dd', {}, value)];
  }

  function draw() {
    const agent = agents.get(agentId);
    if (!agent) return;
    const past = events.filter(e => e.t <= now);
    const tools = past.filter(e => e.k === 'tool' && e.a === agentId).length;
    const area = livingIn(agent, past);
    renderIfChanged(head, JSON.stringify([agentId, following, area, agent.sent, agent.received, agent.tools, tools]), () => [
      h('div', { class: 'card-title' },
        face(agent, 56),
        h('h2', {}, agent.name),
        h('button', { class: 'icon-button', 'data-key': 'close', 'aria-label': t('card.close'), onclick: onClose }, icon('close', 16))),
      h('dl', { class: 'facts' },
        fact(t('card.type'), agent.kind === 'session' ? t('card.session') : agent.type ?? t('card.unknown')),
        fact(t('card.model'), agent.model ?? t('card.unknown')),
        fact(t('card.area'), placeName(area)),
        fact(t('card.started'), stamp(agent.start)),
        fact(t('card.tools'), count(agent.tools)),
        fact(t('card.messages'), t('card.sentReceived', { sent: agent.sent, received: agent.received }))),
      h('div', { class: 'card-actions' },
        h('button', { class: `button primary${following ? ' on' : ''}`, 'data-key': 'follow', 'aria-pressed': String(following), onclick: onFollow },
          icon('follow', 15), t(following ? 'card.following' : 'card.follow')),
        h('button', { class: 'button', 'data-key': 'replay', onclick: () => onReplay(agents.get(agent.rootId) ?? agent) },
          icon('play', 15), t('card.replay'))),
    ]);
    const entries = buildFeed(past, agentId).slice(0, 80);
    const signature = JSON.stringify([agentId, past.length, past.at(-1)?.id, [...bodies.open].map(id => [id, bodies.texts.has(id)])]);
    renderIfChanged(feed, signature, () => (entries.length ? entries.map(item) : h('li', { class: 'muted empty' }, t('card.feedEmpty'))));
  }

  return {
    async show(id) {
      agentId = id;
      events = [];
      known = new Set();
      root.hidden = false;
      feed.dataset.signature = '';
      feed.replaceChildren();
      root.scrollTop = 0;
      draw();
      const result = await api.events({ agent: id, limit: 2000 });
      if (agentId === id) {
        add(result.events);
        draw();
      }
    },
    hide() {
      agentId = null;
      root.hidden = true;
    },
    add,
    update(time, isFollowing) {
      now = time;
      following = isFollowing;
      if (agentId) draw();
    },
  };
}
