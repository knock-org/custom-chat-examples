import { attr, h, icon } from './dom';
import { renderText } from './markdown';
import { createAskPill } from './pill';
import { PHONE_QUERY, finePointer, followKeyboard, lockPage, matches, reducedMotion, unlockPage, type PageLock } from './mobile';
import type { KnockChatClient, KnockChatContinueOption, KnockChatConversation, KnockChatMessage, KnockChatPart, KnockChatPerson, KnockLike } from './types';

/** A prewritten answer. A page button with `data-knock-ask="<its id>"` shows it; nothing goes to the agent. */
export interface AskBarAnswer {
  /** Shown as the visitor's question. */
  question: string;
  /** Markdown text (bold, links, `code`, bullets), or nodes of your page, which the bar copies. */
  answer: string | Node;
  /** List the question in the suggestions ("+" and the chips). Default true. */
  suggest?: boolean;
}

export interface AskBarOptions {
  /** The prewritten answers, by id. */
  answers?: Record<string, AskBarAnswer>;
  /** The panel's title. Default "Ask AI". */
  title?: string;
  /** The line under the title. */
  subtitle?: string;
  placeholder?: string;
  welcomeTitle?: string;
  welcomeText?: string;
  /** The name on the prewritten answers, until the agent's own name is known. Default "AI". */
  agentName?: string;
  /** Your logo (https URL): the bar, the panel's header and the agent's avatar. */
  logo?: string | null;
  theme?: 'light' | 'dark' | 'auto';
  /** How long "typing…" shows before a prewritten answer, in ms. 0: at once. Default 700. */
  answerDelay?: number;
  /**
   * Magic links a button can pick by name: `data-knock-chat-link="sales"` opens the chat on `links.sales`. The names
   * are yours; the ids come from this config (code), never from the page's markup.
   */
  links?: Record<string, string>;
  /** Shows a "Test" tag in the header. */
  test?: boolean;
  /** The "Ask AI" pill on elements with `data-knock-about`. Default true. */
  pill?: boolean;
  /** The pill's label. Default "Ask AI". */
  pillLabel?: string;
  /** The question the pill fills in. `{subject}` is the element's `data-knock-about`. Default "Tell me about {subject}." */
  pillQuestion?: string;
  /** Where the bar draws itself. Default <body>. */
  container?: HTMLElement;
}

export interface ExpandOptions {
  /** Fills the field. Never sent. */
  draft?: string;
  /** Opens the suggestions. */
  menu?: boolean;
  /** What takes the focus. By default the field with a mouse, the title on a touch screen (no keyboard pops up). */
  focus?: 'input' | 'title' | 'menu';
}

export interface AskBar {
  readonly element: HTMLElement;
  /** Expands the bar into the chat. */
  expand(options?: ExpandOptions): void;
  collapse(): void;
  /** Shows a prewritten answer: its question as the visitor's, then the answer. False when there is no such id. */
  ask(answerId: string): boolean;
  /**
   * Gives the bar the Knock chat: `knock` is `window.Knock` or the SDK's `knock`, `client` the headless client. Call it
   * with `knock` alone as soon as you have it, and again with the client when Knock gives it.
   */
  connect(knock: KnockLike, client?: KnockChatClient | null): void;
  update(options: Omit<AskBarOptions, 'container'>): void;
  destroy(): void;
}

const ENTER = 'cubic-bezier(0.23, 1, 0.32, 1)';
const RISE: Keyframe[] = [{ opacity: 0 }, { opacity: 1 }];
const APPS: Record<string, string> = { telegram: 'Telegram', slack: 'Slack' };
const STATUS_TEXT: Record<KnockChatConversation['status'], string | null> = {
  ready: null,
  connecting: 'Connecting…',
  reconnecting: 'Reconnecting… Messages still go and come.',
  unavailable: 'The chat is not available right now.',
};
type Defaulted = 'title' | 'subtitle' | 'placeholder' | 'welcomeTitle' | 'welcomeText' | 'agentName' | 'theme' | 'answerDelay' | 'pill' | 'pillLabel' | 'pillQuestion';
type Settings = Omit<AskBarOptions, Defaulted | 'container'> & Required<Pick<AskBarOptions, Defaulted>>;
const DEFAULTS: Required<Pick<AskBarOptions, Defaulted>> = {
  title: 'Ask AI',
  subtitle: 'Our AI agent answers. A teammate can join.',
  placeholder: 'Ask anything…',
  welcomeTitle: 'Ask us anything.',
  welcomeText: 'Pick a question, or write your own.',
  agentName: 'AI',
  theme: 'light',
  answerDelay: 700,
  pill: true,
  pillLabel: 'Ask AI',
  pillQuestion: 'Tell me about {subject}.',
};

