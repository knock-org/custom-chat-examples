// The live brain: the same runner interface as brain.js's createRunner, driven by Knock's headless chat client
// (KnockChatClient) instead of a script. It reads each snapshot, works out what the stage has not seen yet, and tells
// the stage through its `io`. It imports no SDK: the page hands it the client.

import { PEOPLE, addPerson, detectIntent } from './brain.js';
import { renderMarkdown, safeHref } from './md.js';

const CONV = 'live';
const h = (tag, cls, ...kids) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  for (const k of kids) if (k != null) n.append(k);
  return n;
};
const httpUrl = (raw) => { const u = safeHref(raw); return u && /^https?:/.test(u) ? u : null; };

/** Two letters from a name, letters and digits only, so they can go into an SVG as they are. */
function initialsOf(name) {
  const words = String(name ?? '').split(/\s+/).map((w) => w.replace(/[^\p{L}\p{N}]/gu, '')).filter(Boolean);
  return ((words[0]?.[0] ?? '') + (words.length > 1 ? words[words.length - 1][0] : '')).toUpperCase() || '?';
}
function initialsPhoto(initials) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><circle cx="32" cy="32" r="32" fill="#2f45c8"/><text x="32" y="41" text-anchor="middle" font-family="Geist,system-ui,sans-serif" font-size="24" font-weight="600" fill="#fff">${initials}</text></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/** A person of the snapshot as a key of PEOPLE. The agent is always `tally`: the director's acting keys on it. */
function learn(person) {
  if (!person || person.kind === 'visitor') return 'visitor';
  if (person.kind === 'agent') {
    if (person.name) PEOPLE.tally.name = person.name;
    return 'tally';
  }
  const name = person.name || 'A teammate';
  const key = `rep:${name}`;
  const photo = httpUrl(person.imageUrl);
  const known = PEOPLE[key];
  if (!known) {
    const initials = initialsOf(name);
    const fallbackPhoto = initialsPhoto(initials);
    addPerson(key, { name, first: name.split(/\s+/)[0], initials, role: null, photo: photo ?? fallbackPhoto, fallbackPhoto });
  } else if (photo && known.photo !== photo && known.brokenPhoto !== photo) known.photo = photo; // a photo that failed to load stays out
  return key;
}

