import { t } from '../strings.js';
import { h, face } from './dom.js';
import { icon } from './icons.js';
import { sessionsByDay } from './people.js';
import { dayLabel, clockTime, duration } from './format.js';

export function createSessions(root, { agents, placeName, onReplay, onSelect }) {
  function row({ agent, subagents, duration: length }) {
    return h('li', {},
      face(agent, 36),
      h('button', { class: 'session-title', onclick: () => onSelect(agent.id) },
        h('strong', {}, agent.name),
        h('span', { class: 'muted' }, t('sessions.meta', { time: clockTime(agent.start), place: placeName(agent.place), duration: duration(length) }))),
      h('span', { class: 'muted count' }, subagents === 1 ? t('sessions.subagent') : t('sessions.subagents', { n: subagents })),
      h('button', { class: 'button', onclick: () => onReplay(agent) }, icon('play', 14), t('sessions.replay')));
  }
  return {
    open() {
      const groups = sessionsByDay([...agents.values()]);
      root.replaceChildren(h('div', { class: 'page narrow' },
        h('header', { class: 'page-head' }, h('div', {}, h('h1', {}, t('sessions.title')), h('p', { class: 'muted' }, t('sessions.lead')))),
        groups.length ? groups.map(g => h('section', { class: 'day' },
          h('h2', {}, dayLabel(g.day)), h('ul', {}, g.rows.map(row))))
          : h('p', { class: 'muted empty' }, t('sessions.empty'))));
    },
  };
}