/** A message of this page only: a prewritten question or answer. Knock never sees it. */
interface LocalMessage extends KnockChatMessage {
  answer?: AskBarAnswer['answer'];
}
type Shown = KnockChatMessage | LocalMessage;

const httpUrl = (url: string | null | undefined) => (url && /^https?:\/\//i.test(url) ? url : null);
const VISITOR: KnockChatPerson = { kind: 'visitor', name: null, imageUrl: null };
let instances = 0;

function initials(name: string | null): string {
  const words = (name ?? '').trim().split(/\s+/).filter(Boolean);
  return words.length ? words.slice(0, 2).map((word) => word[0]?.toUpperCase()).join('') : '?';
}
/** `base` with every key of `next` that is not undefined: a missing React prop keeps its default. */
function withDefined<T extends object>(base: T, next: object): T {
  const out = { ...base } as unknown as Record<string, unknown>;
  for (const [key, value] of Object.entries(next)) if (value !== undefined) out[key] = value;
  return out as T;
}
const samePerson = (a: KnockChatPerson, b: KnockChatPerson) => a === b || (a.kind === b.kind && a.name === b.name);

/**
 * The Ask bar: a prompt bar at the foot of the page that widens into the chat. Buttons of the page show prewritten
 * answers in it, and what the visitor writes goes to the Knock agent. Drawn on Knock's headless chat client.
 */
export function createAskBar(initial: AskBarOptions = {}): AskBar {
  const id = `kn-ask-${++instances}`;
  let options: Settings = withDefined<Settings>({ ...DEFAULTS }, initial);
  const host = initial.container ?? document.body;

  let knock: KnockLike | null = null;
  let client: KnockChatClient | null = null;
  let state: KnockChatConversation | null = null;
  let unsubscribe: (() => void) | null = null;
  const offs: (() => void)[] = [];

  let open = false;
  let menu = false;
  /** The visitor wants the agent: they wrote, picked a starter, or opened the bar themselves. */
  let engaged = false;
  /** knock.chat.open() was called for this expansion. */
  let told = false;
  /** The open() and close() calls whose chat:open and chat:close have not come back yet. */
  let echoes = 0;
  let stick = true;
  const seen = new Set<string>();
  let morphing: Animation | null = null;
  let glide: Animation | null = null;
  let lock: PageLock | null = null;
  let stopKeyboard: (() => void) | null = null;

  const turns: LocalMessage[] = [];
  const asked = new Set<string>();
  let pending: { answer: AskBarAnswer; timer: number } | null = null;
  let turnSeq = 0;
  /** The question the pill filled in. Left untouched, a prewritten answer clears it. */
  let pillDraft: string | null = null;

  let tapping = false;
  let note = '';
  let tapToOpen: { name: string; open(): void; timer: number } | null = null;

  // ---------- The DOM ----------
  const logoBox = (cls: string) => h('span', { class: cls, 'aria-hidden': true });
  const headMark = logoBox('kn-ask__head-mark');
  const barMark = logoBox('kn-ask__mark');
  const welcomeMark = logoBox('kn-ask__welcome-mark');
  const title = h('h2', { id: `${id}-title`, class: 'kn-ask__title', tabindex: -1 });
  const testTag = h('span', { class: 'kn-ask__test', hidden: true }, 'Test');
  const sub = h('span', { class: 'kn-ask__sub', role: 'status' });
  const continued = h('span', { class: 'kn-ask__continued' });
  const collapseButton = h('button', { type: 'button', class: 'kn-ask__icon kn-ask__collapse', 'aria-label': 'Collapse the chat', title: 'Collapse (Esc)' }, icon('chevronDown', 20));
  const head = h(
    'header',
    { class: 'kn-ask__head' },
    headMark,
    h('span', { class: 'kn-ask__head-text' }, h('span', { class: 'kn-ask__title-row' }, title, testTag), sub),
    continued,
    collapseButton,
  );
  const welcomeTitle = h('p', { class: 'kn-ask__welcome-title' });
  const welcomeText = h('p', { class: 'kn-ask__welcome-sub' });
  const welcome = h('div', { class: 'kn-ask__welcome' }, welcomeMark, welcomeTitle, welcomeText);
  const notice = h('p', { class: 'kn-ask__notice', hidden: true });
  const log = h('ol', { class: 'kn-ask__log' });
  const typing = h('p', { class: 'kn-ask__typing', hidden: true });
  const chips = h('div', { class: 'kn-ask__starters', role: 'group', 'aria-label': 'Suggested questions' });
  const apps = h('div', { class: 'kn-ask__apps' });
  const appNote = h('p', { class: 'kn-ask__app-note', role: 'status' });
  const scroll = h('div', { class: 'kn-ask__scroll' }, welcome, notice, h('div', { role: 'log', 'aria-label': 'Conversation' }, log), typing, chips, apps, appNote);
  const content = h('div', { class: 'kn-ask__content' }, head, scroll);
  const surface = h('div', { class: 'kn-ask__surface' }, content);
  const menuBox = h('div', { id: `${id}-menu`, class: 'kn-ask__menu', role: 'menu', 'aria-label': 'Suggested questions', hidden: true });
  const launcher = h('button', { type: 'button', class: 'kn-ask__open', 'aria-controls': `${id}-panel`, 'aria-expanded': 'false' });
  const input = h('input', { class: 'kn-ask__input', 'aria-label': 'Message', autocomplete: 'off', enterkeyhint: 'send', maxlength: 4000 });
  const off = h('span', { class: 'kn-ask__off', hidden: true }, 'Chat unavailable');
  const plus = h('button', { type: 'button', class: 'kn-ask__icon kn-ask__plus', 'aria-label': 'Suggested questions', 'aria-haspopup': 'menu', 'aria-expanded': 'false' }, icon('plus', 20));
  const send = h('button', { type: 'button', class: 'kn-ask__send', 'aria-label': 'Send', disabled: true }, icon('arrowUp', 18, 2.2));
  const badge = h('span', { class: 'kn-ask__badge', 'aria-hidden': true, hidden: true });
  // Not a <form>: a page script that catches every submit (the Knock tag's link replacer does) would reload the page.
  const bar = h('div', { class: 'kn-ask__bar' }, h('span', { class: 'kn-ask__face', 'aria-hidden': true }), launcher, barMark, h('span', { class: 'kn-ask__field' }, input, off), plus, send, badge);
  const dock = h('div', { id: `${id}-panel`, class: 'kn-ask__dock' }, h('div', { class: 'kn-ask__shade' }, surface), menuBox, bar);
  const root = h('div', { class: 'kn-ask' }, h('div', { class: 'kn-ask__frame' }, dock));
  host.append(root);
  // The pill on the page's things: their prewritten answer, or their question in the field (never sent).
  const pill = createAskPill(root, (thing) => {
    const answerId = thing.dataset.knockAboutAnswer;
    if (answerId && options.answers?.[answerId]) {
      ask(answerId);
      return;
    }
    pillDraft = options.pillQuestion.replaceAll('{subject}', thing.dataset.knockAbout ?? '');
    expand({ draft: pillDraft, focus: 'input' }, 'answer');
  });

  // ---------- Helpers ----------
  const agentPerson = (): KnockChatPerson => {
    const own = state?.messages.find((message) => message.author.kind === 'agent')?.author;
    return { kind: 'agent', name: own?.name ?? options.agentName, imageUrl: own?.imageUrl ?? httpUrl(options.logo) };
  };
  const hasConversation = () => (state?.messages.length ?? 0) > 0;
  const unavailable = () => state?.status === 'unavailable';
  const shown = (): Shown[] => {
    const own = state?.messages ?? [];
    return turns.length ? [...own, ...turns].sort((a, b) => a.at - b.at) : [...own];
  };
  /** The suggestions: the prewritten questions (answered here), then the agent's starters (sent to the agent). */
  const suggestions = (): { label: string; run: () => void; answered: boolean }[] => [
    ...Object.entries(options.answers ?? {})
      .filter(([, answer]) => answer.suggest !== false)
      .map(([key, answer]) => ({ label: answer.question, run: () => ask(key), answered: asked.has(key) })),
    ...(state?.starters ?? []).map((starter) => ({ label: starter, run: () => sendText(starter), answered: false })),
  ];

  function drawLogo(box: HTMLElement): void {
    const url = httpUrl(options.logo);
    box.replaceChildren(url ? h('img', { src: url, alt: '' }) : icon('sparkles', 18));
    box.toggleAttribute('data-logo', Boolean(url));
  }

  function avatar(person: KnockChatPerson): HTMLElement {
    const url = httpUrl(person.imageUrl) ?? (person.kind === 'agent' ? httpUrl(options.logo) : null);
    if (url) {
      const img = h('img', { src: url, alt: '', class: 'kn-ask__avatar' });
      img.addEventListener('error', () => img.replaceWith(h('span', { class: 'kn-ask__avatar kn-ask__avatar--initials', 'aria-hidden': true }, initials(person.name))), { once: true });
      return img;
    }
    if (person.kind === 'agent') return h('span', { class: 'kn-ask__avatar', 'aria-hidden': true }, icon('sparkles', 13));
    return h('span', { class: 'kn-ask__avatar kn-ask__avatar--initials', 'aria-hidden': true }, initials(person.name));
  }

  function toEnd(): void {
    if (stick) scroll.scrollTop = scroll.scrollHeight;
  }

  function drawPart(part: KnockChatPart, message: Shown): Node | null {
    switch (part.type) {
      case 'text': {
        const box = h('div', { class: 'kn-ask__text' });
        const answer = (message as LocalMessage).answer;
        if (answer instanceof Node) box.append(answer.cloneNode(true));
        else box.append(renderText(part.text, message.author.kind !== 'visitor'));
        return box;
      }
      case 'image': {
        const url = httpUrl(part.url);
        if (!url) return null;
        const img = h('img', { src: url, alt: part.alt, class: 'kn-ask__image' });
        img.addEventListener('load', toEnd, { once: true });
        img.addEventListener('error', () => img.replaceWith(h('span', { class: 'kn-ask__image-off' }, part.alt ? `${part.alt}: the image did not load` : 'The image did not load')), { once: true });
        return img;
      }
      case 'actions': {
        const row = h('div', { class: 'kn-ask__actions' });
        for (const action of part.actions) {
          const button = h('button', { type: 'button', class: 'kn-ask__action', 'data-primary': action.primary }, action.label);
          // Inside the click, with no await before it: an action can open a booking page.
          button.addEventListener('click', () => void client?.resolveAction(action.id));
          row.append(button);
        }
        return row;
      }
      case 'joined':
        return h('p', { class: 'kn-ask__joined' }, `${message.author.name ?? 'A teammate'} joined`);
      default:
        return null; // a part type this bar does not know yet
    }
  }

  function drawMessage(message: Shown, first: boolean): HTMLLIElement {
    const kind = message.author.kind;
    if (message.parts.length > 0 && message.parts.every((part) => part.type === 'joined')) {
      return h('li', { 'data-id': message.id, class: 'kn-ask__note-row' }, h('span', { class: 'kn-ask__joined' }, `${message.author.name ?? 'A teammate'} joined the conversation`));
    }
    const mine = kind === 'visitor';
    const li = h('li', { 'data-id': message.id, 'data-author': kind, 'data-first': first, 'data-status': message.status, class: 'kn-ask__msg' });
    if (!mine && first) {
      li.append(
        h('span', { class: 'kn-ask__who' }, avatar(message.author), h('span', {}, message.author.name ?? options.agentName), kind === 'agent' ? h('span', { class: 'kn-ask__tag' }, 'AI') : null),
      );
    }
    const body = h('div', { class: mine ? 'kn-ask__bubble' : 'kn-ask__body' });
    for (const part of message.parts) {
      const node = drawPart(part, message);
      if (node) body.append(node);
    }
    li.append(body);
    if (message.status === 'failed') {
      const retry = h('button', { type: 'button', class: 'kn-ask__retry' }, icon('retry', 13, 2.2), 'Retry');
      retry.addEventListener('click', () => client?.retry(message.id));
      li.append(h('p', { class: 'kn-ask__failed' }, 'Not sent.', retry));
    }
    if (message.edited) li.append(h('span', { class: 'kn-ask__edited' }, 'edited'));
    return li;
  }

  // The drawn rows, by message id: a message object that did not change keeps its row.
  const rows = new Map<string, { message: Shown; first: boolean; li: HTMLLIElement }>();

  function renderThread(list: Shown[]): string[] {
    const items: HTMLLIElement[] = [];
    const keep = new Set<string>();
    list.forEach((message, index) => {
      const previous = list[index - 1];
      const joinedBefore = previous?.parts.some((part) => part.type === 'joined') ?? false;
      const first = !previous || !samePerson(previous.author, message.author) || joinedBefore;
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
    // New messages at the end rise in. A conversation that starts over has no id in common with the last one.
    const ids = list.map((message) => message.id);
    if (!ids.some((key) => seen.has(key))) seen.clear();
    let last = -1;
    ids.forEach((key, index) => {
      if (seen.has(key)) last = index;
    });
    const fresh = ids.slice(last + 1);
    for (const key of ids) seen.add(key);
    return fresh;
  }

  function renderApps(): void {
    const done = state?.continuedOn ?? null;
    continued.replaceChildren();
    if (done) {
      const name = APPS[done.channel] ?? done.channel;
      const label = `Continued on ${name}`;
      const actionId = done.actionId;
      if (actionId) {
        const button = h('button', { type: 'button', class: 'kn-ask__continued-link' }, label);
        button.addEventListener('click', () => void client?.resolveAction(actionId));
        continued.append(button);
      } else if (httpUrl(done.url)) {
        continued.append(h('a', { class: 'kn-ask__continued-link', href: done.url ?? '', target: '_blank', rel: 'noopener noreferrer' }, label));
      } else {
        continued.append(label);
      }
    }
    apps.replaceChildren();
    appNote.textContent = note;
    if (!engaged || !state || done) return;
    for (const option of state.continueOn ?? []) {
      const name = APPS[option.channel];
      if (!name) continue;
      const button = h('button', { type: 'button', class: 'kn-ask__app', disabled: tapping }, `Continue on ${name}`);
      button.addEventListener('click', () => tapApp(option, name));
      apps.append(button);
    }
    if (tapToOpen) {
      const open = tapToOpen.open;
      const button = h('button', { type: 'button', class: 'kn-ask__app' }, `Tap to open ${tapToOpen.name}`);
      button.addEventListener('click', () => {
        open();
        clearTapToOpen();
        render();
      });
      apps.append(button);
    }
  }

  function clearTapToOpen(): void {
    if (tapToOpen) window.clearTimeout(tapToOpen.timer);
    tapToOpen = null;
  }

  /** One tap at a time: each tap gets a new link and opens a tab. Called inside the click. */
  function tapApp(option: KnockChatContinueOption, name: string): void {
    if (!client || tapping) return;
    const result = client.resolveAction(option.actionId);
    tapping = true;
    note = '';
    clearTapToOpen();
    render();
    void Promise.resolve(result)
      .then((outcome) => {
        if (outcome?.status === 'blocked') {
          const wait = outcome.expiresAt === null ? null : Math.max(0, outcome.expiresAt - Date.now());
          tapToOpen = { name, open: outcome.open, timer: wait === null ? 0 : window.setTimeout(() => (clearTapToOpen(), render()), wait) };
        } else if (outcome?.status === 'failed') {
          note = outcome.reason === 'not-offered' ? `${name} isn't available right now.` : outcome.reason === 'continued' ? '' : `Couldn't open ${name}. Try again.`;
        }
      })
      .catch(() => {
        note = `Couldn't open ${name}. Try again.`;
      })
      .finally(() => {
        tapping = false;
        render();
      });
  }

  function renderMenu(): void {
    const items = suggestions();
    menuBox.hidden = !(menu && items.length);
    if (menuBox.hidden) return;
    menuBox.replaceChildren(
      h('p', { class: 'kn-ask__menu-title', 'aria-hidden': true }, 'Suggested'),
      ...items.map((item) => {
        const button = h('button', { type: 'button', role: 'menuitem', tabindex: -1, class: 'kn-ask__menu-item' }, item.label);
        button.addEventListener('click', () => {
          menu = false;
          item.run();
          if (finePointer()) input.focus({ preventScroll: true });
          else title.focus({ preventScroll: true });
        });
        return button;
      }),
    );
  }

  /** Draws the whole bar from the state. Rows that did not change are kept, so this is cheap. */
  function render(): void {
    attr(root, 'data-open', open);
    attr(root, 'data-theme', options.theme);
    const sheet = matches(PHONE_QUERY);
    attr(dock, 'role', open ? 'dialog' : null);
    attr(dock, 'aria-modal', open && sheet ? 'true' : null);
    attr(dock, 'aria-labelledby', open ? `${id}-title` : null);
    attr(surface, 'aria-hidden', open ? null : 'true');

    title.textContent = options.title;
    testTag.hidden = !options.test;
    welcomeTitle.textContent = options.welcomeTitle;
    welcomeText.textContent = options.welcomeText;
    input.placeholder = options.placeholder;
    launcher.setAttribute('aria-expanded', String(open));

    const agentTyping = state?.typing ?? null;
    const status = engaged ? (client ? (state ? STATUS_TEXT[state.status] : null) : 'Connecting…') : null;
    const typer = agentTyping?.name ?? (pending ? agentPerson().name : null) ?? options.agentName;
    sub.textContent = status ?? (agentTyping || pending ? `${typer} is typing…` : options.subtitle);

    const list = shown();
    const fresh = renderThread(list);
    const empty = list.length === 0;
    const last = list[list.length - 1];
    welcome.hidden = !empty || Boolean(pending);
    notice.hidden = !(engaged && unavailable());
    notice.textContent = STATUS_TEXT.unavailable ?? '';

    typing.hidden = !(agentTyping || pending);
    typing.replaceChildren(h('span', { class: 'kn-ask__dots', 'aria-hidden': true }, h('i'), h('i'), h('i')), `${typer} is typing…`);

    // The chips: the questions not asked yet, under the welcome or a prewritten answer, while nobody is typing.
    const unasked = suggestions().filter((item) => !item.answered);
    const afterAnswer = last !== undefined && turns.includes(last as LocalMessage);
    const visitorWrote = state?.messages.some((message) => message.author.kind === 'visitor') ?? false;
    chips.hidden = !unasked.length || Boolean(agentTyping || pending) || !(empty || afterAnswer || !visitorWrote);
    chips.replaceChildren(
      ...unasked.map((item) => {
        const chip = h('button', { type: 'button', class: 'kn-ask__starter' }, item.label);
        chip.addEventListener('click', item.run);
        return chip;
      }),
    );

    renderApps();
    renderMenu();

    const hasText = input.value.trim() !== '';
    attr(bar, 'data-has-text', hasText);
    input.hidden = unavailable();
    off.hidden = !unavailable();
    input.tabIndex = open ? 0 : -1;
    send.disabled = !hasText || !client || unavailable();
    send.tabIndex = hasText && open ? 0 : -1;
    const canSuggest = suggestions().length > 0;
    attr(plus, 'aria-disabled', canSuggest ? null : 'true');
    plus.setAttribute('aria-expanded', String(menu && canSuggest));
    attr(plus, 'aria-controls', menu && canSuggest ? `${id}-menu` : null);
    plus.title = canSuggest ? 'Suggested questions' : 'No suggestions now';

    const unread = state?.unread ?? 0;
    launcher.hidden = open;
    launcher.setAttribute('aria-label', unread > 0 ? `${options.title}, ${unread} unread` : options.title);
    badge.hidden = !(unread > 0 && !open);
    badge.textContent = unread > 9 ? '9+' : String(unread);

    // The pill asks about the page while the panel is collapsed.
    pill.setEnabled(options.pill && !open);

    if (open && !reducedMotion()) {
      fresh.forEach((key, index) => log.querySelector(`[data-id="${CSS.escape(key)}"]`)?.animate(RISE, { duration: 380, delay: index * 45, easing: ENTER, fill: 'backwards' }));
    }
    toEnd();
  }

  // ---------- Expand and collapse ----------
  /**
   * The panel grows out of the bar (a clip from the bar's box to its own), or shrinks back into it. The bar is narrow
   * collapsed and as wide as the panel expanded: it glides from its box `before` the change to its box now.
   */
  function morph(direction: 'in' | 'out', before: DOMRect | null): void {
    // From where a morph still playing has got to, so a quick expand and collapse never jumps.
    const from = morphing ? getComputedStyle(surface).clipPath : 'none';
    morphing?.cancel();
    glide?.cancel();
    for (const animation of surface.getAnimations({ subtree: true })) if (animation.id === 'kn-ask-content') animation.cancel();
    surface.toggleAttribute('data-leaving', direction === 'out');
    const s = surface.getBoundingClientRect();
    const after = bar.getBoundingClientRect();
    const rest = direction === 'in' ? (before ?? after) : after;
    const barClip = `inset(${rest.top - s.top}px ${s.right - rest.right}px ${s.bottom - rest.bottom}px ${rest.left - s.left}px round 28px)`;
    const whole = `inset(0px 0px 0px 0px round ${matches(PHONE_QUERY) ? 0 : 20}px)`;
    const calm = reducedMotion();
    const timing: KeyframeAnimationOptions = direction === 'in' ? { duration: 440, easing: 'cubic-bezier(0.32, 1.12, 0.5, 1)' } : { duration: 300, easing: 'cubic-bezier(0.65, 0, 0.35, 1)' };
    const animation = calm
      ? surface.animate([{ opacity: direction === 'in' ? 0 : 1 }, { opacity: direction === 'in' ? 1 : 0 }], { duration: 160, easing: 'ease', fill: 'forwards' })
      : surface.animate([{ clipPath: from !== 'none' ? from : direction === 'in' ? barClip : whole }, { clipPath: direction === 'in' ? whole : barClip }], { ...timing, fill: 'forwards' });
    morphing = animation;
    if (!calm && before && (Math.abs(before.left - after.left) > 0.5 || Math.abs(before.right - after.right) > 0.5)) {
      const d = dock.getBoundingClientRect();
      // One keyframe: it ends where the bar is live, which still moves when focus or the pointer widens it meanwhile.
      glide = bar.animate([{ offset: 0, left: `${before.left - d.left}px`, right: `${d.right - before.right}px` }], timing);
    }
    animation.onfinish = () => {
      if (morphing !== animation) return;
      morphing = null;
      surface.removeAttribute('data-leaving');
      animation.cancel();
    };
    if (calm) return;
    if (direction === 'out') {
      content.animate([{ opacity: 1 }, { opacity: 0, offset: 0.45 }, { opacity: 0 }], { duration: 300, fill: 'forwards', id: 'kn-ask-content' });
      return;
    }
    // The head, then the last few messages and what follows them, rise in one after the other.
    const risers = [head, welcome.hidden ? null : welcome, ...[...log.children].slice(-8), typing.hidden ? null : typing, chips.hidden ? null : chips];
    risers
      .filter((el): el is Element => el !== null)
      .forEach((el, index) => el.animate(RISE, { duration: 420, delay: 90 + index * 40, easing: ENTER, fill: 'backwards', id: 'kn-ask-content' }));
  }

  function focusAfterExpand(target: NonNullable<ExpandOptions['focus']>): void {
    if (target === 'input' && !input.hidden) {
      input.focus({ preventScroll: true });
      input.setSelectionRange(input.value.length, input.value.length);
    } else if (target === 'menu') {
      menuBox.querySelector<HTMLElement>('[role="menuitem"]')?.focus({ preventScroll: true });
    } else {
      title.focus({ preventScroll: true });
    }
  }

  /** The visitor wants the agent: start the conversation (rule 3 of the headless guide: open() while the chat shows). */
  function engage(): void {
    engaged = true;
    if (told || !knock) return;
    told = true;
    echoes++;
    knock.chat.open();
  }

  function expand(expandOptions: ExpandOptions = {}, how: 'visitor' | 'answer' | 'mirrored' = 'visitor'): void {
    const was = open;
    // Pinned before the focus below, so iOS has no page to scroll to the field.
    if (!was) lock = lockPage(root, matches(PHONE_QUERY));
    const before = was ? null : bar.getBoundingClientRect();
    open = true;
    if (expandOptions.draft !== undefined) input.value = expandOptions.draft;
    menu = Boolean(expandOptions.menu) && suggestions().length > 0;
    if (how === 'mirrored') {
      engaged = true;
      told = true;
    } else if (!was && (how === 'visitor' || hasConversation())) {
      // A prewritten answer alone starts no conversation: Knock hears of the visitor when they write.
      engage();
    }
    render();
    focusAfterExpand(expandOptions.focus ?? (expandOptions.menu ? 'menu' : finePointer() ? 'input' : 'title'));
    if (was) return;
    stick = true;
    scroll.scrollTop = scroll.scrollHeight;
    if (!finePointer()) stopKeyboard = followKeyboard(root, dock);
    morph('in', before);
  }

  function collapse({ refocus = true, mirrored = false } = {}): void {
    if (!open) return;
    open = false;
    menu = false;
    // iOS focuses no button it taps: focus on <body> counts as the bar's.
    const focused = document.activeElement;
    const focusInside = !focused || focused === document.body || dock.contains(focused);
    const before = bar.getBoundingClientRect();
    render();
    morph('out', before);
    if (told && !mirrored && knock) {
      echoes++;
      knock.chat.close();
    }
    told = false;
    engaged = false;
    stopKeyboard?.();
    stopKeyboard = null;
    if (lock) unlockPage(lock);
    lock = null;
    // Back to the bar, as a button: never a field, which would bring a phone's keyboard up again.
    if (refocus && focusInside) launcher.focus({ preventScroll: true });
  }

  // ---------- Answers and messages ----------
  function finishPending(): void {
    if (!pending) return;
    window.clearTimeout(pending.timer);
    const { answer } = pending;
    pending = null;
    turns.push({ id: `kn-local-${++turnSeq}`, author: agentPerson(), at: Date.now(), parts: [{ type: 'text', text: typeof answer.answer === 'string' ? answer.answer : '' }], status: 'sent', edited: false, answer: answer.answer });
  }

  function ask(answerId: string): boolean {
    const answer = options.answers?.[answerId];
    if (!answer) {
      console.warn(`[ask-bar] No answer with the id "${answerId}".`);
      return false;
    }
    finishPending();
    if (pillDraft !== null && input.value === pillDraft) input.value = '';
    pillDraft = null;
    if (!open) expand({ focus: finePointer() ? 'input' : 'title' }, 'answer');
    menu = false;
    asked.add(answerId);
    const visitor = state?.messages.find((message) => message.author.kind === 'visitor')?.author ?? VISITOR;
    turns.push({ id: `kn-local-${++turnSeq}`, author: visitor, at: Date.now(), parts: [{ type: 'text', text: answer.question }], status: 'sent', edited: false });
    stick = true;
    pending = { answer, timer: 0 };
    const delay = reducedMotion() ? 0 : options.answerDelay;
    if (delay <= 0) finishPending();
    else
      pending.timer = window.setTimeout(() => {
        finishPending();
        render();
      }, delay);
    render();
    return true;
  }

  /** Sends the visitor's text to the agent. False when nothing was sent: keep the text then. */
  function sendText(text: string): boolean {
    engage();
    if (!client?.send(text)) {
      render();
      return false;
    }
    stick = true;
    render();
    return true;
  }

  // Something else opened or closed the chat (a [data-knock-chat] button, knock.chat.open() elsewhere): follow it,
  // without calling open() or close() again. This bar's own calls come back too; those are skipped.
  function follow(shownNow: boolean): void {
    if (echoes > 0) {
      echoes--;
      return;
    }
    if (shownNow && !open) expand({}, 'mirrored');
    else if (shownNow) told = engaged = true;
    if (!shownNow && open) collapse({ mirrored: true });
  }

  // ---------- Events ----------
  launcher.addEventListener('click', () => expand({ focus: 'input' }));
  collapseButton.addEventListener('click', () => collapse());
  function submit(): void {
    if (!open) {
      expand({ focus: 'input' });
      return;
    }
    if (send.disabled) return;
    if (sendText(input.value)) input.value = '';
    render();
  }
  send.addEventListener('click', submit);
  input.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || event.isComposing || event.shiftKey) return;
    event.preventDefault();
    submit();
  });
  input.addEventListener('input', () => {
    // What the visitor writes goes to the agent: start the conversation now, so it is ready when they send.
    if (input.value.trim() && !engaged) engage();
    render();
  });
  plus.addEventListener('click', () => {
    if (!suggestions().length) return;
    if (!open) {
      expand({ menu: true }, 'answer');
      return;
    }
    menu = !menu;
    render();
    if (menu) focusAfterExpand('menu');
  });
  dock.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    if (menu) {
      event.preventDefault();
      menu = false;
      render();
      plus.focus({ preventScroll: true });
    } else if (open) {
      event.preventDefault();
      collapse();
    }
  });
  menuBox.addEventListener('keydown', (event) => {
    const items = [...menuBox.querySelectorAll<HTMLElement>('[role="menuitem"]')];
    const at = items.indexOf(document.activeElement as HTMLElement);
    const step = ({ ArrowDown: 1, ArrowUp: -1 } as Record<string, number>)[event.key];
    const to = step ? (at + step + items.length) % items.length : event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1 : null;
    if (to === null) return;
    event.preventDefault();
    items[to]?.focus();
  });
  scroll.addEventListener('scroll', () => {
    stick = scroll.scrollTop + scroll.clientHeight >= scroll.scrollHeight - 40;
  });
  const resize = new ResizeObserver(toEnd);
  resize.observe(scroll);

  // A click anywhere else collapses the panel on a wide screen (the phone's sheet covers the page), and closes the
  // suggestions. The page's own ask buttons are kept, or their click would collapse and expand again.
  const KEEP = '[data-knock-ask], [data-knock-chat], [data-knock-chat-link], [data-knock-ask-keep]';
  const onPointerDown = (event: PointerEvent) => {
    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;
    if (menu && !menuBox.contains(target) && !plus.contains(target)) {
      menu = false;
      render();
    }
    if (!open || dock.contains(target) || target.closest(KEEP) || matches(PHONE_QUERY)) return;
    collapse({ refocus: false });
  };
  document.addEventListener('pointerdown', onPointerDown, true);

  // The page's buttons: data-knock-ask="<answer id>" shows that answer.
  const onClick = (event: MouseEvent) => {
    const target = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-knock-ask]') : null;
    if (!target || root.contains(target)) return;
    event.preventDefault();
    ask(target.dataset.knockAsk ?? '');
  };
  document.addEventListener('click', onClick);

  // A button that names a magic link: the chat moves to that link's own conversation, and opens (the bar follows it).
  // Before data-knock-chat's own handler, so its data-knock-send goes to that link too. It stays for this page view.
  const onLinkClick = (event: MouseEvent) => {
    const target = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-knock-chat-link]') : null;
    if (!target || root.contains(target)) return;
    const name = target.dataset.knockChatLink ?? '';
    const magicLinkId = options.links?.[name];
    if (!magicLinkId) {
      console.warn(`[ask-bar] No magic link named "${name}" in links.`);
      return;
    }
    if (!knock) return;
    event.preventDefault();
    knock.chat.open({ magicLinkId });
  };
  document.addEventListener('click', onLinkClick, true);

  render();
  drawLogo(headMark);
  drawLogo(barMark);
  drawLogo(welcomeMark);
  pill.setLabel(options.pillLabel, httpUrl(options.logo));

  return {
    element: root,
    expand: (expandOptions) => expand(expandOptions),
    collapse: () => collapse(),
    ask,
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
      // The visitor wanted the agent before the chat was ready.
      if (engaged && !told) engage();
      render();
    },
    update(next) {
      options = withDefined(options, next);
      drawLogo(headMark);
      drawLogo(barMark);
      drawLogo(welcomeMark);
      pill.setLabel(options.pillLabel, httpUrl(options.logo));
      rows.clear();
      render();
    },
    destroy() {
      if (open) collapse({ refocus: false });
      finishPending();
      clearTapToOpen();
      pill.destroy();
      unsubscribe?.();
      for (const stop of offs.splice(0)) stop();
      resize.disconnect();
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('click', onClick);
      document.removeEventListener('click', onLinkClick, true);
      morphing?.cancel();
      glide?.cancel();
      root.remove();
    },
  };
}