/** The parts of a live message (all but `joined`) as DOM. Text goes through md.js only; no part is ever HTML. */
export function renderParts(parts, { act, hover, loaded }) {
  const frag = document.createDocumentFragment();
  for (const p of parts) {
    switch (p.type) {
      case 'text': frag.append(renderMarkdown(p.text)); break;
      case 'image': {
        const label = p.alt || 'Image';
        const url = httpUrl(p.url);
        const link = h('p', 'ea-imglink');
        if (url) { const a = h('a', null, label); a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer'; link.append(a); } else link.append(label);
        if (!url) { frag.append(link); break; }
        const img = h('img', 'ea-img');
        img.alt = p.alt ?? '';
        img.decoding = 'async';
        img.addEventListener('load', () => loaded?.(), { once: true });
        img.addEventListener('error', () => { img.replaceWith(link); loaded?.(); }, { once: true });
        img.src = url;
        frag.append(img);
        break;
      }
      case 'actions': {
        const wrap = h('div', 'ea-chips ea-actions');
        wrap.setAttribute('role', 'group');
        wrap.setAttribute('aria-label', 'Actions');
        for (const a of p.actions) {
          const b = h('button', 'ea-chip ea-action', a.label);
          b.type = 'button';
          b.dataset.kind = a.kind;
          if (a.primary) b.dataset.primary = '';
          b.addEventListener('click', () => act(a.id)); // in the click: a booking page opens in a new tab
          b.addEventListener('pointerenter', () => hover?.(b.getBoundingClientRect()));
          b.addEventListener('focus', () => hover?.(b.getBoundingClientRect()));
          wrap.append(b);
        }
        frag.append(wrap);
        break;
      }
      default: break; // `joined` is drawn by the stage as a join row; a part type this code does not know is skipped
    }
  }
  return frag;
}

/** A snapshot message as a stage message: `kind: 'text'` with the joined text (the stage's layout reads it) and the parts. */
function toStage(m) {
  const parts = m.parts.filter((p) => p.type !== 'joined');
  const text = parts.filter((p) => p.type === 'text').map((p) => p.text).join('\n\n');
  return { id: m.id, author: learn(m.author), kind: 'text', text, parts, status: m.status, edited: m.edited, at: m.at };
}
const signature = (m) => JSON.stringify([m.status, m.edited, m.author.name, m.author.imageUrl, m.parts]);

/**
 * The runner. `attach()` (called by the stage once it is built) delivers the history at once, then subscribes.
 * A message that arrives while the stage is open is live (typed out, acted); one that arrives while it is closed is
 * history. Live messages from the agent or a rep wait for the one before to finish typing out, unless a visitor
 * message is behind them.
 */
export function createLiveRunner(client, io) {
  const delivered = new Map(); // id -> signature
  const queue = []; // ids not delivered yet, in order
  let latest = null, unsubscribe = null, draining = false, attached = false;
  let starters = null, status = null;

  const byId = (id) => latest?.messages.find((m) => m.id === id) ?? null;

  function deliver(m, live) {
    const sm = toStage(m);
    const conv = io.getConv();
    if (sm.author.startsWith('rep:')) {
      if (m.parts.some((p) => p.type === 'joined')) io.join(CONV, sm.author, { live });
      else if (conv.rep !== sm.author) io.patch(CONV, { rep: sm.author });
    }
    // the messages that follow it in the snapshot: a message that comes late (a new id, say) goes before them
    const at = latest.messages.findIndex((x) => x.id === m.id);
    const before = latest.messages.slice(at + 1).map((x) => x.id).filter((id) => delivered.has(id));
    if (sm.parts.length) io.append(CONV, sm, { live, before });
    delivered.set(m.id, signature(m));
  }

  async function drain() {
    if (draining) return;
    draining = true;
    try {
      while (queue.length) {
        const m = byId(queue[0]);
        queue.shift();
        if (!m || delivered.has(m.id)) continue;
        const live = attached && io.isOpen();
        deliver(m, live);
        const visitorBehind = queue.some((id) => byId(id)?.author.kind === 'visitor');
        const talking = live && m.author.kind !== 'visitor' && m.parts.some((p) => p.type === 'text');
        if (talking && queue.length && !visitorBehind) await io.settled();
      }
    } finally { draining = false; }
  }

  function sync() {
    const s = client.getState();
    if (s === latest) return;
    latest = s;
    if (s.status !== status) { status = s.status; io.unavailable(s.status === 'unavailable'); } // connecting and reconnecting never block
    // A conversation that started over (a new test scenario) keeps none of the ids already shown: clear the stage,
    // the rep who joined included, and show the new one from its first message.
    if (delivered.size && !s.messages.some((m) => delivered.has(m.id))) {
      delivered.clear();
      queue.length = 0;
      io.restart?.(CONV);
    }
    const ids = new Set();
    for (const m of s.messages) {
      ids.add(m.id);
      const seen = delivered.get(m.id);
      if (seen == null) { if (!queue.includes(m.id)) queue.push(m.id); continue; }
      if (seen === signature(m)) continue;
      delivered.set(m.id, signature(m));
      const sm = toStage(m);
      if (sm.parts.length) io.replace(CONV, sm); else io.drop(CONV, m.id);
    }
    for (const id of [...delivered.keys()]) if (!ids.has(id)) { delivered.delete(id); io.drop(CONV, id); }
    const typing = s.typing ? learn(s.typing) : null;
    if (typing !== io.getConv().typing) io.patch(CONV, { typing });
    const key = s.starters.join('\n');
    if (key !== starters) { starters = key; io.patch(CONV, { chips: s.starters.length ? s.starters.map((label) => ({ label })) : null }); }
    if (draining && queue.some((id) => byId(id)?.author.kind === 'visitor')) io.hurry(); // a visitor message never waits
    drain();
  }

  return {
    attach() {
      if (unsubscribe) return;
      unsubscribe = client.subscribe(sync);
      sync(); // the history: delivered at once, `attached` is still false
      attached = true;
    },
    send(text) {
      const ok = client.send(text);
      if (ok) io.noteIntent(CONV, detectIntent(text)); // cosmetic, as with the demo brain
      return ok;
    },
    retry(id) { client.retry(id); },
    resolveAction(id) { client.resolveAction(id); },
    reply(_, text) { this.send(text); },
    play() { /* scripted steps are demo-only */ },
    cancel() { unsubscribe?.(); unsubscribe = null; attached = false; },
  };
}
