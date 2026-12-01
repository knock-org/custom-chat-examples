# AGENTS.md

Instructions for an AI agent (Claude Code, Cursor, Codex) that customizes, embeds or extends these examples. People read `README.md`; this file is the short version for agents.

## What this repo is

Chat UIs for the Knock agent, drawn on Knock's headless chat client. Knock runs the conversation; an example only draws it.

| Folder | What it is | Build |
|---|---|---|
| `ask-bar/` | Prompt bar + prewritten answers + "Ask AI" pill. TypeScript in `src/`, built files in `dist/` | `cd ask-bar && npm install && npm run build` |
| `embedded/` | The chat inside a page element, the whole headless contract (handoff included). TypeScript in `src/`, built files in `dist/` | `cd embedded && npm install && npm run build` |
| `eagle/` | Mascot takeover. Plain ES modules and SVG art in `src/` | None: `src/` is what the browser loads |
| `embed/` | One-script embeds (under 2,000 characters) for Webflow's MCP or any custom code field | None |

## Rules

1. **Rebuild and commit `dist/`** after any change in `ask-bar/src/` or `embedded/src/`. jsDelivr serves `dist/` from a git tag. Run `npm run typecheck` and `npm run build`, one at a time.
   `types.ts`, `markdown.ts` and `dom.ts` are the same in both `src/` folders, so each example stands alone: change both.
2. **No `<form>` for a composer.** The Knock tag resubmits every form on the page, which reloads it. Send on the button's click and on Enter (skip `isComposing`).
3. **Never insert chat text as HTML.** Agent and rep text is Markdown: render it to DOM nodes (`ask-bar/src/markdown.ts`, `eagle/src/md.js`). Answers written in the site's own page (`data-knock-answer`) may be copied as nodes.
4. **Headless rules** (developers.knock-ai.com/sdk/chat/headless): set `headless` before the chat loads; `chat.open()` when the UI shows, `chat.close()` when it hides; draw from `getState()` and in `subscribe()`; call `resolveAction()` directly in the click.
5. **Magic link ids come from config, never from markup.** A button names a link (`data-knock-chat-link="sales"`); the id is in the config's `links`. This follows the Knock chat's own rule.
6. **No dependencies.** Plain TypeScript/JavaScript and CSS. The React wrapper only wraps the core.
7. **Test in Knock's test mode** (`"test": true`): it needs no magic link and no allowed origin, and sends nothing.

## Recipes

**Change the look (Ask bar).** Override the CSS variables on `.kn-ask` (`--kn-ask-accent`, `--kn-ask-surface`, `--kn-ask-fg`, `--kn-ask-radius`, …; full list in `ask-bar/README.md`, "Style it"). Put the override in the site's own CSS, not in `dist/`. Dark: `"theme": "dark"` or `"auto"`.

**Change the look (Eagle).** Override the `--ea-*` variables on `.ea-root` (`eagle/README.md`, "Style it"). The art is SVG in `eagle/src/assets/eagle/`.

**Add or change a prewritten answer (Ask bar).** Short ones: `answers` in the config, `{ "<id>": { "question": "…", "answer": "Markdown" } }`. Long ones: a hidden element in the page with `data-knock-answer="<id>"` and `data-knock-question="…"` (a Webflow Rich Text, or a CMS item). A button opens it with `data-knock-ask="<id>"`; a card gets the pill with `data-knock-about="<subject>"` and `data-knock-about-answer="<id>"`.

**Magic links.**
- Site default: `magicLinkId` in the site-wide config. Leave it out to use the Knock tag's own chat link.
- One page: a second config block on that page only, `<script type="application/json" data-knock-ask-bar>{"magicLinkId":"…"}</script>` (Eagle: `data-knock-eagle`). It wins over the site's block, key by key.
- One button: `links: { "sales": "<id>" }` in the config, and `data-knock-chat-link="sales"` on the button. The chat moves to that link's own conversation for the rest of the page view.

**Embed on Webflow by hand.** Site settings > Custom code > Footer code: the config block and the script (each example's README, "Webflow"). Buttons: Custom attributes in the Element settings panel.

**Embed on Webflow with the Webflow MCP.** The MCP adds inline site scripts of 2,000 characters at most, and scripts only (no `<link>`, no JSON block). Use `embed/ask-bar.inline.js`, `embed/embedded.inline.js` (plus a `data-knock-embed` Div in the Designer) or `embed/eagle.inline.js`: fill in the config, keep it under 2,000 characters (long answers go in the Designer), then `add_inline_site_script` and publish. The Ask bar script adds its own stylesheet. Needs the files on a public URL: jsDelivr works only while this repo is public.

**Add an example.** A new folder with `README.md`, its source, and `examples/` with a page that runs in test mode. Follow the rules above, then add it to the table in `README.md`.

## Check your change

```bash
python3 -m http.server 5179   # from the repo root
# open http://localhost:5179/ask-bar/examples/webflow.html or eagle/examples/webflow.html
# in the page: your Knock tag ID in the tag URL, and "test": true in the config
```
