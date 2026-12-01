/**
 * The Ask bar for a site that loads the Knock tag (Webflow, or any page without a build step): one <script>, one
 * stylesheet, and a JSON config in the page. See README.md, "Webflow".
 */
import { createAskBar, type AskBar, type AskBarAnswer, type AskBarOptions } from './ask-bar';

/** This script's own URL, read while it runs: its stylesheet sits next to it. */
const SCRIPT_SRC = document.currentScript instanceof HTMLScriptElement ? document.currentScript.src : '';
import type { KnockChatClient, KnockLike } from './types';

export interface PageConfig extends Omit<AskBarOptions, 'container'> {
  /** The magic link the chat runs on. Without it, your Knock tag's own chat link, if Knock set one. */
  magicLinkId?: string;
  /** Suggested first messages that go to the agent (up to 4). */
  starters?: string[];
  /** Knock's test mode: a scripted conversation, nothing goes to Knock, any origin works. */
  test?: boolean;
  /** Your company's name, in Knock's messages (the greeting, the tab "Continue on" opens). */
  brandName?: string;
}

/** `window.Knock` once the chat is loaded: the tag's API with `chat` and the chat's events. */
interface TagKnock extends KnockLike {
  chat: KnockLike['chat'] & { configure(options: Record<string, unknown>): void };
}
interface TagBeforeChat {
  loadChat?: () => Promise<TagKnock['chat'] | undefined>;
}

declare global {
  interface Window {
    Knock?: unknown;
    KnockAskBarConfig?: PageConfig;
    KnockAskBar?: typeof api;
  }
}

const warn = (message: string) => console.warn(`[ask-bar] ${message}`);

const merge = (a: PageConfig, b: PageConfig): PageConfig => ({ ...a, ...b, answers: { ...a.answers, ...b.answers }, links: { ...a.links, ...b.links } });

/**
 * The config: `window.KnockAskBarConfig`, then each JSON block of the page in order (`<script type="application/json"
 * id="knock-ask-bar">` for the whole site, `data-knock-ask-bar` for one page). A later block wins, key by key.
 */
function readConfig(): PageConfig | null {
  let config: PageConfig | null = window.KnockAskBarConfig ? { ...window.KnockAskBarConfig } : null;
  for (const el of document.querySelectorAll<HTMLScriptElement>('script#knock-ask-bar, script[data-knock-ask-bar]')) {
    if (!el.textContent?.trim()) continue;
    try {
      config = merge(config ?? {}, JSON.parse(el.textContent) as PageConfig);
    } catch (error) {
      warn(`A config block is not valid JSON: ${String(error)}`);
    }
  }
  return config;
}

/** One script is enough: without the stylesheet on the page, it is added from next to this script. */
function ensureStyles(): void {
  if (getComputedStyle(document.documentElement).getPropertyValue('--kn-ask-loaded').trim()) return;
  const href = SCRIPT_SRC.replace(/ask-bar(\.min)?\.js(?=$|[?#])/, 'ask-bar.css');
  if (!href || href === SCRIPT_SRC) return;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = href;
  document.head.append(link);
}

/**
 * Answers written in the page: an element with `data-knock-answer="<id>"` and `data-knock-question="<question>"`. Its
 * content is the answer (a Webflow Rich Text, or a CMS Collection item). Hide the element on the page.
 * `data-knock-suggest="false"` keeps it out of the suggestions.
 */
function readPageAnswers(): Record<string, AskBarAnswer> {
  const answers: Record<string, AskBarAnswer> = {};
  for (const el of document.querySelectorAll<HTMLElement>('[data-knock-answer]')) {
    const id = el.dataset.knockAnswer?.trim();
    const question = el.dataset.knockQuestion?.trim();
    if (!id || !question) {
      warn('An element with data-knock-answer needs both an id and data-knock-question.');
      continue;
    }
    const answer = document.createDocumentFragment();
    for (const child of el.childNodes) answer.append(child.cloneNode(true));
    answers[id] = { question, answer, suggest: el.dataset.knockSuggest !== 'false' };
  }
  return answers;
}

function start(config: PageConfig = readConfig() ?? {}): AskBar {
  api.bar?.destroy();
  ensureStyles();
  const { magicLinkId, starters, brandName, ...look } = config;
  const bar = createAskBar({ ...look, answers: { ...look.answers, ...readPageAnswers() } });
  api.bar = bar;

  const attach = () => {
    const tag = window.Knock as TagBeforeChat | undefined;
    if (typeof tag?.loadChat !== 'function') {
      warn('No Knock tag on this page, or it loads after this script. Add your Knock tag first.');
      return;
    }
    tag.loadChat().then((chat) => {
      if (!chat) {
        warn('The Knock chat did not load.');
        return;
      }
      // Headless: Knock draws nothing, and gives this bar the conversation. Set before the chat loads.
      chat.configure({
        ...(magicLinkId ? { magicLinkId } : {}),
        ...(starters ? { starters } : {}),
        ...(config.test ? { test: true } : {}),
        // The same name and picture on the agent's replies as on the prewritten answers.
        ...(brandName ? { brandName } : {}),
        ...(config.agentName ? { agentName: config.agentName } : {}),
        ...(config.logo ? { agentImageUrl: config.logo } : {}),
        headless: (client: KnockChatClient) => bar.connect(window.Knock as TagKnock, client),
      });
      bar.connect(window.Knock as TagKnock);
    }, () => warn('The Knock chat did not load.'));
  };
  if (window.Knock) attach();
  else window.addEventListener('knock:ready', attach, { once: true });
  return bar;
}

const api = { create: createAskBar, start, bar: null as AskBar | null };
window.KnockAskBar = api;

// Starts on its own when the page has a config.
const auto = () => {
  if (readConfig()) start();
};
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', auto, { once: true });
else auto();
