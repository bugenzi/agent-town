import { t } from '../strings.js';
import { h } from './dom.js';
import { RANGES } from './range.js';

export function rangeButtons(selected, onPick) {
  return h('div', { class: 'ranges', role: 'group', 'aria-label': t('timeline.ranges') },
    Object.keys(RANGES).map(key => h('button', {
      class: 'range', 'data-key': `range-${key}`, 'data-range': key, 'aria-pressed': String(key === selected), onclick: () => onPick(key),
    }, t(`timeline.${key}`))));
}
