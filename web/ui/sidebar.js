import { t } from '../strings.js';
import { h, face, renderIfChanged } from './dom.js';
import { icon } from './icons.js';
import { callName, officeList, originsOf } from './people.js';
import { asEvent, canListen } from './threads.js';

export function createSidebar(root, { agents, onSelect, onToggle, onListen }) {
  const search = h('input', {
    type: 'search', class: 'search', placeholder: t('sidebar.search'), 'aria-label': t('sidebar.search'),
    autocomplete: 'off', oninput: () => draw(),
  });
  const talking = h('div', { class: 'talking' });
  const officeTitle = h('h2', { class: 'section-title' });
  const origins = h('div', { class: 'chips origins', role: 'group', 'aria-label': t('sidebar.origins') });
  const office = h('ul', { class: 'people' });
  let via = null;
  const collapse = h('button', { class: 'icon-button', 'aria-label': t('sidebar.collapse'), onclick: () => onToggle(false) }, icon('sidebar', 18));
  root.append(
    h('header', { class: 'sidebar-head' }, h('h1', {}, t('app.name')), collapse),
    h('div', { class: 'search-box' }, search, h('kbd', { 'aria-hidden': 'true' }, t('sidebar.shortcut'))),
    h('div', { class: 'sidebar-scroll' }, h('h2', { class: 'section-title' }, t('sidebar.talking')), talking, officeTitle, origins, office),
  );

  let last = { actors: new Map(), talks: [], latest: new Map(), selectedId: null };

  function talkCard(talk) {
    const from = agents.get(talk.from);
    const to = agents.get(talk.to);
    return h('div', { class: 'talk-card' },
      h('button', { class: 'talk-who', 'data-key': `talk-${talk.id}`, onclick: () => onSelect(talk.from) },
        h('strong', {}, to ? t('sidebar.pair', { a: callName(from), b: callName(to) }) : callName(from)),
        h('span', { class: 'muted' }, t(`talk.${talk.kind}`)),
        h('span', { class: 'faces' }, face(from, 24), to && face(to, 24))),
      canListen(asEvent(talk), agents) && h('button', { class: 'button', 'data-key': `listen-${talk.id}`, onclick: () => onListen(talk) }, icon('listen', 15), t('dialogue.listen')));
  }

  function person({ agent, indent }, status, activity) {
    return h('li', {},
      h('button', {
        class: `person${agent.id === last.selectedId ? ' selected' : ''}`, 'data-key': agent.id,
        style: { '--indent': Math.min(indent, 3) }, title: agent.name, onclick: () => onSelect(agent.id),
      },
      face(agent, indent ? 26 : 32, status),
      h('span', { class: 'person-text' },
        h('span', { class: 'person-name' }, agent.name),
        h('span', { class: 'person-activity' }, activity || t(`status.${status}`))),
      h('span', { class: 'sr-only' }, t(`status.${status}`))));
  }

  function draw() {
    const talks = last.talks.filter(talk => agents.has(talk.from)).slice(0, 2);
    renderIfChanged(talking, talks.map(x => x.id).join() || 'none', () => (talks.length
      ? talks.map(talkCard) : h('p', { class: 'muted empty' }, t('sidebar.quiet'))));
    const present = [...last.actors.values()].map(a => agents.get(a.id)).filter(Boolean);
    const from = originsOf(present);
    if (!from.includes(via)) via = null;
    renderIfChanged(origins, JSON.stringify([from, via]), () => from.length && [null, ...from].map(key => h('button', {
      class: 'chip', 'data-key': `origin-${key}`, 'aria-pressed': String(key === via), onclick: () => { via = key; draw(); },
    }, t(`origin.${key ?? 'all'}`))));
    const rows = officeList(present, search.value, via);
    officeTitle.textContent = t('sidebar.office', { n: via ? rows.length : present.length });
    const state = rows.map(r => ({ ...r, status: last.actors.get(r.agent.id).status, activity: last.latest.get(r.agent.id)?.s ?? '' }));
    renderIfChanged(office, JSON.stringify([last.selectedId, search.value, state.map(r => [r.agent.id, r.indent, r.status, r.activity])]), () => (state.length
      ? state.map(r => person(r, r.status, r.activity))
      : h('li', { class: 'muted empty' }, t(present.length ? 'sidebar.noMatch' : 'sidebar.empty'))));
  }

  return {
    update(next) {
      last = next;
      draw();
    },
    focusSearch() {
      search.focus();
      search.select();
    },
  };
}
