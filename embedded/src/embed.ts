import { attr, h, icon } from './dom';
import { renderText } from './markdown';
import type {
  KnockChatActionResult,
  KnockChatClient,
  KnockChatContinueOption,
  KnockChatConversation,
  KnockChatMessage,
  KnockChatPart,
  KnockChatPerson,
  KnockLike,
} from './types';

/** The embed's own words. `{name}` and `{app}` are filled in. Knock's own words (the tab a handoff opens) are `strings` in the chat's options. */
export const LABELS = {
  connecting: 'Connecting…',
  reconnecting: 'Reconnecting… Messages still go and come.',
  unavailable: 'The chat is not available right now.',
  typing: '{name} is typing…',
  placeholder: 'Write a message…',
  send: 'Send',
  notSent: 'Not sent.',
  retry: 'Retry',
  edited: 'edited',
  joined: '{name} joined the conversation',
  teammate: 'A teammate',
  imageFailed: 'The image did not load',
  bookingFailed: "Couldn't open the booking. Try again.",
  continueOn: 'Continue on {app}',
  continuedOn: 'Continued on {app}',
  tapToOpen: 'Tap to open {app}',
  waiting: 'Waiting for you on {app}…',
  notOffered: "{app} isn't available right now.",
  openFailed: "Couldn't open {app}. Try again.",
};
export type Labels = typeof LABELS;

export interface EmbedOptions {
  /** The header's title. Default: the agent's name. */
  title?: string;
  /** The line under the title. */
  subtitle?: string;
  /** Your logo (https URL): the header, and the agent's picture until the conversation gives one. */
  logo?: string | null;
  theme?: 'light' | 'dark' | 'auto';
  /** Shows a "Test" tag in the header. */
  test?: boolean;
  /** Named magic links for buttons: data-knock-chat-link="sales" opens the chat on links.sales. */
  links?: Record<string, string>;
  /** The embed's words (see LABELS). */
  labels?: Partial<Labels>;
}

export interface Embed {
  readonly element: HTMLElement;
  /** Gives the embed the Knock chat: `window.Knock` or the SDK's `knock`, then the headless client. */
  connect(knock: KnockLike, client?: KnockChatClient | null): void;
  update(options: EmbedOptions): void;
  /** Scrolls the embed into view and puts the cursor in its field. */
  focus(): void;
  destroy(): void;
}

const APPS: Record<string, string> = { telegram: 'Telegram', slack: 'Slack' };
const WAIT_MS = 15 * 60_000;
const WAIT_KEY = 'knock-embed:waiting';
const ENTER = 'cubic-bezier(0.23, 1, 0.32, 1)';
const RISE: Keyframe[] = [
  { opacity: 0, transform: 'translateY(6px)' },
  { opacity: 1, transform: 'none' },
];

