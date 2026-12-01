// The stage: the takeover dialog, its layout (side on desktop, stacked on a phone), the caption card that is a window
// onto the real role="log", the composer, choices and booking, and the demo brain. Visuals go to the director as cues.
// Like the director, it moves its long-lived elements (the caption card, its scroll, the type-out) only from the one
// loop in motion.js; short-lived nodes (a chip, a new booking card) get one Web Animation at birth.

import * as A from './art.js';
import { IDENTITY, PEOPLE, COPY, OPENER_CHIPS, SLOT_DAYS, slotById, fmtClock, fmtSlotRange, TZ, INTENT,
  makeMessage, makeConversation, isPristine, claimOnce, createRunner } from './brain.js';
import { renderMarkdown } from './md.js';
import * as sound from './sound.js';
import { createFeathers } from './particles.js';
import { createDirector, POSE } from './director.js';
import { createMotion, writer, lerp, shownOp } from './motion.js';
import { createLiveRunner, renderParts } from './live.js'; // knock: the live path on a KnockChatClient

// knock: the page's options, set before this module loads. Without a client the scripted demo runs as before.
const CFG = globalThis.KNOCK_EAGLE ?? null;
const LIVE = !!CFG?.client; // knock
if (CFG?.brandName) Object.assign(IDENTITY, { brandName: CFG.brandName, placeholder: `Message ${CFG.brandName}…` }); // knock
// knock: until the conversation names its agent, the live agent goes by the page's agent name, else the brand's
const agentName = CFG?.agentName ?? (LIVE ? CFG.brandName : null);
if (agentName) { IDENTITY.agentName = agentName; PEOPLE.tally.name = agentName; } // knock

const Q = new URLSearchParams(location.search);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const h = (tag, cls, ...kids) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  for (const k of kids) if (k != null) n.append(k);
  return n;
};
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* storage blocked */ } },
};
const ICON = {
  close: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  pause: '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>',
  sound: '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/></svg>',
  send: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M5 12l7-7 7 7"/></svg>',
  check: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
};

/* ------------------------------------------------------------------ flags */
const reduceMQ = matchMedia('(prefers-reduced-motion: reduce)');
const finePointer = matchMedia('(pointer: fine)').matches;
const flags = {
  paused: store.get('eagle-live:paused') === '1',
  qaCalm: Q.get('calm') === '1',
  slow: 1,
  debug: Q.get('debug') === '1',
  entrance: ['swoop', 'rise', 'fade'].includes(Q.get('entrance')) ? Q.get('entrance') : null,
  lite: Q.get('lite') === '1',
  offline: false,
  failNext: false,
};
const calm = () => reduceMQ.matches || flags.paused || flags.qaCalm;
const slow = () => flags.slow;
const t = (ms) => ms * flags.slow;
const motion = createMotion({ slow });
const r2 = (v) => Math.round(v * 100) / 100;
const r3 = (v) => Math.round(v * 1000) / 1000;
const r4 = (v) => Math.round(v * 10000) / 10000;

