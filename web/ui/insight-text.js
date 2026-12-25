import { t } from '../strings.js';

export const typeName = type => (type === 'session' ? t('insights.type.session') : type);

export function typeMatrix(pairs) {
  const found = new Set(pairs.flatMap(p => [p.from, p.to]));
  const types = [...found].sort((a, b) => (b === 'session') - (a === 'session'));
  const cells = types.map(() => types.map(() => 0));
  for (const p of pairs) cells[types.indexOf(p.from)][types.indexOf(p.to)] += p.n;
  return { types, cells, max: Math.max(0, ...cells.flat()) };
}

function siblingTitle({ direct, viaParent }, files) {
  const vars = { direct, fanouts: viaParent };
  if (!direct && !viaParent) return t('insights.siblings.none');
  if (!direct) return files ? t('insights.siblings.files', { files }) : t('insights.siblings.never', { fanouts: viaParent });
  return direct < viaParent ? t('insights.siblings.rarely', vars) : t('insights.siblings.often', vars);
}

function sizeTitle({ promptMedian, reportMedian }) {
  if (!promptMedian || !reportMedian) return t('insights.size.none');
  const ratio = Math.max(promptMedian, reportMedian) / Math.min(promptMedian, reportMedian);
  if (ratio < 1.15) return t('insights.size.same');
  const x = ratio.toFixed(1);
  return promptMedian > reportMedian ? t('insights.size.longer', { x }) : t('insights.size.shorter', { x });
}

function matrixTitle(matrix) {
  if (!matrix.max) return t('insights.matrix.none');
  const row = matrix.cells.findIndex(cells => cells.includes(matrix.max));
  const column = matrix.cells[row].indexOf(matrix.max);
  const title = t('insights.matrix.top', { from: typeName(matrix.types[row]), to: typeName(matrix.types[column]), n: matrix.max });
  return title[0].toUpperCase() + title.slice(1);
}

export function insightCards(insights) {
  const { siblings, handoffs, size, typePairs, hours, parallel, longestChat, wanderers, silent } = insights;
  const matrix = typeMatrix(typePairs);
  const busiest = Math.max(0, ...hours);
  const wanderer = wanderers[0];
  return [
    { id: 'siblings', title: siblingTitle(siblings, handoffs.siblings), data: { ...siblings, handoffs } },
    { id: 'matrix', title: matrixTitle(matrix), data: matrix },
    { id: 'size', title: sizeTitle(size), data: size },
    {
      id: 'parallel',
      title: parallel.max > 1 ? t('insights.parallel.many', { n: parallel.max, name: parallel.rootName })
        : parallel.max === 1 ? t('insights.parallel.one') : t('insights.parallel.none'),
      data: { ...parallel, depth: insights.depth },
    },
    {
      id: 'hours',
      title: busiest ? t('insights.hours.top', { hour: hours.indexOf(busiest), n: busiest }) : t('insights.hours.none'),
      data: hours,
    },
    {
      id: 'longest',
      title: longestChat ? t('insights.longest.top', { a: longestChat.aName, b: longestChat.bName, n: longestChat.n }) : t('insights.longest.none'),
      data: longestChat,
    },
    {
      id: 'wanderer',
      title: wanderer ? t('insights.wanderer.top', { name: wanderer.name, n: wanderer.places }) : t('insights.wanderer.none'),
      data: wanderers,
    },
    {
      id: 'silent',
      title: !silent.of ? t('insights.silent.none')
        : silent.n ? t('insights.silent.some', silent) : t('insights.silent.all', { of: silent.of }),
      data: { ...silent, peers: insights.peers },
    },
  ];
}
