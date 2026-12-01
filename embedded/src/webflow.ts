/**
 * The embedded chat for a site that loads the Knock tag (Webflow, or any page without a build step): a Div with
 * data-knock-embed, one script, and a JSON config in the page. See README.md, "Webflow".
 */
import { createEmbed, type Embed, type EmbedOptions } from './embed';
import type { KnockChatClient, KnockLike } from './types';

/** This script's own URL, read while it runs: its stylesheet sits next to it. */
const SCRIPT_SRC = document.currentScript instanceof HTMLScriptElement ? document.currentScript.src : '';

export interface PageConfig extends Omit<EmbedOptions, 'test'> {
  /** The magic link the chat runs on. Without it, your Knock tag's own chat link, if Knock set one. */
  magicLinkId?: string;
  /** Knock's test mode: a scripted conversation, nothing goes to Knock, any origin works. A scenario name
   *  (`offline`, `disabled`, `origin-blocked`, `captcha`…) shows that state. */
  test?: boolean | string;
  /** Your company's name, in Knock's own messages (the greeting, the tab a handoff opens). */
  brandName?: string;
  /** The agent's name until the conversation names it. */
  agentName?: string;
  /** Up to 4 suggested first messages, sent to the agent. */
  starters?: string[];
  /** Knock's own words: the tab "Continue on" opens and a booking that fails (developers.knock-ai.com/sdk/chat/how-to). */
  strings?: Record<string, string>;
  /** The visitor's language (BCP 47). Default: the page's <html lang>. */
  locale?: string;
}

interface TagKnock extends KnockLike {
  chat: KnockLike['chat'] & { configure(options: Record<string, unknown>): void };
}
interface TagBeforeChat {
  loadChat?: () => Promise<TagKnock['chat'] | undefined>;
}
declare global {
  interface Window {
    Knock?: unknown;
    KnockEmbedConfig?: PageConfig;
    KnockEmbed?: typeof api;
  }
}

const warn = (message: string) => console.warn(`[embedded-chat] ${message}`);
const merge = (a: PageConfig, b: PageConfig): PageConfig => ({ ...a, ...b, links: { ...a.links, ...b.links }, labels: { ...a.labels, ...b.labels }, strings: { ...a.strings, ...b.strings } });

/**
 * The config: `window.KnockEmbedConfig`, then each JSON block of the page in order (`<script type="application/json"
 * id="knock-embed">` for the whole site, `data-knock-embed-config` for one page). A later block wins, key by key.
 */
function readConfig(): PageConfig | null {
  let config: PageConfig | null = window.KnockEmbedConfig ? { ...window.KnockEmbedConfig } : null;
  for (const el of document.querySelectorAll<HTMLScriptElement>('script#knock-embed, script[data-knock-embed-config]')) {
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
  if (getComputedStyle(document.documentElement).getPropertyValue('--kn-embed-loaded').trim()) return;
  const href = SCRIPT_SRC.replace(/embed(\.min)?\.js(?=$|[?#])/, 'embed.css');
  if (!href || href === SCRIPT_SRC) return;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = href;
  document.head.append(link);
}

function start(config: PageConfig = readConfig() ?? {}): Embed | null {
  api.embed?.destroy();
  const target = document.querySelector<HTMLElement>('[data-knock-embed]');
  if (!target) {
    warn('No element with data-knock-embed on this page: add a Div Block with that custom attribute, and give it a height.');
    return null;
  }
  ensureStyles();
  const { magicLinkId, brandName, agentName, starters, strings, locale, ...look } = config;
  const embed = createEmbed(target, { ...look, test: Boolean(config.test) });
  api.embed = embed;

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
      // Headless: Knock draws nothing and hands the conversation to the embed. Set before the chat loads.
      chat.configure({
        ...(magicLinkId ? { magicLinkId } : {}),
        ...(config.test ? { test: config.test } : {}),
        ...(brandName ? { brandName } : {}),
        ...(agentName ? { agentName } : {}),
        ...(config.logo ? { agentImageUrl: config.logo } : {}),
        ...(starters ? { starters } : {}),
        ...(strings ? { strings } : {}),
        ...(locale ? { locale } : {}),
        headless: (client: KnockChatClient) => embed.connect(window.Knock as TagKnock, client),
      });
      embed.connect(window.Knock as TagKnock);
    }, () => warn('The Knock chat did not load.'));
  };
  if (window.Knock) attach();
  else window.addEventListener('knock:ready', attach, { once: true });
  return embed;
}

const api = { create: createEmbed, start, embed: null as Embed | null };
window.KnockEmbed = api;

// Starts on its own when the page has a config and an element to draw in.
const auto = () => {
  if (readConfig() && document.querySelector('[data-knock-embed]')) start();
};
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', auto, { once: true });
else auto();
