import { h, icon } from './dom';
import { matches, reducedMotion } from './mobile';

/** The things the pill asks about: `data-knock-about="<subject>"`. */
export const THING = '[data-knock-about]';
/** Where the pill trails the pointer between things: `data-knock-ask-zone`. */
const ZONE = '[data-knock-ask-zone]';
/** A press this long on a touch screen shows the pill on the thing. */
const PRESS_MS = 500;
/** How softly the pill trails the pointer, and floats to a thing's corner: the smooth time of its spring, in seconds. */
const FOLLOW_S = 0.07;
const DOCK_S = 0.13;
/** Off a thing in a zone, the pill waits this long at its corner before it goes back to the pointer. */
const UNDOCK_MS = 90;
/** The stroke around the thing the pill is at sits this far outside it. */
const RING_GAP = 4;

export interface AskPill {
  setEnabled(on: boolean): void;
  setLabel(label: string, logo: string | null): void;
  destroy(): void;
}

/**
 * The thing at a point. A thing under another element (a Webflow link block laid over a card, a control with
 * pointer-events: none) is found inside the element hit: the smallest thing that holds the point and that no scrolling
 * box has clipped away. `'ours'`: the point is on the pill. `'zone'`: in a zone, on no thing. null: anywhere else.
 */
function targetAt(x: number, y: number): HTMLElement | 'ours' | 'zone' | null {
  const top = document.elementFromPoint(x, y);
  if (!top) return null;
  if (top.closest('.kn-ask-tip')) return 'ours';
  if (top.closest('.kn-ask')) return null;
  const hit = top.closest<HTMLElement>(THING);
  if (hit) return hit;
  return thingInside(top, x, y) ?? (top.closest(ZONE) ? 'zone' : null);
}

function thingInside(top: Element, x: number, y: number): HTMLElement | null {
  const within = (r: DOMRect) => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
  let best: HTMLElement | null = null;
  let area = Infinity;
  for (const el of top.querySelectorAll<HTMLElement>(THING)) {
    const r = el.getBoundingClientRect();
    if (!within(r) || r.width * r.height >= area) continue;
    let shown = true;
    for (let up = el.parentElement; up && up !== top.parentElement; up = up.parentElement) {
      if (getComputedStyle(up).overflow !== 'visible' && !within(up.getBoundingClientRect())) {
        shown = false;
        break;
      }
    }
    if (shown) {
      best = el;
      area = r.width * r.height;
    }
  }
  return best;
}

/** One frame of a critically damped spring toward `to`, so a move starts and stops softly: the next place and speed. */
function damp(at: number, to: number, speed: number, smooth: number, dt: number): [number, number] {
  const omega = 2 / smooth;
  const k = omega * dt;
  const decay = 1 / (1 + k + 0.48 * k * k + 0.235 * k * k * k);
  const offset = at - to;
  const pull = (speed + omega * offset) * dt;
  return [to + (offset + pull) * decay, (speed - omega * pull) * decay];
}

/**
 * "Ask AI" on the cursor. On a thing (`data-knock-about`) a small pill floats to the top corner on the inline end of a
 * stroke drawn around it, and waits there, clickable, while the pointer is on the thing or on the pill. The stroke glides
 * from thing to thing. In a zone (`data-knock-ask-zone`) the pill trails the pointer between things. The moves are
 * critically damped springs, in one requestAnimationFrame loop that runs only while something moves. On a touch screen a
 * long press brings the pill to the thing's corner. The thing's own click is untouched: the pill is an overlay of its
 * own, and only the click that ends a long press is swallowed.
 */
