// The Eagle on a page: its fonts and stylesheet, its launcher and its dialog, the Knock chat (headless), then the stage.
// <script type="module" src=".../eagle/src/loader.js"> starts it from the page's JSON config (#knock-eagle).
// From your own code: import { startEagle } from '.../eagle/src/loader.js'.

const BASE = new URL('./', import.meta.url);
const FONTS =
  'https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600&family=Source+Serif+4:ital,opsz,wght@0,8..60,400;0,8..60,600;1,8..60,400&display=swap';

const warn = (message) => console.warn(`[eagle] ${message}`);
let started = null;

/**
 * The config: window.KnockEagleConfig, then each JSON block of the page in order (<script type="application/json"
 * id="knock-eagle"> for the whole site, data-knock-eagle for one page). A later block wins, key by key.
 */
function readConfig() {
  let config = window.KnockEagleConfig ? { ...window.KnockEagleConfig } : null;
  for (const el of document.querySelectorAll('script#knock-eagle, script[data-knock-eagle]')) {
    if (!el.textContent?.trim()) continue;
    try {
      const next = JSON.parse(el.textContent);
      config = { ...config, ...next, links: { ...config?.links, ...next.links } };
    } catch (error) {
      warn(`A config block is not valid JSON: ${String(error)}`);
    }
  }
  return config;
}

/**
 * A button that names a magic link (data-knock-chat-link="sales"): the chat moves to links.sales and opens, and the
 * Eagle follows. The ids come from the config (code), never from the page's markup. It stays for this page view.
 */
function followLinkButtons(links, knock) {
  document.addEventListener('click', (e) => {
    const b = e.target.closest?.('[data-knock-chat-link]');
    if (!b) return;
    const magicLinkId = links?.[b.dataset.knockChatLink];
    if (!magicLinkId) {
      warn(`No magic link named "${b.dataset.knockChatLink}" in links.`);
      return;
    }
    e.preventDefault();
    knock.chat.open({ magicLinkId });
  }, true);
}

function addStyles() {
  for (const href of [FONTS, new URL('eagle.css', BASE).href]) {
    if (document.querySelector(`link[href="${href}"]`)) continue;
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = href;
    document.head.append(link);
  }
}

/** The launcher (the eagle's eye and a label) and the dialog the stage draws into. The stage finds them as it loads. */
function addNodes({ brandName, label }) {
  const launcher = document.createElement('button');
  launcher.type = 'button';
  launcher.className = 'ea-launcher';
  launcher.hidden = true;
  launcher.setAttribute('aria-label', 'Open chat');
  // Static markup only (the eye and its lid). The label is set as text.
  launcher.innerHTML = '<span class="ea-launcher-eye" aria-hidden="true"><img alt=""><span class="ea-lid ea-lid-l"><i></i></span></span><span class="ea-launcher-pill"></span>';
  launcher.querySelector('.ea-launcher-pill').textContent = label ?? `Ask ${brandName}`;
  const root = document.createElement('div');
  root.className = 'ea-root';
  root.hidden = true;
  root.tabIndex = -1;
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-label', `Chat with ${brandName}`);
  document.body.append(launcher, root);
}

/** `window.Knock` once the Knock tag is ready. */
function whenKnock() {
  return new Promise((resolve) => {
    if (window.Knock) resolve(window.Knock);
    else window.addEventListener('knock:ready', () => resolve(window.Knock), { once: true });
  });
}

/**
 * Starts the Eagle once per page.
 * - `client` and `knock`: you have the headless client already (`@knock-ai/sdk`): the Eagle draws it.
 * - Otherwise the Knock tag's chat is loaded headless, on `magicLinkId` (or in `test` mode).
 * - `demo: true`: a scripted conversation of a made-up company, with no Knock at all.
 */
export function startEagle(config = readConfig() ?? {}) {
  started ??= (async () => {
    const brandName = config.brandName ?? 'us';
    addStyles();
    addNodes({ brandName, label: config.label });
    const identity = { brandName: config.brandName, agentName: config.agentName };

    if (config.demo) {
      window.KNOCK_EAGLE = identity.brandName ? identity : null;
      await import('./stage.js');
      return;
    }

    let { client, knock } = config;
    if (!client) {
      const tag = await whenKnock();
      if (typeof tag?.loadChat !== 'function') {
        warn('No Knock tag on this page. Add your Knock tag first.');
        return;
      }
      const chat = await tag.loadChat();
      if (!chat) {
        warn('The Knock chat did not load.');
        return;
      }
      // Headless: Knock draws nothing and hands the conversation over. Set before the chat loads.
      client = await new Promise((resolve) =>
        chat.configure({
          ...(config.magicLinkId ? { magicLinkId: config.magicLinkId } : {}),
          ...(config.test ? { test: true } : {}),
          ...(config.brandName ? { brandName: config.brandName } : {}),
          ...(config.agentName ? { agentName: config.agentName } : {}),
          ...(config.starters ? { starters: config.starters } : {}),
          headless: resolve,
        }),
      );
      knock = window.Knock;
    }
    window.KNOCK_EAGLE = {
      client,
      brandName: config.brandName ?? 'Chat',
      // Until the conversation names its agent, the stage calls it this, else by the brand's name.
      agentName: config.agentName ?? (config.brandName ? undefined : 'AI'),
      test: Boolean(config.test),
      // The stage marks its UI as shown and hidden: the headless rule 3.
      open: () => knock?.chat.open(),
      close: () => knock?.chat.close(),
    };
    await import('./stage.js');
    // Anything else that opens or closes the chat (knock.chat.open() in your code) opens or closes the Eagle. Its own
    // calls come back too: the stage ignores an open while open and a close while closed.
    knock?.on?.('chat:open', () => window.__eagle?.open());
    knock?.on?.('chat:close', () => window.__eagle?.close());
    if (knock && config.links) followLinkButtons(config.links, knock);
  })().catch((error) => {
    console.error('[eagle] did not start', error);
  });
  return started;
}

// Starts on its own when the page has a config.
const auto = () => {
  if (readConfig()) startEagle();
};
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', auto, { once: true });
else auto();