/* ------------------------------------------------------------------ art */
const svgUrl = (svg) => URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
async function loadImg(url) {
  const img = new Image();
  img.decoding = 'async';
  img.src = url;
  await img.decode();
  return img;
}
function rasterize(img, w, hgt, canvas = document.createElement('canvas'), { blur = 0 } = {}) {
  canvas.width = Math.round(w);
  canvas.height = Math.round(hgt);
  const c = canvas.getContext('2d');
  c.clearRect(0, 0, canvas.width, canvas.height);
  if (blur && 'filter' in c) c.filter = `blur(${blur}px)`;
  c.drawImage(img, 0, 0, canvas.width, canvas.height);
  if (blur && 'filter' in c) c.filter = 'none';
  return canvas;
}
/** The art is cut by its own rectangle at the shoulders. Fading that cut out means it can never show as a hard seam. */
function featherEdges(canvas) {
  const c = canvas.getContext('2d'), w = canvas.width, hh = canvas.height, f = Math.round(w * 0.085);
  c.save();
  c.globalCompositeOperation = 'destination-out';
  for (const [x0, x1] of [[0, f], [w, w - f]]) {
    const gr = c.createLinearGradient(x0, 0, x1, 0);
    gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(0.25, 'rgba(0,0,0,.9)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = gr;
    c.fillRect(Math.min(x0, x1), 0, f, hh);
  }
  c.restore();
}
const art = { ready: null, heroImg: null, rig: A.RIG, heroView: A.HERO_VIEW, beakView: A.BEAK_VIEW, manifest: null, timings: {}, parts: {} };
/** The head's pieces (spec 0.0): the manifest lists each as an SVG file drawn by tools/build_art.mjs from art.js.
    A piece the manifest does not list, or that fails to load, is drawn from art.js in the page instead. */
const PART_SVG = {
  hero: () => A.heroSVG(), iris: A.irisSVG, lid: A.lidSVG, 'low-lid': A.lowLidSVG, 'brow-l': () => A.browSVG(1), 'brow-r': () => A.browSVG(-1),
  jaw: A.jawSVG, bill: A.billSVG, 'launcher-eye': A.eyeCropSVG, 'flight-body': A.flightBodySVG, 'flight-wing-l': () => A.flightWingSVG(1), 'flight-wing-r': () => A.flightWingSVG(-1),
};
/** The build id that index.html carries (tools/stamp.mjs): every file the page fetches is versioned with it. */
const BUILD = document.querySelector('meta[name="eagle-build"]')?.content ?? '';
const BASE = new URL('./', import.meta.url); // knock: assets resolve from this module's folder, not from the page's URL
const vq = (url) => { const u = new URL(url, BASE).href; return BUILD ? `${u}?v=${BUILD}` : u; }; // knock: absolute from BASE
const EYE_FILE = vq('assets/eagle/launcher-eye.svg');
async function loadPart(name) {
  const path = art.manifest?.art?.files?.[name]?.path && vq(art.manifest.art.files[name].path);
  if (path) { try { return { url: path, img: await loadImg(path) }; } catch { /* drawn below */ } }
  const url = svgUrl(PART_SVG[name]());
  return { url, img: await loadImg(url).catch(() => null) };
}
function initEye() {
  if (art.eye) return;
  art.eye = EYE_FILE;
}
/** The dialog's own font faces. A browser fetches a face only when text first uses it, and the page's fonts swap in when
    they arrive (display=swap). Left alone, the first caption was set in the fallback serif and set again, re-wrapped, when
    Source Serif arrived, and once more at the first bold word. Asked for here (on intent, at idle or on the click), so
    every face is in long before the first text shows. Not awaited: the chat opens on time without them. */
const DIALOG_FACES = ['400 18px "Source Serif 4"', '600 18px "Source Serif 4"', 'italic 400 18px "Source Serif 4"', '400 16px Geist', '500 15px Geist', '600 15px Geist'];
function prepareFonts() {
  if (!document.fonts?.load) return Promise.resolve([]);
  return Promise.allSettled(DIALOG_FACES.map((f) => document.fonts.load(f, 'Aa1 \u2019\u2026\u2014')));
}
/** Everything the open needs. Starts on intent or at idle; the chat opens on time whether or not it has finished. */
function prepareArt() {
  if (art.ready) return art.ready;
  art.fonts = prepareFonts();
  art.ready = (async () => {
    try { art.manifest = await (await fetch(vq('assets/manifest.json'), { cache: 'no-cache' })).json(); } catch { art.manifest = null; }
    initEye();
    const t0 = performance.now();
    const names = ['hero', 'iris', 'lid', 'low-lid', 'brow-l', 'brow-r', 'jaw', 'bill', 'flight-body', 'flight-wing-l', 'flight-wing-r'];
    const loaded = await Promise.all(names.map(loadPart));
    names.forEach((n, i) => { art.parts[n] = loaded[i]; });
    art.heroImg = art.parts.hero.img;
    art.flight = {};
    for (const [k, n] of [['wingL', 'flight-wing-l'], ['wingR', 'flight-wing-r'], ['body', 'flight-body']]) if (art.parts[n].img) art.flight[k] = rasterize(art.parts[n].img, 1600, 900);
    // small and blurred: scaled up to the window it is a soft shape, so it can cross the page without strobing
    art.shadow = rasterize(await loadImg(svgUrl(A.shadowSVG())), 160, 90, undefined, { blur: 6 });
    art.bird = svgUrl(A.birdSVG());
    art.birdWing = svgUrl(A.birdWingSVG());
    art.headset = svgUrl(A.headsetSVG());
    art.note = svgUrl(A.noteSVG());
    art.featherSprites = A.FEATHER_KINDS.map(([kind, seed]) => ({ kind, url: svgUrl(A.featherSVG(kind, seed)) }));
    await Promise.all([art.bird, art.headset, ...art.featherSprites.map((f) => f.url)].map((u) => loadImg(u).catch(() => null)));
    art.timings.prepareMs = Math.round(performance.now() - t0);
    return art;
  })();
  return art.ready;
}
let heroDrawnAt = 0;
function drawHero() {
  if (!art.heroImg || !els.hero) return;
  const S = geom.S;
  if (heroDrawnAt && Math.abs(S - heroDrawnAt) / heroDrawnAt < 0.12) return;
  const t0 = performance.now();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const V = art.heroView;
  const w = (V.w / 1000) * S, hh = (V.h / 1000) * S;
  const k = Math.min(dpr, 2600 / w);
  rasterize(art.heroImg, w * k, hh * k, els.hero);
  featherEdges(els.hero);
  heroDrawnAt = S;
  art.timings.heroRasterMs = Math.round(performance.now() - t0);
}

/* ------------------------------------------------------------------ DOM */
const root = document.querySelector('.ea-root');
const page = document.getElementById('page');
const launcher = document.querySelector('.ea-launcher');
const els = {};
function build() {
  const pct = (v) => `${(v * 100).toFixed(3)}%`;
  const R = art.rig, V = art.heroView, B = art.beakView;
  root.innerHTML = '';
  els.scrim = h('div', 'ea-scrim');
  els.shadow = h('div', 'ea-shadow');
  els.fxBack = h('div', 'ea-fx ea-fx-back');
  els.swoop = h('div', 'ea-swoop');
  els.headBox = h('div', 'ea-head');
  els.fxFront = h('div', 'ea-fx ea-fx-front');
  els.col = h('div', 'ea-col');
  els.topbar = h('div', 'ea-topbar');
  els.fly = h('div', 'ea-fly');
  els.state = h('div', 'ea-state');
  els.status = h('div', 'ea-sr');
  els.status.setAttribute('role', 'status');
  for (const n of [els.scrim, els.shadow, els.fxBack, els.swoop, els.headBox, els.fxFront, els.fly, els.state]) n.setAttribute('aria-hidden', 'true');
  root.append(els.scrim, els.shadow, els.fxBack, els.swoop, els.headBox, els.fxFront, els.col, els.topbar, els.fly, els.state, els.status);

  // the head: lift (the pose) > pose (looking and gestures, one transform) > breath (a CSS loop)
  const wrap = (cls, parent) => { const n = h('div', cls); parent.append(n); return n; };
  els.lift = wrap('ea-lift', els.headBox);
  els.pose = wrap('ea-pose', els.lift);
  els.breath = wrap('ea-breath', els.pose);
  els.hero = h('canvas', 'ea-hero');
  Object.assign(els.hero.style, { left: pct(V.x / 1000), top: pct(V.y / 1000), width: pct(V.w / 1000), height: pct(V.h / 1000) });
  const place = (n, v) => Object.assign(n.style, { left: pct(v.x / 1000), top: pct(v.y / 1000), width: pct(v.w / 1000), height: pct(v.h / 1000) });
  const img = (cls, part) => { const n = h('img', cls); n.alt = ''; n.decoding = 'sync'; if (art.parts[part]?.url) n.src = art.parts[part].url; return n; };
  const P = A.headParts();
  // each eye: the iris (moves to look), and over it, clipped to the eye, the lower lid, the upper lid and the third eyelid
  const eye = (side, v) => {
    const n = h('div', `ea-eye ea-eye-${side}`);
    place(n, v);
    const iris = img('ea-iris', 'iris');
    const lids = h('div', 'ea-lid', img('ea-lowlid', 'low-lid'), img('ea-ulid', 'lid'), h('i', 'ea-nict'));
    n.append(iris, lids);
    return { n, iris, low: lids.children[0], up: lids.children[1], nict: lids.children[2] };
  };
  const eL = eye('l', P.iris.view), eR = eye('r', P.iris.viewR);
  Object.assign(els, { irisL: eL.iris, irisR: eR.iris, lowL: eL.low, lowR: eR.low, upL: eL.up, upR: eR.up, lidL: eL.nict, lidR: eR.nict });
  els.browL = img('ea-brow ea-brow-l', 'brow-l'); place(els.browL, P.browL.view);
  els.browR = img('ea-brow ea-brow-r', 'brow-r'); place(els.browR, P.browR.view);
  els.beak = h('div', 'ea-beak');
  place(els.beak, B);
  els.jaw = img('ea-jaw', 'jaw');
  els.jaw.style.transformOrigin = `50% ${((A.JAW_HINGE - B.y) / B.h * 100).toFixed(2)}%`;
  els.bill = img('ea-bill', 'bill');
  els.beak.append(els.jaw, els.bill);
  els.arcs = h('div', 'ea-arcs', h('i'), h('i'), h('i'));
  els.headsetWrap = h('div', 'ea-headset-wrap');
  if (art.headset) { const img = h('img'); img.alt = ''; img.src = art.headset; els.headsetWrap.append(img); }
  els.notes = h('div', 'ea-notes');
  for (let i = 0; i < 3; i++) { const img = h('img'); img.alt = ''; img.src = art.note; els.notes.append(img); }
  els.birdWrap = h('div', 'ea-bird-wrap');
  els.birdFly = wrap('ea-bird-fly', els.birdWrap);
  els.birdSquash = wrap('ea-bird-squash', els.birdFly);
  const face = wrap('ea-bird-face', els.birdSquash);
  for (const cls of ['ea-bw ea-bw-l', 'ea-bw ea-bw-r']) { const img = h('img', cls); img.alt = ''; img.src = art.birdWing; face.append(img); }
  { const img = h('img'); img.alt = ''; img.src = art.bird; face.append(img); }
  els.rig = h('div', 'ea-rig');
  for (const [n, [x, y]] of Object.entries({ crown: R.crown, eyeL: R.eyeL, eyeR: R.eyeR, mouth: R.mouth, beakTip: R.beakTip, pivot: R.pivot, perch: R.perch, earL: R.earL, earR: R.earR })) {
    const dot = h('i'); dot.dataset.n = n; Object.assign(dot.style, { left: pct(x), top: pct(y) }); els.rig.append(dot);
  }
  { const [x0, y0, x1, y1] = R.beakBox; const b = h('b'); Object.assign(b.style, { left: pct(x0), top: pct(y0), width: pct(x1 - x0), height: pct(y1 - y0) }); els.rig.append(b); }
  { const b = h('b'); Object.assign(b.style, { left: 0, top: 0, width: '100%', height: '100%' }); els.rig.append(b); }
  els.breath.append(els.hero, eL.n, eR.n, els.browL, els.browR, els.beak, els.arcs, els.headsetWrap, els.notes, els.birdWrap, els.rig);

  // the shadow (one element)
  if (art.shadow) { art.shadow.className = 'ea-shadow-img'; art.shadow.style.cssText = 'width:100%;height:100%;display:block'; els.shadow.append(art.shadow); }

  // the column. The card is a layout box (card) holding a clip (its bottom edge) and a mover (its top edge),
  // so its visible size changes with two transforms and nothing is laid out or painted while it does.
  els.cardWrap = h('div', 'ea-cardwrap');
  els.cardWrap.inert = true; // until the first line is said
  // the card's shadow, in three pieces that are only ever moved: the top of a 100 px box (follows the card's top edge),
  // its bottom (follows the bottom edge) and a 4 px slice of its sides stretched between them. A shadow that is
  // scaled as a whole changes shape with the scale, and jumped each time the card's layout box caught up.
  els.cardShadow = h('div', 'ea-card-shadow');
  els.cardShadow.setAttribute('aria-hidden', 'true');
  els.shT = h('div', 'ea-sh ea-sh-t', h('i'));
  els.shM = h('div', 'ea-sh ea-sh-m', h('i'));
  els.shB = h('div', 'ea-sh ea-sh-b', h('i'));
  els.cardShadow.append(els.shT, els.shM, els.shB);
  els.card = h('section', 'ea-card');
  els.card.setAttribute('aria-label', 'Conversation');
  els.tail = h('div', 'ea-tail');
  els.tail.setAttribute('aria-hidden', 'true');
  els.tail.innerHTML = '<svg width="34" height="30" viewBox="0 0 34 30" aria-hidden="true"><path d="M34,0 L0,15 L34,30 Z"/></svg>';
  els.cardClip = h('div', 'ea-card-clip');
  els.cardMove = h('div', 'ea-card-move');
  els.cardBg = h('div', 'ea-card-bg');
  els.log = h('div', 'ea-log');
  Object.assign(els.log, { tabIndex: 0 });
  els.log.setAttribute('role', 'log');
  els.log.setAttribute('aria-live', 'polite');
  els.log.setAttribute('aria-label', `Conversation with ${IDENTITY.agentName}`);
  els.items = h('div', 'ea-items');
  els.spacer = h('div', 'ea-spacer');
  els.spacer.setAttribute('aria-hidden', 'true');
  els.log.append(els.items, els.spacer);
  els.tab = h('div', 'ea-tab');
  els.tab.setAttribute('aria-hidden', 'true');
  els.earlier = h('button', 'ea-pill ea-earlier', 'Earlier messages');
  els.latest = h('button', 'ea-pill ea-latest', 'Latest');
  els.more = h('button', 'ea-pill ea-more', 'More ↓');
  for (const b of [els.earlier, els.latest, els.more]) b.type = 'button';
  els.cardMove.append(els.cardBg, els.log, els.tab, els.earlier, els.latest, els.more);
  els.cardClip.append(els.cardMove);
  els.card.append(els.cardClip);
  els.cardWrap.append(els.cardShadow, els.tail, els.card);
  els.composer = h('div', 'ea-composer'); // not a <form>: a page script that catches every submit (the Knock tag's link replacer) would reload the page
  els.input = h('textarea');
  Object.assign(els.input, { rows: 1, placeholder: IDENTITY.placeholder, enterKeyHint: 'send' });
  els.input.setAttribute('aria-label', `Message ${IDENTITY.brandName}`);
  els.sendBtn = h('button', 'ea-send');
  els.sendBtn.type = 'button';
  els.sendBtn.setAttribute('aria-label', 'Send');
  els.sendBtn.innerHTML = ICON.send;
  // knock: the page's chat is in test mode (the playground's always is): say so in the composer, as Knock's widget does
  els.composer.append(els.input, ...(CFG?.test ? [h('span', 'ea-test', 'Test')] : []), els.sendBtn);
  els.col.append(els.cardWrap, els.composer);

  // the top bar: Pause animation, Sound, Close
  const tb = (label, icon) => { const b = h('button'); b.type = 'button'; b.setAttribute('aria-label', label); b.title = label; b.innerHTML = icon; els.topbar.append(b); return b; };
  els.pauseBtn = tb('Pause animation', ICON.pause);
  els.soundBtn = tb('Sound', ICON.sound);
  els.closeBtn = tb('Close chat', ICON.close);
  syncToggles();
  wireColumn();
}

/* ------------------------------------------------------------------ layout */
let geom = null;
const probe = document.createElement('div');
probe.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top) 0 env(safe-area-inset-bottom)';
document.body.append(probe);
// knock: while a keyboard is up, `band` is what the visitor still sees of the window (the visual viewport), top and
// bottom in the stage's px. A phone shrinks only the visual viewport for its keyboard and iOS pans it to the focused
// field, while the stage stays fixed to the layout viewport, so everything that is not behind the keyboard goes in the band.
let keyboardOpen = false, band = null;
const KB_K = 0.56, KB_K_MIN = 0.32, KB_CARD_MIN = 120; // knock: the head's scale while typing, smaller on a short band so the card keeps two lines
// knock: every position is in the stage's own px. While its keyboard is up iOS can answer innerHeight with the visual
// viewport's height while the fixed stage keeps the layout viewport's, so the stage measures itself (innerHeight while hidden)
const stageHeight = () => root.clientHeight || window.innerHeight;
// knock: the stage's height while none of its fields has focus: the keyboard check, the stage's choices (placement,
// short, no head) and the head's size use it, so a keyboard never changes them
let restH = 0;
const fieldFocused = () => { const f = document.activeElement; return !!f?.matches?.('textarea, input') && root.contains(f); };
function restHeight() {
  if (!restH || !fieldFocused()) restH = stageHeight();
  return restH;
}
/** The part of the head above the ground line in the `eyes` pose: crown to just under the eyes. */
const EYES_SHOW = A.RIG.eyeL[1] + A.RIG.eyeRadius[1] + 0.012;
function computeGeom() {
  const W = window.innerWidth, H = stageHeight(), Hr = restHeight(); // knock: Hr for the choices and the head's size
  const ps = getComputedStyle(probe);
  const safeT = parseFloat(ps.paddingTop) || 0, safeB = parseFloat(ps.paddingBottom) || 0;
  const forced = matchMedia('(forced-colors: active)').matches;
  const side = W >= 1024 && W / Hr >= 1.2;
  const g = { W, H, place: side ? 'side' : 'stacked', short: Hr < 560, noHead: Hr < 420 || forced };
  const kb = keyboardOpen ? band : null; // knock
  if (side) {
    const S = Math.min(Hr, 0.66 * W);
    Object.assign(g, { S, boxX: 0.4 * W - S / 2, boxY: H - 0.86 * S });
    g.colW = clamp(0.34 * W, 400, 520);
    g.colX = W - Math.max(40, 0.04 * W) - g.colW;
    g.composerH = 56; g.composerBottom = 40;
    const captionBottom = H - 40 - 56 - 12;
    g.lineMax = 0.46 * H; g.tallMax = captionBottom - 88;
    g.cardBottom = { line: H - captionBottom, tall: H - captionBottom };
    g.lift = { gone: H - g.boxY + 0.03 * S, eyes: H - EYES_SHOW * S - g.boxY, kb: { dy: 0, k: 1 } };
    g.tb = { top: 24, right: 24 };
    if (kb) { // knock: a tablet's keyboard: the column sits above it, and the head moves with the band
      const captionBottomK = kb.bottom - 12 - 56 - 12;
      g.composerBottom = H - kb.bottom + 12;
      g.cardBottom.kb = H - captionBottomK;
      g.kbMax = Math.max(0, captionBottomK - (kb.top + 88));
      g.tb.top += kb.top;
      g.boxY += kb.top;
    }
  } else {
    const S = Math.min(1.48 * W, 0.7 * Hr);
    Object.assign(g, { S, boxX: (W - S) / 2, boxY: H - 0.82 * S });
    g.colX = 12; g.colW = W - 24;
    g.composerH = 52; g.composerBottom = 12 + safeB;
    const composerTop = H - g.composerBottom - 52;
    const captionTop = safeT + 12 + 44 + 8;
    const eyesBoxY = composerTop - 8 - EYES_SHOW * S;
    const crownFull = g.boxY + 0.08 * S, crownEyes = eyesBoxY + 0.08 * S;
    g.lift = { gone: H - g.boxY + 0.03 * S, eyes: eyesBoxY - g.boxY, kb: { dy: 0, k: 1 } };
    g.lineMax = crownFull - 8 - captionTop; g.tallMax = crownEyes - 8 - captionTop;
    g.cardBottom = { line: H - (crownFull - 8), tall: H - (crownEyes - 8) };
    if (g.short) { g.cardBottom.line = g.cardBottom.tall; g.lineMax = Math.min(g.lineMax, g.tallMax); }
    g.tb = { top: safeT + 12, right: 12 };
    if (kb) { // knock: the top bar, the card, the head's eyes and the composer, top to bottom inside the band
      const top = kb.top + safeT, capTop = top + 12 + 44 + 8, cTop = kb.bottom - 12 - 52; // a panned band's top is the screen's top, under the notch
      const k = clamp((cTop - 16 - capTop - KB_CARD_MIN) / ((EYES_SHOW - 0.08) * S), KB_K_MIN, KB_K);
      const boxYk = cTop - 8 - EYES_SHOW * S * k, cardB = g.noHead ? cTop - 8 : boxYk + 0.08 * S * k - 8;
      g.boxY += kb.top; // the head's box moves with the band, so a pan leaves its keyboard pose (dy) as it is
      g.lift.kb = { dy: boxYk - g.boxY, k };
      g.composerBottom = H - kb.bottom + 12;
      g.cardBottom.kb = H - cardB;
      g.kbMax = Math.max(0, cardB - capTop);
      g.tb.top = top + 12;
    }
  }
  return g;
}
function applyGeom() {
  geom = computeGeom();
  const st = root.style;
  st.setProperty('--S', `${geom.S}px`);
  st.setProperty('--hx', `${geom.boxX}px`);
  st.setProperty('--hy', `${geom.boxY}px`);
  st.setProperty('--card-left', `${geom.colX}px`);
  st.setProperty('--card-w', `${geom.colW}px`);
  st.setProperty('--composer-bottom', `${geom.composerBottom}px`);
  st.setProperty('--composer-h', `${geom.composerH}px`);
  st.setProperty('--tb-top', `${geom.tb.top}px`);
  st.setProperty('--tb-right', `${geom.tb.right}px`);
  root.dataset.place = geom.place;
  if (geom.noHead) root.dataset.nohead = ''; else delete root.dataset.nohead;
}

