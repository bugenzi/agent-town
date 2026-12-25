import { t } from '../strings.js';
import { h, face } from './dom.js';
import { icon } from './icons.js';
import { insightCards, typeName } from './insight-text.js';
import { rangeButtons } from './ranges.js';
import { count } from './format.js';

function bars(rows) {
  const max = Math.max(1, ...rows.map(r => r.value));
  return h('ul', { class: 'bars' }, rows.map(r => h('li', {},
    h('span', { class: 'bar-label' }, r.label),
    h('span', { class: 'bar-track' }, h('span', { class: 'bar', style: { width: `${r.value / max * 100}%` } })),
    h('span', { class: 'bar-value' }, r.text ?? count(r.value)))));
}

export function createInsights(root, { api, agents, bounds, onRange, onWatch, onSelect }) {
  let request = 0;

  const person = id => h('button', { class: 'chip-person', onclick: () => onSelect(id) }, face(agents.get(id), 28), h('span', {}, agents.get(id)?.name ?? t('conversations.unknown')));

  const BODY = {
    siblings: s => [
      h('dl', { class: 'big-pair' },
        h('div', {}, h('dt', {}, t('insights.siblings.direct')), h('dd', {}, count(s.direct))),
        h('div', {}, h('dt', {}, t('insights.siblings.shared')), h('dd', {}, count(s.handoffs.siblings)))),
      h('p', { class: 'muted' }, t('insights.siblings.body', { fanouts: count(s.viaParent), down: count(s.handoffs.down), up: count(s.handoffs.up) })),
    ],
    matrix: m => [
      h('div', { class: 'matrix-wrap' }, h('table', { class: 'matrix' },
        h('thead', {}, h('tr', {}, h('td', {}), m.types.map(type => h('th', { scope: 'col' }, h('span', {}, typeName(type)))))),
        h('tbody', {}, m.types.map((from, i) => h('tr', {}, h('th', { scope: 'row' }, typeName(from)),
          m.cells[i].map((n, j) => h('td', {
            class: n / m.max > 0.55 ? 'strong' : '',
            style: { '--heat': n ? 0.12 + 0.88 * n / m.max : 0 },
            title: t('insights.matrix.cell', { from: typeName(from), to: typeName(m.types[j]), n }),
          }, n ? count(n) : ''))))))),
      h('p', { class: 'muted' }, t('insights.matrix.caption')),
    ],
    size: s => bars([
      { label: t('insights.size.prompt', { n: count(s.promptMedian) }), value: s.promptMedian },
      { label: t('insights.size.report', { n: count(s.reportMedian) }), value: s.reportMedian },
    ]),
    parallel: p => [
      bars(Object.entries(p.depth).map(([depth, n]) => ({ label: t('insights.parallel.depth', { depth, n }), value: n }))),
      p.max > 0 && h('button', { class: 'button', onclick: () => onWatch({ t: p.at, a: p.rootId }) }, icon('watch', 15), t('conversations.watch')),
    ],
    hours: hours => h('div', { class: 'hours' }, hours.map((n, hour) => h('span', {
      class: 'hour', title: t('insights.hours.cell', { hour, n }), style: { '--level': n / Math.max(1, ...hours) },
    }, h('i', {}), hour % 6 === 0 ? h('small', {}, hour) : null))),
    longest: chat => chat && [h('div', { class: 'duo' }, person(chat.a), person(chat.b))],
    wanderer: list => bars(list.slice(0, 5).map(w => ({ label: w.name, value: w.places, text: t('insights.wanderer.row', { n: w.places }) }))),
    silent: s => h('p', { class: 'muted' }, t('insights.silent.body', { messages: s.peers.messages, pairs: s.peers.pairs })),
  };

  return {
    async open(range) {
      const mine = ++request;
      const head = h('header', { class: 'page-head' },
        h('div', {}, h('h1', {}, t('insights.title')), h('p', { class: 'muted' }, t('insights.lead'))),
        rangeButtons(range, onRange));
      root.replaceChildren(h('div', { class: 'page' }, head, h('p', { class: 'muted empty' }, t('insights.loading'))));
      const data = await api.insights(bounds());
      if (mine !== request) return;
      const { totals } = data;
      root.replaceChildren(h('div', { class: 'page' }, head,
        h('p', { class: 'totals' }, t('insights.totals', {
          sessions: count(totals.sessions), subagents: count(totals.subagents), events: count(totals.events),
          messages: count(totals.messages), tokens: count(totals.tokensOut),
        })),
        h('div', { class: 'insight-grid' }, insightCards(data).map(card => h('article', { class: `insight insight-${card.id}` },
          h('h2', {}, card.title), BODY[card.id](card.data))))));
    },
  };
}
