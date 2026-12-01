# Embedded chat

The Knock chat inside an element of your page: a pricing section, a contact page, a sidebar. It draws the whole headless contract, so everything the Knock chat does works here:

- Your AI agent, with Markdown replies, images and **booking buttons**.
- **A rep who joins** from your team's Slack: "Sam Rivera joined the conversation", then the rep's messages with their name and picture.
- **Continue on Telegram or Slack**: the buttons, "Waiting for you on Telegram…" until the visitor arrives there (kept across a reload), "Continued on Telegram" as the way back, and every result of a tap (blocked by the browser, no longer offered, failed).
- Starters, typing, a message that failed with **Retry**, an edited message, a chat that is off or reconnecting.

<p align="center">
  <img src="../assets/embedded.gif" alt="The embedded chat: a starter gets a booking button, a rep joins, and the visitor continues on Telegram" width="520" />
</p>

One script of 6 KB and a stylesheet of 2 KB (gzip). No dependencies.

## Contents

- [How it works](#how-it-works)
- [Webflow](#webflow)
- [Magic links](#magic-links)
- [With Claude](#with-claude)
- [React](#react)
- [Options](#options)
- [Page attributes](#page-attributes)
- [Style it](#style-it)
- [Good to know](#good-to-know)
- [Files](#files)

## How it works

| The visitor | The embed | Knock |
|---|---|---|
| Scrolls the chat into view (a third of it on screen) | Shows the greeting and the starters | `open()`: the visitor is identified, the greeting comes |
| Writes, or picks a starter | Draws the message, typing, the reply | `send()` |
| Gets a booking button | Draws it. A click books (or says it could not) | `resolveAction()`, inside the click |
| Asks for a person | Draws "joined", then the rep's messages | The rep writes from Slack |
| Taps **Continue on Telegram** | "Waiting for you on Telegram…", then "Continued on Telegram" in the header | `resolveAction()`: opens the app, sends the recap there |
| Scrolls away, or switches tabs | Nothing to see | `close()`: new replies count as unread until the chat is in view again |
| Clicks a `data-knock-chat` button | Scrolls into view and puts the cursor in the field | Knock's attribute: `open()`, and `data-knock-send` sends a first message |

## Webflow

You need your Knock tag on the site.

1. **Where the chat goes.** Add a **Div Block** where you want the chat, give it a height (for example 600px), and the custom attribute `data-knock-embed` (Element settings, D). The chat fills it.
2. **The code.** **Site settings > Custom code > Footer code** (or the page's own custom code):

   ```html
   <script type="application/json" id="knock-embed">
     {
       "magicLinkId": "YOUR_MAGIC_LINK_ID",
       "brandName": "Acme",
       "agentName": "Acme AI",
       "title": "Acme",
       "starters": ["What does Acme do?", "Can I see a demo?"]
     }
   </script>
   <script src="https://cdn.jsdelivr.net/gh/knock-org/custom-chat-examples@v0.5.0/embedded/dist/embed.js" defer></script>
   ```

   The script adds its own stylesheet. To avoid a flash of the unstyled chat, also add `<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/knock-org/custom-chat-examples@v0.5.0/embedded/dist/embed.css">` to the Head code.
3. **Buttons.** `data-knock-chat` scrolls to the chat, and `data-knock-send="I'd like a demo."` also sends that message for the visitor.
4. **Before it goes live.** `"test": true` in place of `magicLinkId`: Knock runs a scripted conversation (a booking button, a rep who joins, Telegram and Slack), sends nothing, and works on `*.webflow.io`. A scenario name shows a state: `"test": "disabled"` (the chat is off), `"offline"`, `"captcha"`.

No CDN, or a strict Content Security Policy: paste [`dist/paste/head.html`](dist/paste/head.html) into Head code and [`dist/paste/footer.html`](dist/paste/footer.html) into Footer code instead.

## Magic links

| You want | Do this |
|---|---|
| The link your Knock tag already has | Leave `magicLinkId` out |
| One link for the whole site | `magicLinkId` in the site-wide config |
| Another link on one page | A second block in that page's custom code: `<script type="application/json" data-knock-embed-config>{"magicLinkId": "PRICING_LINK_ID"}</script>`. It wins over the site's block |
| A button for one team ("Talk to sales") | `"links": { "sales": "SALES_LINK_ID" }` in the config, and `data-knock-chat-link` = `sales` on the button |

The ids live in the config, never in the page's markup. A link button moves the chat to that link's own conversation for the rest of the page view.

## With Claude

[`AGENTS.md`](../AGENTS.md) tells an agent how this repo works. To embed through the [Webflow MCP server](https://developers.webflow.com/mcp/reference/data/custom-code) (inline site scripts of 2,000 characters at most, scripts only): add the `data-knock-embed` Div in the Designer, then [`embed/embedded.inline.js`](../embed/embedded.inline.js) with `add_inline_site_script`.

## React

Copy `src/` into your app and import `embed.css` once:

```tsx
import { knock } from '@knock-ai/sdk';
import { KnockEmbed } from './embedded/react';
import './embedded/embed.css';

// Once, at app start: setKnockChat and useKnockChat are the small store in ask-bar/examples/react.tsx.
knock.init({ tagId: 'YOUR_TAG_ID', chat: { magicLinkId: 'YOUR_MAGIC_LINK_ID', headless: setKnockChat } });

export function ContactPage() {
  const chat = useKnockChat();
  return <KnockEmbed knock={knock} client={chat} title="Acme" style={{ height: 600 }} />;
}
```

## Options

| Option | Default | What it does |
|---|---|---|
| `magicLinkId` | your tag's chat link | The magic link the chat runs on (Webflow and HTML; in React, `knock.init`) |
| `links` | | Named magic links for `data-knock-chat-link` buttons |
| `test` | `false` | Knock's test mode, or a scenario name |
| `brandName`, `agentName` | | Your company's name in Knock's own messages, and the agent's name until the conversation names it |
| `starters` | | Up to 4 suggested first messages |
| `title`, `subtitle` | the agent's name, `AI agent. A teammate can join.` | The header |
| `logo` | a sparkle | A square image over `https`: the header, and the agent's picture |
| `theme` | `light` | `light`, `dark` or `auto` |
| `labels` | English | The embed's words, by key (`placeholder`, `continueOn`, `waiting`, `joined`, `notSent`… see `LABELS` in `src/embed.ts`). `{app}` and `{name}` are filled in |
| `strings`, `locale` | | Knock's own words (the tab a handoff opens, a booking that fails) and the visitor's language |

## Page attributes

| Attribute | On | What it does |
|---|---|---|
| `data-knock-embed` | a Div with a height | The chat draws here (the first one on the page) |
| `data-knock-chat` | any element | Scrolls to the chat, and focuses its field |
| `data-knock-send="<text>"` | with `data-knock-chat` | Knock sends it for the visitor, once per conversation |
| `data-knock-chat-link="<name>"` | any element | Opens the chat on the magic link of that name in `links` |
| `data-knock-embed-config` | a `<script type="application/json">` | A config block for one page |

## Style it

```css
.kn-embed {
  --kn-embed-accent: #ff5a1f;     /* send, links, booking buttons, typing dots */
  --kn-embed-accent-fg: #ffffff;
  --kn-embed-surface: #ffffff;
  --kn-embed-raised: #f3f4f6;
  --kn-embed-line: #e5e7eb;
  --kn-embed-fg: #0f1222;
  --kn-embed-muted: #6b7080;
  --kn-embed-tint: #fff1ea;       /* the visitor's bubbles */
  --kn-embed-radius: 16px;
  --kn-embed-font: inherit;
}
```

Every part has a `kn-embed__…` class. The embed resets Webflow's global styles inside it and takes the site's font.

## Good to know

- **When it starts.** The conversation starts when the chat first comes into view, not on page load: a visitor who never scrolls to it starts nothing.
- **Unread.** The embed tells Knock it is hidden while it is out of view or the tab is in the background, so Knock counts unread replies the way it does for a closed chat.
- **One per page.** It draws in the first `data-knock-embed` element. One visitor has one conversation per magic link.
- **Not a form.** The composer is not a `<form>`: the Knock tag resubmits every form on the page, which reloaded it.
- **Safe text.** Agent and rep text is Markdown drawn as DOM nodes, never as HTML.
- **No other chat on the page.** Use it instead of the Ask bar, the Eagle or Knock's own widget, not next to them: they would share one conversation.

## Files

| Path | What it is |
|---|---|
| `src/embed.ts` | The chat: thread, parts, booking, joined, Continue on and its results, the composer, open and close by visibility |
| `src/webflow.ts` | The `<script>` entry: config, page blocks, the Knock tag's chat (headless), the stylesheet |
| `src/react.tsx` | `<KnockEmbed>` for React |
| `src/markdown.ts`, `src/dom.ts`, `src/types.ts` | The same helpers as `ask-bar/src` (each example stands alone) |
| `src/embed.css` | The styles |
| `dist/` | `embed.js`, `index.js`, `react.js`, `embed.css`, `paste/`, `types/` |
| `examples/webflow.html` | A complete page |
