<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/knock-mark-light.svg" />
    <img src="assets/knock-mark.svg" alt="Knock" width="72" />
  </picture>
</p>

<h1 align="center">Custom chat examples</h1>

<p align="center">Your own chat UI on the Knock agent. Pick an example, make it yours, ship it on any site or app.</p>

<p align="center">
  <a href="LICENSE"><img alt="MIT license" src="https://img.shields.io/badge/license-MIT-3252ff?style=flat-square" /></a>
  <img alt="No dependencies" src="https://img.shields.io/badge/dependencies-0-28807d?style=flat-square" />
  <img alt="Webflow ready" src="https://img.shields.io/badge/Webflow-ready-146ef5?style=flat-square&logo=webflow&logoColor=white" />
  <img alt="React" src="https://img.shields.io/badge/React-18%2B-61dafb?style=flat-square&logo=react&logoColor=black" />
  <a href="https://developers.knock-ai.com/sdk/chat/headless"><img alt="Knock headless chat" src="https://img.shields.io/badge/Knock-headless%20chat-dc5e56?style=flat-square" /></a>
</p>

Knock runs the conversation: your AI agent, a rep who joins from Slack, booking a meeting, Continue on Telegram or Slack. Each example here only draws it, on Knock's [headless chat client](https://developers.knock-ai.com/sdk/chat/headless). Use it on Webflow, on any HTML page, or in a React app.

## Examples

<table>
  <tr>
    <td width="33%" valign="top">
      <a href="ask-bar/"><img src="assets/ask-bar.gif" alt="The Ask bar: the Ask AI pill opens a prewritten answer, then a typed question goes to the Knock agent" width="100%" /></a>
      <h3><a href="ask-bar/">Ask bar</a></h3>
      A prompt bar at the foot of the page that grows into the chat. Buttons on your page open answers you wrote, at once. An "Ask AI" pill floats to any card you mark. What the visitor writes goes to the agent.
    </td>
    <td width="33%" valign="top">
      <a href="embedded/"><img src="assets/embedded.gif" alt="The embedded chat: a booking button, a rep who joins, Continue on Telegram" width="100%" /></a>
      <h3><a href="embedded/">Embedded chat</a></h3>
      The chat inside an element of your page. Everything the Knock chat does: booking, a rep who joins from Slack, Continue on Telegram or Slack with every result, retry, starters.
    </td>
    <td width="33%" valign="top">
      <a href="eagle/"><img src="assets/eagle.gif" alt="The Eagle: a mascot swoops over the page and talks with the visitor" width="100%" /></a>
      <h3><a href="eagle/">Eagle</a></h3>
      A mascot that swoops in over the page and talks with the visitor. The conversation is a caption card next to it. A rep who joins lands on its head as a small bird with a headset.
    </td>
  </tr>
</table>

| | [Ask bar](ask-bar/) | [Embedded chat](embedded/) | [Eagle](eagle/) |
|---|---|---|---|
| Feels like | Calm, part of the page | A chat section of the page | A brand moment, full screen |
| Where | A bar at the foot of the page | Inside a Div you place | Over the whole page |
| Handoff (rep, booking, Telegram, Slack) | Yes | Yes, with every result and the wait | Yes |
| Size | 11 KB script, 4 KB styles (gzip) | 6 KB script, 2 KB styles (gzip) | 250 KB of modules, 440 KB of art, loaded on intent |
| On a site with the Knock tag | One script and a JSON config | A Div, one script and a JSON config | One module script and a JSON config |
| In React | `<AskBar knock={knock} client={client} />` | `<KnockEmbed knock={knock} client={client} />` | `startEagle({ knock, client })` |
| Without Knock | Knock's test mode | Knock's test mode | Knock's test mode, or its own scripted demo |

More examples come here. Each one is a folder with its own README, its source, and a page in `examples/` to try it.

## Use an example

Every example takes the same four steps. Its README has the exact code.

