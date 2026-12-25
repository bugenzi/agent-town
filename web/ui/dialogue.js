import { plain, paginate, sceneFor } from './script.js';

const PAGE_CHARS = 230;
const CHARS_PER_SECOND = 55;
const PORTRAIT = 168;

const el = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

// A visual-novel scene: two agents say their real messages to each other.
// deps: { t, portrait(agent, px), getAgent(id), loadEvents(agentId, around), loadBody(eventId), onClose }
export function createDialogue(root, { t, portrait, getAgent, loadEvents, loadBody, onClose = () => {} }) {
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  let scene = null;
  let line = 0;
  let page = 0;
  let pages = [];
  let typed = 0;
  let frame = 0;
  let last = 0;
  let ticket = 0;

  const stage = el('div', 'dlg');
  stage.hidden = true;
  stage.setAttribute('role', 'dialog');
  stage.setAttribute('aria-label', t('dialogue.title'));
  const close = el('button', 'dlg-close', '×');
  close.setAttribute('aria-label', t('dialogue.close'));
  const left = el('div', 'dlg-actor dlg-left');
  const right = el('div', 'dlg-actor dlg-right');
  const box = el('div', 'dlg-box');
  const head = el('div', 'dlg-head');
  const speaker = el('strong', 'dlg-speaker');
  const kind = el('span', 'dlg-kind');
  const count = el('span', 'dlg-count');
  head.append(speaker, kind, count);
  const text = el('p', 'dlg-text');
  const nav = el('div', 'dlg-nav');
  const back = el('button', 'dlg-btn', t('dialogue.back'));
  const skip = el('button', 'dlg-btn', t('dialogue.nextMessage'));
  const next = el('button', 'dlg-btn dlg-next', t('dialogue.next'));
  nav.append(back, skip, next);
  box.append(head, text, nav);
  stage.append(close, left, right, box);
  root.append(stage);

  const cast = (slot, agent) => {
    slot.replaceChildren(portrait(agent, PORTRAIT), el('span', 'dlg-name', agent.name));
  };
  const draw = () => { text.textContent = pages[page]?.slice(0, Math.floor(typed)) ?? ''; };
  const step = now => {
    typed += ((now - last) / 1000) * CHARS_PER_SECOND;
    last = now;
    draw();
    if (typed < (pages[page]?.length ?? 0)) frame = requestAnimationFrame(step);
  };
  const type = () => {
    cancelAnimationFrame(frame);
    typed = still.matches ? Infinity : 0;
    last = performance.now();
    draw();
    if (!still.matches) frame = requestAnimationFrame(step);
    back.disabled = line === 0 && page === 0;
    skip.disabled = line >= scene.lines.length - 1;
    next.textContent = line >= scene.lines.length - 1 && page >= pages.length - 1 ? t('dialogue.end') : t('dialogue.next');
  };

  async function show(index, atEnd = false) {
    const mine = ++ticket;
    line = index;
    const event = scene.lines[line];
    const isLeft = event.a === scene.left;
    left.classList.toggle('is-speaking', isLeft);
    right.classList.toggle('is-speaking', !isLeft);
    speaker.textContent = getAgent(event.a)?.name ?? t('dialogue.unknown');
    kind.textContent = t(`dialogue.kind.${event.k}`);
    kind.dataset.kind = event.k;
    count.textContent = t('dialogue.count', { n: line + 1, of: scene.lines.length });
    pages = [event.s];
    page = 0;
    type();
    const full = await loadBody(event.id).catch(() => null);
    if (mine !== ticket || !scene) return;
    pages = paginate(plain(full || event.s, { code: t('dialogue.code') }), PAGE_CHARS);
    if (!pages.length) pages = [event.s];
    page = atEnd ? pages.length - 1 : 0;
    type();
  }

  const forward = () => {
    if (typed < (pages[page]?.length ?? 0)) { typed = Infinity; draw(); return; }
    if (page < pages.length - 1) { page++; type(); return; }
    if (line < scene.lines.length - 1) { show(line + 1); return; }
    hide();
  };
  const backward = () => {
    if (page > 0) { page--; type(); } else if (line > 0) show(line - 1, true);
  };
  function hide() {
    // Also calls off a scene that is still loading.
    ticket++;
    if (!scene) return;
    scene = null;
    cancelAnimationFrame(frame);
    stage.hidden = true;
    onClose();
  }

  next.addEventListener('click', forward);
  back.addEventListener('click', backward);
  skip.addEventListener('click', () => show(line + 1));
  close.addEventListener('click', hide);
  text.addEventListener('click', forward);

  return {
    get isOpen() { return scene !== null; },
    async open(event) {
      const mine = ++ticket;
      const child = getAgent(event.a)?.kind === 'subagent' ? event.a : event.o;
      const events = await loadEvents(child, event.t).catch(() => []);
      if (mine !== ticket) return;
      const found = sceneFor(events, event);
      if (!found.lines.length) found.lines = [event];
      if (!getAgent(found.left) || !getAgent(found.right)) return;
      scene = found;
      cast(left, getAgent(scene.left));
      cast(right, getAgent(scene.right));
      stage.hidden = false;
      next.focus();
      show(scene.start);
    },
    close: hide,
    // Returns true when the key was used, so the page does not also act on it.
    key(name) {
      if (!scene) return false;
      if (name === 'Escape') hide();
      else if (name === ' ' || name === 'Enter' || name === 'ArrowRight') forward();
      else if (name === 'ArrowLeft') backward();
      else return false;
      return true;
    },
  };
}
