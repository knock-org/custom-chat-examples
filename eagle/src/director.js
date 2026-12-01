// The director: no UI state of its own. It listens to cues from the stage and moves the eagle.
//
// How it moves things (the rules that keep it from flickering):
//   1. Every long-lived element is written by the one loop in motion.js, once per frame, transform and opacity only.
//   2. A state change only gives a spring a new target. Nothing is cancelled, restarted or read back from the DOM,
//      so a move that is interrupted carries on from where it is, at the speed it has.
//   3. Passing moves (a nod, a blink, a shake) are pulses added on top of the springs, so two of them can overlap.
//   4. Only short-lived nodes (a feather, the flying copy of a message) get a Web Animation, once, at birth.
// The chat works with the director switched off, and a director error never blocks a send or a render.

import * as sound from './sound.js';
import { writer, clamp, lerp, smooth, bump, shownOp } from './motion.js';

export const EASE = { out: 'cubic-bezier(.2,.8,.2,1)', in: 'cubic-bezier(.5,0,.9,.4)', inOut: 'cubic-bezier(.4,0,.6,1)', pop: 'cubic-bezier(.3,1.25,.5,1)' };
/** Speed of a pose change. The stage moves the caption card with the same spring, so the two stay together. */
export const POSE = { w: 12, z: 1 };
const SCRIM_W = 12; // the scrim's speed when the column fades in with it (the column's is 30)
const PRIME = { swoop: 300, rise: 64 }; // ms the head spends in place and unseen at the start of an open, being painted
const rnd = (a, b) => a + Math.random() * (b - a);
const r1 = (v) => Math.round(v * 10) / 10;
const r2 = (v) => Math.round(v * 100) / 100;
const r3 = (v) => Math.round(v * 1000) / 1000;
const r4 = (v) => Math.round(v * 10000) / 10000;
const TAU = Math.PI * 2;