export function createAskPill(layer: HTMLElement, onAsk: (thing: HTMLElement) => void): AskPill {
  const stroke = h('span', { class: 'kn-ask-ring', 'aria-hidden': true });
  const mark = h('span', { class: 'kn-ask-tip__mark', 'aria-hidden': true });
  const text = h('span', {});
  const el = h('button', { type: 'button', class: 'kn-ask-tip', tabindex: -1, 'aria-hidden': 'true' }, mark, text);
  layer.prepend(stroke);
  layer.append(el);
  const html = document.documentElement;
  let label = 'Ask AI';

  // The thing the pill is at (or floating to); null while it trails the pointer or is hidden.
  let thing: HTMLElement | null = null;
  let shown = false;
  let dirty = false;
  let px = 0;
  let py = 0;
  let x = 0;
  let y = 0;
  let vx = 0;
  let vy = 0;
  // The stroke: shown, and its box (left, top, width, height) with the speed of each.
  let framed = false;
  let box = [0, 0, 0, 0];
  let boxSpeed = [0, 0, 0, 0];
  let lastFrame = 0;
  let frame = 0;
  let undockTimer = 0;
  let swallowUntil = 0;
  let press: { id: number; x: number; y: number; timer: number; fired: boolean } | null = null;
  let enabled = false;

  const rtl = () => getComputedStyle(html).direction === 'rtl';
  const clamp = (cx: number, cy: number): [number, number] => [
    Math.min(Math.max(8, cx), html.clientWidth - el.offsetWidth - 8),
    Math.min(Math.max(8, cy), html.clientHeight - el.offsetHeight - 8),
  ];
  // Trailing: below and after the pointer. At a thing: across the top corner of its stroke on the inline end.
  const beside = () => clamp(rtl() ? px - 14 - el.offsetWidth : px + 14, py + 18);
  const corner = (at: HTMLElement) => {
    const r = at.getBoundingClientRect();
    return clamp(rtl() ? r.left - RING_GAP - 6 : r.right + RING_GAP + 6 - el.offsetWidth, r.top - RING_GAP - el.offsetHeight / 2);
  };
  const place = () => {
    el.style.translate = `${x}px ${y}px`;
  };
  const ringOf = (at: HTMLElement) => {
    const r = at.getBoundingClientRect();
    return [r.left - RING_GAP, r.top - RING_GAP, r.width + 2 * RING_GAP, r.height + 2 * RING_GAP];
  };
  /** The thing's own corner radius, RING_GAP out, so the stroke keeps its shape (a chip's, a card's). */
  const radiusOf = (at: HTMLElement) => {
    const r = at.getBoundingClientRect();
    const raw = getComputedStyle(at).borderTopLeftRadius;
    const own = raw.endsWith('%') ? (parseFloat(raw) / 100) * Math.min(r.width, r.height) : parseFloat(raw);
    return Math.max(8, Math.min(Number.isFinite(own) ? own : 0, Math.min(r.width, r.height) / 2) + RING_GAP);
  };
  const placeRing = () => {
    stroke.style.translate = `${box[0]}px ${box[1]}px`;
    stroke.style.width = `${box[2]}px`;
    stroke.style.height = `${box[3]}px`;
  };

  function dock(at: HTMLElement | null): void {
    window.clearTimeout(undockTimer);
    undockTimer = 0;
    thing = at;
    el.toggleAttribute('data-docked', at !== null);
    if (!at) {
      // It fades out where it is.
      framed = false;
      stroke.removeAttribute('data-show');
      return;
    }
    el.setAttribute('aria-label', `${label} about ${at.dataset.knockAbout || 'this'}`);
    stroke.style.borderRadius = `${radiusOf(at)}px`;
    // Already around a thing, it glides to this one; otherwise it appears around it.
    if (framed && !reducedMotion()) return;
    box = ringOf(at);
    boxSpeed = [0, 0, 0, 0];
    placeRing();
    if (framed) return;
    void stroke.offsetWidth;
    framed = true;
    stroke.setAttribute('data-show', '');
  }

  /** It appears where the pointer is (or the finger pressed), still, and fades in there. */
  function appear(touch: boolean): void {
    if (shown) return;
    el.toggleAttribute('data-touch', touch);
    [x, y] = thing && reducedMotion() ? corner(thing) : beside();
    vx = 0;
    vy = 0;
    place();
    shown = true;
    el.setAttribute('data-show', '');
    el.removeAttribute('aria-hidden');
  }

  function hide(): void {
    dock(null);
    if (!shown) return;
    shown = false;
    el.removeAttribute('data-show');
    el.setAttribute('aria-hidden', 'true');
  }

  const within = (r: DOMRect, pad: number) => px >= r.left - pad && px <= r.right + pad && py >= r.top - pad && py <= r.bottom + pad;

  function resolve(): void {
    if (thing && !thing.isConnected) dock(null);
    const hit = targetAt(px, py);
    // At a thing, the pill stays while the pointer is on it, on its way to it, or on the thing; a smaller thing inside
    // the thing (a row in a card) takes over.
    const stay =
      hit === 'ours' ||
      (thing !== null && (within(el.getBoundingClientRect(), 8) || (within(thing.getBoundingClientRect(), 0) && !(hit instanceof HTMLElement && hit !== thing && thing.contains(hit)))));
    if (stay) {
      window.clearTimeout(undockTimer);
      undockTimer = 0;
      return;
    }
    if (hit instanceof HTMLElement) {
      dock(hit);
      appear(false);
      return;
    }
    if (hit === 'zone' && !reducedMotion()) {
      appear(false);
      // Off a thing: a moment at its corner first, so crossing the gap to the next card goes straight there.
      if (thing && !undockTimer)
        undockTimer = window.setTimeout(() => {
          dock(null);
          schedule();
        }, UNDOCK_MS);
      return;
    }
    hide();
  }

  function tick(now: number): void {
    frame = 0;
    if (dirty) {
      dirty = false;
      resolve();
    }
    if (!shown) {
      lastFrame = 0;
      return;
    }
    const [tx, ty] = thing ? corner(thing) : beside();
    const dt = lastFrame ? Math.min(0.05, (now - lastFrame) / 1000) : 1 / 60;
    lastFrame = now;
    if (reducedMotion()) {
      x = tx;
      y = ty;
      vx = 0;
      vy = 0;
    } else {
      const smooth = thing ? DOCK_S : FOLLOW_S;
      [x, vx] = damp(x, tx, vx, smooth, dt);
      [y, vy] = damp(y, ty, vy, smooth, dt);
    }
    let still = Math.abs(tx - x) < 0.3 && Math.abs(ty - y) < 0.3 && Math.abs(vx) + Math.abs(vy) < 6;
    if (still) {
      x = tx;
      y = ty;
      vx = 0;
      vy = 0;
    }
    place();
    if (framed && thing) {
      const target = ringOf(thing);
      if (reducedMotion()) box = target;
      else for (let i = 0; i < 4; i++) [box[i], boxSpeed[i]] = damp(box[i] ?? 0, target[i] ?? 0, boxSpeed[i] ?? 0, DOCK_S, dt);
      const settled = box.every((value, i) => Math.abs((target[i] ?? 0) - value) < 0.3 && Math.abs(boxSpeed[i] ?? 0) < 6);
      if (settled) {
        box = target;
        boxSpeed = [0, 0, 0, 0];
      }
      placeRing();
      still &&= settled;
    }
    if (still) lastFrame = 0;
    else frame = window.requestAnimationFrame(tick);
  }

  function schedule(): void {
    if (!frame) frame = window.requestAnimationFrame(tick);
  }

  const cancelPress = () => {
    if (press) window.clearTimeout(press.timer);
    press = null;
  };

  const onMove = (event: PointerEvent) => {
    if (event.pointerType === 'touch') {
      if (press && !press.fired && event.pointerId === press.id && Math.hypot(event.clientX - press.x, event.clientY - press.y) > 10) cancelPress();
      return;
    }
    if (!matches('(any-hover: hover)')) return;
    px = event.clientX;
    py = event.clientY;
    dirty = true;
    schedule();
  };
  const onDown = (event: PointerEvent) => {
    if (event.pointerType !== 'touch' || el.contains(event.target as Node)) return;
    // A tap elsewhere puts the pill away; a press on a thing may bring it back.
    hide();
    cancelPress();
    const at = targetAt(event.clientX, event.clientY);
    if (!(at instanceof HTMLElement)) return;
    const id = event.pointerId;
    press = {
      id,
      x: event.clientX,
      y: event.clientY,
      fired: false,
      timer: window.setTimeout(() => {
        if (!press || press.id !== id) return;
        press.fired = true;
        px = press.x;
        py = press.y;
        dock(at);
        appear(true);
        schedule();
      }, PRESS_MS),
    };
  };
  const onUp = (event: PointerEvent) => {
    if (!press || event.pointerId !== press.id) return;
    // The press ends in a click on the thing: that one click is not the thing's (a card would load another page).
    if (press.fired) swallowUntil = performance.now() + 700;
    cancelPress();
  };
  const onClick = (event: MouseEvent) => {
    if (performance.now() > swallowUntil || el.contains(event.target as Node)) return;
    swallowUntil = 0;
    event.preventDefault();
    event.stopPropagation();
  };
  const onMenu = (event: Event) => {
    if (press || performance.now() < swallowUntil) event.preventDefault();
  };
  const onScroll = (event: Event) => {
    if (event.target instanceof Node && layer.contains(event.target)) return;
    cancelPress();
    hide();
  };
  const onLeave = () => hide();
  // The mouse left the window. A finger "leaves" too when it lifts, which must not take the long press's pill away.
  const onPointerLeave = (event: PointerEvent) => {
    if (event.pointerType !== 'touch') hide();
  };
  const onPill = () => {
    const at = thing;
    hide();
    if (at) onAsk(at);
  };
  el.addEventListener('click', onPill);

  function listen(on: boolean): void {
    const method = on ? 'addEventListener' : 'removeEventListener';
    document[method]('pointermove', onMove as EventListener, { passive: true });
    document[method]('pointerdown', onDown as EventListener, { passive: true });
    document[method]('pointerup', onUp as EventListener, { passive: true });
    document[method]('pointercancel', onUp as EventListener, { passive: true });
    html[method]('pointerleave', onPointerLeave as EventListener);
    window[method]('click', onClick as EventListener, true);
    window[method]('contextmenu', onMenu, true);
    window[method]('scroll', onScroll, { capture: true, passive: true });
    window[method]('resize', onLeave);
    window[method]('blur', onLeave);
  }

  return {
    setEnabled(on) {
      if (on === enabled) return;
      enabled = on;
      html.toggleAttribute('data-knock-pill', on);
      listen(on);
      if (on) return;
      window.cancelAnimationFrame(frame);
      frame = 0;
      cancelPress();
      hide();
    },
    setLabel(next, logo) {
      label = next;
      text.textContent = next;
      mark.replaceChildren(logo ? h('img', { src: logo, alt: '' }) : icon('sparkles', 16));
    },
    destroy() {
      this.setEnabled(false);
      el.removeEventListener('click', onPill);
      stroke.remove();
      el.remove();
    },
  };
}
