import { t } from '../strings.js';
import { h } from './dom.js';
import { icon } from './icons.js';
import { parseNote, searchNotes } from './notes.js';
import { shortDate } from './format.js';

const TYPES = ['user', 'feedback', 'project', 'reference'];
const typeOf = item => (TYPES.includes(item.type) ? item.type : 'other');

export function createLibrary(root, { api }) {
  let projects = [];
  let query = '';
  let request = 0;
  let current = null;
  const shelves = h('div', { class: 'shelves' });
  const page = h('article', { class: 'note' });
  const search = h('input', {
    type: 'search', class: 'search', placeholder: t('library.search'), 'aria-label': t('library.search'),
    oninput: e => { query = e.target.value; drawShelves(); },
  });

  function book(project, item) {
    return h('button', {
      class: `book type-${typeOf(item)}`, title: item.description || item.name, 'aria-pressed': String(current === item.id),
      style: { '--height': `${128 + Math.min(36, Math.round(item.words / 8)) + item.name.length % 3 * 6}px` },
      onclick: e => openNote(project, item, e.currentTarget),
    }, h('span', {}, item.name));
  }

  function drawShelves() {
    const found = searchNotes(projects, query);
    shelves.replaceChildren(...(found.length ? found.map(p => h('section', { class: 'shelf' },
      h('h2', {}, t('library.shelf', { name: p.name, n: p.items.length })),
      h('div', { class: 'books' }, p.items.map(i => book(p, i)))))
      : [h('p', { class: 'muted empty' }, t(projects.length ? 'library.noMatch' : 'library.empty'))]));
  }

  function inline(project, parts) {
    return parts.map(part => {
      if (!part.link) return part.style ? h(part.style, {}, part.text) : part.text;
      const target = project.items.find(i => i.name === part.link);
      return h('button', {
        class: 'link', disabled: !target, title: target ? target.description : t('library.missing'),
        onclick: () => openNote(project, target),
      }, part.text);
    });
  }

  function block(project, b) {
    if (b.type === 'heading') return h('h3', {}, inline(project, b.parts));
    if (b.type === 'list') return h('ul', {}, b.items.map(parts => h('li', {}, inline(project, parts))));
    if (b.type === 'code') return h('pre', {}, b.text);
    return h('p', {}, inline(project, b.parts));
  }

  async function openNote(project, item, button) {
    current = item.id;
    for (const b of shelves.querySelectorAll('.book')) b.setAttribute('aria-pressed', String(b === button));
    if (!button) drawShelves();
    const mine = ++request;
    page.classList.add('open');
    const head = [
      h('button', { class: 'icon-button note-close', 'aria-label': t('library.close'), onclick: closeNote }, icon('close', 16)),
      h('span', { class: `tag type-${typeOf(item)}` }, t(`library.type.${typeOf(item)}`)),
      h('h2', {}, item.name),
      h('p', { class: 'muted' }, t('library.meta', { type: t(`library.type.${typeOf(item)}`), words: item.words, date: shortDate(item.modified) })),
      h('p', { class: 'lede' }, item.description),
    ];
    page.replaceChildren(...head);
    try {
      const { text } = await api.memoryItem(item.id);
      if (mine === request) page.append(...parseNote(text).map(b => block(project, b)));
    } catch {
      if (mine === request) page.append(h('p', { class: 'muted' }, t('library.failed')));
    }
  }

  function closeNote() {
    const open = page.classList.contains('open');
    current = null;
    request++;
    page.classList.remove('open');
    page.replaceChildren(h('p', { class: 'muted empty' }, t('library.pick')));
    for (const b of shelves.querySelectorAll('.book')) b.setAttribute('aria-pressed', 'false');
    return open;
  }

  root.append(h('div', { class: 'library' },
    h('div', { class: 'library-main' },
      h('header', { class: 'page-head' }, h('div', {}, h('h1', {}, t('library.title')), h('p', { class: 'muted' }, t('library.lead'))), search),
      shelves),
    page));
  closeNote();

  return {
    close: closeNote,
    async open() {
      projects = (await api.memory()).projects;
      drawShelves();
    },
  };
}
