# Eagle

A mascot that swoops in over the page and talks with your visitors. The conversation is a caption card next to the eagle's head. Behind it is your Knock AI agent, with everything the Knock chat does: a rep who joins from Slack (a small bird with a headset lands on the eagle's head), a booking button, Continue on Telegram or Slack.

<p align="center">
  <img src="../assets/eagle.gif" alt="The Eagle: the launcher's eye opens the chat, the eagle swoops in, a question gets a booking button" width="720" />
</p>

Plain JavaScript modules, CSS and SVG art. No build step and no dependencies. The browser loads `src/` as it is.

## Contents

- [How it works](#how-it-works)
- [Webflow](#webflow)
- [Any HTML page](#any-html-page)
- [Magic links](#magic-links)
- [With Claude](#with-claude)
- [React](#react)
- [Options](#options)
- [Page attributes](#page-attributes)
- [JavaScript API](#javascript-api)
- [Style it](#style-it)
- [Good to know](#good-to-know)
- [Files](#files)

## How it works

| The visitor | The Eagle | Knock |
|---|---|---|
| Lands on the page | Shows its launcher: the eagle's eye and "Ask Acme". It loads its art on intent (hover, focus, touch) or 3 seconds after the page loads | Loads the chat headless |
| Clicks the launcher, or a `data-knock-chat` button | The eagle swoops in over the page. The page behind it stops scrolling | `open()`: the visitor is identified, the greeting comes |
| Writes | The eagle tilts its head while they type, and thinks while the agent writes | `send()`: your agent answers |
| Gets a booking button | Draws it in the caption card | `resolveAction()` inside the click: the booking page opens |
| A rep joins | A small bird with a headset lands on the eagle's head, and the card shows the rep's name | The rep writes from Slack |
| Presses Esc, or the close button | The eagle flies off | `close()`: replies that come meanwhile count as unread |

On a phone the head sits above the card, and both move up with the keyboard. The top bar has **Pause animation** and **Sound** (off until the visitor turns it on).

## Webflow

You need your Knock tag on the site and a magic link ID from Knock.

**Site settings > Custom code > Footer code.** Paste this, and replace `YOUR_MAGIC_LINK_ID`:

```html
<script type="application/json" id="knock-eagle">
  {
    "magicLinkId": "YOUR_MAGIC_LINK_ID",
    "brandName": "Acme",
    "agentName": "Acme AI"
  }
</script>
<script type="module" src="https://cdn.jsdelivr.net/gh/knock-org/custom-chat-examples@v0.4.0/eagle/src/loader.js"></script>
```

Publish. The eagle's launcher shows at the bottom right of every page.

- **Buttons.** Give any Button or Link Block the custom attribute `data-knock-chat` (Element settings, D). A click opens the eagle. Add `data-knock-send` with a text, such as `I'd like a demo.`, and the eagle also sends it for the visitor.
- **Before it goes live.** Set `"test": true` and remove `magicLinkId`. Knock runs a scripted conversation, sends nothing, and works on `*.webflow.io`. The composer shows a **Test** tag.
- **No Knock yet.** `"demo": true` runs the Eagle's own scripted demo of a made-up company, with no Knock at all. Good for a design review.

The loader adds the stylesheet and two fonts (Geist, Source Serif 4) from Google Fonts, the launcher and the dialog. It loads `stage.js` and the art from its own folder, so the whole `src/` folder must be on the same host.

## Any HTML page

The same as Webflow: your Knock tag first, then the config and the module script. [`examples/webflow.html`](examples/webflow.html) is a complete page. To try it on your computer:

```bash
python3 -m http.server 5179        # from the repo root
# http://localhost:5179/eagle/examples/webflow.html
```

On `localhost`, use test mode (`"test": true`) or the demo (`"demo": true`).

Without the JSON, start it from your own module:

```html
<script type="module">
  import { startEagle } from 'https://cdn.jsdelivr.net/gh/knock-org/custom-chat-examples@v0.4.0/eagle/src/loader.js';
  startEagle({ magicLinkId: 'YOUR_MAGIC_LINK_ID', brandName: 'Acme' });
</script>
```

## Magic links

| You want | Do this |
|---|---|
| The link your Knock tag already has | Leave `magicLinkId` out |
| One link for the whole site | `magicLinkId` in the site-wide config |
| Another link on one page | A second block in that page's custom code: `<script type="application/json" data-knock-eagle>{"magicLinkId": "PRICING_LINK_ID"}</script>`. It wins over the site's block |
| A button for one team ("Talk to sales") | `"links": { "sales": "SALES_LINK_ID" }` in the config, and the custom attribute `data-knock-chat-link` = `sales` on the button |

A button with `data-knock-chat-link` moves the chat to that link's own conversation and opens the Eagle. The chat stays on that link for the rest of the page view. The ids live in the config, never in the page's markup.

## With Claude

[`AGENTS.md`](../AGENTS.md) tells an agent how this repo works. To let Claude embed the Eagle on a Webflow site through the [Webflow MCP server](https://developers.webflow.com/mcp/reference/data/custom-code) (inline site scripts of 2,000 characters at most), use [`embed/eagle.inline.js`](../embed/eagle.inline.js): it imports the loader and starts it with your config. The `src/` folder must be on a public URL: jsDelivr serves this repo only while it is public.

## React

The Eagle draws itself over the page, outside React. Copy `src/` into your app's `public/eagle/`, and start it with the client of `@knock-ai/sdk`:

```ts
import { knock } from '@knock-ai/sdk';

// Once, at app start.
knock.init({
  tagId: 'YOUR_TAG_ID',
  chat: {
    magicLinkId: 'YOUR_MAGIC_LINK_ID',
    headless(client) {
      // Loaded at run time from public/, not bundled: the stage finds its art next to it.
      import(/* @vite-ignore */ '/eagle/loader.js').then(({ startEagle }) => startEagle({ knock, client, brandName: 'Acme', agentName: 'Acme AI' }));
    },
  },
});
```

`knock.chat.open()` and `knock.chat.close()` from your own code open and close the Eagle.

## Options

The keys of the JSON config and of `startEagle()`:

| Option | Default | What it does |
|---|---|---|
| `magicLinkId` | your tag's chat link | The magic link the chat runs on. See [Magic links](#magic-links) |
| `links` | | Named magic links for buttons: `{ "sales": "SALES_LINK_ID" }` |
| `test` | `false` | Knock's test mode, and a **Test** tag in the composer |
| `demo` | `false` | The Eagle's own scripted demo, with no Knock |
| `brandName` | `Chat` | Your company's name: the launcher ("Ask Acme"), the placeholder ("Message Acme…"), the dialog's label, and Knock's own messages |
| `agentName` | the brand's name | The agent's name until the conversation names it |
| `label` | `Ask <brandName>` | The launcher's words |
| `starters` | | Up to 4 first messages, sent to the agent |
| `knock`, `client` | | From `@knock-ai/sdk`: the Eagle draws this client and loads nothing from the tag |

## Page attributes

| Attribute | What it does |
|---|---|
| `data-knock-chat` | A click opens the Eagle |
| `data-knock-send="<text>"` | With it, the Eagle sends that text for the visitor, once per conversation |
| `data-knock-chat-link="<name>"` | Opens the Eagle on the magic link of that name in `links` |
| `data-knock-eagle` | On a `<script type="application/json">`: a config block for one page. It wins over the site's block |

`Knock.chat.open()` and `Knock.chat.close()` (or `knock.chat` in the SDK) open and close the Eagle too.

## JavaScript API

The stage puts its API on `window.__eagle` once it has loaded.

| Call | What it does |
|---|---|
| `__eagle.open({ trigger?, send? })` | Opens the Eagle. `trigger` is the element it swoops from. `send` sends a first message |
| `__eagle.close({ instant? })` | Closes it. `instant` skips the flight |
| `__eagle.send(text)` | Sends a message for the visitor |
| `__eagle.state()` | The stage's state, for debugging |

Query flags for a review: `?calm=1` (reduced motion), `?entrance=swoop|rise|fade`, `?debug=1` (the rig).

## Style it

The colors are variables on `.ea-root`, in [`src/eagle.css`](src/eagle.css):

```css
.ea-root {
  --ea-card: #fbf8f1;      /* the caption card */
  --ea-ink: #17150f;       /* text */
  --ea-muted: #5d584c;
  --ea-brand: #2f45c8;     /* the send button, links, the visitor's bubbles */
  --ea-brand-ink: #fff;
  --ea-brand-tint: #e6e9fa;
  --ea-tab: #17150f;       /* the name tab on the card */
  --ea-tab-ink: #fbf8f1;
}
```

Dark follows the page's `html.dark` class first, then the visitor's system. The eagle itself is SVG art in `src/assets/eagle/`, rigged by `src/assets/rig.json`. `src/art.js` can draw every piece too, when a file is missing.

## Good to know

- **It is a takeover.** While open, the Eagle covers the page, and the rest of the page goes inert. It suits a marketing site's big moment more than an app's side panel. For something quieter, see the [Ask bar](../ask-bar/).
- **Weight.** About 250 KB of modules and 440 KB of SVG art, loaded on intent or after 3 seconds, never before the page shows.
- **Motion.** Only `transform` and `opacity` animate, from one `requestAnimationFrame` loop. With reduced motion on (or **Pause animation**), it fades instead of flying.
- **Safe text.** The agent's and the reps' text is Markdown, drawn as DOM nodes, never as HTML.
- **Fonts.** The loader adds Geist and Source Serif 4 from Google Fonts. To host them yourself, remove the `FONTS` link in `src/loader.js` and load them your way.
- **Not a form.** The composer is not a `<form>`: the Knock tag resubmits every form on the page, which reloaded it on Enter.
- **Its corner.** The launcher sits at the bottom right. Remove any other widget there (on knock-ai.com, the "Need quick help?" card covered it).
- **A tag that already shows Knock's chat.** If Knock turned the chat on in your tag's settings, Knock's own widget may show next to the Eagle. Ask Knock to turn it off in the tag.

## Files

| Path | What it is |
|---|---|
| `src/loader.js` | The entry: config, fonts and styles, the launcher and the dialog, the Knock chat (headless), then the stage |
| `src/stage.js` | The dialog: layout, the caption card, the composer, booking, the keyboard on a phone |
| `src/director.js` | The eagle's poses and moves, cued by the stage |
| `src/live.js` | The live conversation on Knock's headless client |
| `src/brain.js` | The scripted demo (`demo: true`) |
| `src/art.js`, `src/assets/` | The eagle: SVG pieces, the manifest and the rig |
| `src/motion.js`, `src/particles.js`, `src/sound.js` | The animation loop, the feathers, the opt-in sound |
| `src/md.js` | The small Markdown renderer |
| `src/eagle.css` | The styles |
| `examples/webflow.html` | A complete page |
