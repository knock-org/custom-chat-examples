// The one animation loop of the theme. Every long-lived element is written from here and nowhere else:
// a value is a damped spring that is only ever given a new target (never restarted), a passing move is a
// pulse that is added on top, and a renderer turns the values into one transform/opacity write per element.
// The loop parks itself when nothing moves, so the page does no script per frame at rest.

const MAX_STEP = 0.004; // seconds; springs are sub-stepped so a long frame cannot make them overshoot

export function createMotion({ slow = () => 1 } = {}) {
  const springs = new Set(), pulses = new Set(), renderers = [], keepers = [];
  let raf = 0, last = 0, clock = 0, frame = 0;

  /** A damped spring. w = angular speed (about 4.7 / w seconds to arrive), z = damping (1 = no overshoot).
      land = a lowest speed (units per second) for the last stretch. A spring alone ends in a crawl: its last few pixels
      take a quarter of a second, and text riding on it moves one device pixel, waits several frames, moves one more.
      With land set, once the spring is slower than that it finishes at that speed and stops. */
  function spring(x0, { w = 16, z = 1, eps = 0.01, land = 0 } = {}) {
    const s = {
      x: x0, v: 0, to: x0, w, z, eps, land, rest: true,
      /** A new target from wherever it is now, keeping its speed. */
      set(to, o) {
        if (o?.w != null) s.w = o.w;
        if (o?.z != null) s.z = o.z;
        if (to === s.to && s.rest) return s;
        s.to = to; s.rest = false; wake();
        return s;
      },
      /** There at once (reduced motion, a resize, a reset). */
      jump(to) { s.x = s.to = to; s.v = 0; s.rest = true; wake(); return s; },
    };
    springs.add(s);
    return s;
  }
  function advance(s, dt) {
    let n = Math.max(1, Math.ceil(dt / MAX_STEP));
    const h = dt / n;
    while (n--) {
      const d = s.to - s.x;
      if (s.land && Math.abs(s.v) < s.land && Math.abs(d) < (2 * s.land) / s.w) { // the last stretch, at a steady speed
        if (Math.abs(d) <= s.land * h) { s.x = s.to; s.v = 0; s.rest = true; return; }
        s.v = Math.sign(d) * s.land;
        s.x += s.v * h;
        continue;
      }
      s.v += (s.w * s.w * d - 2 * s.z * s.w * s.v) * h;
      s.x += s.v * h;
    }
    if (Math.abs(s.to - s.x) < s.eps && Math.abs(s.v) < s.eps * 8) { s.x = s.to; s.v = 0; s.rest = true; }
  }

  /** A passing move: draw(p) is called every frame with p from 0 to 1, then done(). Returns a handle with cancel(). */
  function pulse(ms, draw, done) {
    const p = { t0: clock, ms: Math.max(1, ms), draw, done, cancel() { pulses.delete(p); } };
    pulses.add(p);
    wake();
    return p;
  }

  function tick(t) {
    raf = 0;
    const real = last ? Math.min(t - last, 50) : 1000 / 120;
    last = t;
    const dt = real / slow();
    clock += dt;
    frame++;
    for (const s of springs) if (!s.rest) advance(s, dt / 1000);
    for (const p of pulses) {
      const k = Math.min(1, (clock - p.t0) / p.ms);
      try { p.draw(k); } catch (e) { console.error('[eagle motion]', e); pulses.delete(p); continue; }
      if (k >= 1) { pulses.delete(p); try { p.done?.(); } catch (e) { console.error('[eagle motion]', e); } }
    }
    for (const r of renderers) { try { r(clock, dt); } catch (e) { console.error('[eagle motion]', e); } }
    let busy = pulses.size > 0;
    if (!busy) for (const s of springs) if (!s.rest) { busy = true; break; }
    if (!busy) for (const k of keepers) if (k()) { busy = true; break; }
    if (busy) raf = requestAnimationFrame(tick); else last = 0;
  }
  function wake() { if (!raf) raf = requestAnimationFrame(tick); }

  return {
    spring, pulse, wake,
    /** fn(clock, dt) runs once per frame after the springs and pulses have moved. */
    render(fn) { renderers.push(fn); },
    /** fn() returns true while something outside the springs still needs frames (a type-out, a talking beak). */
    keep(fn) { keepers.push(fn); },
    /** Loop time in ms. It runs slower under the QA strip's 0.25x speed. */
    get clock() { return clock; },
    get frame() { return frame; },
    get running() { return !!raf; },
    /** Every spring to its target at once, and at rest. For the moment the dialog is hidden: nothing is left to move
        towards, and a loop that keeps writing to hidden elements only makes the browser commit frames that draw nothing. */
    settleAll() { for (const s of springs) if (!s.rest) { s.x = s.to; s.v = 0; s.rest = true; } wake(); },
    /** Calls fn once every listed spring is at rest (at once if they already are). Returns a handle with cancel(). */
    settled(list, fn) {
      const there = () => list.every((s) => s.rest);
      if (there()) { fn(); return { cancel() {} }; }
      const h = pulse(1e12, () => { if (there()) { h.cancel(); fn(); } });
      return h;
    },
  };
}

/** Writes a style property only when its value changed, so a still element costs nothing. */
export function writer(node, prop) {
  let lastValue = null;
  return (value) => { if (value !== lastValue) { lastValue = value; node.style[prop] = value; } };
}

export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
/** "Hidden" for a layer the loop fades. Chrome does not paint a layer whose opacity is exactly 0, so the first frame
    it is shown in would wait for its paint (and a layer swapped in for another would leave a gap). At 0.001 nothing
    reaches the screen (under half of one colour step), and the layer is painted and ready from the moment the dialog opens. */
export const HIDDEN = 0.001;
export const shownOp = (v) => String(Math.round(Math.max(HIDDEN, Math.min(1, v)) * 1000) / 1000);
export const lerp = (a, b, k) => a + (b - a) * k;
export const smooth = (k) => k * k * (3 - 2 * k);
/** 0 -> 1 -> 0 over p in 0..1, with a soft start and end. */
export const bump = (p) => Math.sin(Math.PI * clamp(p, 0, 1)) ** 2;