const httpUrl = (url: string | null | undefined) => (url && /^https?:\/\//i.test(url) ? url : null);
const fill = (text: string, values: Record<string, string>) => text.replace(/\{(\w+)\}/g, (all, key: string) => values[key] ?? all);
const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const finePointer = () => window.matchMedia('(pointer: fine)').matches;
function initials(name: string | null): string {
  const words = (name ?? '').trim().split(/\s+/).filter(Boolean);
  return words.length ? words.slice(0, 2).map((word) => word[0]?.toUpperCase()).join('') : '?';
}
/** "Waiting for you on Telegram", kept across a reload: the app and when the visitor tapped it. */
function readWaiting(): { channel: string; since: number } | null {
  try {
    const saved = JSON.parse(localStorage.getItem(WAIT_KEY) ?? 'null') as { channel?: unknown; since?: unknown } | null;
    if (saved && typeof saved.channel === 'string' && typeof saved.since === 'number' && Date.now() - saved.since < WAIT_MS) return { channel: saved.channel, since: saved.since };
  } catch {
    // storage blocked
  }
  return null;
}
function writeWaiting(waiting: { channel: string; since: number } | null): void {
  try {
    if (waiting) localStorage.setItem(WAIT_KEY, JSON.stringify(waiting));
    else localStorage.removeItem(WAIT_KEY);
  } catch {
    // storage blocked
  }
}

/**
 * The Knock chat drawn inside an element of your page, on Knock's headless client: every part type, booking, a rep
 * who joins, failed messages, and Continue on Telegram or Slack with all its results. The embed tells Knock it is
 * shown (open) while at least a third of it is on screen and the tab is visible, and hidden (close) otherwise, so
 * replies that come while it is out of view count as unread.
 */
export function createEmbed(container: HTMLElement, initial: EmbedOptions = {}): Embed {
  let options: EmbedOptions = { theme: 'light', ...initial };
  let labels: Labels = { ...LABELS, ...initial.labels };

  let knock: KnockLike | null = null;
  let client: KnockChatClient | null = null;
  let state: KnockChatConversation | null = null;
  let unsubscribe: (() => void) | null = null;
  const offs: (() => void)[] = [];

  let visible = false;
  /** knock.chat.open() was called and not closed since. */
  let told = false;
  /** The open() and close() calls whose events have not come back yet. */
  let echoes = 0;
  let stick = true;
  const seen = new Set<string>();

  let tapping = false;
  let note = '';
  let tapToOpen: { channel: string; open(): void; expiresAt: number | null; timer: number } | null = null;
  let waiting = readWaiting();
  let waitTimer = 0;

  // ---------- The DOM ----------
  const headMark = h('span', { class: 'kn-embed__mark', 'aria-hidden': true });
  const title = h('h2', { class: 'kn-embed__title' });
  const testTag = h('span', { class: 'kn-embed__test', hidden: true }, 'Test');
  const sub = h('span', { class: 'kn-embed__sub', role: 'status' });
  const continued = h('span', { class: 'kn-embed__continued' });
  const head = h('header', { class: 'kn-embed__head' }, headMark, h('span', { class: 'kn-embed__head-text' }, h('span', { class: 'kn-embed__title-row' }, title, testTag), sub), continued);
  const notice = h('p', { class: 'kn-embed__notice', hidden: true });
  const log = h('ol', { class: 'kn-embed__log' });
  const typing = h('p', { class: 'kn-embed__typing', hidden: true });
  const starters = h('div', { class: 'kn-embed__starters', role: 'group', 'aria-label': 'Suggested messages' });
  const scroll = h('div', { class: 'kn-embed__scroll' }, notice, h('div', { role: 'log', 'aria-label': 'Conversation', 'aria-live': 'polite' }, log), typing, starters);
  const apps = h('div', { class: 'kn-embed__apps' });
  const appNote = h('p', { class: 'kn-embed__note', role: 'status' });
  const input = h('textarea', { class: 'kn-embed__input', rows: 1, maxlength: 4000, enterkeyhint: 'send', 'aria-label': 'Message' });
  const sendButton = h('button', { type: 'button', class: 'kn-embed__send', 'aria-label': 'Send', disabled: true }, icon('arrowUp', 18, 2.2));
  // Not a <form>: a page script that catches every submit (the Knock tag's link replacer does) would reload the page.
  const composer = h('div', { class: 'kn-embed__composer' }, input, sendButton);
  const root = h('section', { class: 'kn-embed', 'aria-label': 'Chat' }, head, scroll, apps, appNote, composer);
  container.append(root);

  // ---------- Helpers ----------
  const agent = (): KnockChatPerson | null => state?.messages.find((message) => message.author.kind === 'agent')?.author ?? null;
  const visitorWrote = () => state?.messages.some((message) => message.author.kind === 'visitor') ?? false;
  const unavailable = () => state?.status === 'unavailable';
  const appName = (channel: string) => APPS[channel] ?? channel;

  function toEnd(): void {
    if (stick) scroll.scrollTop = scroll.scrollHeight;
  }

  function avatar(person: KnockChatPerson): HTMLElement {
    const url = httpUrl(person.imageUrl) ?? (person.kind === 'agent' ? httpUrl(options.logo) : null);
    const fallback = () => (person.kind === 'agent' ? h('span', { class: 'kn-embed__avatar', 'aria-hidden': true }, icon('sparkles', 13)) : h('span', { class: 'kn-embed__avatar kn-embed__avatar--initials', 'aria-hidden': true }, initials(person.name)));
    if (!url) return fallback();
    const img = h('img', { src: url, alt: '', class: 'kn-embed__avatar' });
    img.addEventListener('error', () => img.replaceWith(fallback()), { once: true });
    return img;
  }

  /** A booking or another action: inside the click, with no await before it (the browser opens a tab only there). */
  function runAction(actionId: string): void {
    if (!client) return;
    const result = client.resolveAction(actionId);
    void Promise.resolve(result).then(
      (outcome) => {
        if (outcome?.status === 'failed') setNote(labels.bookingFailed);
      },
      () => setNote(labels.bookingFailed),
    );
  }

  function drawPart(part: KnockChatPart, message: KnockChatMessage): Node | null {
    switch (part.type) {
      case 'text':
        return h('div', { class: 'kn-embed__text' }, renderText(part.text, message.author.kind !== 'visitor'));
      case 'image': {
        const url = httpUrl(part.url);
        if (!url) return null;
        const img = h('img', { src: url, alt: part.alt, class: 'kn-embed__image' });
        img.addEventListener('load', toEnd, { once: true });
        img.addEventListener('error', () => img.replaceWith(h('span', { class: 'kn-embed__image-off' }, part.alt ? `${part.alt}: ${labels.imageFailed.toLowerCase()}` : labels.imageFailed)), { once: true });
        return img;
      }
      case 'actions': {
        const row = h('div', { class: 'kn-embed__actions' });
        for (const action of part.actions) {
          const button = h('button', { type: 'button', class: 'kn-embed__action', 'data-primary': action.primary, 'data-kind': action.kind }, action.label);
          button.addEventListener('click', () => runAction(action.id));
          row.append(button);
        }
        return row;
      }
      case 'joined':
        return h('p', { class: 'kn-embed__joined' }, fill(labels.joined, { name: message.author.name ?? labels.teammate }));
      default:
        return null; // a part type this embed does not know yet
    }
  }

  function drawMessage(message: KnockChatMessage, first: boolean): HTMLLIElement {
    const kind = message.author.kind;
    if (message.parts.length > 0 && message.parts.every((part) => part.type === 'joined')) {
      return h('li', { 'data-id': message.id, class: 'kn-embed__note-row' }, h('span', { class: 'kn-embed__joined' }, fill(labels.joined, { name: message.author.name ?? labels.teammate })));
    }
    const mine = kind === 'visitor';
    const li = h('li', { 'data-id': message.id, 'data-author': kind, 'data-first': first, 'data-status': message.status, class: 'kn-embed__msg' });
    if (!mine && first) {
      li.append(h('span', { class: 'kn-embed__who' }, avatar(message.author), h('span', {}, message.author.name ?? labels.teammate), kind === 'agent' ? h('span', { class: 'kn-embed__tag' }, 'AI') : null));
    }
    const body = h('div', { class: mine ? 'kn-embed__bubble' : 'kn-embed__body' });
    for (const part of message.parts) {
      const node = drawPart(part, message);
      if (node) body.append(node);
    }
    li.append(body);
    if (message.status === 'failed') {
      const retry = h('button', { type: 'button', class: 'kn-embed__retry' }, icon('retry', 13, 2.2), labels.retry);
      retry.addEventListener('click', () => client?.retry(message.id));
      li.append(h('p', { class: 'kn-embed__failed' }, labels.notSent, retry));
    }
    if (message.edited) li.append(h('span', { class: 'kn-embed__edited' }, labels.edited));
    return li;
  }

  // The drawn rows, by message id: a message object that did not change keeps its row.
  const rows = new Map<string, { message: KnockChatMessage; first: boolean; li: HTMLLIElement }>();
  function renderThread(list: readonly KnockChatMessage[]): string[] {
    const items: HTMLLIElement[] = [];
    const keep = new Set<string>();
    list.forEach((message, index) => {
      const previous = list[index - 1];
      const joinedBefore = previous?.parts.some((part) => part.type === 'joined') ?? false;
      // Within one state the same person is the same object: group with ===.
      const first = !previous || previous.author !== message.author || joinedBefore;
      let row = rows.get(message.id);
      if (!row || row.message !== message || row.first !== first) {
        row = { message, first, li: drawMessage(message, first) };
        rows.set(message.id, row);
      }
      keep.add(message.id);
      items.push(row.li);
    });
    for (const key of rows.keys()) if (!keep.has(key)) rows.delete(key);
    let cursor = log.firstChild;
    for (const li of items) {
      if (li === cursor) cursor = cursor.nextSibling;
      else log.insertBefore(li, cursor);
    }
    while (cursor) {
      const next: ChildNode | null = cursor.nextSibling;
      cursor.remove();
      cursor = next;
    }
    const ids = list.map((message) => message.id);
    if (!ids.some((key) => seen.has(key))) seen.clear(); // the conversation started over
    let last = -1;
    ids.forEach((key, index) => {
      if (seen.has(key)) last = index;
    });
    const fresh = ids.slice(last + 1);
    for (const key of ids) seen.add(key);
    return fresh;
  }

  // ---------- Continue on Telegram or Slack ----------
  function setNote(text: string): void {
    note = text;
    render();
  }
  function clearTapToOpen(): void {
    if (tapToOpen) window.clearTimeout(tapToOpen.timer);
    tapToOpen = null;
  }
  function startWaiting(channel: string): void {
    waiting = { channel, since: Date.now() };
    writeWaiting(waiting);
    scheduleWaitEnd();
  }
  function stopWaiting(): void {
    window.clearTimeout(waitTimer);
    if (!waiting) return;
    waiting = null;
    writeWaiting(null);
  }
  function scheduleWaitEnd(): void {
    window.clearTimeout(waitTimer);
    if (!waiting) return;
    waitTimer = window.setTimeout(() => {
      stopWaiting();
      render();
    }, Math.max(0, waiting.since + WAIT_MS - Date.now()));
  }

  /** What a tap on an app (or on the way back to it) did. Called with the Promise the click got. */
  function handleAppResult(channel: string, result: Promise<KnockChatActionResult> | void, { waitOnOpen }: { waitOnOpen: boolean }): void {
    const app = appName(channel);
    tapping = true;
    note = '';
    clearTapToOpen();
    render();
    void Promise.resolve(result)
      .then((outcome) => {
        if (!outcome || outcome.status === 'opened') {
          // Before the visitor's first message the tap opened the app's plain link: there is nothing to wait for.
          if (waitOnOpen && visitorWrote()) startWaiting(channel);
          return;
        }
        if (outcome.status === 'blocked') {
          const wait = outcome.expiresAt === null ? null : Math.max(0, outcome.expiresAt - Date.now());
          tapToOpen = {
            channel,
            open: outcome.open,
            expiresAt: outcome.expiresAt,
            timer: wait === null ? 0 : window.setTimeout(() => (clearTapToOpen(), render()), wait),
          };
          return;
        }
        if (outcome.reason === 'not-offered') note = fill(labels.notOffered, { app });
        else if (outcome.reason !== 'continued') note = fill(labels.openFailed, { app }); // rate-limited, session-ended, network, unknown
      })
      .catch(() => {
        note = fill(labels.openFailed, { app });
      })
      .finally(() => {
        tapping = false;
        render();
      });
  }

  function renderContinue(): void {
    const done = state?.continuedOn ?? null;
    if (done) stopWaiting();
    continued.replaceChildren();
    if (done) {
      const label = fill(labels.continuedOn, { app: appName(done.channel) });
      const actionId = done.actionId;
      if (actionId) {
        const button = h('button', { type: 'button', class: 'kn-embed__continued-link', disabled: tapping }, label);
        button.addEventListener('click', () => handleAppResult(done.channel, client?.resolveAction(actionId), { waitOnOpen: false }));
        continued.append(button);
      } else if (httpUrl(done.url)) {
        continued.append(h('a', { class: 'kn-embed__continued-link', href: done.url ?? '', target: '_blank', rel: 'noopener noreferrer' }, label));
      } else {
        continued.append(h('span', { class: 'kn-embed__continued-text' }, label));
      }
    }

    apps.replaceChildren();
    if (!done && state && !unavailable()) {
      if (waiting) {
        apps.append(h('p', { class: 'kn-embed__waiting' }, h('span', { class: 'kn-embed__dots', 'aria-hidden': true }, h('i'), h('i'), h('i')), fill(labels.waiting, { app: appName(waiting.channel) })));
      }
      for (const option of state.continueOn ?? []) {
        if (!APPS[option.channel]) continue; // an app this embed does not know
        const button = h('button', { type: 'button', class: 'kn-embed__app', 'data-channel': option.channel, disabled: tapping }, fill(labels.continueOn, { app: appName(option.channel) }));
        button.addEventListener('click', () => tapApp(option));
        apps.append(button);
      }
    }
    if (tapToOpen) {
      const pending = tapToOpen;
      const button = h('button', { type: 'button', class: 'kn-embed__app kn-embed__app--primary' }, fill(labels.tapToOpen, { app: appName(pending.channel) }));
      button.addEventListener('click', () => {
        pending.open();
        if (pending.expiresAt !== null && visitorWrote()) startWaiting(pending.channel);
        clearTapToOpen();
        render();
      });
      apps.append(button);
    }
    apps.hidden = apps.childElementCount === 0;
    appNote.textContent = note;
    appNote.hidden = !note;
  }

  /** One tap at a time: each tap gets a new link and opens a tab. Inside the click. */
  function tapApp(option: KnockChatContinueOption): void {
    if (!client || tapping) return;
    handleAppResult(option.channel, client.resolveAction(option.actionId), { waitOnOpen: true });
  }

  // ---------- Render ----------
  function render(): void {
    attr(root, 'data-theme', options.theme ?? 'light');
    const person = agent();
    const status = !client ? labels.connecting : state ? (state.status === 'connecting' ? labels.connecting : state.status === 'reconnecting' ? labels.reconnecting : null) : labels.connecting;
    const typer = state?.typing ?? null;

    title.textContent = options.title ?? person?.name ?? 'Chat';
    testTag.hidden = !options.test;
    sub.textContent = status ?? (typer ? fill(labels.typing, { name: typer.name ?? labels.teammate }) : (options.subtitle ?? 'AI agent. A teammate can join.'));
    headMark.replaceChildren(httpUrl(options.logo) ? h('img', { src: httpUrl(options.logo) ?? '', alt: '' }) : person ? avatar(person) : icon('sparkles', 18));

    const list = state?.messages ?? [];
    const fresh = renderThread(list);
    notice.hidden = !unavailable();
    notice.textContent = labels.unavailable;

    typing.hidden = !typer;
    typing.replaceChildren(h('span', { class: 'kn-embed__dots', 'aria-hidden': true }, h('i'), h('i'), h('i')), typer ? fill(labels.typing, { name: typer.name ?? labels.teammate }) : '');

    const suggested = unavailable() ? [] : (state?.starters ?? []);
    starters.hidden = suggested.length === 0;
    starters.replaceChildren(
      ...suggested.map((starter) => {
        const chip = h('button', { type: 'button', class: 'kn-embed__starter' }, starter);
        chip.addEventListener('click', () => {
          if (client?.send(starter)) stick = true;
        });
        return chip;
      }),
    );

    renderContinue();

    input.placeholder = labels.placeholder;
    composer.hidden = unavailable();
    sendButton.disabled = !client || input.value.trim() === '' || unavailable();
    sendButton.setAttribute('aria-label', labels.send);
    attr(composer, 'data-has-text', input.value.trim() !== '');

    if (!reducedMotion()) {
      fresh.forEach((key, index) => log.querySelector(`[data-id="${CSS.escape(key)}"]`)?.animate(RISE, { duration: 320, delay: index * 40, easing: ENTER, fill: 'backwards' }));
    }
    toEnd();
  }

  // ---------- Shown or hidden ----------
  /** Shown while a third of it is on screen and the tab is visible: open() then, close() when that ends. */
  function syncShown(): void {
    const shown = visible && document.visibilityState === 'visible';
    if (!knock || shown === told) return;
    told = shown;
    echoes++;
    if (shown) knock.chat.open();
    else knock.chat.close();
  }
  const io = new IntersectionObserver(
    ([entry]) => {
      visible = Boolean(entry?.isIntersecting && entry.intersectionRatio >= 0.33);
      syncShown();
    },
    { threshold: [0, 0.33] },
  );
  io.observe(root);
  const onVisibility = () => syncShown();
  document.addEventListener('visibilitychange', onVisibility);

  /** Something else opened the chat (a data-knock-chat button, knock.chat.open() in your code): bring the embed into view. */
  function follow(opened: boolean): void {
    if (echoes > 0) {
      echoes--;
      return;
    }
    if (opened) {
      told = true;
      focus();
    } else {
      told = false;
    }
  }

  function focus(): void {
    root.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'center' });
    if (finePointer()) input.focus({ preventScroll: true });
  }

  // ---------- The composer ----------
  function autosize(): void {
    input.style.height = 'auto';
    input.style.height = `${Math.min(input.scrollHeight, 140)}px`;
  }
  function submit(): void {
    if (sendButton.disabled || !client) return;
    // send() returns false and sends nothing for a blank text, over 4,000 characters, or 'unavailable': keep the text then.
    if (!client.send(input.value)) return;
    input.value = '';
    autosize();
    stick = true;
    render();
  }
  sendButton.addEventListener('click', submit);
  input.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return;
    event.preventDefault();
    submit();
  });
  input.addEventListener('input', () => {
    autosize();
    render();
  });
  scroll.addEventListener('scroll', () => {
    stick = scroll.scrollTop + scroll.clientHeight >= scroll.scrollHeight - 40;
  });
  const resize = new ResizeObserver(toEnd);
  resize.observe(scroll);

  // A button that names a magic link (data-knock-chat-link="sales"): the chat moves to links.sales and opens. Before
  // data-knock-chat's own handler, so its data-knock-send goes to that link. The ids come from the config, never markup.
  const onLinkClick = (event: MouseEvent) => {
    const target = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-knock-chat-link]') : null;
    if (!target || root.contains(target)) return;
    const name = target.dataset.knockChatLink ?? '';
    const magicLinkId = options.links?.[name];
    if (!magicLinkId) {
      console.warn(`[embedded-chat] No magic link named "${name}" in links.`);
      return;
    }
    if (!knock) return;
    event.preventDefault();
    knock.chat.open({ magicLinkId });
  };
  document.addEventListener('click', onLinkClick, true);

  scheduleWaitEnd();
  render();

  return {
    element: root,
    connect(nextKnock, nextClient = null) {
      if (nextClient && nextClient !== client) {
        unsubscribe?.();
        client = nextClient;
        state = nextClient.getState();
        unsubscribe = nextClient.subscribe(() => {
          state = nextClient.getState();
          render();
        });
      }
      if (nextKnock !== knock) {
        for (const stop of offs.splice(0)) stop();
        knock = nextKnock;
        offs.push(knock.on('chat:open', () => follow(true)), knock.on('chat:close', () => follow(false)));
      }
      syncShown();
      render();
    },
    update(next) {
      options = { ...options, ...next };
      labels = { ...LABELS, ...options.labels };
      rows.clear();
      render();
    },
    focus,
    destroy() {
      if (told && knock) {
        echoes++;
        knock.chat.close();
      }
      told = false;
      io.disconnect();
      resize.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      document.removeEventListener('click', onLinkClick, true);
      window.clearTimeout(waitTimer);
      clearTapToOpen();
      unsubscribe?.();
      for (const stop of offs.splice(0)) stop();
      root.remove();
    },
  };
}