/* ------------------------------------------------------------------ the conversation */
const conv = makeConversation();
let director = null, feathers = null;
const io = { // knock: named, so the live runner gets the same io
  getConv: () => conv,
  patch(_, p) {
    Object.assign(conv, p);
    if ('typing' in p) renderTyping();
    if ('chips' in p) renderChips();
    if ('handoff' in p) renderHandoff();
  },
  // knock: history is not live; `o.before` (ids that follow it) puts a late message in its place, not at the end
  append(_, m, o) {
    const next = o?.before?.find((id) => msgEls.has(id));
    const at = next ? conv.messages.findIndex((x) => x.id === next) : -1;
    if (at >= 0) conv.messages.splice(at, 0, m); else conv.messages.push(m);
    renderMessage(m, { live: (o?.live ?? true) && at < 0, before: at >= 0 ? msgEls.get(next) : null });
  },
  join(_, rep, o) { conv.rep = rep; conv.handoff = 'joined'; renderJoin(rep, o); }, // knock: history joins quietly
  emit(name, data) { if (name === 'error') console.error('[eagle demo]', data); },
  noteIntent(_, intent) { if (!conv.topic && [INTENT.PRICING, INTENT.BOOK, INTENT.DEV, INTENT.SSO].includes(intent)) conv.topic = intent; },
  settled: () => typeOut?.promise ?? Promise.resolve(),
  scale: slow,
  // knock: what the live runner needs beyond the demo's io
  isOpen: () => isOpen,
  hurry: () => finishTypeOut(),
  replace: (_, m) => replaceMessage(m),
  drop: (_, id) => dropMessage(id),
  unavailable(on) { if (on !== flags.offline) setOffline(on, 'The chat is not available on this site.'); },
  restart: () => restartConversation(),
};
// knock: the conversation started over (a new test scenario): every message, join row and the rep who joined go
function restartConversation() {
  finishTypeOut();
  for (const id of [...msgEls.keys()]) dropMessage(id);
  conv.messages.length = 0;
  for (const n of [...els.items.querySelectorAll('.ea-join, .ea-failed')]) n.remove();
  transients.status?.remove();
  transients.status = null;
  Object.assign(conv, { rep: null, handoff: 'none', topic: null, typing: null });
  userTall = false; following = true; turnStartId = null;
  renderTyping();
  director?.cue('handoff:reset');
  layoutCard();
}
const runner = LIVE ? createLiveRunner(CFG.client, io) : createRunner(io); // knock
const msgEls = new Map();
const transients = { chips: null, status: null, typing: null, unavail: null };
function placeTransients() {
  for (const k of ['chips', 'status', 'typing', 'unavail']) if (transients[k]) els.items.append(transients[k]);
}
function insertItem(node) {
  const first = Object.values(transients).find((n) => n && n.parentNode === els.items);
  els.items.insertBefore(node, first ?? null);
}
const avatarUrl = (() => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs><linearGradient id="a" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#c2410c"/><stop offset="1" stop-color="#7c2d12"/></linearGradient></defs><circle cx="32" cy="32" r="32" fill="url(#a)"/><circle cx="32" cy="26" r="11" fill="#fde7d2"/><path d="M12 56c3-11 11-17 20-17s17 6 20 17" fill="#fde7d2"/><path d="M20 24c0-9 6-14 12-14s13 5 12 15c-3-5-8-7-12-7s-9 2-12 6z" fill="#2a1609"/><text x="54" y="60" font-family="Geist,sans-serif" font-size="0" fill="#fff">MO</text></svg>`;
  return svgUrl(svg);
})();
const avatarFor = (p) => p?.photo ?? avatarUrl; // knock: a live rep brings its own photo (or initials)
/** knock: a photo that does not load gives way to the person's initials (or the stock avatar), never a broken image. */
function avatarImg(p, alt) {
  const img = h('img');
  img.alt = alt;
  img.onerror = () => {
    img.onerror = null;
    const fallback = p?.fallbackPhoto ?? avatarUrl;
    if (p && p.photo !== fallback) { p.brokenPhoto = p.photo; p.photo = fallback; }
    img.src = fallback;
  };
  img.src = avatarFor(p);
  return img;
}
function feathersRow() {
  const row = h('span', null);
  for (let i = 0; i < 3; i++) { const img = h('img'); img.alt = ''; img.src = art.featherSprites?.[5 + (i % 3)]?.url ?? ''; row.append(img); }
  return [...row.childNodes];
}
function renderTyping() {
  transients.typing?.remove();
  transients.typing = null;
  if (conv.typing) {
    const who = PEOPLE[conv.typing];
    transients.typing = h('div', 'ea-typing', ...feathersRow(), h('span', 'ea-typing-text', `${who.first ?? who.name} is typing…`));
    placeTransients();
    director?.cue('typing', { author: conv.typing });
  } else director?.cue('typing:end');
  layoutCard();
}
function renderHandoff() {
  transients.status?.remove();
  transients.status = null;
  if (conv.handoff === 'connecting') {
    transients.status = h('div', 'ea-status ea-typing', ...feathersRow(), h('span', null, 'Connecting you with sales…'));
    placeTransients();
    director?.cue('handoff:connecting');
  }
  layoutCard();
}
function renderJoin(rep, { live = true } = {}) { // knock: `live: false` for a join already in the history
  transients.status?.remove();
  transients.status = null;
  const p = PEOPLE[rep];
  const img = avatarImg(p, `${p.name}’s photo`); // knock
  const row = h('div', 'ea-join', img, h('div', null, h('b', null, p.name), ' joined', ...(p.role ? [h('br'), h('span', null, p.role)] : []))); // knock: a live rep has no role
  row.dataset.author = 'join';
  insertItem(row);
  if (live) director?.cue('join'); // knock
  layoutCard();
}
function renderChips() {
  transients.chips?.remove();
  transients.chips = null;
  if (!conv.chips?.length) { layoutCard(); return; }
  const wrap = h('div', 'ea-chips');
  wrap.setAttribute('role', 'group');
  wrap.setAttribute('aria-label', 'Suggested replies');
  conv.chips.forEach((c, i) => {
    const b = h('button', 'ea-chip', h('span', 'n', String(i + 1)), c.label);
    b.type = 'button';
    b.setAttribute('aria-keyshortcuts', String(i + 1));
    b.addEventListener('click', () => pickChip(c, b));
    b.addEventListener('pointerenter', () => director?.cue('chip:hover', { rect: b.getBoundingClientRect() }));
    b.addEventListener('focus', () => director?.cue('chip:hover', { rect: b.getBoundingClientRect() }));
    wrap.append(b);
  });
  transients.chips = wrap;
  placeTransients();
  layoutCard();
  if (!calm()) {
    [...wrap.children].forEach((b, i) => b.animate([{ transform: 'translateX(-24px) scale(.5)', opacity: 0 }, { transform: 'none', opacity: 1 }],
      { duration: t(220), delay: t(i * 60), easing: 'cubic-bezier(.3,1.2,.5,1)', fill: 'backwards' }));
  }
  if (!root.hidden) director?.cue('chips', { rects: [...wrap.children].map((b) => b.getBoundingClientRect()) }); // knock: live starters can come while closed
}
function pickChip(c, btn) {
  if (btn.getAttribute('aria-disabled') === 'true') return;
  btn.setAttribute('aria-disabled', 'true');
  if (!claimOnce(conv.id, c.label)) return;
  send(c.label, { from: btn.getBoundingClientRect() });
}
const authorOf = (m) => (m.author === 'visitor' ? 'visitor' : m.author);
function messageNode(m) { // knock: split out of renderMessage, so a live message can be replaced in place
  let node;
  if (m.kind === 'booking') {
    node = bookingCard(m);
  } else if (m.author === 'visitor') {
    node = h('div', 'ea-msg ea-me', h('span', 'ea-sr', 'You: '), m.text);
  } else {
    const body = m.parts ? renderParts(m.parts, partHooks) : renderMarkdown(m.text); // knock: live messages carry parts
    node = h('div', 'ea-msg ea-ai', h('span', 'ea-sr', `${PEOPLE[m.author].name}: `), body);
  }
  if (m.status === 'sending') node.dataset.sending = ''; // knock
  if (m.edited) node.append(h('span', 'ea-edited', ' (edited)')); // knock
  node.dataset.author = authorOf(m);
  node.dataset.id = m.id;
  return node;
}
// knock: what a live part needs from the stage
const partHooks = {
  act: (id) => runner.resolveAction(id),
  hover: (rect) => director?.cue('chip:hover', { rect }),
  loaded: () => layoutCard(),
};
function replaceMessage(m) { // knock: a live message changed (status, edit, new parts)
  const i = conv.messages.findIndex((x) => x.id === m.id), old = msgEls.get(m.id);
  if (i < 0 || !old) { io.append(conv.id, m, { live: false }); return; }
  if (typeOut?.node === old) finishTypeOut();
  conv.messages[i] = m;
  if (old.nextElementSibling?.classList.contains('ea-failed')) old.nextElementSibling.remove();
  const node = messageNode(m);
  old.replaceWith(node);
  msgEls.set(m.id, node);
  if (m.status === 'failed') markFailed(m, node);
  layoutCard();
}
function dropMessage(id) { // knock: a live message left the snapshot
  const i = conv.messages.findIndex((x) => x.id === id), old = msgEls.get(id);
  if (i >= 0) conv.messages.splice(i, 1);
  if (typeOut?.node === old) finishTypeOut();
  if (old?.nextElementSibling?.classList.contains('ea-failed')) old.nextElementSibling.remove();
  old?.remove();
  msgEls.delete(id);
  layoutCard();
}
function renderMessage(m, { live = false, before = null } = {}) {
  const node = messageNode(m); // knock
  if (m.kind === 'booking') director?.cue('booking:offered');
  msgEls.set(m.id, node);
  if (before) before.before(node); else insertItem(node); // knock: a late live message goes in its place
  if (m.status === 'failed') markFailed(m, node); // knock: a live visitor message that failed
  if (m.author === 'visitor') { userTall = false; following = true; turnStartId = null; }
  layoutCard({ newNode: node });
  if (live && m.kind === 'text' && m.author !== 'visitor') startTypeOut(node, m);
  else if (live && m.kind === 'booking' && !calm()) node.animate([{ transform: 'translateY(8px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: t(160), easing: 'ease-out' });
  return node;
}
/** A confirmed booking starts a new, short turn (spec 2.5: back to `line`), so the head comes back up over the card. */
let turnStartId = null;
function turnMessages() {
  let i = conv.messages.length - 1;
  while (i >= 0 && conv.messages[i].author !== 'visitor' && conv.messages[i].id !== turnStartId) i--;
  return conv.messages.slice(Math.max(0, i));
}

/* ---------- the type-out: real text in the DOM from the start, revealed word by word by the one loop ---------- */
let typeOut = null;
function finishTypeOut() {
  if (!typeOut) return;
  typeOut.node.classList.add('ea-done');
  director?.cue('talk:end');
  typeOut.resolve();
  typeOut = null;
}
function startTypeOut(node, m) {
  finishTypeOut();
  if (calm()) return;
  let resolve;
  const promise = new Promise((r) => { resolve = r; });
  const overflow = node.offsetHeight > geom.lineMax + 40;
  const words = [];
  const walk = (n) => {
    for (const c of [...n.childNodes]) {
      if (c.nodeType === 1) {
        if (c.classList.contains('ea-sr')) continue;
        // knock: live buttons and images show as one block, like a code block
        if (c.matches('pre, .md-table, .ea-actions, .ea-img, .ea-imglink')) { c.classList.add('wb'); words.push({ node: c, len: 30, block: true }); continue; }
        walk(c);
      } else if (c.nodeType === 3 && c.textContent.trim()) {
        const frag = document.createDocumentFragment();
        for (const part of c.textContent.split(/(\s+)/)) {
          if (!part) continue;
          if (/^\s+$/.test(part)) { frag.append(part); continue; }
          const sp = h('span', 'w', part);
          frag.append(sp);
          words.push({ node: sp, len: part.length, text: part });
        }
        c.replaceWith(frag);
      }
    }
  };
  let schedule = [];
  if (overflow) {
    node.classList.add('ea-fade-in');
    schedule = Array.from({ length: 9 }, (_, i) => ({ at: i * 150, sentence: i === 0 }));
  } else {
    walk(node);
    let time = 0, sentence = true;
    for (const w of words) {
      w.at = time;
      w.sentence = sentence;
      time += (w.len / 60) * 1000;
      if (w.text && /[,;:]$/.test(w.text)) time += 120;
      sentence = !!(w.text && /[.!?]$/.test(w.text)) || !!w.block;
      if (sentence) time += 260;
    }
    const k = time > 2400 ? 2400 / time : 1;
    for (const w of words) w.at *= k;
    node.classList.add('ea-typing-out');
    schedule = words.filter((w) => !w.block).map((w) => ({ at: w.at, sentence: w.sentence }));
  }
  const total = schedule.length ? schedule[schedule.length - 1].at + 200 : 300;
  typeOut = { node, promise, resolve, words: overflow ? [] : words, i: 0, t0: motion.clock, total };
  director?.cue('talk', { schedule, author: m.author });
  motion.wake();
}
motion.render((clock) => {
  const r = typeOut;
  if (!r) return;
  const tau = clock - r.t0;
  while (r.i < r.words.length && r.words[r.i].at <= tau) r.words[r.i++].node.classList.add('on');
  if (tau >= r.total) finishTypeOut();
});
motion.keep(() => !!typeOut);

/* ---------- the caption card: one turn at a time (line), or room to read back (tall) ----------
   Screen rectangles, top and bottom in px:
     R  where the card should be (from the turn's height and the head's pose)
     V  where it is drawn now: two springs, vt and vb, that are only ever given R as a new target
     L  the layout box. It is R, or the old box while that is the taller one, so V always fits inside L.
   The clip moves L's bottom edge to vb and the mover moves its top edge to vt. When V arrives, L becomes R in the
   same frame and both transforms return to zero, which paints the same pixels. */
const PAD_TOP = 30, PAD_BOTTOM = 16, SH_CAP = 48;
let userTall = false, following = true, lastSize = 'line', programmatic = 0;
const box = { Lt: 0, Lb: 0, Rt: 0, Rb: 0, shown: false, line: true, need: 0, tailOn: false, scrollOn: false, pending: null, pin: null, w: null };
function initCard() {
  // The text rides on these three. They finish at one device pixel per frame of a 120 Hz screen instead of crawling in,
  // so the text never sits still for a few frames and then moves one more pixel.
  const land = 120 / Math.min(window.devicePixelRatio || 1, 3);
  box.vt = motion.spring(0, { ...POSE, eps: 0.2, land });
  box.vb = motion.spring(0, { ...POSE, eps: 0.2, land });
  box.pop = motion.spring(0, { w: 20, z: 0.8, eps: 0.002 });
  box.scroll = motion.spring(0, { w: 16, eps: 0.3, land });
  box.itemsOp = motion.spring(1, { w: 22, eps: 0.004 });
  box.tailX = motion.spring(0, { w: 18, eps: 0.05 });
  box.tailY = motion.spring(0, { w: 18, eps: 0.05 });
  box.w = {
    clip: writer(els.cardClip, 'transform'), move: writer(els.cardMove, 'transform'),
    shT: writer(els.shT, 'transform'), shM: writer(els.shM, 'transform'), shB: writer(els.shB, 'transform'),
    wrap: writer(els.cardWrap, 'transform'), wrapOp: writer(els.cardWrap, 'opacity'), items: writer(els.items, 'opacity'),
    tail: writer(els.tail, 'transform'), tailOp: writer(els.tail, 'opacity'),
  };
  const userScroll = () => { box.scrollOn = false; box.pending = null; box.itemsOp.set(1); };
  els.log.addEventListener('wheel', userScroll, { passive: true });
  els.log.addEventListener('touchstart', userScroll, { passive: true });
  motion.render(renderCard);
}
function layoutBox(Lt, Lb) {
  box.Lt = Lt; box.Lb = Lb;
  els.card.style.top = `${Lt}px`;
  els.card.style.height = `${Lb - Lt}px`;
  els.spacer.style.height = `${box.line ? Math.max(0, Lb - Lt - box.need) : 0}px`;
}
function setScroll(v) {
  programmatic++;
  els.log.scrollTop = v;
  requestAnimationFrame(() => { programmatic--; });
}
function scrollCardTo(target, still) {
  const max = Math.max(0, els.log.scrollHeight - els.log.clientHeight);
  const to = clamp(target, 0, max), cur = els.log.scrollTop;
  box.pending = null;
  box.pin = box.line ? to : null;
  if (Math.abs(to - cur) < 1) { box.scrollOn = false; box.itemsOp.set(1); return; }
  if (still) { box.scrollOn = false; box.scroll.jump(to); box.itemsOp.jump(1); setScroll(to); return; }
  if (Math.abs(to - cur) > 60) { box.scrollOn = false; box.pending = to; box.itemsOp.set(0, { w: 46 }); return; } // a new place in the log: the text cross-fades instead of racing past
  box.scroll.jump(cur); box.scroll.set(to); box.scrollOn = true; box.itemsOp.set(1);
}
function renderCard() {
  if (!box.w || !geom) return;
  if (box.vt.rest && box.vb.rest && (box.Lt !== box.Rt || box.Lb !== box.Rb)) layoutBox(box.Rt, box.Rb);
  const vt = box.vt.x, vb = box.vb.x;
  const a = vb - box.Lb, b = Math.max(0, vt - box.Lt - a);
  box.w.clip(`translate3d(0,${r2(a)}px,0)`);
  box.w.move(`translate3d(0,${r2(b)}px,0)`);
  const T = Math.round(vt), B = Math.round(vb); // whole pixels, so the three pieces meet without a seam
  box.w.shT(`translate3d(0,${T}px,0)`);
  box.w.shM(`translate3d(0,${T + SH_CAP}px,0) scaleY(${r4(Math.max(0, B - T - 2 * SH_CAP) / 4)})`);
  box.w.shB(`translate3d(0,${B}px,0)`);
  const pop = box.pop.x;
  box.w.wrap(pop === 1 ? 'none' : `scale(${r4(lerp(0.18, 1, pop))})`);
  box.w.wrapOp(shownOp(pop * 1.4));
  // the log's scroll: a short move is a spring, a long one swaps the text while it is faded out
  if (box.pending != null && box.itemsOp.x < 0.04) { const to = box.pending; box.pending = null; box.scroll.jump(to); setScroll(to); box.itemsOp.set(1, { w: 20 }); }
  if (box.scrollOn) { setScroll(box.scroll.x); if (box.scroll.rest) box.scrollOn = false; }
  box.w.items(String(r3(clamp(box.itemsOp.x, 0, 1))));
  // the tail: on the card's edge, pointing at whoever is talking
  if (!box.tailOn || geom.noHead) { box.w.tailOp(shownOp(0)); return; }
  const at = { x: box.tailX.x, y: box.tailY.x };
  box.w.tailOp('1');
  const deg = (dy, dx, base) => { let d = (Math.atan2(dy, dx) * 180) / Math.PI - base; d = ((d + 540) % 360) - 180; return d; };
  if (geom.place === 'side') {
    const y = clamp(at.y, vt + 28, Math.max(vt + 28, vb - 28));
    box.w.tail(`translate3d(${r2(geom.colX + 6 - 34)}px,${r2(y - 15)}px,0) rotate(${r2(clamp(deg(at.y - y, at.x - geom.colX, 180), -35, 35))}deg)`);
  } else {
    const x = clamp(at.x, geom.colX + 28, geom.colX + geom.colW - 28);
    box.w.tail(`translate3d(${r2(x - 34)}px,${r2(vb - 6 - 15)}px,0) rotate(${r2(-90 + clamp(deg(at.y - vb, at.x - x, 90), -30, 30))}deg)`);
  }
}
function cardWants() {
  const turn = turnMessages();
  const bookingOpen = turn.some((m) => m.kind === 'booking' && m.booking.state !== 'confirmed');
  const phoneBlocks = geom.place === 'stacked' && turn.some((m) => m.kind === 'text' && /```|\|---/.test(m.text ?? ''));
  return { bookingOpen, phoneBlocks };
}
let layoutQueued = false, layoutOpts = {};
function layoutCard(opts = {}) {
  layoutOpts = { instant: layoutOpts.instant || opts.instant, newNode: opts.newNode ?? layoutOpts.newNode };
  if (layoutQueued) return;
  layoutQueued = true;
  queueMicrotask(() => { layoutQueued = false; const o = layoutOpts; layoutOpts = {}; doLayoutCard(o); });
}
function doLayoutCard({ instant = false, newNode = null } = {}) {
  if (!els.card || !geom || !box.w || root.hidden) return;
  // nothing to say yet: the card is laid out and painted where the first line will be, unseen, so that line has nothing to wait for
  const empty = !els.items.firstElementChild;
  // read
  const lastVisitor = [...conv.messages].reverse().find((m) => m.author === 'visitor');
  const startEl = (turnStartId && msgEls.get(turnStartId)) || (lastVisitor && msgEls.get(lastVisitor.id)) || els.items.firstElementChild;
  const turnTop = startEl ? startEl.offsetTop : PAD_TOP;
  const turnH = els.spacer.offsetTop - turnTop + PAD_BOTTOM;
  const hasEarlier = !!startEl && startEl !== els.items.firstElementChild;
  const { bookingOpen, phoneBlocks } = cardWants();
  const kb = keyboardOpen && geom.kbMax != null; // knock: either placement, and a band too short for a card still is one
  const autoTall = turnH + PAD_TOP > geom.lineMax || bookingOpen || phoneBlocks;
  const size = userTall || autoTall ? 'tall' : 'line';
  const maxH = kb ? geom.kbMax : size === 'tall' ? geom.tallMax : geom.lineMax;
  const want = Math.round(size === 'tall' || kb ? maxH : clamp(turnH + PAD_TOP, 96, maxH));
  const Rb = Math.round(geom.H - (kb ? geom.cardBottom.kb : geom.cardBottom[size])), Rt = Rb - want;
  const wasAtBottom = els.log.scrollTop + els.log.clientHeight >= els.log.scrollHeight - 8;
  const newTop = newNode ? newNode.offsetTop : null;
  const first = !box.shown && !empty;
  const still = instant || first || empty || calm() || !director || director.phase === 'closed';
  // write: the layout box, then the springs' new targets
  box.line = size === 'line' && !kb;
  box.need = turnH + PAD_TOP;
  box.Rt = Rt; box.Rb = Rb;
  if (still) { box.vt.jump(Rt); box.vb.jump(Rb); layoutBox(Rt, Rb); }
  else {
    layoutBox(Rb - Math.max(want, Math.ceil(box.vb.x - box.vt.x)), Rb);
    box.vt.set(Rt); box.vb.set(Rb);
  }
  els.card.dataset.size = size;
  if (hasEarlier && size === 'line') els.card.dataset.earlier = ''; else delete els.card.dataset.earlier;
  let target = null;
  if (box.line) target = turnTop - PAD_TOP;
  else if (newTop != null && (following || autoTall)) target = newTop - PAD_TOP;
  else if (following && size !== lastSize) target = turnTop - PAD_TOP;
  else if (following && wasAtBottom) target = 1e9;
  if (target != null) scrollCardTo(target, still);
  if (size !== lastSize) { director?.cue('card', { tall: size === 'tall' }); lastSize = size; }
  // the name tab and the tail: who is talking in this turn
  const turn = turnMessages();
  const speaker = conv.typing && conv.typing !== 'visitor' ? conv.typing : [...turn].reverse().find((m) => m.author !== 'visitor')?.author ?? (conv.rep && !turn.length ? conv.rep : 'tally');
  renderTab(speaker);
  if (director && !geom.noHead) {
    const pt = speaker && speaker !== 'tally' && conv.rep ? director.perchPoint(true) : director.mouthPoint(true);
    if (still || !box.tailOn) { box.tailX.jump(pt.x); box.tailY.jump(pt.y); } else { box.tailX.set(pt.x); box.tailY.set(pt.y); }
    box.tailOn = true;
  } else box.tailOn = false;
  if (first) { // the first line pops out of the beak; after that the card stays and only grows or shrinks
    box.shown = true;
    els.cardWrap.inert = false;
    if (instant || calm() || !director || director.phase === 'closed') box.pop.jump(1);
    else {
      const m = director.mouthPoint(true);
      els.cardWrap.style.transformOrigin = `${m.x}px ${m.y}px`;
      box.pop.jump(0); box.pop.set(1);
    }
  }
  if (empty && box.shown) { box.shown = false; els.cardWrap.inert = true; box.pop.jump(0); }
  renderCard(); // the transforms that go with this layout, in the same frame as the layout
}
let tabFor = null;
function renderTab(author) {
  const key = `${author}|${PEOPLE[author]?.name}`; // knock: a live name can arrive after the tab was drawn
  if (tabFor === key) return;
  tabFor = key;
  const p = PEOPLE[author] ?? PEOPLE.tally;
  els.tab.replaceChildren();
  if (p.ai) els.tab.append(h('span', 'ea-tab-mark'), `${p.name} · AI agent`);
  else { const img = avatarImg(p, ''); els.tab.append(img, p.role ? `${p.name} · ${p.role}` : p.name); } // knock: a live rep has a photo, no role
}

/* ---------- booking ---------- */
function bookingCard(m) {
  const wrap = h('div', 'ea-msg');
  const draw = () => {
    wrap.replaceChildren();
    const b = m.booking;
    if (b.state === 'confirmed') {
      const card = h('div', 'ea-book ea-confirm');
      card.setAttribute('role', 'group');
      const check = h('span', 'ea-check');
      check.innerHTML = ICON.check;
      check.setAttribute('aria-hidden', 'true');
      const head = h('h3', null, 'You’re booked');
      head.tabIndex = -1;
      card.append(check, head, h('p', null, fmtSlotRange(slotById(b.slotId).start)), h('p', null, `${IDENTITY.brandName} demo with Maya Okafor`), h('p', 'ea-muted', `Invite sent to ${b.email}`));
      wrap.append(card);
      return;
    }
    const card = h('div', 'ea-book');
    card.setAttribute('role', 'group');
    card.setAttribute('aria-label', `30-min ${IDENTITY.brandName} demo`);
    card.append(h('p', 'ea-book-title', `30-min ${IDENTITY.brandName} demo`), h('p', 'ea-book-sub', `with Maya Okafor · times in ${TZ}`));
    for (const day of SLOT_DAYS) {
      card.append(h('p', 'ea-day', day.label));
      const row = h('div', 'ea-slots');
      for (const s of day.slots) {
        const btn = h('button', 'ea-slot', fmtClock(s.start));
        btn.type = 'button';
        btn.setAttribute('aria-pressed', String(b.slotId === s.id));
        btn.setAttribute('aria-label', `${day.label}, ${fmtClock(s.start)}`);
        btn.addEventListener('click', () => { m.booking = { ...m.booking, slotId: s.id }; draw(); layoutCard(); wrap.querySelector('input')?.focus(); });
        btn.addEventListener('pointerenter', () => director?.cue('chip:hover', { rect: btn.getBoundingClientRect() }));
        row.append(btn);
      }
      card.append(row);
    }
    if (b.slotId) {
      const form = h('div', 'ea-book-form'); // not a <form>, as the composer
      const id = `${m.id}-email`;
      const label = h('label', null, 'Email for the invite');
      label.htmlFor = id;
      const input = h('input');
      Object.assign(input, { id, type: 'email', autocomplete: 'email', required: true, placeholder: 'you@company.com', value: b.email ?? '' });
      const err = h('p', 'ea-err');
      err.setAttribute('role', 'alert');
      const btn = h('button', 'ea-btn', `Confirm ${fmtClock(slotById(b.slotId).start)}`);
      btn.type = 'button';
      form.append(label, input, err, btn);
      const confirm = () => {
        const email = input.value.trim();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { err.textContent = 'Enter an email address, like you@company.com.'; input.focus(); return; }
        confirmBooking(m, wrap, email);
      };
      btn.addEventListener('click', confirm);
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); confirm(); } });
      card.append(form);
    }
    wrap.append(card);
  };
  draw();
  wrap.redraw = draw;
  return wrap;
}
function confirmBooking(m, wrap, email) {
  m.booking = { ...m.booking, state: 'confirmed', email };
  wrap.redraw();
  userTall = false;
  following = true;
  turnStartId = m.id;
  layoutCard();
  const card = wrap.querySelector('.ea-confirm');
  wrap.querySelector('h3')?.focus({ preventScroll: true });
  els.status.textContent = `You’re booked: ${fmtSlotRange(slotById(m.booking.slotId).start)}`;
  director?.cue('booking:confirmed', { target: card });
  if (!calm()) [...card.children].forEach((n, i) => n.animate(i === 0 ? [{ transform: 'scale(.6)', opacity: 0 }, { transform: 'none', opacity: 1 }] : [{ transform: 'translateY(8px)', opacity: 0 }, { transform: 'none', opacity: 1 }],
    { duration: t(i === 0 ? 380 : 280), delay: t(i * 50), easing: 'cubic-bezier(.3,1.2,.5,1)', fill: 'backwards' }));
  runner.play(conv.id, [{ type: 'say', author: conv.rep ?? 'tally', text: conv.rep ? COPY.repBooked : COPY.booked }]);
}

/* ---------- sending ---------- */
function send(text, { from = null } = {}) {
  const clean = String(text ?? '').trim();
  if (!clean || flags.offline) return false;
  if (LIVE) { // knock: the client owns the message; it comes back as a snapshot, through io.append
    if (!runner.send(clean)) return false;
    conv.chips = null;
    renderChips();
    director?.cue('send', { text: clean, from: from ?? els.composer.getBoundingClientRect(), failed: false });
    return true;
  }
  const m = makeMessage({ author: 'visitor', text: clean });
  conv.messages.push(m);
  conv.chips = null;
  renderChips();
  const node = renderMessage(m);
  const failed = flags.failNext;
  if (failed) { flags.failNext = false; syncQa(); }
  director?.cue('send', { text: clean, from: from ?? els.composer.getBoundingClientRect(), failed });
  if (failed) { markFailed(m, node); return true; }
  runner.reply(conv.id, clean);
  return true;
}
function markFailed(m, node) {
  node.dataset.failed = '';
  const retry = h('button', null, 'Retry');
  retry.type = 'button';
  const row = h('div', 'ea-failed', 'Not sent ·', retry);
  node.after(row);
  retry.addEventListener('click', () => {
    row.remove();
    delete node.dataset.failed;
    director?.cue('send', { text: m.text, from: node.getBoundingClientRect(), failed: false });
    if (LIVE) runner.retry(m.id); else runner.reply(conv.id, m.text); // knock: the client sends the same message again
  });
  layoutCard();
}

/* ---------- the composer ---------- */
let pauseTimer = 0;
function wireColumn() {
  const submit = () => { if (send(els.input.value)) { els.input.value = ''; autosize(); director?.cue('composer:clear'); } };
  els.sendBtn.addEventListener('click', submit);
  els.input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); submit(); }
  });
  els.input.addEventListener('input', () => {
    autosize();
    clearTimeout(pauseTimer);
    if (els.input.value.trim()) {
      director?.cue('composer:input');
      pauseTimer = setTimeout(() => director?.cue('composer:pause'), t(1200));
    } else director?.cue('composer:clear');
  });
  els.input.addEventListener('blur', () => { clearTimeout(pauseTimer); director?.cue('composer:clear'); });
  // knock: any field of the stage (the composer, the booking's email) can bring a keyboard up; these catch a keyboard
  // that comes or goes without a visualViewport event
  root.addEventListener('focusin', () => { if (!finePointer) setTimeout(syncViewport, 350); });
  root.addEventListener('focusout', () => { if (!finePointer) setTimeout(syncViewport, 150); });
  els.log.addEventListener('scroll', () => {
    if (programmatic) return;
    // while the card is still changing size, the browser may scroll a half-revealed chip into view (focus, a click):
    // that is not the visitor reading back, so the turn is put back at the top
    if (!box.vt.rest || !box.vb.rest) { if (box.pin != null && Math.abs(els.log.scrollTop - box.pin) > 1) setScroll(box.pin); return; }
    const atBottom = els.log.scrollTop + els.log.clientHeight >= els.log.scrollHeight - 8;
    following = atBottom;
    if (atBottom) delete els.card.dataset.more;
    if (els.card.dataset.size === 'line' && !userTall) {
      const lastVisitor = [...conv.messages].reverse().find((m) => m.author === 'visitor');
      const start = lastVisitor ? msgEls.get(lastVisitor.id) : null;
      if (start && els.log.scrollTop < start.offsetTop - 34) { userTall = true; following = false; layoutCard(); }
    }
  }, { passive: true });
  els.earlier.addEventListener('click', () => { userTall = true; following = false; layoutCard(); els.log.scrollTop = Math.max(0, els.log.scrollTop - 120); els.log.focus({ preventScroll: true }); });
  els.latest.addEventListener('click', () => { userTall = false; following = true; layoutCard(); });
  els.more.addEventListener('click', () => { els.log.scrollTop = els.log.scrollHeight; delete els.card.dataset.more; following = true; });
  els.card.addEventListener('pointerdown', (e) => { if (!e.target.closest('button, a, input')) finishTypeOut(); });
  els.closeBtn.addEventListener('click', () => closeChat());
  els.pauseBtn.addEventListener('click', () => { flags.paused = !flags.paused; store.set('eagle-live:paused', flags.paused ? '1' : '0'); calmChanged(); });
  els.soundBtn.addEventListener('click', () => { sound.setSound(!sound.soundOn()); syncToggles(); });
}
function autosize() {
  els.input.style.height = '44px';
  els.input.style.height = `${Math.min(116, Math.max(44, els.input.scrollHeight))}px`;
}
/* ---------- knock: the on-screen keyboard. While open, the stage follows the visual viewport ---------- */
/** The visual viewport in the stage's px; null while pinch-zoomed (zoom never re-lays anything out). */
function readBand() {
  const vv = window.visualViewport;
  if (!vv || vv.scale > 1.01) return null;
  // the height is rounded on its own: a fractional pan (1/3 px steps on a 3x phone) must not read as a new keyboard height
  const top = Math.round(vv.offsetTop);
  return { top: Math.max(0, top), bottom: top + Math.round(vv.height) };
}
/** The band moved by d px: the card moves with it at once, and a change of size it is in the middle of carries on. */
function panCard(d) {
  if (!d || !box.w) return;
  for (const s of [box.vt, box.vb, box.tailY]) { s.x += d; s.to += d; }
  box.Rt += d; box.Rb += d;
  layoutBox(box.Lt + d, box.Lb + d);
  renderCard();
}
/** A keyboard opening or closing re-lays the stage out (the head takes or leaves its keyboard pose). Under an open
    keyboard, a band that only moves (iOS panning to the field) carries the stage with it, and one that changes height
    (another keyboard) re-lays it out at once. */
function syncViewport() {
  if (!isOpen || !geom) return;
  const next = readBand();
  if (!next) return;
  const open = fieldFocused() && next.bottom - next.top < restHeight() * 0.8;
  const was = keyboardOpen ? band : null;
  if (open === keyboardOpen && (!open || (next.top === was.top && next.bottom === was.bottom))) return;
  keyboardOpen = open;
  band = open ? next : null;
  applyGeom();
  panCard((open ? next.top : 0) - (was?.top ?? 0));
  if (open !== !!was) { director?.cue('keyboard', { open }); layoutCard(); }
  else if (next.bottom - next.top !== was.bottom - was.top) { director?.cue('relayout'); layoutCard({ instant: true }); }
}
let viewportFollowed = false;
/** On while the stage is shown; off puts the stage back in the whole window for the next open. */
function followViewport(on) {
  const vv = window.visualViewport;
  if (vv && on !== viewportFollowed) for (const ev of ['resize', 'scroll']) vv[on ? 'addEventListener' : 'removeEventListener'](ev, syncViewport);
  viewportFollowed = on;
  if (!on && keyboardOpen) { keyboardOpen = false; band = null; applyGeom(); director?.cue('keyboard', { open: false }); }
}
function syncToggles() {
  if (!els.pauseBtn) return;
  els.pauseBtn.setAttribute('aria-pressed', String(flags.paused));
  els.soundBtn.setAttribute('aria-pressed', String(sound.soundOn()));
  syncQa();
}
function calmChanged() {
  if (calm()) root.dataset.calm = ''; else delete root.dataset.calm;
  director?.cue('calm', calm());
  finishTypeOut();
  syncToggles();
}
reduceMQ.addEventListener?.('change', calmChanged);

/* ------------------------------------------------------------------ open and close */
let scrollLocks = 0, savedScroll = null;
function lockPageScroll() {
  if (scrollLocks++ > 0) return;
  const de = document.documentElement, b = document.body;
  const sw = window.innerWidth - de.clientWidth;
  savedScroll = { overflow: de.style.overflow, pad: b.style.paddingRight };
  de.style.overflow = 'hidden';
  if (sw > 0) b.style.paddingRight = `${sw}px`;
  // knock: iOS scrolls a page with overflow:hidden all the same, to bring a focused field above its keyboard. On a touch
  // screen <body> is pinned where it is (as Knock's chat widget does), and put back on unlock
  if (!finePointer) {
    const x = window.scrollX, y = window.scrollY;
    savedScroll.pin = { x, y, overscroll: de.style.overscrollBehavior, ...Object.fromEntries(['position', 'top', 'left', 'right'].map((k) => [k, b.style[k]])) };
    Object.assign(b.style, { position: 'fixed', top: `${-y}px`, left: `${-x}px`, right: `${x}px` }); // its own width, scrolled
    de.style.overscrollBehavior = 'none';
  }
}
function unlockPageScroll() {
  if (scrollLocks === 0 || --scrollLocks > 0) return;
  const de = document.documentElement, b = document.body, pin = savedScroll.pin;
  de.style.overflow = savedScroll.overflow;
  b.style.paddingRight = savedScroll.pad;
  if (pin) { // knock
    for (const k of ['position', 'top', 'left', 'right']) b.style[k] = pin[k];
    de.style.overscrollBehavior = pin.overscroll;
    const smooth = de.style.scrollBehavior;
    de.style.scrollBehavior = 'auto'; // back at once, even on a page that scrolls smoothly
    window.scrollTo(pin.x, pin.y);
    de.style.scrollBehavior = smooth;
  }
}
let opened = 0, isOpen = false, lastTrigger = null, pendingSend = null, settledOnce = false, pageLocked = false, opening = false;
let inerted = []; // knock: a host page has no #page, so every other child of <body> goes inert instead
function lockPage() {
  if (pageLocked) return; pageLocked = true; lockPageScroll();
  inerted = page ? [page] : [...document.body.children].filter((n) => n !== root && n !== launcher && !n.inert); // knock
  for (const n of inerted) n.inert = true;
}
function unlockPage() { if (!pageLocked) return; pageLocked = false; for (const n of inerted) n.inert = false; inerted = []; unlockPageScroll(); } // knock
async function openChat(trigger = launcher, { send: text = null, entrance = null } = {}) {
  if (opening) return;
  if (!director) {
    opening = true;
    try { await ensureStarted(); } catch (e) {
      console.error('[eagle] the stage failed to start; showing the plain panel', e);
      started = null; // the next click tries again
      window.__eagleFallback?.(trigger);
      return;
    } finally { opening = false; }
  }
  if (isOpen && director.phase !== 'closing') {
    if (text && claimOnce(conv.id, text)) send(text);
    return;
  }
  if (text && !claimOnce(conv.id, text)) text = null;
  isOpen = true;
  CFG?.open?.(); // knock: the page marks its UI as shown (knock.chat.open())
  lastTrigger = trigger;
  pendingSend = text;
  lockPage();
  root.hidden = false;
  if (keyboardOpen) { keyboardOpen = false; band = null; director.cue('keyboard', { open: false }); } // knock: reopened while closing
  applyGeom();
  followViewport(true); // knock
  syncViewport(); // knock: a field that still has its keyboard up
  doLayoutCard({ instant: true });
  root.focus({ preventScroll: true });
  const triggerRect = trigger?.getBoundingClientRect?.() ?? null;
  const kind = entrance ?? flags.entrance ?? (calm() ? 'fade' : opened === 0 ? 'swoop' : 'rise');
  opened++;
  drawHero();
  director.open({
    kind, trigger: triggerRect,
    column() { if (finePointer) els.input.focus({ preventScroll: true }); layoutCard(); },
    settled() {
      layoutCard();
      if (pendingSend) { const s = pendingSend; pendingSend = null; send(s); return; }
      if (!LIVE && !settledOnce && isPristine(conv) && !conv.messages.length) { // knock: the live conversation has its own opener
        settledOnce = true;
        const m = makeMessage({ author: 'tally', text: COPY.opener });
        conv.messages.push(m);
        renderMessage(m, { live: true });
        (typeOut?.promise ?? Promise.resolve()).then(() => { if (isPristine(conv)) runner.play(conv.id, [{ type: 'chips', chips: OPENER_CHIPS }]); });
      }
    },
  });
}
function closeChat({ instant = false } = {}) {
  if (!isOpen || director.phase === 'closing') return;
  isOpen = false;
  CFG?.close?.(); // knock: the page marks its UI as hidden (knock.chat.close())
  finishTypeOut();
  const unlocked = () => {
    unlockPage();
    const back = lastTrigger && document.contains(lastTrigger) && !lastTrigger.hidden ? lastTrigger : launcher;
    back?.focus?.({ preventScroll: true });
  };
  if (instant) {
    director.reset();
    root.hidden = true;
    followViewport(false); // knock
    unlocked();
    return;
  }
  director.close({ unlocked, done() { if (!isOpen) { root.hidden = true; followViewport(false); } } }); // knock: listeners off once hidden
}

/* ------------------------------------------------------------------ keyboard: Esc, Tab trap, 1-9, skip */
const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
root.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { e.preventDefault(); closeChat(); return; }
  if (director.phase === 'entering' && !['Tab', 'Shift', 'Meta', 'Control', 'Alt'].includes(e.key)) {
    director.skip();
    if (finePointer && e.key.length === 1 && document.activeElement !== els.input) els.input.focus({ preventScroll: true });
  }
  if (e.key === 'Tab') {
    const list = [...root.querySelectorAll(FOCUSABLE)].filter((n) => n.offsetParent !== null || n === els.log);
    if (!list.length) return;
    const first = list[0], last = list[list.length - 1];
    if (e.shiftKey && (document.activeElement === first || document.activeElement === root)) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    return;
  }
  const typingField = e.target.closest?.('input, textarea');
  if (!typingField && /^[1-9]$/.test(e.key) && transients.chips) {
    const b = transients.chips.children[Number(e.key) - 1];
    if (b) { e.preventDefault(); b.click(); }
    return;
  }
  if (typeOut && !typingField && e.key.length === 1) finishTypeOut();
});
root.addEventListener('pointerdown', () => { if (director.phase === 'entering') director.skip(); }, { capture: true });

/* ------------------------------------------------------------------ triggers, launcher */
/* knock: under an iOS keyboard a drag pans the page (the visual viewport) and the stage follows it a frame late. A drag
   on the stage scrolls only what can still scroll that way (the messages, a long draft, a wide code block); it never pans */
function guardTouchScroll() {
  let x = 0, y = 0;
  root.addEventListener('touchstart', (e) => { ({ clientX: x, clientY: y } = e.touches[0]); }, { passive: true });
  root.addEventListener('touchmove', (e) => {
    if (e.touches.length > 1) return; // a pinch still zooms
    const t = e.touches[0], dx = x - t.clientX, dy = y - t.clientY;
    x = t.clientX; y = t.clientY;
    if (!dx && !dy) return;
    const vertical = Math.abs(dy) >= Math.abs(dx);
    for (let el = e.target; el && el !== root; el = el.parentElement) {
      const cs = getComputedStyle(el), o = vertical ? cs.overflowY : cs.overflowX;
      if (o !== 'auto' && o !== 'scroll') continue;
      const can = vertical
        ? (dy > 0 ? el.scrollTop + el.clientHeight < el.scrollHeight - 1 : el.scrollTop > 0)
        : (dx > 0 ? el.scrollLeft + el.clientWidth < el.scrollWidth - 1 : el.scrollLeft > 0);
      if (can) return;
    }
    if (e.cancelable) e.preventDefault();
  }, { passive: false });
}
function wireTriggers() {
  const intent = () => ensureStarted().catch((e) => { console.error('[eagle] preparing the stage failed', e); started = null; });
  for (const n of [launcher, ...document.querySelectorAll('[data-knock-chat], [data-knock-send]')]) {
    for (const ev of ['pointerenter', 'focus', 'touchstart']) n.addEventListener(ev, intent, { passive: true, once: true });
  }
  launcher.addEventListener('click', () => openChat(launcher));
  document.addEventListener('click', (e) => {
    const b = e.target.closest?.('[data-knock-chat], [data-knock-send]');
    if (!b || root.contains(b)) return;
    e.preventDefault();
    openChat(b, { send: b.getAttribute('data-knock-send') || null });
  });
}

/* ------------------------------------------------------------------ QA strip */
const qa = LIVE ? null : document.querySelector('.qa'); // knock: no QA strip on a live host page
function syncQa() {
  if (!qa) return;
  const set = (k, on, label) => { const b = qa.querySelector(`[data-qa="${k}"]`); b.setAttribute('aria-pressed', String(on)); if (label) b.textContent = label; };
  set('sound', sound.soundOn(), sound.soundOn() ? 'Sound: on' : 'Sound: off');
  set('calm', flags.qaCalm, flags.qaCalm ? 'Reduced motion: on' : 'Reduced motion: off');
  set('speed', flags.slow > 1, flags.slow > 1 ? 'Speed 0.25x' : 'Speed 1x');
  set('offline', flags.offline, flags.offline ? 'Offline: on' : 'Offline: off');
  set('fail', flags.failNext, flags.failNext ? 'Next send fails' : 'Fail next send');
  set('debug', 'debug' in root.dataset, 'Rig');
}
function setOffline(on, text = 'Can’t reach the chat. Retrying…') { // knock: the live runner passes its own text
  flags.offline = on;
  transients.unavail?.remove();
  transients.unavail = null;
  els.input.disabled = on;
  els.sendBtn.disabled = on;
  if (on) {
    const retry = h('button', null, 'Retry');
    retry.type = 'button';
    retry.addEventListener('click', () => setOffline(false));
    transients.unavail = h('div', 'ea-unavail', h('span', null, text), LIVE ? null : retry); // knock: no retry for a chat that is off
    transients.unavail.setAttribute('role', 'status');
    placeTransients();
    director?.cue('connection:lost');
  } else director?.cue('connection:back');
  layoutCard();
  syncQa();
}
function wireQa() {
  if (!qa) return;
  if (window.innerWidth < 700) qa.dataset.open = 'false';
  qa.querySelector('.qa-toggle').addEventListener('click', (e) => {
    const open = qa.dataset.open !== 'true';
    qa.dataset.open = String(open);
    e.currentTarget.setAttribute('aria-expanded', String(open));
  });
  qa.addEventListener('click', (e) => {
    const k = e.target.closest('[data-qa]')?.dataset.qa;
    if (!k) return;
    if (k === 'replay') {
      if (isOpen) closeChat({ instant: true });
      setTimeout(() => openChat(lastTrigger ?? launcher, { entrance: calm() ? 'fade' : 'swoop' }), 60);
    }
    if (k === 'sound') { sound.setSound(!sound.soundOn()); syncToggles(); }
    if (k === 'calm') { flags.qaCalm = !flags.qaCalm; calmChanged(); }
    if (k === 'speed') { flags.slow = flags.slow > 1 ? 1 : 4; syncQa(); }
    if (k === 'offline') setOffline(!flags.offline);
    if (k === 'fail') { flags.failNext = !flags.failNext; syncQa(); }
    if (k === 'debug') { if ('debug' in root.dataset) delete root.dataset.debug; else root.dataset.debug = ''; syncQa(); director?.cue('relayout'); }
  });
  qa.addEventListener('pointerdown', (e) => e.stopPropagation(), { capture: true });
}

/* ------------------------------------------------------------------ boot */
let started = null;
/** Builds the takeover once the art is ready: on intent (hover, focus, touch on a trigger), at idle, or on the click. */
function ensureStarted() {
  started ??= prepareArt().then(() => {
    build();
    feathers = createFeathers({ sprites: art.featherSprites, max: () => (geom.place === 'stacked' ? 18 : 40), t });
    initCard();
    director = createDirector({ root, art, feathers, motion, geom: () => geom, calm, slow, el: { ...els, launcher } });
    drawHero();
    runner.attach?.(); // knock: the live runner delivers the history now, at once, and listens from here on
    window.__eagle.ready = true;
  });
  return started;
}
function boot() {
  initEye();
  const eyeImg = launcher.querySelector('img');
  eyeImg.onerror = () => { eyeImg.onerror = null; eyeImg.src = svgUrl(A.eyeCropSVG()); };
  eyeImg.src = art.eye;
  launcher.hidden = false;
  applyGeom();
  wireTriggers();
  guardTouchScroll(); // knock
  wireQa();
  if (flags.debug) root.dataset.debug = '';
  if (calm()) root.dataset.calm = '';
  const conn = navigator.connection;
  const quick = !(conn?.saveData) && !['slow-2g', '2g', '3g'].includes(conn?.effectiveType);
  if (quick) setTimeout(() => ensureStarted().catch((e) => { console.error('[eagle] preparing the stage failed', e); started = null; }), 3000);
  let rt = 0;
  window.addEventListener('resize', () => {
    clearTimeout(rt);
    rt = setTimeout(() => { applyGeom(); drawHero(); director?.cue('relayout'); layoutCard({ instant: true }); }, 120);
  });
  document.addEventListener('visibilitychange', () => director?.cue('visibility', { hidden: document.hidden }));
}
window.__eagle = {
  ready: false,
  open: (opts = {}) => openChat(opts.trigger ?? launcher, opts),
  close: (opts) => closeChat(opts),
  cue: (name, data) => director?.cue(name, data),
  state: () => ({ open: isOpen, director: director?.state(), geom, loop: motion.running, flags: { ...flags, calm: calm() }, art: art.timings, messages: conv.messages.length, card: els.card?.dataset.size }),
  send: (text) => send(text),
  setFlag(k, v) { flags[k] = v; if (k === 'qaCalm' || k === 'paused') calmChanged(); syncQa(); },
};
boot();
