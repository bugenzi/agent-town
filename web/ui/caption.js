import { t } from '../strings.js';
import { h, renderIfChanged } from './dom.js';
import { icon } from './icons.js';
import { callName } from './people.js';
import { asEvent, canListen } from './threads.js';

// The line under a director shot: who is talking to whom, and what is being said.
export function createCaption(root, { agents, onListen }) {
  return {
    update(shot) {
      const caption = shot?.caption;
      root.hidden = !caption;
      if (!caption) return;
      const names = { a: callName(agents.get(caption.from)), b: callName(agents.get(caption.to)) };
      renderIfChanged(root, shot.talkId, () => [
        h('div', { class: 'caption-text' },
          h('span', { class: 'meta' }, h('strong', {}, t('sidebar.pair', names)), h('span', {}, t(`talk.${caption.kind}`))),
          h('p', {}, caption.text)),
        canListen(asEvent(caption), agents) && h('button', { class: 'button', 'data-key': 'listen', onclick: () => onListen({ id: shot.talkId, ...caption }) }, icon('listen', 15), t('dialogue.listen')),
      ]);
    },
  };
}
