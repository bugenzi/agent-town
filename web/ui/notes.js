const MARKS = /\[\[([^\]|]+)(?:\|([^\]]*))?\]\]|`([^`]+)`|\*\*(\S(?:.*?\S)?)\*\*/g;

function inline(text) {
  const parts = [];
  let last = 0;
  for (const m of text.matchAll(MARKS)) {
    if (m.index > last) parts.push({ text: text.slice(last, m.index) });
    const [all, link, words, code, strong] = m;
    parts.push(link ? { link: link.trim(), text: words || link } : code ? { text: code, style: 'code' } : { text: strong, style: 'strong' });
    last = m.index + all.length;
  }
  if (last < text.length) parts.push({ text: text.slice(last) });
  return parts;
}

export function parseNote(source) {
  const lines = source.replace(/^---\n[\s\S]*?\n---\n/, '').split('\n');
  const blocks = [];
  let open = null;
  let code = null;
  for (const line of lines) {
    if (code) {
      if (line.startsWith('```')) code = null;
      else code.text += (code.text ? '\n' : '') + line;
      continue;
    }
    const heading = line.match(/^(#{1,6})\s+(.*)/);
    const item = line.match(/^\s*(?:[-*]|\d+\.)\s+(.*)/);
    if (line.startsWith('```')) {
      blocks.push(code = { type: 'code', text: '' });
      open = null;
    } else if (heading) {
      blocks.push({ type: 'heading', parts: inline(heading[2]) });
      open = null;
    } else if (item) {
      if (open?.type !== 'list') blocks.push(open = { type: 'list', items: [] });
      open.items.push(inline(item[1]));
    } else if (!line.trim()) {
      open = null;
    } else {
      if (open?.type !== 'paragraph') blocks.push(open = { type: 'paragraph', lines: [] });
      open.lines.push(line.trim());
    }
  }
  return blocks.map(b => (b.type === 'paragraph' ? { type: 'paragraph', parts: inline(b.lines.join(' ')) } : b));
}

export function searchNotes(projects, query) {
  const q = query.trim().toLowerCase();
  return projects
    .map(p => ({ ...p, items: p.items.filter(i => !q || `${i.name} ${i.description}`.toLowerCase().includes(q)) }))
    .filter(p => p.items.length);
}
