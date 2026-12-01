// Safe Markdown to DOM nodes: paragraphs, lists, tables, fenced code, bold, italic, code spans and links.
// Text only ever lands in text nodes; there is no HTML sink. Never throws on any string.

const h = (tag, cls, ...kids) => {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  for (const k of kids) if (k != null) el.append(k);
  return el;
};
export function safeHref(raw) {
  try {
    const u = new URL(String(raw).trim(), 'https://invalid.example/');
    if (u.origin === 'https://invalid.example') return null;
    return ['http:', 'https:', 'mailto:'].includes(u.protocol) ? u.href : null;
  } catch { return null; }
}

const INLINE = /(\*\*([^*]+)\*\*)|(`([^`]+)`)|(\[([^\]]+)\]\(([^)\s]+)\))|(\*([^*\s][^*]*)\*)|(\b_([^_]+)_\b)/g;
export function inline(text) {
  const frag = document.createDocumentFragment();
  let last = 0;
  for (const m of String(text).matchAll(INLINE)) {
    if (m.index > last) frag.append(text.slice(last, m.index));
    if (m[1]) frag.append(h('strong', null, ...inline(m[2]).childNodes));
    else if (m[3]) frag.append(h('code', null, m[4]));
    else if (m[5]) {
      const href = safeHref(m[7]);
      if (href) {
        const a = h('a', null, ...inline(m[6]).childNodes);
        a.href = href; a.target = '_blank'; a.rel = 'noopener noreferrer';
        frag.append(a);
      } else frag.append(m[6]);
    } else if (m[8]) frag.append(h('em', null, ...inline(m[9]).childNodes));
    else if (m[10]) frag.append(h('em', null, ...inline(m[11]).childNodes));
    last = m.index + m[0].length;
  }
  if (last < text.length) frag.append(text.slice(last));
  return frag;
}

const isTableSep = (l) => /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/.test(l) && l.includes("-"); // GFM: one hyphen is enough (":-:")
const cells = (l) => l.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());

export function renderMarkdown(src) {
  const root = document.createDocumentFragment();
  const lines = String(src ?? '').replace(/\r\n?/g, '\n').split('\n');
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i++; continue; }
    const fence = line.match(/^\s*```(\w*)\s*$/);
    if (fence) {
      const body = [];
      for (i++; i < lines.length && !/^\s*```\s*$/.test(lines[i]); i++) body.push(lines[i]);
      i++;
      const pre = h('pre', 'md-pre', h('code', null, body.join('\n')));
      pre.tabIndex = 0;
      pre.setAttribute('aria-label', `${fence[1] || 'Code'} block`);
      root.append(pre);
      continue;
    }
    if (line.includes('|') && isTableSep(lines[i + 1] ?? '')) {
      const head = cells(line), align = cells(lines[i + 1]).map((c) => (c.startsWith(':') && c.endsWith(':') ? 'center' : c.endsWith(':') ? 'right' : null));
      const table = h('table');
      const tr = h('tr');
      head.forEach((c, k) => { const th = h('th', null, inline(c)); if (align[k]) th.style.textAlign = align[k]; th.scope = 'col'; tr.append(th); });
      table.append(h('thead', null, tr));
      const tbody = h('tbody');
      for (i += 2; i < lines.length && lines[i].includes('|') && lines[i].trim(); i++) {
        const row = h('tr');
        cells(lines[i]).forEach((c, k) => { const td = h(k === 0 ? 'th' : 'td', null, inline(c)); if (k === 0) td.scope = 'row'; if (align[k]) td.style.textAlign = align[k]; row.append(td); });
        tbody.append(row);
      }
      table.append(tbody);
      const wrap = h('div', 'md-table', table);
      wrap.tabIndex = 0;
      wrap.setAttribute('role', 'region');
      wrap.setAttribute('aria-label', 'Table');
      root.append(wrap);
      continue;
    }
    const li = line.match(/^\s*([-*]|\d+\.)\s+(.*)$/);
    if (li) {
      const ordered = /\d/.test(li[1]);
      const list = h(ordered ? 'ol' : 'ul');
      for (; i < lines.length; i++) {
        const m = lines[i].match(/^\s*([-*]|\d+\.)\s+(.*)$/);
        if (!m) break;
        list.append(h('li', null, inline(m[2])));
      }
      root.append(list);
      continue;
    }
    const para = [];
    for (; i < lines.length && lines[i].trim() && !/^\s*```/.test(lines[i]) && !/^\s*([-*]|\d+\.)\s+/.test(lines[i]) && !(lines[i].includes('|') && isTableSep(lines[i + 1] ?? '')); i++) para.push(lines[i].trim());
    root.append(h('p', null, inline(para.join(' '))));
  }
  return root;
}
