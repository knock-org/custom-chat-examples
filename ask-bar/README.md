# Ask bar

A prompt bar at the foot of your page that grows into the Knock chat. It mixes two things:

- **Prewritten answers.** A button on your page (`data-knock-ask="pricing"`) opens the bar with its question and your answer. The answer shows at once, and nothing goes to the agent.
- **The agent, in full.** What the visitor writes goes to your Knock AI agent, with everything the Knock chat does: a rep who joins from Slack, booking a meeting, Continue on Telegram or Slack.
- **"Ask AI" on anything.** Mark a card, a pricing row or a feature with `data-knock-about`. On hover, an "Ask AI" pill floats to its corner. A click opens its prewritten answer, or fills a question about it for the agent.

<p align="center">
  <img src="../assets/ask-bar.gif" alt="The Ask bar: the Ask AI pill glides across cards and opens a prewritten answer, then a typed question goes to the Knock agent and a teammate joins" width="820" />
</p>

One script of 11 KB and a stylesheet of 4 KB (gzip). No dependencies. It draws itself on the page, over your content, and leaves your layout alone.

## Contents

- [How it works](#how-it-works)
- [Webflow](#webflow)
- [The Ask AI pill](#the-ask-ai-pill)
- [No CDN: paste it inline](#no-cdn-paste-it-inline)
- [Magic links](#magic-links)
- [With Claude](#with-claude)
- [Any HTML page](#any-html-page)
- [React](#react)
- [Options](#options)
- [Page attributes](#page-attributes)
- [JavaScript API](#javascript-api)
- [Style it](#style-it)
- [Good to know](#good-to-know)
- [Files](#files)

## How it works

| The visitor | The bar | Knock |
|---|---|---|
| Clicks a button with `data-knock-ask="pricing"` | Expands, shows the question and, after a short "typing…", your answer. Shows the other questions as chips | Nothing. No conversation starts |
| Picks a prewritten question from the chips or from **+** | Shows that answer | Nothing |
| Hovers a `data-knock-about` element, clicks **Ask AI** | Opens its prewritten answer, or fills "Tell me about …" in the field. Nothing is sent | Nothing |
| Writes in the bar | Starts the conversation at the first key, so it is ready when they send | `open()`: the visitor is identified, the greeting comes |
| Sends | Draws the message, the reply, a rep who joins, booking buttons, Continue on Telegram or Slack | `send()`: your agent answers |
| Clicks the collapsed bar | Expands | `open()`, as any chat would |
| Clicks a button with `data-knock-chat` | Follows the chat: it expands | Knock's own attribute: `open()`, and `data-knock-send` sends a first message |
| Presses Esc, clicks outside, or the arrow | Collapses | `close()`: replies that come meanwhile show as a badge on the bar |

On a phone the panel is a sheet over the whole screen, the page behind it stops scrolling, and the bar stays above the keyboard.

## Webflow

You need your Knock tag on the site (a site that uses Knock has it), and a magic link ID from Knock. A Webflow designer needs no code beyond the paste in step 1.

### 1. Paste the code

**Site settings > Custom code > Footer code**. Paste this, and replace `YOUR_MAGIC_LINK_ID`:

```html
<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/knock-org/custom-chat-examples@v0.4.0/ask-bar/dist/ask-bar.css" />
<script type="application/json" id="knock-ask-bar">
  {
    "magicLinkId": "YOUR_MAGIC_LINK_ID",
    "title": "Ask Acme",
    "agentName": "Acme AI",
    "brandName": "Acme",
    "placeholder": "Ask Acme anything…",
    "logo": "https://example.com/logo-square.png",
    "answers": {
      "pricing": {
        "question": "How does pricing work?",
        "answer": "Acme is priced **per seat**, billed yearly.\n- **Starter**: up to 5 seats\n- **Growth**: unlimited seats"
      },
      "crm": {
        "question": "Which CRMs do you support?",
        "answer": "**HubSpot** and **Salesforce**. See the [integrations](https://example.com/integrations)."
      }
    }
  }
</script>
<script src="https://cdn.jsdelivr.net/gh/knock-org/custom-chat-examples@v0.4.0/ask-bar/dist/ask-bar.js" defer></script>
```

Publish. The bar shows at the foot of every page.

- To put the bar on some pages only, paste it in **Page settings > Custom code > Before `</body>` tag** of those pages.
- Answers are [Markdown](#markdown): `**bold**`, `[links](https://…)`, `` `code` ``, and lines that start with `- `. `\n` is a new line in JSON.

### 2. Point buttons at answers

Select a Button or a Link Block. In the **Element settings** panel (D), under **Custom attributes**, add:

| Name | Value |
|---|---|
| `data-knock-ask` | `pricing` |

The value is the id of an answer: a key of `answers`, or an answer written in the page (step 3). A click opens the bar with that answer. Use a `#` link or no link: the bar stops the click from going anywhere.

For a button that goes straight to the agent ("Book a demo", "Talk to sales"), use Knock's own attributes instead:

| Name | Value |
|---|---|
| `data-knock-chat` | (empty) |
| `data-knock-send` | `I'd like a demo.` |

The bar opens, and Knock sends that message for the visitor, once per conversation.

### 3. Write answers in the Designer (optional)

Long answers are easier to write in Webflow than in JSON. Add a **Div Block** with a **Rich Text** inside, set the Div Block to **Display: none**, and give it two custom attributes:

| Name | Value |
|---|---|
| `data-knock-answer` | `security` |
| `data-knock-question` | `Is my data secure?` |

The bar copies the Div Block's content as the answer, with your site's own text styles. Headings, lists, links and images work.

**From the CMS.** Make a Collection (for example "Answers") with a Question field and a Rich Text field. Put a hidden **Collection List** on the page, and on its Collection Item set `data-knock-answer` to the item's Slug and `data-knock-question` to its Question (Webflow lets a custom attribute take a CMS field). Each item becomes an answer, and a button with `data-knock-ask="<slug>"` opens it.

Add `data-knock-suggest="false"` to keep an answer out of the suggestions: then only its button opens it.

### 4. Add the Ask AI pill (optional)

On a card, a feature or a pricing row, add:

| Name | Value |
|---|---|
| `data-knock-about` | `lead routing` |
| `data-knock-about-answer` | `routing` (optional: the id of a prewritten answer) |

Hover the element: the pill floats to its top corner, and a stroke goes around it. With `data-knock-about-answer`, a click on the pill opens that answer. Without it, the pill fills "Tell me about lead routing." in the field, and the visitor sends it to the agent. The element's own click and link stay as they are. See [The Ask AI pill](#the-ask-ai-pill).

### 5. Check it before it goes live

Set `"test": true` and remove `magicLinkId`. Knock's test mode runs a scripted conversation, sends nothing to Knock, and works on any domain, also on `*.webflow.io`. The header shows a **Test** tag. Remove `test` before you publish.

## The Ask AI pill

<p align="center">
  <img src="../assets/ask-ai-pill.png" alt="The Ask AI pill on the corner of a card, with a stroke around the card" width="620" />
</p>

| Attribute | What it does |
|---|---|
| `data-knock-about="<subject>"` | The pill shows on this element. Its click fills `pillQuestion` with the subject |
| `data-knock-about-answer="<id>"` | The pill's click opens this prewritten answer instead |
| `data-knock-ask-zone` | On a section: between its things, the pill trails the pointer, and it glides from thing to thing. Without a zone it shows only on a thing |

- **With a mouse**, the pill appears where the pointer is and floats to the thing's corner. It waits there while the pointer is on the thing or on the pill.
- **On a touch screen**, a long press on the thing brings the pill. The tap that ends the press does not follow the thing's link.
- **While the panel is open**, the pill is off.
- `"pill": false` turns it off. `pillLabel` and `pillQuestion` change its words, for example `"pillQuestion": "What is {subject}?"`.

## Magic links

The chat runs on one magic link at a time. Each link has its own conversation, and Knock routes and attributes the lead by it.

| You want | Do this |
|---|---|
| The link your Knock tag already has | Leave `magicLinkId` out |
| One link for the whole site | `magicLinkId` in the site-wide config |
| Another link on one page | A second config block in that page's custom code: `<script type="application/json" data-knock-ask-bar>{"magicLinkId": "PRICING_LINK_ID"}</script>`. It wins over the site's block, key by key. Answers and links merge |
| A button for one team ("Talk to sales") | `"links": { "sales": "SALES_LINK_ID" }` in the config, and the custom attribute `data-knock-chat-link` = `sales` on the button |

A button with `data-knock-chat-link` moves the chat to that link's own conversation and opens the bar. Add `data-knock-chat` and `data-knock-send` to it as well, and that first message goes to that link. The chat stays on that link for the rest of the page view. The ids live in the config, never in the page's markup: the same rule as the Knock chat itself, so a page can only pick among the links you set.

## With Claude

[`AGENTS.md`](../AGENTS.md) tells an agent how this repo works: the rules, and recipes for colors, answers, magic links and embedding. Point Claude Code at the repo and ask in plain words ("make the bar orange and add an answer about SSO").

To let Claude embed the bar on a Webflow site through the [Webflow MCP server](https://developers.webflow.com/mcp/reference/data/custom-code): the MCP adds **inline site scripts of 2,000 characters at most**, and only scripts (no `<link>`, no JSON block). [`embed/ask-bar.inline.js`](../embed/ask-bar.inline.js) is that script: the config, then the Ask bar's script, which adds its own stylesheet. Keep long answers in the Designer (`data-knock-answer`), not in the inline script. The script must be on a public URL: jsDelivr serves this repo only while it is public.

## No CDN: paste it inline

`dist/paste/head.html` and `dist/paste/footer.html` are the same stylesheet and script inside a `<style>` and a `<script>` tag. Use them when the site cannot load jsDelivr (a strict Content Security Policy, no third-party scripts), or while this repository is private (jsDelivr serves public repositories only).

1. Paste `head.html` into **Site settings > Custom code > Head code**.
2. Paste your JSON config, then `footer.html`, into **Footer code**.

Each file is under Webflow's 50,000 characters per field. A new version means a new paste.

## Any HTML page

The same as Webflow: your Knock tag first, then the code from [step 1](#1-paste-the-code). [`examples/webflow.html`](examples/webflow.html) is a complete page. To try it on your computer, build and serve this folder:

```bash
npm install && npm run build
python3 -m http.server 5179
# open http://localhost:5179/examples/webflow.html
```

On `localhost`, use test mode (`"test": true`), or ask Knock to allow `http://localhost:5179`.

Without the JSON, start it from your own script:

```html
<script src="…/ask-bar.js" defer></script>
<script>
  addEventListener('DOMContentLoaded', () => {
    KnockAskBar.start({ magicLinkId: 'YOUR_MAGIC_LINK_ID', title: 'Ask Acme', answers: { /* … */ } });
  });
</script>
```

## React

Copy `src/` into your app (here as `./ask-bar`), import `ask-bar.css` once, and give the bar the headless client of `@knock-ai/sdk`:

```tsx
import { knock } from '@knock-ai/sdk';
import { AskBar } from './ask-bar/react';
import './ask-bar/ask-bar.css';

// Once, at app start. setKnockChat() and useKnockChat() (a tiny store) are in examples/react.tsx.
knock.init({
  tagId: 'YOUR_TAG_ID',
  chat: { magicLinkId: 'YOUR_MAGIC_LINK_ID', agentName: 'Acme AI', headless: setKnockChat },
});

export function App() {
  const chat = useKnockChat();
  return (
    <>
      <button data-knock-ask="pricing">How does pricing work?</button>
      <AskBar knock={knock} client={chat} title="Ask Acme" answers={ANSWERS} />
    </>
  );
}
```

[`examples/react.tsx`](examples/react.tsx) is the complete file. `<AskBar>` renders nothing in place: it draws itself on `<body>`. Render it once. Its `ref` is the [JavaScript API](#javascript-api), so `ref.current.ask('pricing')` works from your own handlers.

## Options

The keys of the JSON config, of `KnockAskBar.start()` and the props of `<AskBar>`:

| Option | Default | What it does |
|---|---|---|
| `magicLinkId` | your tag's chat link | The magic link the chat runs on. See [Magic links](#magic-links). (Webflow and HTML only. In React, set it in `knock.init`.) |
| `links` | | Named magic links for buttons: `{ "sales": "SALES_LINK_ID" }`. See [Magic links](#magic-links) |
| `test` | `false` | Knock's test mode, and a **Test** tag in the header |
| `answers` | `{}` | The prewritten answers, by id: `{ question, answer, suggest? }`. `answer` is Markdown, or in JavaScript a DOM node |
| `starters` | | Up to 4 first messages that go to the agent, shown after the prewritten questions (Webflow and HTML only. In React, set it in `knock.init`.) |
| `title` | `Ask AI` | The panel's title, and the bar's label for screen readers |
| `subtitle` | `Our AI agent answers. A teammate can join.` | The line under the title |
| `placeholder` | `Ask anything…` | The field's placeholder |
| `welcomeTitle`, `welcomeText` | `Ask us anything.`, `Pick a question, or write your own.` | The empty panel |
| `agentName` | `AI` | The name on the prewritten answers. The Webflow script also gives it to Knock, so the agent's replies carry the same name |
| `brandName` | | Your company's name in Knock's own messages, such as the greeting (Webflow and HTML only) |
| `logo` | a sparkle | A square image over `https`: on the bar, in the header and as the agent's picture |
| `theme` | `light` | `light`, `dark`, or `auto` (follows the visitor's system) |
| `answerDelay` | `700` | How long "typing…" shows before a prewritten answer, in ms. `0`: at once |
| `pill` | `true` | The [Ask AI pill](#the-ask-ai-pill) on `data-knock-about` elements |
| `pillLabel` | `Ask AI` | The pill's words |
| `pillQuestion` | `Tell me about {subject}.` | The question the pill fills in. `{subject}` is the element's `data-knock-about` |

## Page attributes

| Attribute | On | What it does |
|---|---|---|
| `data-knock-ask="<id>"` | any element | A click opens that prewritten answer |
| `data-knock-answer="<id>"` | a hidden element | Its content is an answer |
| `data-knock-question="<text>"` | the same element | The answer's question. Required |
| `data-knock-suggest="false"` | the same element | Keeps the answer out of the suggestions |
| `data-knock-chat` | any element | Knock's attribute: opens the chat, and the bar follows |
| `data-knock-send="<text>"` | with `data-knock-chat` | Knock sends it for the visitor, once per conversation |
| `data-knock-ask-keep` | any element | A click on it does not collapse the bar |
| `data-knock-about="<subject>"` | any element | The Ask AI pill shows on it |
| `data-knock-about-answer="<id>"` | with `data-knock-about` | The pill opens that answer |
| `data-knock-ask-zone` | a section | The pill trails the pointer between its things |
| `data-knock-chat-link="<name>"` | any element | Opens the chat on the magic link of that name in `links` |
| `data-knock-ask-bar` | a `<script type="application/json">` | A config block for one page. It wins over the site's block |

## JavaScript API

The Webflow script puts the API on `window.KnockAskBar`. The bar it started is `KnockAskBar.bar`.

| Call | What it does |
|---|---|
| `bar.ask(id)` | Opens a prewritten answer. `false` when there is no such id |
| `bar.expand({ draft?, menu?, focus? })` | Expands the bar. `draft` fills the field and is never sent. `menu` opens the suggestions |
| `bar.collapse()` | Collapses it |
| `bar.update(options)` | Changes options: texts, answers, logo, theme |
| `bar.connect(knock, client)` | Gives the bar the Knock chat. The Webflow script and `<AskBar>` do this for you |
| `bar.destroy()` | Removes the bar |
| `KnockAskBar.create(options)` | A bar of your own, not connected to Knock until you call `connect` |
| `KnockAskBar.start(config)` | What the script does on its own with the JSON config |

## Style it

The bar takes your site's font. Change its colors with these variables, in your own CSS (in Webflow: an Embed, or the Head code):

```css
.kn-ask {
  --kn-ask-accent: #ff5a1f;      /* send button, links, the typing dots */
  --kn-ask-accent-fg: #ffffff;   /* text on the accent */
  --kn-ask-surface: #ffffff;     /* the bar and the panel */
  --kn-ask-raised: #f3f4f6;      /* hovers, chips, code */
  --kn-ask-line: #e5e7eb;        /* hairlines */
  --kn-ask-fg: #0f1222;          /* text */
  --kn-ask-muted: #6b7080;       /* secondary text */
  --kn-ask-tint: #fff1ea;        /* the visitor's bubbles */
  --kn-ask-radius: 20px;         /* the panel's corners */
  --kn-ask-z: 9999;              /* above your navbar */
  --kn-ask-font: inherit;
}
.kn-ask[data-theme='dark'] { /* the same variables for dark */ }
```

Every part has a `kn-ask__…` class (`kn-ask__bar`, `kn-ask__head`, `kn-ask__bubble`, `kn-ask__starter`…) for anything the variables do not reach. The bar resets the global styles of buttons, paragraphs and headings inside it, so Webflow's "All buttons" and "All paragraphs" styles stay outside. An answer written in the page keeps its own classes, so a Webflow Rich Text keeps your site's text styles.

## Good to know

- **The agent does not see the prewritten answers.** They live on the page only. When the visitor writes after reading one, the agent gets their message, not the answer before it.
- **The greeting.** Knock sends its greeting when the conversation starts, which is when the visitor starts to write. After a prewritten answer, it shows between that answer and the visitor's message.
- **The bar follows the chat.** Anything that opens or closes the Knock chat (a `data-knock-chat` button, `Knock.chat.open()`) expands or collapses the bar.
- **Not a form.** The composer is not a `<form>`: the Knock tag resubmits every form on the page, which reloaded it on Enter. Keep it that way if you change the markup.
- **A tag that already shows Knock's chat.** If Knock turned the chat on in your tag's settings, Knock's own widget may show next to the bar. Ask Knock to turn it off in the tag: this script loads the chat itself.
- **Safe text.** The agent's and the reps' text is drawn as DOM nodes, never as HTML. Links open in a new tab and must be `https`, `http` or `mailto`.
- **Accessibility.** The pill is a mouse and touch shortcut: everything it does, a button with `data-knock-ask` or the bar does too. The panel is a dialog, the thread is a live log, Esc collapses, and the suggestions are a menu you can walk with the arrow keys. With reduced motion on, the bar fades instead of morphing.

### Markdown

Prewritten answers and the agent's replies understand a small part of Markdown, enough for a chat:

```text
**bold**, [a link](https://example.com), `code`
- a bullet
# a heading line (drawn as a plain line)
```

## Files

| Path | What it is |
|---|---|
| `src/ask-bar.ts` | The bar: drawing, the expand and collapse morph, the prewritten answers, the calls to Knock |
| `src/webflow.ts` | The `<script>` entry: reads the JSON and the page's answers, waits for the Knock tag, loads the chat headless |
| `src/react.tsx` | `<AskBar>` for React |
| `src/pill.ts` | The Ask AI pill: the spring that trails the pointer, the stroke around the thing, the long press |
| `src/mobile.ts` | The phone sheet: page lock, keyboard, touch scrolling |
| `src/markdown.ts` | The small Markdown renderer (DOM nodes, no HTML) |
| `src/types.ts` | The headless client's types, from the Knock docs |
| `src/ask-bar.css` | The styles |
| `dist/` | Built files: `ask-bar.js` (the script), `index.js` and `react.js` (ES modules), `ask-bar.css`, `paste/` (both inline, for Webflow), `types/` |
| `examples/` | `webflow.html` (a full page) and `react.tsx` |

Build with `npm run build`, check types with `npm run typecheck`.