1. **Knock.** Your site loads your Knock tag (or your app installs `@knock-ai/sdk`). You have a magic link ID, and your site's origin is allowed. The [chat guide](https://developers.knock-ai.com/sdk/chat#before-you-start) has the details.
2. **The example.** Add its files and a small JSON config to your pages. In Webflow: **Site settings > Custom code**.
3. **Your buttons.** Any element with `data-knock-chat` opens the chat, in every example, and `data-knock-send="…"` also sends a first message for the visitor. Each example adds its own attributes.
4. **Test mode.** Set `"test": true` in place of `magicLinkId` to try it anywhere, `localhost` and `*.webflow.io` included. Knock runs a scripted conversation and sends nothing. Remove it before you publish.

### On Webflow

Both examples were tested on a live Webflow site (knock-ai.com, with its Knock tag, its styles and its CSP), injected the way a designer pastes them. What that test found, and what to do:

- **Paste, no build.** The code goes in **Site settings > Custom code** (or a page's custom code). Buttons and cards get their behavior from **Custom attributes** in the Element settings panel. No Webflow app, no export.
- **Webflow's global styles stay out.** Each example resets the tags inside it, so "All buttons", "All paragraphs" and "All H2" styles do not reach it. It takes the site's font.
- **Remove the old chat first.** A Knock widget or chat that is already on the page can sit in the same corner. On knock-ai.com the "Need quick help?" card covered the Eagle's launcher.
- **One behavior per button.** Put `data-knock-ask` or `data-knock-chat` on an element with no click behavior of its own (no Webflow interaction, no other widget). Both would run.
- **No `<form>` in the examples.** The Knock tag rewrites and resubmits every form on the page, so a chat composer in a `<form>` reloaded the page on Enter. The composers here are not forms.
- **Hosting.** Webflow does not host scripts. Load the files from jsDelivr (a public repo), from your own host, or (the Ask bar) paste them inline.
- **Magic links.** With no `magicLinkId`, the chat uses your Knock tag's own link. One page can set its own link with a second config block in that page's custom code, and a button can open the chat on a named link (`data-knock-chat-link`). Each example's README has the table.

### With Claude

- **Customize.** [`AGENTS.md`](AGENTS.md) (and `CLAUDE.md`, which loads it) gives an agent the rules and the recipes: colors, answers, magic links, a new example. Point Claude Code at this repo and ask in plain words.
- **Embed through the Webflow MCP.** The [Webflow MCP server](https://developers.webflow.com/mcp/reference/data/custom-code) adds inline site scripts of **2,000 characters at most**, and scripts only: no `<link>`, no JSON block. [`embed/`](embed/) has one script per example that fits (804 characters for the Ask bar, 756 for the embedded chat, 504 for the Eagle): the config, then a loader from a public URL. Long answers go in the Designer. Webflow's own API also takes a hosted script, with an SRI hash.
- **What it needs.** A public URL for the files. While this repo is private, jsDelivr cannot serve it, so neither the MCP route nor the CDN links work yet.

## How the examples talk to Knock

```text
 Your page                         Knock tag or @knock-ai/sdk               Knock
┌───────────────────────┐        ┌──────────────────────────┐        ┌────────────────────┐
│ the example's UI      │ ◄────  │ headless client          │ ◄────► │ your AI agent      │
│  draws getState()     │ state  │  getState(), subscribe() │        │ reps in Slack      │
│  calls send(),        │ ─────► │  send(), resolveAction() │        │ booking, Telegram  │
│  chat.open()/close()  │        │                          │        │                    │
└───────────────────────┘        └──────────────────────────┘        └────────────────────┘
```

- **Headless.** The example sets `headless` in the chat's options before the chat loads. Knock then draws nothing and downloads no UI, only the conversation.
- **One contract.** Every example follows the [rules of the headless client](https://developers.knock-ai.com/sdk/chat/headless#the-rules): `open()` when the UI shows the chat, `close()` when it hides it, draw from `getState()` and again in `subscribe()`, call `resolveAction()` inside the click, and never insert the agent's text as HTML.
- **No dependencies.** Plain JavaScript or TypeScript, and CSS. React versions wrap the same code.

## Make your own

Start from the example closest to what you want, or from nothing:

1. Read the [headless guide](https://developers.knock-ai.com/sdk/chat/headless). Its types are copied in [`ask-bar/src/types.ts`](ask-bar/src/types.ts).
2. Make a folder: `README.md`, the source, and `examples/` with a page that runs in test mode.
3. Draw every part type (`text`, `image`, `actions`, `joined`) and skip the ones you do not know. Show the starters, the typing, a retry for a failed message, and the apps of Continue on.
4. Add a row to the table above.

## Hosting

- **jsDelivr.** A public GitHub repo is on jsDelivr at no cost: `https://cdn.jsdelivr.net/gh/knock-org/custom-chat-examples@<tag>/<path>`. Use a tag, never a branch, so a page never changes under you.
- **Your own host.** Copy the example's files to any static host. Webflow's own asset hosting does not take scripts.
- **Inline.** The Ask bar also builds a paste-in copy for Webflow's custom code fields: [`ask-bar/dist/paste/`](ask-bar/dist/paste/).

## Work on this repo

```bash
python3 -m http.server 5179        # from the repo root
# http://localhost:5179/ask-bar/examples/webflow.html
# http://localhost:5179/embedded/examples/webflow.html
# http://localhost:5179/eagle/examples/webflow.html
```

In the example pages, put your tag ID in the Knock tag's URL and set `"test": true`. The Ask bar and the embedded chat have a build: `npm install && npm run build` in their folder. Its `dist/` is in git, so a tag on jsDelivr serves it. The Eagle has no build: its `src/` is what the browser loads.

## Links

- [Knock chat guide](https://developers.knock-ai.com/sdk/chat)
- [Build your own chat UI (headless)](https://developers.knock-ai.com/sdk/chat/headless)
- [Chat playground](https://developers.knock-ai.com/chat): Knock's own chat in every look, and the Ask bar and the Eagle live

## License

[MIT](LICENSE). Icons from [Lucide](https://lucide.dev) (ISC).

<details>
<summary>Who knocked?</summary>

```text
                         /
               _____,uuquL,__
            _\d888888888888888Uo/
         ,u8888888888888888888888Uu,
       /d88888_---888888888~~~--8888bL
      _d88888-~88888888888888888888888b/
     |B888888888UP8888888888P""T8888888b,
    d8BB8888888"   T88888888    |88888888L
  /|B8BB8888888:    88TTJTT8L   |888888888;
 /|BWBB88888888b,__u8Ld@@@LJ8buq8::::::888|\   ,uuqdBBW|
  dWW8B888:::::888UU88LTTTuUT""T8:::::88WBBL,udWBBWW88"
 |8B8B8B88::::::8"    ````      d88888888BB8BB8BBB8boT
/|WWB88WW888::888b     __,_    |888888888BW8B88bb8PT"
 |WB8BB88888888888b;  TUUUTT`_q888888888bbbbbo8T"
 8B88W8|WB88888888888pu;,,uud8888888888bbo8T/`
|WBWB8B|WWWB88888888888888888888888888bboo`
|WWWB8B|BW8BWWBBWB88B8B8888B88888888bbbbb|
|BWB8BB\8BWWB8BWW8WB88B88W88888bbbbbbbooo(
|8BWBWBW888BBW8BBB8888888888888bbbbboooP,
 TBWB88888888W8BBBW888888888b8bbbbboooT
  T88bbbb88888WB888b8bb88888bbbbboooP"
    \`` `\"TUBBB888bbbb888888bboU"//
            |BBBB8bboP",UBBB88bo|
            |WB8W88b|   |WBB88bb|
           .dWWB88bo|   |8W88bbbbL
           `TTTUUPTT`    "TTPUPTT"
```

</details>