export function createDirector({ root, el, feathers, geom, calm, slow, art, motion }) {
  const t = (ms) => ms * slow();
  const s = {
    phase: 'closed', pose: 'gone', kind: null,
    typing: false, typingPause: false, tiltSign: 1, thinking: false, thinkingLong: false, talking: null,
    booking: false, cardTall: false, keyboard: false, unavailable: false, proud: false, calling: false, rise: 0,
    handoff: 'none', bird: false, headset: false, rest: false, lookBird: false, confused: false,
  };
  const safe = (fn) => (...a) => { try { return fn(...a); } catch (e) { console.error('[eagle director]', e); return undefined; } };
  /* ---------- timers only choose targets; they never draw. Show timers die with a phase change, idle timers at rest ---------- */
  const show = new Set(), idle = new Set();
  const after = (set, ms, fn) => { const id = setTimeout(() => { set.delete(id); safe(fn)(); }, t(ms)); set.add(id); return id; };
  const clearSet = (set) => { set.forEach(clearTimeout); set.clear(); };
  const at = (ms, fn) => after(show, ms, fn);

  /* ---------- the values ---------- */
  const sp = motion.spring;
  const ch = {
    liftY: sp(0, { ...POSE, eps: 0.05 }), liftK: sp(1, { w: POSE.w, eps: 0.0004 }), headOp: sp(1, { w: 26, eps: 0.004 }),
    lookX: sp(0, { w: 34, eps: 0.002 }), lookY: sp(0, { w: 34, eps: 0.002 }), jitRoll: sp(0, { w: 34 }), jitYaw: sp(0, { w: 34 }),
    hDy: sp(0, { w: 24, z: 0.9, eps: 0.05 }), hTilt: sp(0, { w: 24, z: 0.9 }), hYaw: sp(0, { w: 24, z: 0.9 }), hPitch: sp(0, { w: 24, z: 0.9 }), hK: sp(1, { w: 24, z: 0.9, eps: 0.0004 }),
    bob: sp(0, { w: 7, eps: 0.004 }), lid: sp(0, { w: 22, eps: 0.004 }), nict: sp(0, { w: 22, eps: 0.004 }), squint: sp(0, { w: 16, eps: 0.004 }),
    browL: sp(0, { w: 20, z: 0.8, eps: 0.05 }), browR: sp(0, { w: 20, z: 0.8, eps: 0.05 }), gazeX: sp(0, { w: 20, eps: 0.004 }), gazeY: sp(0, { w: 20, eps: 0.004 }),
    scrim: sp(0, { w: 14, eps: 0.003 }), colOp: sp(0, { w: 24, eps: 0.004 }), colY: sp(12, { w: 24, eps: 0.05 }),
  };
  // what the pulses of this frame add up to; cleared after every render
  const acc = { dx: 0, dy: 0, rot: 0, sx: 1, sy: 1, lid: 0, nict: 0, brow: 0, beak: 0, shx: 0, shy: 0, op: 1, bTy: 0, bSx: 1, bSy: 1 };
  const clearAcc = () => Object.assign(acc, { dx: 0, dy: 0, rot: 0, sx: 1, sy: 1, lid: 0, nict: 0, brow: 0, beak: 0, shx: 0, shy: 0, op: 1, bTy: 0, bSx: 1, bSy: 1 });

  /* ---------- pose (lift) ---------- */
  function poseY(name) {
    const g = geom();
    return name === 'gone' ? g.lift.gone : name === 'eyes' ? g.lift.eyes : name === 'keyboard' ? g.lift.kb.dy : -s.rise * g.S;
  }
  const poseK = (name) => (name === 'keyboard' ? geom().lift.kb.k : 1);
  const liftOffset = () => poseY(s.pose);
  function setPose(name, { w = POSE.w, z = POSE.z, instant = false } = {}) {
    s.pose = name;
    const y = poseY(name), k = poseK(name);
    if (instant) { ch.liftY.jump(y); ch.liftK.jump(k); }
    else if (calm() && s.phase === 'open') { // calm: a 160 ms fade instead of a move
      let moved = false;
      motion.pulse(160, (p) => { acc.op *= Math.abs(1 - 2 * p); if (p >= 0.5 && !moved) { moved = true; ch.liftY.jump(y); ch.liftK.jump(k); } });
    } else { ch.liftY.set(y, { w, z }); ch.liftK.set(k, { w }); }
    stateLabel();
  }
  function poseFor() {
    const g = geom();
    if (g.noHead) return 'gone';
    if (g.place === 'stacked') {
      if (s.keyboard) return 'keyboard';
      if (s.cardTall || s.booking || g.short) return 'eyes';
    }
    return 'full';
  }
  function updatePose(opts) {
    if (s.phase !== 'open') return;
    const p = poseFor();
    if (p !== s.pose) setPose(p, opts);
  }

  /* ---------- hold (the held gestures, by priority) ---------- */
  function holdFor() {
    const S = geom().S, away = geom().place === 'side' ? -1 : 1;
    if (calm()) return s.unavailable ? { browL: 6, browR: 6 } : {};
    if (s.unavailable) return { dy: 0.03 * S, tilt: 5, browL: 8, browR: 8 }; // sleepy: the lids are shut (applyLids)
    if (s.confused) return { tilt: -12, yaw: 4, browL: -26, browR: 10, gazeX: 0.5, gazeY: -0.5 };
    if (s.calling) return { dy: -0.02 * S, yaw: 16, tilt: -7, browL: -14, browR: -14, gazeX: 0.7 * away, gazeY: -0.6 };
    if (s.proud) return { dy: -0.01 * S, k: 1.03, browL: -22, browR: -22, squint: 0.72 };
    if (s.thinking) return s.thinkingLong ? { tilt: 14 * away, dy: -0.01 * S, browL: -16, browR: -6, gazeX: -0.6 * away, gazeY: -0.3 } : { dy: -0.015 * S, yaw: 9 * away, tilt: 3 * away, browL: -14, browR: -14, gazeX: 0.5 * away, gazeY: -0.85 };
    if (s.typing) return s.typingPause ? { dy: -0.015 * S, k: 1.05, browL: -12, browR: -12 } : { tilt: s.tiltSign > 0 ? 14 : -11, browL: s.tiltSign > 0 ? -18 : -4, browR: s.tiltSign > 0 ? -4 : -18 };
    if (s.lookBird) return { dy: -0.012 * S, pitch: 9, browL: -10, browR: -10, gazeY: -0.9 };
    return {};
  }
  function applyHold(w = 24, z = 0.9, extra = null) {
    const h = extra ?? holdFor(), o = { w, z };
    const go = (c, v) => (calm() ? c.jump(v) : c.set(v, o));
    go(ch.hDy, h.dy ?? 0); go(ch.hTilt, h.tilt ?? 0); go(ch.hYaw, h.yaw ?? 0); go(ch.hPitch, h.pitch ?? 0); go(ch.hK, h.k ?? 1);
    go(ch.browL, h.browL ?? 0); go(ch.browR, h.browR ?? 0); go(ch.gazeX, h.gazeX ?? 0); go(ch.gazeY, h.gazeY ?? 0); go(ch.squint, h.squint ?? 0);
    ch.bob.set(s.thinking && !calm() ? 1 : 0);
    if (s.thinking && !calm()) root.dataset.thinking = ''; else delete root.dataset.thinking;
    stateLabel();
  }

  /* ---------- eyelids. lid: the upper and lower lids (0 = open, 1 = shut: a blink, or sleepy when unavailable).
     nict: the third eyelid (0 = open, .53 = the glazed thinking stare, 1 = across), kept as the joke ---------- */
  const lidHeld = () => (s.unavailable ? 1 : 0);
  const nictHeld = () => (s.thinking && !calm() && !s.unavailable && !s.proud ? 0.53 : 0); // never glazed while celebrating
  const applyLids = (w = 22) => {
    if (calm()) { ch.lid.jump(lidHeld()); ch.nict.jump(nictHeld()); return; }
    ch.lid.set(lidHeld(), { w: Math.min(w, 16) }); ch.nict.set(nictHeld(), { w });
  };
  const lidPulse = (key, ms, a, b) => motion.pulse(ms, (p) => {
    const v = p < a ? smooth(p / a) : p < b ? 1 : 1 - smooth((p - b) / (1 - b));
    if (v > acc[key]) acc[key] = v;
  });
  /** A soft, happy blink of the real lids; slow = a long, contented one. */
  function blink(slowBlink = false) {
    if (calm() || s.phase === 'closed') return;
    if (slowBlink) lidPulse('lid', 760, 0.32, 0.62); else lidPulse('lid', 300, 0.4, 0.52);
  }
  /** The third eyelid sweeping across: the funny bird blink. */
  function membrane() {
    if (calm() || s.phase === 'closed') return;
    lidPulse('nict', 310, 0.36, 0.52);
  }
  function scheduleBlink() {
    const ms = s.rest ? rnd(8000, 12000) : s.typing ? rnd(1500, 3500) : rnd(3000, 7000);
    after(idle, ms, () => {
      if (Math.random() < 0.35) { membrane(); if (!s.rest && Math.random() < 0.4) after(idle, 380, membrane); } else { blink(Math.random() < 0.2); }
      scheduleBlink();
    });
  }
  /** Something went wrong (a send failed): a puzzled head tilt with one brow up, a blink, and back. Never a shake. */
  function confused() {
    if (calm()) return;
    s.confused = true;
    applyHold(20, 0.7);
    after(show, 380, () => blink());
    after(show, 1500, () => { s.confused = false; applyHold(14, 1); });
  }

  /* ---------- looking: toward the pointer, in quick turns that still take a few frames ---------- */
  let ptr = null, aimed = null, trackTimer = 0, lastInput = performance.now(), colRect = null;
  /** The card's rectangle, read on the idle timer (never in the pointer or frame path, so following the pointer reads no layout). */
  const refreshColumn = () => { colRect = el.card?.getBoundingClientRect() ?? null; };
  /** Look toward a point. Following the pointer uses a soft spring with a little overshoot (w 15, z .8: there in about
      0.3 s, a natural turn); a deliberate glance (a chip, the close button) is quicker. */
  function aimAt(p, w = 34, z = 1) {
    if (calm()) return;
    const g = geom();
    const cx = g.boxX + 0.5 * g.S, cy = g.boxY + liftOffset() + 0.45 * g.S;
    let dx = 0, dy = 0;
    if (p) { dx = clamp((p.x - cx) / (g.W * 0.5), -1, 1); dy = clamp((p.y - cy) / (g.H * 0.5), -1, 1); }
    ch.lookX.set(dx, { w, z }); ch.lookY.set(dy, { w, z });
  }
  /** Runs on every pointer move: a new target as soon as the pointer has moved a little, so the head starts turning in the
      very next frame. (It used to wait for a 220 ms timer and 80 px of travel, which read as lag.) */
  function trackTick() {
    if (s.phase !== 'open' || s.rest || calm() || document.hidden) return;
    let target = ptr;
    if (target) {
      const r = colRect;
      if (r && r.width && target.x >= r.left && target.x <= r.right && target.y >= r.top - 40 && target.y <= r.bottom + 120) target = { x: r.left + r.width * 0.3, y: r.top + r.height * 0.6 };
    }
    if (!target && !aimed) return;
    if (target && aimed && Math.hypot(target.x - aimed.x, target.y - aimed.y) < 6) return;
    aimed = target;
    aimAt(target, 15, 0.8);
  }
  function jerk() {
    if (s.phase === 'open' && !s.rest && !calm()) {
      ch.jitRoll.set((Math.random() < 0.5 ? -1 : 1) * rnd(2, 3), { w: 34 });
      ch.jitYaw.set(rnd(-2, 2), { w: 34 });
    }
    after(idle, rnd(2500, 6000), jerk);
  }
  function wake() {
    lastInput = performance.now();
    if (s.rest && s.phase === 'open') { s.rest = false; stateLabel(); }
  }
  function restCheck() {
    if (s.phase === 'open' && !s.rest && performance.now() - lastInput > 20000 * slow() && !s.talking && !s.thinking) {
      s.rest = true; aimed = null;
      ch.jitRoll.set(0, { w: 8 }); ch.jitYaw.set(0, { w: 8 });
      aimAt(null, 8);
      stateLabel();
    }
  }
  window.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'touch') { ptr = { x: e.clientX, y: e.clientY }; if (s.rest) wake(); trackTick(); }
    lastInput = performance.now();
  }, { passive: true });
  document.addEventListener('pointerleave', () => { ptr = null; trackTick(); }, { passive: true });
  window.addEventListener('blur', () => { ptr = null; });
  window.addEventListener('keydown', wake, { passive: true });
  window.addEventListener('pointerdown', safe((e) => {
    wake();
    if (e.pointerType === 'touch' && s.phase === 'open' && !calm()) { aimAt({ x: e.clientX, y: e.clientY }); after(idle, 700, () => aimAt(null, 20)); }
  }), { passive: true });

  function startIdle() {
    clearSet(idle);
    clearInterval(trackTimer);
    lastInput = performance.now();
    s.rest = false;
    if (calm()) return;
    refreshColumn();
    trackTimer = setInterval(safe(() => { refreshColumn(); restCheck(); }), 250);
    scheduleBlink();
    after(idle, rnd(2500, 6000), jerk);
  }
  function stopIdle() { clearSet(idle); clearInterval(trackTimer); }

  /* ---------- passing gestures: pulses added on top of the springs ---------- */
  const S = () => geom().S;
  const nod = () => motion.pulse(220, (p) => { acc.dy += 0.012 * S() * bump(p); });
  const gulp = () => motion.pulse(280, (p) => { acc.sy *= 1 - 0.016 * Math.sin(TAU * p) * (1 - 0.5 * p); });
  const shake = () => motion.pulse(440, (p) => { acc.rot += 5 * Math.sin(TAU * 2 * p) * Math.sin(Math.PI * p); });
  const outBack = (p) => (p < 1 / 3 ? smooth(p * 3) : 1 - smooth((p - 1 / 3) * 1.5));
  function lunge(pt) {
    const g = geom(), cx = g.boxX + 0.5 * g.S, cy = g.boxY + liftOffset() + 0.56 * g.S;
    const d = Math.hypot(pt.x - cx, pt.y - cy) || 1, ux = (pt.x - cx) / d, uy = (pt.y - cy) / d, reach = 0.025 * g.S;
    motion.pulse(300, (p) => { const e = outBack(p); acc.dx += ux * reach * e; acc.dy += uy * reach * e; acc.sx *= 1 + 0.04 * e; acc.sy *= 1 + 0.04 * e; });
  }
  /** A wobble of the picture (head and scrim, never the text): two swings that die away. It eases in over its first
      fifth: starting at full swing was a 2.7 px step in one 60 Hz frame, which reads as a pop. */
  function camShake(px, ms = 300) {
    if (calm()) return;
    motion.pulse(ms, (p) => { const a = px * smooth(Math.min(1, p * 5)) * (1 - p) * (1 - p); acc.shx += a * 0.6 * Math.sin(TAU * 3 * p); acc.shy += a * Math.sin(TAU * 2 * p); });
  }
  const openBeak = (ms) => motion.pulse(ms, (p) => { if (p < 1) acc.beak = 1; });
  /** Where captions emerge and sent messages land, on screen. `settled` = where it will be once the head is up. */
  function mouthPoint(settled = false) {
    const g = geom(), pose = settled ? poseFor() : s.pose;
    const k = pose === 'keyboard' ? g.lift.kb.k : 1;
    return { x: g.boxX + 0.5 * g.S, y: g.boxY + poseY(pose) + 0.56 * g.S * k };
  }
  function perchPoint(settled = false) {
    const g = geom();
    return { x: g.boxX + 0.62 * g.S, y: g.boxY + poseY(settled ? poseFor() : s.pose) + 0.03 * g.S };
  }

  /* ---------- the beak: one openness value that follows the words; frames change at most every 48 ms ---------- */
  let talkRun = null, beakV = 0, lastNod = 0, lastSquash = 0;
  function stopTalk() {
    talkRun = null;
    s.talking = null;
    delete root.dataset.talking;
  }
  function talk(schedule, who) {
    stopTalk();
    if (calm() || !schedule.length) return;
    s.talking = who;
    root.dataset.talking = who === 'tally' ? 'tally' : 'rep';
    if (who === 'tally' && s.bird) root.dataset.birdListen = ''; else delete root.dataset.birdListen;
    talkRun = { t0: motion.clock, ev: schedule, i: 0, who, openUntil: -1, end: schedule[schedule.length - 1].at + 260 };
    motion.wake();
  }
  function talkStep(clock) {
    const r = talkRun;
    if (!r) return 0;
    const tau = clock - r.t0;
    while (r.i < r.ev.length && r.ev[r.i].at <= tau) {
      const ev = r.ev[r.i], next = r.ev[r.i + 1];
      r.i++;
      if (r.who === 'tally') {
        r.openUntil = ev.at + clamp(0.6 * ((next?.at ?? ev.at + 200) - ev.at), 45, 110);
        if (ev.sentence && clock - lastNod > 1200) { lastNod = clock; nod(); }
      } else if (clock - lastSquash > 150) {
        lastSquash = clock;
        motion.pulse(170, (p) => { const b = bump(p); acc.bTy -= 7 * b; acc.bSx *= 1 - 0.05 * b; acc.bSy *= 1 + 0.06 * b; });
        if (Math.random() < 0.15) { s.lookBird = true; applyHold(); after(show, 700, () => { s.lookBird = false; applyHold(); }); }
      }
    }
    if (tau > r.end) { stopTalk(); return 0; }
    return r.who === 'tally' && tau < r.openUntil ? 1 : 0;
  }
  /** How open the beak is this frame, 0..1: eased toward the words' target, so the jaw never jumps. */
  function beakStep(clock, dt) {
    const target = talkStep(clock);
    beakV += (target - beakV) * (1 - Math.exp(-dt / (target > beakV ? 36 : 64)));
    if (beakV < 0.004) beakV = 0;
    return calm() ? 0 : Math.max(beakV, acc.beak);
  }

  /* ---------- sending: the copy flies into the beak and is eaten ---------- */
  function eat({ text, from, failed }) {
    if (calm() || s.pose === 'gone') return;
    const m = mouthPoint();
    const node = document.createElement('div');
    node.className = 'ea-fly-msg';
    node.textContent = text.length > 28 ? `${text.slice(0, 27)}…` : text;
    el.fly.append(node);
    const w = node.offsetWidth, h = node.offsetHeight;
    const x0 = from.right - w, y0 = from.top - h - 8, x1 = m.x - w / 2, y1 = m.y - h / 2;
    const peak = Math.min(y0, y1) - 70;
    lunge({ x: x0 + w / 2, y: y0 });
    const fly = node.animate([
      { transform: `translate(${x0}px, ${y0}px) scale(1)`, opacity: 0 },
      { opacity: 1, offset: 0.12 },
      { transform: `translate(${(x0 + x1) / 2}px, ${peak}px) scale(.7)`, offset: 0.5 },
      { transform: `translate(${x1}px, ${y1}px) scale(.3)`, opacity: 1, offset: 0.92 },
      { transform: `translate(${x1}px, ${y1}px) scale(.2)`, opacity: 0 },
    ], { duration: t(520), easing: 'cubic-bezier(.35,0,.65,1)', fill: 'forwards' });
    fly.onfinish = safe(() => {
      if (failed) {
        confused();
        node.animate([{ transform: `translate(${x1}px, ${y1}px) scale(.3)`, opacity: 0 }, { opacity: 1, offset: 0.2 }, { transform: `translate(${x0}px, ${y0}px) scale(.9)`, opacity: 0 }], { duration: t(520), easing: EASE.out, fill: 'forwards' }).onfinish = () => node.remove();
        return;
      }
      node.remove();
      openBeak(110);
      gulp();
      sound.play('gulp');
      feathers.puff(el.fxFront, Math.random() < 0.5 ? 2 : 3, { x: m.x, y: m.y + 10 });
    });
  }

  /* ---------- handoff: headset, notes, the small bird ---------- */
  const wHeadset = writer(el.headsetWrap, 'transform'), wHeadsetOp = writer(el.headsetWrap, 'opacity');
  const wBirdFly = writer(el.birdFly, 'transform'), wBirdOp = writer(el.birdWrap, 'opacity'), wBirdSq = writer(el.birdSquash, 'transform');
  function dropHeadset() {
    if (s.headset) return;
    s.headset = true;
    if (calm()) { wHeadset('rotate(2deg)'); motion.pulse(160, (p) => wHeadsetOp(shownOp(p))); return; }
    wHeadsetOp('1');
    motion.pulse(640, (p) => {
      const y = p < 0.6 ? lerp(-115, 2.5, 1 - (1 - p / 0.6) ** 2 * (1 - p / 0.6)) : p < 0.8 ? lerp(2.5, -2, smooth((p - 0.6) / 0.2)) : lerp(-2, 0, smooth((p - 0.8) / 0.2));
      const rot = p < 0.6 ? lerp(-10, 4, p / 0.6) : p < 0.8 ? lerp(4, 0, (p - 0.6) / 0.2) : lerp(0, 2, (p - 0.8) / 0.2);
      wHeadset(`translate3d(0,${r2(y)}%,0) rotate(${r2(rot)}deg)`);
    });
    [...el.notes.children].forEach((n, i) => {
      n.animate([
        { transform: 'translate(0,0) rotate(-10deg) scale(.6)', opacity: 0 },
        { opacity: 1, offset: 0.2 },
        { transform: `translate(${30 + i * 26}px, ${-140 - i * 30}px) rotate(${i % 2 ? 18 : -14}deg) scale(1)`, opacity: 0 },
      ], { duration: t(1500), delay: t(520 + i * 260), easing: EASE.out, iterations: 2 });
    });
  }
  /** A happy hop of the whole head: up, a soft landing with a little squash. h = height in fractions of S. */
  const happyHop = (h) => motion.pulse(440, (p) => {
    const up = Math.sin(Math.PI * Math.min(1, p / 0.8)), land = p > 0.78 ? bump((p - 0.78) / 0.22) : 0;
    acc.dy -= h * S() * up; acc.sx *= 1 - 0.015 * up + 0.03 * land; acc.sy *= 1 + 0.025 * up - 0.045 * land;
  });
  const hop = () => motion.pulse(340, (p) => { const up = Math.sin(Math.PI * Math.min(1, p / 0.8)), land = p > 0.75 ? bump((p - 0.75) / 0.25) : 0; acc.bTy -= 34 * up; acc.bSx *= 1 - 0.04 * up + 0.1 * land; acc.bSy *= 1 + 0.05 * up - 0.12 * land; });
  function birdArrive() {
    if (s.bird) return;
    s.bird = true;
    sound.play('tweet');
    if (calm()) { motion.pulse(160, (p) => wBirdOp(shownOp(p))); return; }
    const g = geom(), pt = perchPoint();
    const dx = g.W + 60 - pt.x, dy = -pt.y - 90;
    root.dataset.birdFlying = '';
    wBirdOp('1');
    // a curved approach: three control points, eased so it slows into the perch
    motion.pulse(760, (p) => {
      const e = 1 - (1 - p) ** 2.2, u = 1 - e;
      const x = u * u * dx + 2 * u * e * dx * 0.45, y = u * u * dy + 2 * u * e * -110;
      wBirdFly(`translate3d(${r1(x)}px,${r1(y)}px,0) rotate(${r2(lerp(-18, 0, e))}deg)`);
    }, () => {
      delete root.dataset.birdFlying;
      motion.pulse(280, (p) => { const d = Math.sin(TAU * p) * (1 - p); acc.bSx *= 1 + 0.2 * d; acc.bSy *= 1 - 0.24 * d; });
      after(show, 320, hop);
    });
  }

  /* ---------- booking confirmed: screech and a burst of feathers ---------- */
  function celebrate(target) {
    s.booking = false;
    s.cardTall = false;
    if (calm()) { if (target) feathers.land(target).getAnimations().forEach((a) => a.finish()); updatePose(); return; }
    const delay = s.pose === 'full' ? 0 : 320;
    updatePose();
    after(show, delay, () => {
      s.rise = 0.04;
      setPose('full', { w: 18, z: 0.7 });
      s.proud = true;
      applyHold(20);
      applyLids(26);
      openBeak(560);
      happyHop(0.055);
      after(show, 470, () => happyHop(0.03));
      sound.play('screech');
      const g = geom(), m = mouthPoint();
      feathers.burst(el.fxBack, g.place === 'stacked' ? 18 : 34, { x: m.x, y: m.y - 0.3 * g.S, bottom: g.H + 40 });
      if (target) feathers.land(target);
      if (s.bird) { hop(); after(show, 380, hop); }
      after(show, 3000, () => { s.proud = false; s.rise = 0; applyHold(10, 1); applyLids(); if (s.phase === 'open') setPose(poseFor(), { w: 9 }); });
    });
  }

  /* ---------- the wing shadow and the swoop: pulses on their own elements ---------- */
  const wShadow = writer(el.shadow, 'transform'), wShadowOp = writer(el.shadow, 'opacity');
  let shadowRun = null;
  function playShadow(trigger, reverse = false) {
    const g = geom();
    const tx = trigger ? trigger.left + trigger.width / 2 : g.W - 60, ty = trigger ? trigger.top + trigger.height / 2 : g.H - 60;
    const sx = -0.3 * g.W, sy = -0.4 * g.H;
    const len = Math.hypot(tx - sx, ty - sy) || 1, ux = (tx - sx) / len, uy = (ty - sy) / len;
    const far = Math.max(g.W, g.H) * 1.3;
    const ex = tx + ux * far, ey = ty + uy * far;
    const ew = Math.max(g.W, g.H) * 1.5, eh = (ew * 9) / 16;
    const ang = r2((Math.atan2(uy, ux) * 180) / Math.PI + 90 + (reverse ? 180 : 0));
    const [a, b] = reverse ? [[ex, ey], [sx, sy]] : [[sx, sy], [ex, ey]];
    const peak = reverse ? 0.2 : 0.34;
    shadowRun?.cancel();
    shadowRun = motion.pulse(reverse ? 700 : 820, (p) => {
      const e = smooth(p);
      wShadow(`translate3d(${r1(lerp(a[0], b[0], e) - ew / 2)}px,${r1(lerp(a[1], b[1], e) - eh / 2)}px,0) rotate(${ang}deg)`);
      wShadowOp(String(r3(peak * Math.sin(Math.PI * p) ** 1.5)));
    }, () => { shadowRun = null; wShadowOp('0'); });
  }
  let swoopRun = null;
  function removeSwoop() { swoopRun?.cancel(); swoopRun = null; el.swoop.replaceChildren(); }
  function playSwoop() {
    removeSwoop();
    const g = geom(), parts = art.flight;
    if (!parts) return;
    const fw = Math.max(g.W, g.H * 1.25), fh = (fw * 9) / 16;
    const f = document.createElement('div');
    f.className = 'ea-flier';
    f.style.cssText = `width:${fw}px;height:${fh}px;opacity:0`;
    const w = {};
    for (const [cls, n] of [['ea-wl', parts.wingL], ['ea-wr', parts.wingR], ['ea-body', parts.body], ['ea-talons', parts.talons]]) {
      if (!n) continue;
      n.className = cls;
      n.style.transform = '';
      f.append(n);
      w[cls] = writer(n, 'transform');
    }
    const wT = parts.talons ? writer(parts.talons, 'opacity') : null;
    const wF = writer(f, 'transform'), wO = writer(f, 'opacity');
    el.swoop.append(f);
    const bird = 0.65 * fh; // the bird's height in the art, at scale 1
    const s0 = (0.06 * g.H) / bird, s2 = Math.max(3.2, (1.5 * g.H) / bird);
    const yEnd = g.H + (fh * s2) / 2 + 24; // the whole picture is below the window when the pulse ends
    const A = 0.64;
    let abortAt = null;
    const run = motion.pulse(960, (p) => {
      const u = clamp((p - A) / (1 - A), 0, 1);
      const k = s0 * (s2 / s0) ** (p ** 1.7);
      const y = lerp(0.28, 0.56, smooth(Math.min(1, p / A))) * g.H + (yEnd - 0.56 * g.H) * u * u;
      wF(`translate3d(${r1(g.W / 2 - fw / 2)}px,${r1(y - fh / 2)}px,0) scale(${r4(k)})`);
      const flare = smooth(clamp((p - 0.5) / 0.16, 0, 1));
      const th = 13 * Math.sin(TAU * 2.5 * Math.min(p, A) / A) * (1 - flare) + 14 * flare, sx = r3(1 + 0.12 * flare);
      w['ea-wl']?.(`rotate(${r2(th)}deg) scaleX(${sx})`);
      w['ea-wr']?.(`rotate(${r2(-th)}deg) scaleX(${sx})`);
      const tal = smooth(clamp((p - 0.48) / 0.3, 0, 1));
      w['ea-talons']?.(`translate3d(0,${r2(4 * tal)}%,0) scale(${r3(1 + 0.7 * tal)})`);
      wT?.(String(r3(tal)));
      let op = smooth(clamp(p / 0.06, 0, 1));
      if (run.abort && abortAt == null) abortAt = motion.clock;
      if (abortAt != null) { op *= 1 - (motion.clock - abortAt) / 150; if (op <= 0) { removeSwoop(); return; } }
      wO(String(r3(op)));
    }, () => { if (swoopRun === run) removeSwoop(); });
    swoopRun = run;
  }
  /** The swoop fades out instead of vanishing when the show is skipped or closed. */
  const fadeSwoop = () => { if (swoopRun) swoopRun.abort = true; };

  /* ---------- the launcher: a short-lived animation each time, on an element the loop never writes ---------- */
  function launcherOff(delay) {
    const L = el.launcher;
    if (!L || L.hidden) return;
    at(delay, () => {
      if (calm()) { L.hidden = true; return; }
      L.animate([{ transform: 'none', opacity: 1 }, { transform: 'translate(40px,60px) rotate(40deg)', opacity: 0 }], { duration: t(200), easing: EASE.in, fill: 'forwards' })
        .onfinish = () => { L.hidden = true; L.getAnimations().forEach((a) => a.cancel()); };
    });
  }
  function launcherBack() {
    const L = el.launcher;
    if (!L) return;
    L.getAnimations().forEach((a) => a.cancel());
    L.hidden = false;
    if (calm()) return;
    L.animate([{ transform: 'scale(.4)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: t(260), easing: EASE.pop });
    const eye = L.querySelector('.ea-launcher-eye');
    const r = eye.getBoundingClientRect();
    const url = art.featherSprites?.find((x) => x.kind === 'tail')?.url;
    if (!url) return;
    const fth = document.createElement('img');
    fth.className = 'ea-feather';
    fth.alt = '';
    fth.src = url;
    fth.style.cssText = 'position:fixed;width:16px;z-index:2147482001;opacity:0';
    document.body.append(fth);
    fth.animate([
      { transform: `translate(${r.left - 40}px, ${r.top - 160}px) rotate(-50deg)`, opacity: 0 },
      { transform: `translate(${r.left + 30}px, ${r.top - 70}px) rotate(20deg)`, opacity: 1, offset: 0.5 },
      { transform: `translate(${r.left + 24}px, ${r.top + 4}px) rotate(-8deg)`, opacity: 1, offset: 0.85 },
      { transform: `translate(${r.left + 24}px, ${r.top + 8}px) rotate(-8deg)`, opacity: 0 },
    ], { duration: t(1300), easing: EASE.out }).onfinish = () => fth.remove();
  }

  /* ---------- the entrance ---------- */
  let onColumn = null, onSettle = null;
  const fire = (k) => { const f = k === 'col' ? onColumn : onSettle; if (k === 'col') onColumn = null; else onSettle = null; f && safe(f)(); };
  function showColumn(w = 24) {
    if (calm()) { ch.colY.jump(0); ch.colOp.set(1, { w: Math.max(w, 28) }); } else { ch.colOp.set(1, { w }); ch.colY.set(0, { w }); }
    fire('col');
  }
  function settle() {
    s.phase = 'open';
    root.dataset.phase = 'open';
    applyHold();
    applyLids();
    startIdle();
    fire('col');
    fire('settle');
    updatePose();
    stateLabel();
  }
  function open({ kind, trigger, column, settled }) {
    const reopening = s.phase === 'closing';
    clearSet(show);
    stopIdle();
    onColumn = column;
    onSettle = settled;
    s.kind = kind;
    s.phase = 'entering';
    root.dataset.phase = 'entering';
    s.rise = 0;
    if (!reopening) { // from closed: everything starts from its closed value (nothing is on screen yet)
      setPose('gone', { instant: true });
      ch.headOp.jump(1); ch.colOp.jump(0); ch.colY.jump(12); ch.scrim.jump(0);
      ch.lookX.jump(0); ch.lookY.jump(0); ch.jitRoll.jump(0); ch.jitYaw.jump(0);
      for (const c of [ch.hDy, ch.hTilt, ch.hYaw, ch.hPitch]) c.jump(0);
      ch.hK.jump(1); ch.bob.jump(0); ch.lid.jump(lidHeld()); ch.nict.jump(nictHeld()); ch.squint.jump(0);
      for (const c of [ch.browL, ch.browR, ch.gazeX, ch.gazeY]) c.jump(0);
    }
    const L = el.launcher;
    if (L && !L.hidden && !calm()) L.animate([{ transform: 'none' }, { transform: 'scale(.92)' }, { transform: 'none' }], { duration: t(120) });
    sound.unlock();
    // where the head ends up: all the way up, or only its eyes when a tall card is already there (a phone, on a reopen).
    // Going there directly saves it from rising in full behind the card and sinking again as soon as it has settled.
    const rest = kind === 'swoop' && !reopening ? 'full' : poseFor();
    if (reopening) ch.headOp.set(1, { w: 22 });
    else if (kind !== 'fade' && !calm()) { // prime: the head sits where it will end up, unseen, so every layer of it is painted before it rises
      setPose(rest, { instant: true });
      ch.headOp.jump(0);
      at(kind === 'rise' ? PRIME.rise : PRIME.swoop, () => { setPose('gone', { instant: true }); ch.headOp.jump(1); });
    }
    // Without the swoop the column and the scrim come in together. The column leads and the scrim follows slowly: two
    // fades of the same speed leave the card half there over a page already half dark, a dip in brightness (15% over a
    // light page) that reads as a flick. This way the card's place only ever gets lighter.
    if (kind === 'fade' || calm()) {
      if (L) L.hidden = true;
      ch.scrim.set(0.72, { w: SCRIM_W });
      setPose(rest, { instant: true });
      ch.headOp.jump(0); ch.headOp.set(1, { w: 22 });
      showColumn(30);
      at(280, settle);
      return;
    }
    if (kind === 'rise' || reopening) {
      if (L) launcherOff(0);
      fadeSwoop();
      ch.scrim.set(0.72, { w: SCRIM_W });
      at(PRIME.rise + 20, () => setPose(rest, { w: 11, z: 0.82 }));
      showColumn(30);
      at(500, settle);
      at(620, () => blink());
      return;
    }
    // the full swoop
    if (sound.soundOn()) at(300, () => sound.play('whoosh'));
    at(60, () => { playShadow(trigger); ch.scrim.set(0.4, { w: 9 }); });
    at(360, playSwoop);
    at(1020, () => ch.scrim.set(0.72, { w: 14 }));
    launcherOff(1200);
    at(1220, () => {
      const g = geom();
      feathers.fall(el.fxBack, 12, { x: 0, y: -0.1 * g.H, w: g.W, h: 0.6 * g.H, until: g.H + 40 });
    });
    at(1640, () => { setPose('eyes', { w: 13 }); showColumn(); });
    at(2160, () => membrane());
    at(2400, () => setPose(poseFor(), { w: 11, z: 0.8 }));
    at(2620, () => applyHold(22, 0.8, { tilt: 6 }));
    at(2940, () => applyHold(14, 1));
    at(2990, () => { s.phase = 'open'; root.dataset.phase = 'open'; startIdle(); updatePose(); stateLabel(); });
    at(3000, () => fire('settle'));
  }
  /** Any key (not Esc) or click during the show goes to the settled state: the head fades in where it belongs. */
  function skip() {
    if (s.phase !== 'entering') return false;
    clearSet(show);
    fadeSwoop();
    if (el.launcher) el.launcher.hidden = true;
    ch.scrim.set(0.72, { w: SCRIM_W });
    const p = poseFor();
    if (Math.abs(ch.liftY.x - poseY(p)) > 4) { setPose(p, { instant: true }); ch.headOp.jump(0); ch.headOp.set(1, { w: 24 }); } else { setPose(p); ch.headOp.set(1, { w: 24 }); }
    showColumn(30);
    settle();
    return true;
  }

  /** Closed at once, everything back to its resting value (the QA strip's replay). */
  function reset() {
    clearSet(show);
    stopIdle();
    stopTalk();
    removeSwoop();
    shadowRun?.cancel(); shadowRun = null; wShadowOp('0');
    s.phase = 'closed';
    root.dataset.phase = 'closed';
    s.rise = 0;
    s.proud = false;
    setPose('gone', { instant: true });
    ch.headOp.jump(1); ch.colOp.jump(0); ch.colY.jump(12); ch.scrim.jump(0);
    if (el.launcher) { el.launcher.getAnimations().forEach((a) => a.cancel()); el.launcher.hidden = false; }
  }
  let closeWait = null;
  function close({ unlocked, done }) {
    clearSet(show);
    stopIdle();
    stopTalk();
    fadeSwoop();
    closeWait?.cancel();
    s.phase = 'closing';
    root.dataset.phase = 'closing';
    const finish = () => { closeWait = null; if (s.phase !== 'closing') return; s.phase = 'closed'; root.dataset.phase = 'closed'; safe(done)(); motion.settleAll(); };
    if (calm()) {
      for (const c of [ch.colOp, ch.scrim, ch.headOp]) c.set(0, { w: 28 });
      at(160, () => { safe(unlocked)(); if (el.launcher) { el.launcher.getAnimations().forEach((a) => a.cancel()); el.launcher.hidden = false; } });
      at(170, () => { closeWait = motion.settled([ch.colOp, ch.scrim, ch.headOp], () => { setPose('gone', { instant: true }); ch.headOp.jump(1); finish(); }); });
      return;
    }
    ch.colOp.set(0, { w: 30 }); ch.colY.set(12, { w: 30 });
    const tb = el.topbar.getBoundingClientRect();
    aimAt({ x: tb.right, y: tb.top });
    applyHold(20, 1, {});
    ch.bob.set(0); ch.lid.set(0); ch.nict.set(0);
    at(80, () => setPose('eyes', { w: 15 }));
    at(400, () => blink());
    at(520, () => setPose('gone', { w: 15 }));
    at(560, () => { ch.scrim.set(0, { w: 17 }); playShadow(el.launcher && !el.launcher.hidden ? el.launcher.getBoundingClientRect() : null, true); });
    at(700, () => safe(unlocked)());
    at(760, launcherBack);
    // The dialog is hidden as soon as nothing of it is left on screen: the scrim and the column have faded out, the wing
    // shadow has passed and the head is below the edge (its box rests 3% of its size under it). Waiting for the lift
    // spring's last fraction of a pixel instead kept the loop committing frames that changed nothing for 140 ms.
    at(900, () => {
      const offscreen = () => ch.scrim.rest && ch.colOp.rest && !shadowRun && Math.abs(ch.liftY.to - ch.liftY.x) < 1;
      const h = (closeWait = motion.pulse(1e12, () => {
        if (s.phase !== 'closing') { h.cancel(); if (closeWait === h) closeWait = null; return; } // reopened or reset meanwhile
        if (!offscreen()) return;
        h.cancel(); setPose('gone', { instant: true }); finish();
      }));
    });
  }

  /* ---------- cues from the stage ---------- */
  let typingFlip = 0, thinkLong = 0;
  const handlers = {
    'composer:input'() {
      wake();
      if (!s.typing) { s.typing = true; s.tiltSign = 1; applyHold(); flipLater(); }
      if (s.typingPause) { s.typingPause = false; applyHold(); }
    },
    'composer:pause'() { if (s.typing) { s.typingPause = true; applyHold(16, 1); } },
    'composer:clear'() { if (s.typing || s.typingPause) { s.typing = false; s.typingPause = false; clearTimeout(typingFlip); applyHold(); } },
    send(d) { s.typing = false; s.typingPause = false; clearTimeout(typingFlip); applyHold(); eat(d); },
    typing({ author }) {
      clearTimeout(thinkLong);
      if (author === 'tally') {
        s.thinking = true; s.thinkingLong = false;
        thinkLong = setTimeout(safe(() => { if (s.thinking) { s.thinkingLong = true; applyHold(10, 1); } }), t(4000));
      } else s.thinking = false;
      if (author && author !== 'tally') s.lookBird = true;
      applyHold(12, 1);
      applyLids();
    },
    'typing:end'() { clearTimeout(thinkLong); s.thinking = false; s.thinkingLong = false; s.lookBird = false; applyHold(20, 1); applyLids(26); },
    talk({ schedule, author }) { sound.play('clack'); talk(schedule, author === 'tally' ? 'tally' : 'rep'); },
    'talk:end'() { stopTalk(); },
    chips({ rects }) {
      if (calm() || !rects?.length) return;
      const r = rects[0];
      aimAt({ x: r.left, y: r.top });
      after(idle, 600, () => aimAt(ptr));
      after(idle, 1100, () => aimAt({ x: r.left, y: r.top }));
    },
    'chip:hover'({ rect }) { if (calm()) return; aimAt({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }); aimed = null; nod(); },
    'handoff:connecting'() {
      if (calm()) { dropHeadset(); return; }
      s.calling = true;
      applyHold(20, 0.85);
      after(show, 200, dropHeadset);
      after(show, 380, () => { openBeak(520); shake(); sound.play('call'); });
      after(show, 900, () => { s.calling = false; applyHold(16, 1); });
    },
    // knock: the scripted conversation started over: the rep's bird and the headset leave the head
    'handoff:reset'() {
      s.bird = false; s.headset = false; s.lookBird = false;
      delete root.dataset.birdListen; delete root.dataset.birdFlying;
      wBirdOp(shownOp(0)); wHeadsetOp(shownOp(0)); wBirdFly(''); wHeadset('');
      applyHold();
    },
    join() {
      s.lookBird = true;
      applyHold(20, 1);
      after(show, 300, () => { s.lookBird = false; applyHold(16, 1); blink(true); });
      birdArrive();
    },
    card({ tall }) { s.cardTall = !!tall; updatePose(); },
    'booking:offered'() { s.booking = true; updatePose(); },
    'booking:closed'() { s.booking = false; updatePose(); },
    'booking:confirmed'({ target }) { celebrate(target); },
    keyboard({ open: kb }) { s.keyboard = !!kb; updatePose({ w: 16 }); },
    'connection:lost'() { s.unavailable = true; root.dataset.unavailable = ''; applyHold(9, 1); applyLids(14); stopTalk(); },
    'connection:back'() { s.unavailable = false; delete root.dataset.unavailable; applyLids(); applyHold(14, 1); after(show, 420, () => { nod(); blink(); }); },
    relayout() {
      if (s.phase === 'closed') return;
      setPose(s.phase === 'open' ? poseFor() : s.pose, { instant: true });
      applyHold();
    },
    calm(on) {
      if (on) {
        stopIdle(); stopTalk();
        for (const c of [ch.lookX, ch.lookY, ch.jitRoll, ch.jitYaw]) c.jump(0);
        applyHold(); applyLids();
      } else if (s.phase === 'open') { applyHold(); applyLids(); startIdle(); }
      motion.wake();
    },
    visibility({ hidden }) {
      if (hidden) { root.dataset.hidden = ''; stopIdle(); } else { delete root.dataset.hidden; if (s.phase === 'open') startIdle(); }
    },
  };
  function flipLater() {
    clearTimeout(typingFlip);
    typingFlip = setTimeout(safe(() => {
      if (!s.typing) return;
      if (!s.typingPause) { s.tiltSign *= -1; applyHold(22, 0.9); }
      flipLater();
    }), t(rnd(1500, 3000)));
  }
  function cue(name, data = {}) {
    const fn = handlers[name];
    if (!fn) return;
    try { fn(data); } catch (e) { console.error('[eagle director]', name, e); }
    stateLabel();
  }
  function mode() {
    if (s.phase !== 'open') return s.phase;
    if (s.unavailable) return 'unavailable';
    if (s.proud) return 'booking confirmed';
    if (s.booking) return 'booking offered';
    if (s.talking) return s.talking === 'tally' ? 'talking' : 'rep talking';
    if (s.thinking) return s.thinkingLong ? 'thinking, long' : 'thinking';
    if (s.typing) return s.typingPause ? 'typing pause' : 'visitor typing';
    if (s.rest) return 'rest';
    return 'idle';
  }
  function stateLabel() {
    if (!el.state || !('debug' in root.dataset)) return;
    el.state.textContent = `mode: ${mode()} · pose: ${s.pose} · ${calm() ? 'calm' : 'motion'}${s.bird ? ' · bird' : ''}${s.headset ? ' · headset' : ''}`;
  }

  /* ---------- the one place that writes the head, the scrim and the column ---------- */
  const wLift = writer(el.lift, 'transform'), wLiftOp = writer(el.lift, 'opacity'), wPose = writer(el.pose, 'transform');
  const wLidL = writer(el.lidL, 'transform'), wLidR = writer(el.lidR, 'transform');
  const wIrisL = writer(el.irisL, 'transform'), wIrisR = writer(el.irisR, 'transform');
  const wUpL = writer(el.upL, 'transform'), wUpR = writer(el.upR, 'transform'), wLowL = writer(el.lowL, 'transform'), wLowR = writer(el.lowR, 'transform');
  const wBrowL = writer(el.browL, 'transform'), wBrowR = writer(el.browR, 'transform'), wJaw = writer(el.jaw, 'transform');
  const wScrim = writer(el.scrim, 'opacity'), wScrimT = writer(el.scrim, 'transform'), wHeadT = writer(el.headBox, 'transform');
  const wCol = writer(el.col, 'transform'), wColOp = writer(el.col, 'opacity'), wTop = writer(el.topbar, 'transform'), wTopOp = writer(el.topbar, 'opacity');
  let bobPhase = 0;
  motion.render((clock, dt) => {
    const g = geom();
    if (!g) return;
    const still = calm();
    // lift: the pose
    wLift(`translate3d(0,${r2(ch.liftY.x)}px,0) scale(${r4(ch.liftK.x)})`);
    wLiftOp(shownOp(ch.headOp.x * acc.op));
    // pose: looking + the held gesture + passing gestures + the thinking bob, as one transform
    const a = still ? 0 : ch.bob.x;
    if (a > 0) bobPhase += (dt / 3600) * TAU;
    const bob = a * (0.5 - 0.5 * Math.cos(bobPhase));
    const lx = ch.lookX.x, ly = ch.lookY.x, q = still ? { dx: 0, dy: 0, rot: 0, sx: 1, sy: 1 } : acc;
    const tx = lx * 0.016 * g.S + q.dx, ty = ly * 0.008 * g.S + ch.hDy.x + q.dy - 0.008 * g.S * bob;
    const yaw = lx * 7 + ch.jitYaw.x + ch.hYaw.x, pitch = -ly * 5 + ch.hPitch.x, roll = lx * 2 + ch.jitRoll.x + ch.hTilt.x + q.rot - bob;
    wPose(`translate3d(${r2(tx)}px,${r2(ty)}px,0) perspective(900px) rotateY(${r2(yaw)}deg) rotateX(${r2(pitch)}deg) rotate(${r2(roll)}deg) scale(${r4(ch.hK.x * q.sx)},${r4(ch.hK.x * q.sy)})`);
    // the eyes: irises look (the pointer plus the held gaze), the lids blink, the third eyelid sweeps across
    const gx = clamp(lx * 0.9 + ch.gazeX.x, -1, 1), gy = clamp(ly * 0.8 + ch.gazeY.x, -1, 1);
    const iris = `translate3d(${r2(gx * 13)}%,${r2(gy * 11)}%,0)`;
    wIrisL(iris); wIrisR(iris);
    const shut = still ? ch.lid.x : Math.max(ch.lid.x, acc.lid), sq = Math.max(ch.squint.x, shut);
    const up = `translate3d(0,${r2((shut - 1) * 80)}%,0)`, low = `translate3d(0,${r2((1 - sq) * 62 + shut * 4)}%,0)`;
    wUpL(up); wUpR(up); wLowL(low); wLowR(low);
    const nict = still ? ch.nict.x : Math.max(ch.nict.x, acc.nict);
    const lid = r1((1 - nict) * 110);
    wLidL(`translate3d(${lid}%,0,0)`); wLidR(`translate3d(${-lid}%,0,0)`);
    wBrowL(`translate3d(0,${r2(ch.browL.x + acc.brow)}%,0)`); wBrowR(`translate3d(0,${r2(ch.browR.x + acc.brow)}%,0)`);
    const v = beakStep(clock, dt);
    wJaw(v > 0 ? `translate3d(0,${r2(v * 2.4)}%,0) scale(1,${r4(1 + 0.36 * v)})` : 'none');
    // scrim, column, top bar, the jolt
    wScrim(shownOp(ch.scrim.x));
    const jolt = still || (!acc.shx && !acc.shy) ? '' : `translate3d(${r1(acc.shx)}px,${r1(acc.shy)}px,0)`;
    wScrimT(jolt); wHeadT(jolt);
    const col = `translate3d(0,${r2(ch.colY.x)}px,0)`, op = shownOp(ch.colOp.x);
    wCol(col); wColOp(op); wTop(col); wTopOp(op);
    // the small bird's squash
    wBirdSq(still || (!acc.bTy && acc.bSx === 1 && acc.bSy === 1) ? '' : `translate3d(0,${r2(acc.bTy)}%,0) scale(${r3(acc.bSx)},${r3(acc.bSy)})`);
    clearAcc();
  });
  motion.keep(() => !!talkRun || beakV > 0 || (ch.bob.x > 0 && !calm()));

  return {
    open: safe(open), close: safe(close), skip: safe(skip), reset: safe(reset), cue,
    mouthPoint, perchPoint,
    state: () => ({ ...s, mode: mode() }),
    get phase() { return s.phase; },
  };
}
