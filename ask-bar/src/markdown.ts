const INLINE = /\*\*([^*]+)\*\*|\[([^\]]+)\]\(((?:https?:\/\/|mailto:)[^\s)]+)\)|`([^`]+)`/g;

function inline(line: string): Node[] {
  const nodes: Node[] = [];
  let last = 0;
  for (const match of line.matchAll(INLINE)) {
    const at = match.index ?? 0;
    if (at > last) nodes.push(document.createTextNode(line.slice(last, at)));
    if (match[1] !== undefined) {
      nodes.push(Object.assign(document.createElement('strong'), { textContent: match[1] }));
    } else if (match[4] !== undefined) {
      nodes.push(Object.assign(document.createElement('code'), { textContent: match[4] }));
    } else {
      const link = Object.assign(document.createElement('a'), { textContent: match[2] ?? '', href: match[3] ?? '' });
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      nodes.push(link);
    }
    last = at + match[0].length;
  }
  if (last < line.length) nodes.push(document.createTextNode(line.slice(last)));
  return nodes;
}

/**
 * A small part of Markdown, enough for a chat reply: paragraphs, bullets, bold, links and inline code.
 * It builds DOM nodes and never inserts the text as HTML. Plain text (the visitor's) keeps its line breaks.
 */
export function renderText(text: string, markdown: boolean): DocumentFragment {
  const out = document.createDocumentFragment();
  if (!markdown) {
    const p = Object.assign(document.createElement('p'), { textContent: text });
    p.style.whiteSpace = 'pre-wrap';
    out.append(p);
    return out;
  }
  let list: HTMLUListElement | null = null;
  for (const line of text.split('\n')) {
    const item = /^\s*[-*]\s+(.*)$/.exec(line);
    if (item) {
      list ??= out.appendChild(document.createElement('ul'));
      const li = document.createElement('li');
      li.append(...inline(item[1] ?? ''));
      list.append(li);
      continue;
    }
    list = null;
    if (!line.trim()) continue;
    const p = document.createElement('p');
    p.append(...inline(line.replace(/^#{1,6}\s+/, '')));
    out.append(p);
  }
  return out;
}
