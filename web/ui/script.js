// Turns agent messages into lines for a dialogue scene. Pure text work, no DOM.

const TALK = new Set(['spawn', 'msg', 'report']);

export function plain(markdown, { code = '…' } = {}) {
  return markdown
    .replace(/```[^\n]*\n[\s\S]*?(```|$)/g, code)
    .replace(/^\|.*\|\s*$(\n\|.*\|\s*$)*/gm, code)
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^(\s*)[-*]\s+/gm, '$1• ')
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/(\*\*|__)(.*?)\1/g, '$2')
    .replace(/`([^`\n]*)`/g, '$1')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

// Splits text into pages of at most `max` characters, at sentence ends where it can.
export function paginate(text, max) {
  const pages = [];
  let page = '';
  const push = () => { if (page) pages.push(page); page = ''; };
  const add = (piece, sep) => {
    if (page && page.length + sep.length + piece.length > max) push();
    if (piece.length <= max) { page = page ? page + sep + piece : piece; return; }
    for (let i = 0; i < piece.length; i += max) { push(); page = piece.slice(i, i + max); }
  };
  // Every second part is the gap before the next sentence. A gap with a line break keeps it, so lists stay lists.
  const parts = text.trim().split(/(\s*\n\s*|(?<=[.!?:])[^\S\n]+)/);
  for (let i = 0; i < parts.length; i += 2) {
    const breaks = i ? parts[i - 1].split('\n').length - 1 : 0;
    const gap = breaks ? '\n'.repeat(Math.min(breaks, 2)) : ' ';
    const sentence = parts[i];
    if (!sentence) continue;
    if (sentence.length <= max) add(sentence, gap);
    else sentence.split(/\s+/).forEach((word, n) => add(word, n ? ' ' : gap));
  }
  push();
  return pages;
}

export function sceneFor(events, chosen) {
  const pair = new Set([chosen.a, chosen.o]);
  const lines = events
    .filter(e => TALK.has(e.k) && e.o && pair.has(e.a) && pair.has(e.o))
    .sort((a, b) => a.t - b.t);
  const opener = lines[0] || chosen;
  return {
    left: opener.a, right: opener.o, lines,
    start: Math.max(0, lines.findIndex(e => e.id === chosen.id)),
  };
}
