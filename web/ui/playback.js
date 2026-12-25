import { t } from '../strings.js';
import { h } from './dom.js';
import { icon } from './icons.js';
import { rangeButtons } from './ranges.js';
import { timeToX, xToTime, bucketCount } from './range.js';
import { stamp } from './format.js';

const SPEEDS = [1, 10, 60, 300];

export function createPlayback(root, { onSeek, onRange, onPlayPause, onLive, onSpeed, onJump, onDirector }) {
  const canvas = h('canvas', { class: 'timeline-canvas', tabindex: 0, role: 'slider', 'aria-label': t('timeline.label') });
  const readout = h('output', { class: 'readout' });
  const ranges = h('div', {});
  const live = h('button', { class: 'pill-button live', onclick: onLive }, h('span', { class: 'live-dot' }), t('toolbar.live'));
  const play = h('button', { class: 'pill-button', onclick: onPlayPause });
  const speeds = SPEEDS.map(n => h('button', {
    class: 'pill-button speed', 'aria-label': t('toolbar.speed', { n }), onclick: () => onSpeed(n),
  }, t('toolbar.speedShort', { n })));
  const director = h('button', { class: 'pill-button', 'aria-label': t('toolbar.director'), title: t('toolbar.director'), onclick: onDirector }, icon('director', 18));
  root.append(
    h('div', { class: 'timeline' }, h('div', { class: 'timeline-head' }, readout, ranges), canvas),
    h('div', { class: 'pill', role: 'toolbar', 'aria-label': t('toolbar.label') },
      live,
      h('button', { class: 'pill-button', 'aria-label': t('toolbar.prev'), title: t('toolbar.prev'), onclick: () => onJump(-1) }, icon('prev', 18)),
      play,
      h('button', { class: 'pill-button', 'aria-label': t('toolbar.next'), title: t('toolbar.next'), onclick: () => onJump(1) }, icon('next', 18)),
      h('span', { class: 'pill-divider' }),
      speeds,
      h('span', { class: 'pill-divider' }),
      director),
  );

  let view = { bounds: { from: 0, to: 1 }, density: null, time: 0, playing: false };
  let dragging = false;
  let playIcon = null;

  const pointerTime = e => xToTime(e.offsetX, view.bounds, canvas.clientWidth);
  canvas.addEventListener('pointerdown', e => {
    dragging = true;
    canvas.setPointerCapture(e.pointerId);
    onSeek(pointerTime(e));
  });
  canvas.addEventListener('pointermove', e => dragging && onSeek(pointerTime(e)));
  canvas.addEventListener('pointerup', () => { dragging = false; });
  canvas.addEventListener('pointercancel', () => { dragging = false; });
  canvas.addEventListener('keydown', e => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!step) return;
    e.preventDefault();
    e.stopPropagation();
    onSeek(Math.min(view.bounds.to, Math.max(view.bounds.from, view.time + step * (view.bounds.to - view.bounds.from) / 100)));
  });

  function paint() {
    const ratio = window.devicePixelRatio || 1;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width) return;
    if (canvas.width !== Math.round(width * ratio)) {
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
    }
    const c = canvas.getContext('2d');
    c.setTransform(ratio, 0, 0, ratio, 0, 0);
    c.clearRect(0, 0, width, height);
    c.fillStyle = '#e6e6ec';
    c.fillRect(0, height - 1, width, 1);
    const { density, bounds } = view;
    if (density) {
      const max = Math.max(1, ...density.buckets.map(b => b.n));
      const span = (density.to - density.from) / density.buckets.length;
      density.buckets.forEach((bucket, i) => {
        if (!bucket.n) return;
        const x = timeToX(density.from + i * span, bounds, width);
        const w = Math.max(1, timeToX(density.from + (i + 1) * span, bounds, width) - x - 1);
        const bar = Math.max(2, Math.sqrt(bucket.n / max) * (height - 4));
        c.fillStyle = '#c9cad6';
        c.fillRect(x, height - bar, w, bar);
        if (bucket.talk) {
          c.fillStyle = '#4b4acf';
          const talk = Math.max(2, bar * bucket.talk / bucket.n);
          c.fillRect(x, height - talk, w, talk);
        }
      });
    }
    const x = Math.min(width - 2, Math.max(2, timeToX(view.time, bounds, width)));
    c.fillStyle = '#1f2233';
    c.fillRect(x - 1, 0, 2, height);
    c.beginPath();
    c.arc(x, 5, 5, 0, Math.PI * 2);
    c.fill();
  }

  return {
    buckets: () => bucketCount(canvas.clientWidth || 600),
    setRange(selected) {
      ranges.replaceChildren(rangeButtons(selected, onRange));
    },
    update({ bounds, density, time, mode, playing, speed, directing }) {
      view = { bounds, density, time, playing };
      paint();
      readout.textContent = time ? stamp(time) : '';
      canvas.setAttribute('aria-valuemin', bounds.from);
      canvas.setAttribute('aria-valuemax', bounds.to);
      canvas.setAttribute('aria-valuenow', Math.round(time));
      canvas.setAttribute('aria-valuetext', readout.textContent);
      live.setAttribute('aria-pressed', String(mode === 'live'));
      director.setAttribute('aria-pressed', String(directing));
      const name = playing ? 'pause' : 'play';
      if (name !== playIcon) {
        playIcon = name;
        play.replaceChildren(icon(name, 18));
        play.setAttribute('aria-label', t(`toolbar.${name}`));
      }
      speeds.forEach((button, i) => button.setAttribute('aria-pressed', String(mode === 'replay' && speed === SPEEDS[i])));
    },
  };
}
