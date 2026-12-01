/** What the expanded bar does on a phone: a modal sheet, a pinned page, and a frame that follows the keyboard. */

export const PHONE_QUERY = '(max-width: 639px)';
export const matches = (query: string) => window.matchMedia(query).matches;
export const finePointer = () => matches('(pointer: fine)');
export const reducedMotion = () => matches('(prefers-reduced-motion: reduce)');

export interface PageLock {
  inert: HTMLElement[];
  pin: { x: number; y: number; overflow: string; overscroll: string; style: Pick<CSSStyleDeclaration, 'position' | 'top' | 'left' | 'right'> } | null;
}

/**
 * While the bar is expanded. The phone's sheet is modal: the rest of the page goes inert. On a touch screen <body> is
 * pinned where it is, since iOS scrolls even an overflow:hidden page to bring a focused field above its keyboard.
 */
export function lockPage(root: HTMLElement, sheet: boolean): PageLock {
  const lock: PageLock = { inert: [], pin: null };
  if (sheet) {
    lock.inert = [...document.body.children].filter((node): node is HTMLElement => node instanceof HTMLElement && !node.contains(root) && !node.inert);
    for (const node of lock.inert) node.inert = true;
  }
  if (!finePointer()) {
    const de = document.documentElement;
    const body = document.body;
    const x = window.scrollX;
    const y = window.scrollY;
    lock.pin = { x, y, overflow: de.style.overflow, overscroll: de.style.overscrollBehavior, style: { position: body.style.position, top: body.style.top, left: body.style.left, right: body.style.right } };
    de.style.overflow = 'hidden';
    de.style.overscrollBehavior = 'none';
    Object.assign(body.style, { position: 'fixed', top: `${-y}px`, left: `${-x}px`, right: `${x}px` });
  }
  return lock;
}

export function unlockPage(lock: PageLock): void {
  for (const node of lock.inert) node.inert = false;
  const pin = lock.pin;
  if (!pin) return;
  const de = document.documentElement;
  Object.assign(document.body.style, pin.style);
  de.style.overflow = pin.overflow;
  de.style.overscrollBehavior = pin.overscroll;
  const smooth = de.style.scrollBehavior;
  de.style.scrollBehavior = 'auto'; // back at once, even on a page that scrolls smoothly
  window.scrollTo(pin.x, pin.y);
  de.style.scrollBehavior = smooth;
}

/**
 * Under an iOS keyboard a drag pans the visual viewport, and a fixed panel follows a frame late. A one-finger drag on the
 * panel scrolls only what can still scroll that way (the messages); two fingers pass, so pinch zoom keeps working.
 */
function guardTouchScroll(area: HTMLElement): () => void {
  let x = 0;
  let y = 0;
  const onStart = (event: TouchEvent) => {
    const touch = event.touches[0];
    if (touch) ({ clientX: x, clientY: y } = touch);
  };
  const onMove = (event: TouchEvent) => {
    const touch = event.touches[0];
    if (event.touches.length > 1 || !touch) return;
    const dx = x - touch.clientX;
    const dy = y - touch.clientY;
    x = touch.clientX;
    y = touch.clientY;
    if (!dx && !dy) return;
    const vertical = Math.abs(dy) >= Math.abs(dx);
    for (let el = event.target instanceof Element ? event.target : null; el && el !== area; el = el.parentElement) {
      const style = getComputedStyle(el);
      const overflow = vertical ? style.overflowY : style.overflowX;
      if (overflow !== 'auto' && overflow !== 'scroll') continue;
      const can = vertical
        ? dy > 0
          ? el.scrollTop + el.clientHeight < el.scrollHeight - 1
          : el.scrollTop > 0
        : dx > 0
          ? el.scrollLeft + el.clientWidth < el.scrollWidth - 1
          : el.scrollLeft > 0;
      if (can) return;
    }
    if (event.cancelable) event.preventDefault();
  };
  area.addEventListener('touchstart', onStart, { passive: true });
  area.addEventListener('touchmove', onMove, { passive: false });
  return () => {
    area.removeEventListener('touchstart', onStart);
    area.removeEventListener('touchmove', onMove);
  };
}

/** What the visitor still sees of the window (the visual viewport), rounded; null while pinch-zoomed. */
function readBand(): { top: number; bottom: number } | null {
  const vv = window.visualViewport;
  if (!vv || vv.scale > 1.01) return null;
  const top = Math.round(vv.offsetTop);
  return { top: Math.max(0, top), bottom: top + Math.round(vv.height) };
}

/**
 * A phone's keyboard: while a field of the bar has focus, the frame follows what is still seen above the keyboard (the
 * visual viewport). Measured against the bar's own fixed root, never window.innerHeight, which iOS can answer with the
 * visual viewport's height under its keyboard. Returns the function that stops it.
 */
export function followKeyboard(root: HTMLElement, dock: HTMLElement): () => void {
  const ours = () => {
    const focused = document.activeElement;
    return Boolean(focused?.matches('input, textarea') && root.contains(focused));
  };
  let restHeight = root.clientHeight;
  let shown: { top: number; bottom: number } | null = null;
  const sync = () => {
    if (!ours()) restHeight = root.clientHeight;
    const band = readBand();
    if (!band) return;
    const next = ours() && band.bottom - band.top < restHeight * 0.8 ? band : null;
    if (next?.top === shown?.top && next?.bottom === shown?.bottom) return;
    shown = next;
    root.style.setProperty('--kn-ask-band-top', `${shown ? shown.top : 0}px`);
    root.style.setProperty('--kn-ask-band-h', shown ? `${shown.bottom - shown.top}px` : '100%');
    root.toggleAttribute('data-kb', Boolean(shown));
  };
  const timers = new Set<number>();
  const later = (ms: number) => timers.add(window.setTimeout(sync, ms));
  const onFocusIn = () => later(350);
  const onFocusOut = () => later(150);
  const vv = window.visualViewport;
  vv?.addEventListener('resize', sync);
  vv?.addEventListener('scroll', sync);
  root.addEventListener('focusin', onFocusIn);
  root.addEventListener('focusout', onFocusOut);
  const unguard = guardTouchScroll(dock);
  sync();
  return () => {
    vv?.removeEventListener('resize', sync);
    vv?.removeEventListener('scroll', sync);
    root.removeEventListener('focusin', onFocusIn);
    root.removeEventListener('focusout', onFocusOut);
    for (const timer of timers) window.clearTimeout(timer);
    unguard();
    root.style.removeProperty('--kn-ask-band-top');
    root.style.removeProperty('--kn-ask-band-h');
    root.removeAttribute('data-kb');
  };
}
