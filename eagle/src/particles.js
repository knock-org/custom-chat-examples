// Feathers: short-lived <img> sprites moved with the Web Animations API (transform and opacity only),
// removed when they finish. The count is capped (40 on desktop, 18 on a phone).

const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

export function createFeathers({ sprites, max, t }) {
  const live = new Set();
  function node(layer, kind) {
    const pool = sprites.filter((s) => (kind ? s.kind === kind : true));
    const s = pick(pool.length ? pool : sprites);
    const img = document.createElement('img');
    img.className = 'ea-feather';
    img.alt = '';
    img.decoding = 'sync'; // already decoded at prepare time; never appears a frame late
    img.src = s.url;
    const w = s.kind === 'down' ? rnd(16, 28) : rnd(12, 22);
    img.style.width = `${w}px`;
    layer.append(img);
    live.add(img);
    return img;
  }
  function run(img, frames, opts) {
    const a = img.animate(frames, { ...opts, fill: 'both' });
    const done = () => { live.delete(img); img.remove(); };
    a.onfinish = done;
    a.oncancel = done;
    return a;
  }
  const room = (n) => Math.max(0, Math.min(n, max() - live.size));

  return {
    /** Feathers drifting down across a rectangle, as in the swoop's wake. */
    fall(layer, count, { x, y, w, h, until }) {
      for (let i = 0; i < room(count); i++) {
        const img = node(layer);
        const x0 = x + Math.random() * w, y0 = y + Math.random() * h * 0.6, sway = rnd(24, 70), ph = rnd(0, 6.28), rot = rnd(0, 360), spin = rnd(-140, 140);
        const frames = [0, 0.2, 0.4, 0.6, 0.8, 1].map((k) => ({
          offset: k,
          transform: `translate(${x0 + Math.sin(k * 6.28 * 1.2 + ph) * sway}px, ${y0 + (until - y0) * k}px) rotate(${rot + Math.sin(k * 6.28 + ph) * 40 + spin * k}deg)`,
          opacity: k === 0 ? 0 : k > 0.85 ? 0 : 1,
        }));
        run(img, frames, { duration: t(rnd(1900, 2700)), delay: t(rnd(0, 260)), easing: 'linear' });
      }
    },
    /** Up and out from a point, then down past the bottom edge: the booking burst. */
    burst(layer, count, { x, y, bottom }) {
      for (let i = 0; i < room(count); i++) {
        const img = node(layer);
        const ang = rnd(-Math.PI * 0.95, -Math.PI * 0.05), sp = rnd(160, 520);
        const ax = x + Math.cos(ang) * sp, ay = y + Math.sin(ang) * sp * 0.9;
        const sway = rnd(20, 60), rot = rnd(0, 360), spin = rnd(-220, 220);
        const frames = [
          { offset: 0, transform: `translate(${x}px, ${y}px) rotate(${rot}deg) scale(.4)`, opacity: 0 },
          { offset: 0.06, opacity: 1 },
          { offset: 0.22, transform: `translate(${ax}px, ${ay}px) rotate(${rot + spin * 0.3}deg) scale(1)`, easing: 'ease-in' },
          { offset: 0.5, transform: `translate(${ax + sway}px, ${lerp(ay, bottom, 0.35)}px) rotate(${rot + spin * 0.55}deg) scale(1)` },
          { offset: 0.75, transform: `translate(${ax - sway}px, ${lerp(ay, bottom, 0.68)}px) rotate(${rot + spin * 0.8}deg) scale(1)`, opacity: 1 },
          { offset: 1, transform: `translate(${ax + sway * 0.5}px, ${bottom}px) rotate(${rot + spin}deg) scale(1)`, opacity: 0 },
        ];
        run(img, frames, { duration: t(rnd(2200, 2900)), delay: t(rnd(0, 120)), easing: 'cubic-bezier(.2,.8,.2,1)' });
      }
    },
    /** A few small down feathers puffed out of the beak. */
    puff(layer, count, { x, y }) {
      for (let i = 0; i < room(count); i++) {
        const img = node(layer, 'down');
        img.style.width = `${rnd(10, 16)}px`;
        const ang = rnd(-Math.PI, 0), d = rnd(40, 90);
        run(img, [
          { transform: `translate(${x}px, ${y}px) scale(.3)`, opacity: 1 },
          { transform: `translate(${x + Math.cos(ang) * d}px, ${y + Math.sin(ang) * d + 30}px) rotate(${rnd(-90, 90)}deg) scale(1)`, opacity: 0 },
        ], { duration: t(rnd(520, 760)), easing: 'cubic-bezier(.2,.8,.2,1)' });
      }
    },
    /** One feather that drifts onto an element and stays there (decorative). */
    land(target) {
      const img = document.createElement('img');
      img.className = 'ea-feather ea-feather-landed';
      img.alt = '';
      img.src = sprites.find((s) => s.kind === 'tail')?.url ?? sprites[0].url;
      target.append(img);
      img.animate([
        { transform: 'translate(-60px, -180px) rotate(-60deg)', opacity: 0 },
        { transform: 'translate(20px, -90px) rotate(30deg)', opacity: 1, offset: 0.4 },
        { transform: 'translate(-10px, -30px) rotate(-10deg)', offset: 0.75 },
        { transform: 'none' },
      ], { duration: t(1500), delay: t(700), easing: 'ease-out', fill: 'backwards' });
      return img;
    },
    clear() { live.forEach((img) => img.getAnimations().forEach((a) => a.cancel())); },
    get count() { return live.size; },
  };
}
const lerp = (a, b, k) => a + (b - a) * k;
