// The eagle's art, drawn in code on the rig of spec 2.2 (box units 0..1000, from the head box's top-left).
// Art direction v2 (spec 0.0): a big friendly giant. Round fluffy head, big soft brown eyes with two highlights,
// raised brows, a short rounded beak whose edge curves into a smile, warm colours, soft shading, no hard shadows.
// The head is a puppet of separate layers so it can talk, blink and look without swapping pictures:
//   hero (head, neck, shoulders, eye whites) < iris L/R < upper lid L/R + third eyelid < brow L/R < jaw (lower beak and
//   mouth) < bill (upper beak). tools/build_art.mjs writes each piece to assets/eagle/ and lists it in the manifest.

export const RIG = {
  crown: [0.5, 0.075], eyeL: [0.388, 0.36], eyeR: [0.612, 0.36], eyeRadius: [0.07, 0.07],
  mouth: [0.5, 0.56], beakTip: [0.5, 0.62], beakBox: [0.38, 0.39, 0.62, 0.64],
  pivot: [0.5, 0.72], perch: [0.57, 0.085], earL: [0.22, 0.42], earR: [0.78, 0.42], headWidth: 0.6,
};
/** The hero art is larger than the box, so a tilted or lifted head never shows a cut edge. */
export const HERO_VIEW = { x: -170, y: 0, w: 1340, h: 1280 };
/** The beak layers (jaw and bill) share this view, in box units. The jaw hinges at JAW_HINGE. */
export const BEAK_VIEW = { x: 360, y: 370, w: 280, h: 300 };
export const JAW_HINGE = 486; // box y of the beak's corners
/** How far the jaw drops at a full gape, in box units. */
export const JAW_DROP = 44;
/** The jaw also stretches from its hinge, so the opening is widest in the middle (a happy D) and shut at the corners. */
export const JAW_STRETCH = 0.36;
/** Eye layers (iris, lids) are squares centred on each eye, this many box units across. */
export const EYE_SIZE = 140;
/** The brows' views, in box units, and their pivots (fractions of the view). */
export const BROW_VIEW = { w: 200, h: 110, dy: -116 }; // centred on the eye's x, top at eye y + dy - h/2

const rng = (seed) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const r1 = (n) => Math.round(n * 10) / 10;
const r3 = (n) => Math.round(n * 1000) / 1000;
const pt = ([x, y]) => `${r1(x)},${r1(y)}`;
const lerp = (a, b, k) => a + (b - a) * k;
const smooth = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
function bez(p0, p1, p2, p3, n) {
  const out = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, u = 1 - t;
    out.push([u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0],
      u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1]]);
  }
  return out;
}
const chain = (...segs) => segs.flatMap((s, i) => (i ? s.slice(1) : s));
const polyPath = (pts) => `M${pts.map(pt).join('L')}Z`;
function inPoly(x, y, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
const mirror = (pts) => pts.map(([x, y]) => [1000 - x, y]);
/** Points along a Catmull-Rom spline through pts (open), n samples per span. */
function spline(pts, n = 10) {
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    for (let k = i ? 1 : 0; k <= n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t;
      out.push([0, 1].map((d) => 0.5 * (2 * p1[d] + (-p0[d] + p2[d]) * t + (2 * p0[d] - 5 * p1[d] + 4 * p2[d] - p3[d]) * t2 + (-p0[d] + 3 * p1[d] - 3 * p2[d] + p3[d]) * t3)));
    }
  }
  return out;
}
/** Resample a polyline to points `d` apart. */
function resample(pts, d) {
  const out = [pts[0]];
  let carry = 0;
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1], [bx, by] = pts[i];
    const len = Math.hypot(bx - ax, by - ay);
    let s = d - carry;
    while (s <= len) { out.push([ax + ((bx - ax) * s) / len, ay + ((by - ay) * s) / len]); s += d; }
    carry = len - (s - d);
  }
  return out;
}
/** A soft scalloped edge along a polyline: one rounded bump per step, bulging away from `centre`. */
function scallops(pts, { amp, centre, rand, jitter = 0.35, start = true }) {
  let d = start ? `M${pt(pts[0])}` : '';
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
    let nx = -(b[1] - a[1]), ny = b[0] - a[0];
    const nl = Math.hypot(nx, ny) || 1; nx /= nl; ny /= nl;
    if ((mx - centre[0]) * nx + (my - centre[1]) * ny < 0) { nx = -nx; ny = -ny; }
    const k = (typeof amp === 'function' ? amp(mx, my) : amp) * (1 + (rand() - 0.5) * 2 * jitter);
    d += `Q${pt([mx + nx * k * 2, my + ny * k * 2])} ${pt(b)}`;
  }
  return d;
}

/* ---------------- palette ---------------- */
const C = {
  line: '#7a5234', // the soft warm outline of a picture-book drawing
  cream: '#fffaf1', white: '#fffdf8', fluffShade: '#efe2cd', fluffLine: '#d9c4a4',
  brown: '#8a5530', brownDeep: '#6a3d1f', brownLight: '#b07a45', brownEdge: '#4e2c15',
  beakTop: '#ffd166', beak: '#ffb43d', beakDeep: '#f08c24', beakLine: '#c4691a',
  iris: '#7a4520', irisDeep: '#4a2711', pupil: '#24140a', blush: '#ff9f86', mouth: '#7a2a24', tongue: '#f08f93',
};

/* ---------------- shapes ---------------- */

/** The white head and its neck ruff, clockwise from the crown. */
function headPoints() {
  const right = spline([[500, 66], [612, 76], [704, 126], [766, 206], [800, 300], [810, 400], [806, 480], [790, 556], [762, 618], [744, 672], [756, 730], [784, 776]], 8);
  const bib = spline([[784, 776], [700, 812], [600, 830], [500, 836], [400, 830], [300, 812], [216, 776]], 8);
  const left = mirror(right).reverse();
  return [...right, ...bib.slice(1), ...left.slice(1)];
}
function bodyPoints() {
  return chain(
    [[-200, 1300], [-200, 860]],
    bez([-200, 860], [-170, 700], [-40, 610], [110, 600], 12),
    bez([110, 600], [210, 594], [262, 630], [290, 680], 10),
    [[290, 680], [500, 720], [710, 680]],
    bez([710, 680], [738, 630], [790, 594], [890, 600], 10),
    bez([890, 600], [1040, 610], [1170, 700], [1200, 860], 12),
    [[1200, 860], [1200, 1300]],
  );
}

const DEFS = `
<radialGradient id="gHead" cx="480" cy="300" r="620" gradientUnits="userSpaceOnUse">
  <stop offset="0" stop-color="${C.white}"/><stop offset=".45" stop-color="${C.cream}"/><stop offset=".8" stop-color="#f3e7d4"/><stop offset="1" stop-color="#e4d1b4"/></radialGradient>
<linearGradient id="gBody" x1="0" y1="620" x2="0" y2="1300" gradientUnits="userSpaceOnUse">
  <stop offset="0" stop-color="#9a6237"/><stop offset=".45" stop-color="${C.brown}"/><stop offset="1" stop-color="${C.brownDeep}"/></linearGradient>
<radialGradient id="gSclera" cx=".46" cy=".4" r=".62">
  <stop offset="0" stop-color="#ffffff"/><stop offset=".8" stop-color="#fbf6ee"/><stop offset="1" stop-color="#eadfcd"/></radialGradient>
<radialGradient id="gIris" cx=".5" cy=".55" r=".55">
  <stop offset="0" stop-color="#a0612e"/><stop offset=".55" stop-color="${C.iris}"/><stop offset="1" stop-color="${C.irisDeep}"/></radialGradient>
<linearGradient id="gBill" x1="0" y1="392" x2="0" y2="575" gradientUnits="userSpaceOnUse">
  <stop offset="0" stop-color="${C.beakTop}"/><stop offset=".55" stop-color="${C.beak}"/><stop offset="1" stop-color="${C.beakDeep}"/></linearGradient>
<linearGradient id="gJaw" x1="0" y1="540" x2="0" y2="610" gradientUnits="userSpaceOnUse">
  <stop offset="0" stop-color="#f7a33a"/><stop offset="1" stop-color="#e4821f"/></linearGradient>
<linearGradient id="gLid" x1="0" y1="0" x2="0" y2="1">
  <stop offset="0" stop-color="#fffaf1"/><stop offset=".7" stop-color="#f4e9d7"/><stop offset="1" stop-color="#ead9bf"/></linearGradient>
<radialGradient id="gBlush" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="${C.blush}" stop-opacity=".55"/><stop offset="1" stop-color="${C.blush}" stop-opacity="0"/></radialGradient>
<radialGradient id="gWarm" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#c9a77d" stop-opacity=".42"/><stop offset="1" stop-color="#c9a77d" stop-opacity="0"/></radialGradient>
<radialGradient id="gGlow" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff" stop-opacity=".7"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
<filter id="fSoft" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="10"/></filter>
<filter id="fSoft4" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="4"/></filter>`;

/* ---------------- the hero: head, neck ruff, shoulders, eye whites ---------------- */

function bodyFeathers(rand, body) {
  const fills = ['#9a6439', '#8d5832', '#a46f42', '#87522e', '#a06a3e', '#93603a'];
  const out = [];
  for (let y = 1300, row = 0; y >= 560; y -= 38, row++) {
    for (let x = -240 + (row % 2) * 33; x <= 1240; x += 66) {
      const jx = x + (rand() - 0.5) * 8, jy = y + (rand() - 0.5) * 6;
      if (!inPoly(jx, jy + 40, body)) continue;
      const w = 74 + rand() * 8, h = 62 + rand() * 8, ang = (jx < 500 ? -1 : 1) * 10 * smooth(150, 700, Math.abs(jx - 500)) + (rand() - 0.5) * 6;
      const c = fills[Math.floor(rand() * fills.length)];
      out.push(`<g transform="translate(${r1(jx)},${r1(jy)}) rotate(${r1(ang)})">`
        + `<path d="M${r1(-w / 2)},0C${r1(-w / 2)},${r1(h * 0.75)} ${r1(-w * 0.28)},${r1(h)} 0,${r1(h)}C${r1(w * 0.28)},${r1(h)} ${r1(w / 2)},${r1(h * 0.75)} ${r1(w / 2)},0Z" fill="${c}"/>`
        + `<path d="M${r1(-w * 0.42)},${r1(h * 0.55)}C${r1(-w * 0.34)},${r1(h * 0.92)} ${r1(w * 0.34)},${r1(h * 0.92)} ${r1(w * 0.42)},${r1(h * 0.55)}" fill="none" stroke="#c99560" stroke-opacity=".55" stroke-width="5" stroke-linecap="round"/>`
        + `<path d="M${r1(-w / 2)},${r1(h * 0.3)}C${r1(-w * 0.48)},${r1(h * 1.0)} ${r1(w * 0.48)},${r1(h * 1.0)} ${r1(w / 2)},${r1(h * 0.3)}" fill="none" stroke="${C.brownEdge}" stroke-opacity=".45" stroke-width="3"/></g>`);
    }
  }
  return out.join('');
}
/** Little soft "u" strokes in rows across the white feathers: fluff, not spikes. */
function headFluff(rand, head) {
  const out = [];
  for (let y = 120, row = 0; y < 900; y += 34, row++) {
    for (let x = 200 + (row % 2) * 26; x < 800; x += 52) {
      const px = x + (rand() - 0.5) * 18, py = y + (rand() - 0.5) * 12;
      if (!inPoly(px, py - 20, head) || !inPoly(px, py + 26, head)) continue;
      if (Math.hypot((px - 388) / 104, (py - 360) / 100) < 1 || Math.hypot((px - 612) / 104, (py - 360) / 100) < 1) continue; // eyes
      if (Math.abs(px - 500) < 118 && py > 360 && py < 640) continue; // beak
      const w = 20 + rand() * 10, dep = 7 + rand() * 4;
      const tilt = (px - 500) * 0.04 * smooth(500, 820, py) + (rand() - 0.5) * 10;
      const op = r1(0.28 + rand() * 0.24);
      out.push(`<path transform="translate(${r1(px)},${r1(py)}) rotate(${r1(tilt)})" d="M${r1(-w / 2)},0Q0,${r1(dep * 2)} ${r1(w / 2)},0" stroke="${C.fluffLine}" stroke-opacity="${op}"/>`);
    }
  }
  return `<g fill="none" stroke-width="3.2" stroke-linecap="round">${out.join('')}</g>`;
}
function crownTuft() {
  // three soft feathers that stick up from the crown, the middle one curling over
  return `<g stroke="${C.line}" stroke-width="4" stroke-linejoin="round" fill="${C.white}">
    <path d="M470,98C452,62 446,36 462,20C468,44 482,66 494,92Z"/>
    <path d="M492,92C488,50 504,14 540,6C560,4 572,18 562,30C552,22 534,24 526,42C518,58 516,78 512,96Z"/>
    <path d="M520,100C536,70 560,56 584,58C572,70 556,86 544,108Z"/>
  </g>`;
}
function eyeWhite(cx) {
  const R = EYE_SIZE / 2 - 4;
  return `<circle cx="${cx}" cy="360" r="${R + 14}" fill="url(#gWarm)"/>
  <circle cx="${cx}" cy="360" r="${R}" fill="url(#gSclera)" stroke="${C.line}" stroke-width="5"/>`;
}
function cheeks() {
  return `<ellipse cx="318" cy="482" rx="74" ry="44" fill="url(#gBlush)"/><ellipse cx="682" cy="482" rx="74" ry="44" fill="url(#gBlush)"/>`;
}
/** The two smile creases past the corners of the beak, on the head (they do not move with the jaw). */
function smileCreases() {
  const one = (s) => `<path d="M${500 - s * 120},${JAW_HINGE + 4}C${500 - s * 134},${JAW_HINGE - 2} ${500 - s * 142},${JAW_HINGE - 12} ${500 - s * 146},${JAW_HINGE - 26}" stroke="${C.line}" stroke-width="5" stroke-linecap="round" fill="none"/>`;
  return one(1) + one(-1);
}

export function heroSVG({ seed = 11 } = {}) {
  const rand = rng(seed);
  const head = headPoints(), body = bodyPoints();
  const V = HERO_VIEW;
  const bodyEdge = scallops(resample(body, 46), { amp: (x, y) => (y > 1200 ? 0 : 7), centre: [500, 1000], rand });
  const headEdge = scallops(resample(head, 34), { amp: (x, y) => (y > 770 ? 14 : y < 140 ? 6 : 8), centre: [500, 470], rand });
  const ruffInner = resample(spline([[640, 676], [590, 706], [500, 720], [410, 706], [360, 676]], 8), 30);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${V.x} ${V.y} ${V.w} ${V.h}" width="${V.w}" height="${V.h}">
  <defs>${DEFS}<clipPath id="headClip"><path d="${headEdge}Z"/></clipPath></defs>
  <clipPath id="bodyClip"><path d="${bodyEdge}Z"/></clipPath>
  <path d="${bodyEdge}Z" fill="url(#gBody)" stroke="${C.brownEdge}" stroke-width="5" stroke-opacity=".55" stroke-linejoin="round"/>
  <g clip-path="url(#bodyClip)">${bodyFeathers(rand, body)}</g>
  <ellipse cx="500" cy="846" rx="300" ry="46" fill="${C.brownEdge}" opacity=".3" filter="url(#fSoft)"/>
  <path d="${headEdge}Z" fill="url(#gHead)" stroke="${C.line}" stroke-width="5" stroke-linejoin="round"/>
  <g clip-path="url(#headClip)">
    <ellipse cx="500" cy="660" rx="170" ry="56" fill="url(#gWarm)"/>
    <ellipse cx="500" cy="800" rx="300" ry="60" fill="url(#gWarm)"/>
    <path d="${scallops(ruffInner, { amp: 9, centre: [500, 600], rand })}" fill="none" stroke="${C.fluffLine}" stroke-width="4" stroke-linecap="round" stroke-opacity=".7"/>
    <ellipse cx="430" cy="190" rx="150" ry="80" fill="url(#gGlow)"/>
  </g>
  ${headFluff(rand, head)}
  ${crownTuft()}
  ${cheeks()}
  ${eyeWhite(388)}${eyeWhite(612)}
  ${smileCreases()}
</svg>`;
}

/* ---------------- the face parts ---------------- */

/** One iris with its pupil and two highlights, centred in an EYE_SIZE square. The page moves it to look around. */
export function irisSVG() {
  const c = EYE_SIZE / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${EYE_SIZE} ${EYE_SIZE}" width="${EYE_SIZE}" height="${EYE_SIZE}"><defs>${DEFS}</defs>
  <circle cx="${c}" cy="${c + 3}" r="49" fill="url(#gIris)"/>
  <circle cx="${c}" cy="${c + 3}" r="49" fill="none" stroke="${C.irisDeep}" stroke-width="3.5"/>
  <circle cx="${c}" cy="${c + 5}" r="29" fill="${C.pupil}"/>
  <ellipse cx="${c - 17}" cy="${c - 16}" rx="15" ry="14" fill="#fff"/>
  <circle cx="${c + 17}" cy="${c + 20}" r="7" fill="#fff" opacity=".92"/>
  <path d="M${c - 34},${c + 25}Q${c},${c + 48} ${c + 34},${c + 25}" stroke="#c98a4e" stroke-opacity=".5" stroke-width="4" fill="none" stroke-linecap="round"/>
</svg>`;
}
/** The upper eyelid: slides down so its lash line ends across the middle of the eye (a soft "closed" curve). */
export function lidSVG() {
  const S = EYE_SIZE;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${S} ${S}" width="${S}" height="${S}"><defs>${DEFS}</defs>
  <path d="M-4,-4H${S + 4}V${S * 0.5}Q${S / 2},${S * 0.74} -4,${S * 0.5}Z" fill="url(#gLid)"/>
  <path d="M4,${S * 0.52}Q${S / 2},${S * 0.72} ${S - 4},${S * 0.52}" stroke="${C.line}" stroke-width="6.5" fill="none" stroke-linecap="round"/>
</svg>`;
}
/** The lower eyelid: rises from below with an arched edge. Alone it makes the eye a happy crescent; with the upper lid,
    a blink. */
export function lowLidSVG() {
  const S = EYE_SIZE;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${S} ${S}" width="${S}" height="${S}"><defs>${DEFS}</defs>
  <path d="M-4,${S + 4}H${S + 4}V${S * 0.62}Q${S / 2},${S * 0.38} -4,${S * 0.62}Z" fill="#f6ecdc"/>
  <path d="M10,${S * 0.6}Q${S / 2},${S * 0.4} ${S - 10},${S * 0.6}" stroke="${C.line}" stroke-opacity=".55" stroke-width="4" fill="none" stroke-linecap="round"/>
</svg>`;
}
/** A raised, soft brow: a fluffy arch of feathers. side 1 = the left eye (the beak is to its right). */
export function browSVG(side) {
  const { w, h } = BROW_VIEW;
  const flip = side < 0 ? ` transform="translate(${w} 0) scale(-1 1)"` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}"><g${flip}>
  <path d="M20,80C30,58 46,44 62,40C70,26 92,20 106,28C118,18 142,20 152,34C168,36 178,48 176,62C150,54 112,52 82,60C58,66 38,74 20,80Z" fill="#ead9bd" stroke="${C.line}" stroke-width="4.5" stroke-linejoin="round"/>
  <path d="M56,62C82,50 116,46 150,48" stroke="#fff" stroke-opacity=".7" stroke-width="5" fill="none" stroke-linecap="round"/>
</g></svg>`;
}
const H = JAW_HINGE;
const SMILE_R = `C596,${H + 26} 562,540 528,550C528,584 516,616 500,626C484,616 472,584 472,550C438,540 404,${H + 26} 384,${H}`; // right corner to left
const BILL = {
  outline: `M450,404C470,390 530,390 550,404C588,420 614,452 616,${H}${SMILE_R}C386,452 412,420 450,404Z`,
  smile: `M384,${H}C404,${H + 26} 438,540 472,550C472,584 484,616 500,626C516,616 528,584 528,550C562,540 596,${H + 26} 616,${H}`,
};
/** The upper beak (the bill): short, rounded, its lower edge a smile. Drawn over the jaw. */
export function billSVG() {
  const V = BEAK_VIEW;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${V.x} ${V.y} ${V.w} ${V.h}" width="${V.w}" height="${V.h}"><defs>${DEFS}<clipPath id="billClip"><path d="${BILL.outline}"/></clipPath></defs>
  <path d="${BILL.outline}" fill="url(#gBill)"/>
  <g clip-path="url(#billClip)">
    <path d="${BILL.smile}" stroke="#d9701a" stroke-opacity=".45" stroke-width="22" fill="none" filter="url(#fSoft4)"/>
    <path d="M480,560C484,596 492,614 500,620C508,614 516,596 520,560" stroke="#c45e14" stroke-opacity=".18" stroke-width="10" fill="none" filter="url(#fSoft4)"/>
    <ellipse cx="470" cy="432" rx="44" ry="20" fill="#fff" opacity=".6" filter="url(#fSoft4)"/>
    <path d="M404,450C440,466 470,470 500,470C530,470 560,466 596,450" stroke="#e98f2a" stroke-opacity=".5" stroke-width="4" fill="none" stroke-linecap="round"/>
  </g>
  <path d="${BILL.outline}" fill="none" stroke="${C.beakLine}" stroke-width="5" stroke-linejoin="round"/>
  <ellipse cx="476" cy="440" rx="8" ry="5.5" fill="#b4601a" transform="rotate(-18 476 440)"/>
  <ellipse cx="524" cy="440" rx="8" ry="5.5" fill="#b4601a" transform="rotate(18 524 440)"/>
</svg>`;
}
/** The lower beak with the mouth above it. The bill hides the mouth until the jaw drops, so the opening follows the
    smile and closes to nothing at the corners. */
export function jawSVG() {
  const V = BEAK_VIEW;
  const chin = `${BILL.smile}C606,534 566,622 500,640C434,622 394,534 384,${H}Z`;
  const mouth = `M384,${H}C420,470 460,462 500,462C540,462 580,470 616,${H}${SMILE_R}Z`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${V.x} ${V.y} ${V.w} ${V.h}" width="${V.w}" height="${V.h}"><defs>${DEFS}<clipPath id="mouthClip"><path d="${mouth}"/></clipPath></defs>
  <path d="${mouth}" fill="${C.mouth}"/>
  <g clip-path="url(#mouthClip)"><ellipse cx="500" cy="606" rx="58" ry="30" fill="${C.tongue}"/><ellipse cx="484" cy="596" rx="18" ry="7" fill="#fff" opacity=".35"/></g>
  <path d="${chin}" fill="url(#gJaw)" stroke="${C.beakLine}" stroke-width="5" stroke-linejoin="round"/>
  <path d="M446,614Q500,636 554,614" stroke="#ffd58a" stroke-opacity=".5" stroke-width="4" fill="none" stroke-linecap="round"/>
</svg>`;
}

/** Every piece of the head, for the page and for tools/build_art.mjs. view = where it sits, in box units. */
export function headParts() {
  const e = EYE_SIZE, [lx, ly] = [RIG.eyeL[0] * 1000, RIG.eyeL[1] * 1000], [rx, ry] = [RIG.eyeR[0] * 1000, RIG.eyeR[1] * 1000];
  const eyeView = (x, y) => ({ x: x - e / 2, y: y - e / 2, w: e, h: e });
  const browView = (x, y) => ({ x: x - BROW_VIEW.w / 2 + (x < 500 ? -10 : 10), y: y + BROW_VIEW.dy - BROW_VIEW.h / 2, w: BROW_VIEW.w, h: BROW_VIEW.h });
  return {
    hero: { view: HERO_VIEW, svg: heroSVG },
    iris: { view: eyeView(lx, ly), viewR: eyeView(rx, ry), svg: irisSVG },
    lid: { view: eyeView(lx, ly), viewR: eyeView(rx, ry), svg: lidSVG },
    lowLid: { view: eyeView(lx, ly), viewR: eyeView(rx, ry), svg: lowLidSVG },
    browL: { view: browView(lx, ly), svg: () => browSVG(1) },
    browR: { view: browView(rx, ry), svg: () => browSVG(-1) },
    jaw: { view: BEAK_VIEW, svg: jawSVG },
    bill: { view: BEAK_VIEW, svg: billSVG },
  };
}

/** The whole face as one picture (the launcher, previews): pose = { look: [x, y] in -1..1, lid: 0..1, jaw: 0..1, brow: px }. */
export function composedSVG({ look = [0, 0], lid = 0, squint = 0, jaw = 0, brow = 0, crop = null } = {}) {
  const P = headParts();
  const inner = (svg) => svg.replace(/^<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
  const place = (v, svg, extra = '') => {
    const vb = svg.match(/viewBox="([^"]+)"/)[1].split(/\s+/).map(Number);
    const k = v.w / vb[2];
    return `<g transform="translate(${r1(v.x)} ${r1(v.y)})${extra} scale(${k}) translate(${-vb[0]} ${-vb[1]})">${inner(svg)}</g>`;
  };
  const m = EYE_SIZE * 0.13;
  const eye = (v, id) => `<clipPath id="ec${id}"><circle cx="${v.x + v.w / 2}" cy="${v.y + v.h / 2}" r="${EYE_SIZE / 2 - 6}"/></clipPath>`
    + place(v, P.iris.svg(), ` translate(${r1(look[0] * m)} ${r1(look[1] * m)})`)
    + `<g clip-path="url(#ec${id})">${place(v, P.lowLid.svg(), ` translate(0 ${r1((1 - Math.max(lid, squint)) * EYE_SIZE * 0.62 + lid * 0.04 * EYE_SIZE)})`)}${place(v, P.lid.svg(), ` translate(0 ${r1((lid - 1) * EYE_SIZE * 0.78)})`)}</g>`;
  const V = crop ?? HERO_VIEW;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${V.x} ${V.y} ${V.w} ${V.h}" width="${V.w}" height="${V.h}">
  ${inner(P.hero.svg())}
  ${eye(P.iris.view, 'L')}${eye(P.iris.viewR, 'R')}
  ${place(P.browL.view, P.browL.svg(), ` translate(0 ${-brow})`)}${place(P.browR.view, P.browR.svg(), ` translate(0 ${-brow})`)}
  ${place(P.jaw.view, P.jaw.svg(), ` translate(0 ${r1(jaw * JAW_DROP * 0.15 + JAW_HINGE - P.jaw.view.y)}) scale(1 ${r3(1 + jaw * JAW_STRETCH)}) translate(0 ${P.jaw.view.y - JAW_HINGE})`)}
  ${place(P.bill.view, P.bill.svg())}
</svg>`;
}
/** The launcher's face: the composed head, cropped around the left eye. */
export const EYE_CROP = { x: 388 - 90, y: 360 - 90, w: 180, h: 180 };
export const eyeCropSVG = () => composedSVG({ crop: EYE_CROP }).replace(/width="\d+" height="\d+"/, 'width="180" height="180"');
/* ---------------- props ---------------- */

export function headsetSVG() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1000" width="1000" height="1000">
  <defs><linearGradient id="hb" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3b3d42"/><stop offset="1" stop-color="#0d0e10"/></linearGradient>
  <radialGradient id="hc" cx=".38" cy=".3" r=".8"><stop offset="0" stop-color="#4a4d54"/><stop offset=".6" stop-color="#17181b"/><stop offset="1" stop-color="#060607"/></radialGradient></defs>
  <g transform="translate(500 -16) scale(1.15 1) translate(-500 0)">
  <path d="M262,352C246,150 372,66 500,64C628,66 754,150 738,352" fill="none" stroke="#0f1012" stroke-width="34" stroke-linecap="round"/>
  <path d="M274,330C262,164 380,86 500,84C620,86 738,164 726,330" fill="none" stroke="#4b4e55" stroke-width="5" stroke-linecap="round" opacity=".8"/>
  <rect x="236" y="300" width="40" height="60" rx="12" fill="#25272b"/><rect x="724" y="300" width="40" height="60" rx="12" fill="#25272b"/>
  <ellipse cx="236" cy="410" rx="48" ry="72" fill="url(#hc)"/><ellipse cx="236" cy="410" rx="30" ry="50" fill="none" stroke="#5a5d64" stroke-opacity=".5" stroke-width="3"/>
  <ellipse cx="764" cy="410" rx="48" ry="72" fill="url(#hc)"/><ellipse cx="764" cy="410" rx="30" ry="50" fill="none" stroke="#5a5d64" stroke-opacity=".5" stroke-width="3"/>
  <path d="M770,470C778,560 712,606 610,604" fill="none" stroke="#141518" stroke-width="12" stroke-linecap="round"/>
  <path d="M772,474C780,556 716,598 616,598" fill="none" stroke="#4d5057" stroke-width="3" stroke-linecap="round" opacity=".7"/>
  <ellipse cx="598" cy="604" rx="24" ry="19" fill="#1d1e21"/><ellipse cx="592" cy="598" rx="9" ry="6" fill="#55585f" opacity=".6"/>
  </g>
</svg>`;
}

export function birdSVG() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 220" width="200" height="220">
  <defs>
    <radialGradient id="bb" cx=".45" cy=".3" r=".8"><stop offset="0" stop-color="#9a6a3e"/><stop offset="1" stop-color="#5a3a1e"/></radialGradient>
    <radialGradient id="bc" cx=".5" cy=".3" r=".7"><stop offset="0" stop-color="#fbf1dc"/><stop offset="1" stop-color="#e3cfa8"/></radialGradient>
    <radialGradient id="bh" cx=".38" cy=".3" r=".8"><stop offset="0" stop-color="#4a4d54"/><stop offset="1" stop-color="#08090a"/></radialGradient>
  </defs>
  <path d="M40,150L18,176L52,168Z" fill="#5a3a1e"/>
  <ellipse cx="100" cy="132" rx="64" ry="60" fill="url(#bb)"/>
  <ellipse cx="108" cy="150" rx="42" ry="40" fill="url(#bc)"/>
  <path d="M46,118C58,96 92,104 96,130C98,158 76,176 54,168C40,160 38,136 46,118Z" fill="#6b4522"/>
  <path d="M54,128l26,6M52,140l28,6M56,152l22,5" stroke="#3f2812" stroke-width="3" stroke-linecap="round"/>
  <circle cx="104" cy="74" r="42" fill="url(#bb)"/>
  <path d="M84,82C92,100 128,104 140,86C138,104 120,116 102,114C90,112 82,98 84,82Z" fill="url(#bc)"/>
  <path d="M70,58C84,38 120,34 136,52C120,46 92,46 70,58Z" fill="#4a2f17"/>
  <circle cx="118" cy="70" r="7.5" fill="#120c08"/><circle cx="120.5" cy="67.5" r="2.4" fill="#fff"/>
  <path d="M136,78L156,84L136,90Z" fill="#d48a2c"/><path d="M136,84L156,84L136,90Z" fill="#a8641a"/>
  <path d="M86,186l-4,20M112,186l4,20M74,206h16M108,206h18" stroke="#c98a3c" stroke-width="4" stroke-linecap="round"/>
  <path d="M66,66C60,30 140,14 146,58" fill="none" stroke="#0f1012" stroke-width="8" stroke-linecap="round"/>
  <ellipse cx="68" cy="74" rx="12" ry="16" fill="url(#bh)"/>
  <path d="M72,86C76,104 112,112 132,100" fill="none" stroke="#141518" stroke-width="4" stroke-linecap="round"/>
  <ellipse cx="135" cy="98" rx="6" ry="5" fill="#1d1e21"/>
</svg>`;
}
export function birdWingSVG() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 80" width="120" height="80">
  <path d="M110,40C90,20 50,8 8,12C24,22 30,30 34,40C26,44 18,52 12,62C46,66 86,58 110,40Z" fill="#6b4522"/>
  <path d="M100,40C76,30 48,24 20,22M98,44C72,44 46,48 22,56" stroke="#3f2812" stroke-width="3" fill="none" stroke-linecap="round"/></svg>`;
}

export function noteSVG() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 60" width="40" height="60"><g fill="#f6efe0" stroke="#f6efe0">
  <ellipse cx="14" cy="48" rx="10" ry="7" transform="rotate(-22 14 48)" stroke="none"/><path d="M23,46V8" stroke-width="3.4" fill="none"/>
  <path d="M23,8C34,14 39,22 32,34" stroke-width="3.4" fill="none" stroke-linecap="round"/></g></svg>`;
}

/* ---------------- feathers ---------------- */

export function featherSVG(kind, seed) {
  const rand = rng(seed);
  if (kind === 'down') {
    const strands = [];
    const tint = seed % 2 ? '#f3eee4' : '#cdb79a';
    for (let i = 0; i < 26; i++) {
      const a = -Math.PI / 2 + (rand() - 0.5) * 2.6, len = 16 + rand() * 14;
      const ex = 30 + Math.cos(a) * len, ey = 40 + Math.sin(a) * len;
      strands.push(`<path d="M30,40Q${r1(30 + Math.cos(a) * len * 0.5 + (rand() - 0.5) * 10)},${r1(40 + Math.sin(a) * len * 0.5)} ${r1(ex)},${r1(ey)}" stroke="${i % 3 ? '#fbf8f1' : tint}" stroke-opacity=".9" stroke-width="1.3" fill="none" stroke-linecap="round"/>`);
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 60 60" width="60" height="60">${strands.join('')}<path d="M30,40L30,56" stroke="#d8d0c0" stroke-width="2"/></svg>`;
  }
  const white = kind === 'tail';
  const w = white ? 26 : 22, h = white ? 210 : 200;
  const c0 = white ? '#f6f3ec' : ['#5a3a1e', '#4a2f17', '#6a4728'][seed % 3], c1 = white ? '#d7d1c4' : '#24170b';
  const barbs = [];
  for (let y = 24; y < h - 26; y += 5) {
    const k = Math.sin(((y - 10) / (h - 30)) * Math.PI);
    barbs.push(`<path d="M30,${y}l${r1(-w * k * 0.9)},${r1(-6 - rand() * 3)}M30,${y}l${r1(w * k)},${r1(-6 - rand() * 3)}" />`);
  }
  const split = 50 + rand() * 90;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 60 ${h + 20}" width="60" height="${h + 20}">
  <defs><linearGradient id="fg${seed}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset=".35" stop-color="${c0}"/><stop offset="1" stop-color="${c0}"/></linearGradient></defs>
  <path d="M30,${h - 18}C${30 - w},${h * 0.7} ${30 - w * 1.05},${h * 0.25} 31,6C${30 + w * 1.1},${h * 0.25} ${30 + w * 1.05},${h * 0.7} 30,${h - 18}Z" fill="url(#fg${seed})"/>
  <g stroke="${white ? '#bdb6a8' : '#8b6a45'}" stroke-opacity=".45" stroke-width="1" fill="none">${barbs.join('')}</g>
  <path d="M${r1(30 - w * 0.9)},${r1(split)}l${r1(w * 0.6)},${r1(-4)}" stroke="${white ? '#a9a294' : '#1a1007'}" stroke-width="1.6" stroke-opacity=".7"/>
  <path d="M30,${h + 16}C30.5,${h * 0.6} 31,${h * 0.3} 31,8" stroke="${white ? '#cfc8ba' : '#e9dcc4'}" stroke-width="2.2" fill="none" stroke-linecap="round"/>
</svg>`;
}
export const FEATHER_KINDS = [['wing', 1], ['wing', 2], ['wing', 3], ['tail', 4], ['tail', 6], ['down', 7], ['down', 8], ['down', 9]];

/* ---------------- the flier (head-on, wings spread) ---------------- */

export const FLIGHT_VIEW = { w: 1600, h: 900, shoulderL: [712, 432], shoulderR: [888, 432] };

/** The left wing, spread: a rounded wing with soft finger feathers and a scalloped trailing edge. */
function wingL(rand) {
  const lead = spline([[738, 414], [620, 356], [470, 318], [320, 312], [200, 326], [150, 344]], 8);
  const trail = spline([[176, 402], [300, 440], [460, 476], [600, 506], [722, 528]], 8);
  const fingers = [];
  for (let k = 0; k < 5; k++) {
    const bx = 250 - k * 6, by = 340 + k * 18, ang = Math.PI + (-0.12 + k * 0.13), len = 168 - k * 12, w = 46 - k * 3;
    const tx = bx + Math.cos(ang) * len, ty = by + Math.sin(ang) * len, nx = -Math.sin(ang), ny = Math.cos(ang);
    fingers.push(`<path d="M${pt([bx + (nx * w) / 2, by + (ny * w) / 2])}C${pt([tx + (nx * w) / 2, ty + (ny * w) / 2])} ${pt([tx + Math.cos(ang) * 24 - (nx * w) / 2, ty + Math.sin(ang) * 24 - (ny * w) / 2])} ${pt([bx - (nx * w) / 2, by - (ny * w) / 2])}Z" fill="${k % 2 ? '#74431f' : '#7d4a24'}" stroke="${C.brownEdge}" stroke-width="3" stroke-opacity=".7"/>`);
  }
  const edge = `M${pt(lead[0])}${lead.slice(1).map((q) => `L${pt(q)}`).join('')}L${pt([176, 402])}${scallops(resample(trail, 40), { amp: 9, centre: [460, 380], rand, start: false })}Z`;
  const coverts = [];
  for (let row = 0; row < 4; row++) {
    for (let x = 700 - row * 8; x > 300 + row * 26; x -= 42) {
      const y = 322 + (720 - x) * -0.05 + 34 + row * 30 + (x < 400 ? (400 - x) * 0.1 : 0) + (rand() - 0.5) * 4;
      coverts.push(`<path d="M${r1(x - 24)},${r1(y)}C${r1(x - 24)},${r1(y + 34)} ${r1(x + 24)},${r1(y + 34)} ${r1(x + 24)},${r1(y)}Z" fill="${['#9a6439', '#8d5832', '#a46f42'][Math.floor(rand() * 3)]}" stroke="${C.brownEdge}" stroke-opacity=".35" stroke-width="2"/>`);
    }
  }
  const id = `wc${Math.floor(rand() * 1e6)}`;
  return `${fingers.reverse().join('')}<path d="${edge}" fill="url(#gWing)" stroke="${C.brownEdge}" stroke-width="3" stroke-opacity=".6" stroke-linejoin="round"/>
    <clipPath id="${id}"><path d="${edge}"/></clipPath><g clip-path="url(#${id})">${coverts.reverse().join('')}</g>
    <path d="M${lead.slice(0, -1).map(pt).join('L')}" stroke="#c99560" stroke-opacity=".55" stroke-width="6" fill="none" stroke-linecap="round"/>`;
}
const FLIGHT_DEFS = `<linearGradient id="gWing" x1="0" y1="320" x2="0" y2="520" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#9a6237"/><stop offset="1" stop-color="#6e4020"/></linearGradient>
  <radialGradient id="gChest" cx="800" cy="440" r="170" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#a06a3e"/><stop offset="1" stop-color="#744520"/></radialGradient>
  <radialGradient id="gHeadF" cx="790" cy="280" r="96" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#fffdf8"/><stop offset=".75" stop-color="#fbf3e6"/><stop offset="1" stop-color="#e8d8bf"/></radialGradient>
  <linearGradient id="gUpper2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffd166"/><stop offset="1" stop-color="#f59a2c"/></linearGradient>
  <radialGradient id="gBlush2" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="${C.blush}" stop-opacity=".6"/><stop offset="1" stop-color="${C.blush}" stop-opacity="0"/></radialGradient>`;
export function flightWingSVG(side) {
  const body = wingL(rng(side > 0 ? 21 : 22));
  const flip = side < 0 ? ` transform="translate(1600 0) scale(-1 1)"` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 900" width="1600" height="900"><defs>${FLIGHT_DEFS}</defs><g${flip}>${body}</g></svg>`;
}
/** The flier's body and its friendly face, head-on: a plump chest, a white tail fan, feet tucked up. */
export function flightBodySVG() {
  const rand = rng(31);
  const scales = [];
  for (let y = 600; y > 380; y -= 24) for (let x = 708; x < 900; x += 30) {
    const jx = x + ((y / 24) % 2) * 15 + (rand() - 0.5) * 5;
    if (((jx - 800) / 98) ** 2 + ((y - 470) / 140) ** 2 > 1) continue;
    scales.push(`<path d="M${r1(jx - 17)},${y}C${r1(jx - 17)},${y + 26} ${r1(jx + 17)},${y + 26} ${r1(jx + 17)},${y}Z" fill="${['#9a6439', '#8d5832', '#a46f42'][Math.floor(rand() * 3)]}" stroke="${C.brownEdge}" stroke-opacity=".35" stroke-width="1.6"/>`);
  }
  const head = resample(spline([[800, 196], [866, 214], [892, 280], [870, 350], [800, 380], [730, 350], [708, 280], [734, 214], [800, 196]], 8), 22);
  const tail = `M740,600C730,650 716,690 706,722${scallops(resample([[706, 722], [760, 744], [800, 748], [840, 744], [894, 722]], 26), { amp: 7, centre: [800, 660], rand, start: false })}C884,690 870,650 860,600Z`;
  const eye = (x) => `<circle cx="${x}" cy="284" r="19" fill="#fffdf8" stroke="${C.line}" stroke-width="3"/><circle cx="${x}" cy="286" r="14" fill="${C.iris}"/><circle cx="${x}" cy="287" r="8" fill="${C.pupil}"/><circle cx="${x - 5}" cy="280" r="4.5" fill="#fff"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 900" width="1600" height="900"><defs>${FLIGHT_DEFS}</defs>
  <path d="${tail}" fill="#fbf3e6" stroke="${C.line}" stroke-width="3" stroke-linejoin="round"/>
  <path d="M780,620L768,724M820,620L832,724M800,616V740" stroke="${C.fluffLine}" stroke-width="3" stroke-linecap="round"/>
  <ellipse cx="800" cy="470" rx="104" ry="150" fill="url(#gChest)" stroke="${C.brownEdge}" stroke-opacity=".5" stroke-width="3"/>${scales.join('')}
  <path d="M770,604q-6,16 4,22q10,-6 6,-22M830,604q6,16 -4,22q-10,-6 -6,-22" fill="#ffc04a" stroke="${C.beakLine}" stroke-width="2.5"/>
  <path d="${scallops(head, { amp: 5, centre: [800, 290], rand })}Z" fill="url(#gHeadF)" stroke="${C.line}" stroke-width="3.5" stroke-linejoin="round"/>
  <path d="M790,200C784,182 788,170 800,164C798,178 804,188 808,200Z" fill="#fffdf8" stroke="${C.line}" stroke-width="3"/>
  <ellipse cx="748" cy="322" rx="18" ry="11" fill="url(#gBlush2)"/><ellipse cx="852" cy="322" rx="18" ry="11" fill="url(#gBlush2)"/>
  ${eye(770)}${eye(830)}
  <path d="M752,256q16,-12 34,-6M848,256q-16,-12 -34,-6" stroke="${C.line}" stroke-width="3.5" fill="none" stroke-linecap="round"/>
  <path d="M784,300C792,294 808,294 816,300C824,308 826,320 822,326C814,334 806,338 800,346C794,338 786,334 778,326C774,320 776,308 784,300Z" fill="url(#gUpper2)" stroke="${C.beakLine}" stroke-width="3" stroke-linejoin="round"/>
  <path d="M776,322q-6,-2 -10,-8M824,322q6,-2 10,-8" stroke="${C.line}" stroke-width="3" fill="none" stroke-linecap="round"/>
</svg>`;
}
/** The wing shadow: the flier's silhouette, filled black and blurred. */
export function shadowSVG() {
  const lead = chain(bez([724, 400], [600, 356], [470, 326], [330, 328], 10), bez([330, 328], [220, 330], [120, 350], [60, 380], 8));
  const halfL = [...lead, [70, 470], [300, 470], [720, 530]];
  const halfR = halfL.map(([x, y]) => [1600 - x, y]).reverse();
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 900" width="1600" height="900"><defs><filter id="sb" x="-10%" y="-30%" width="120%" height="160%"><feGaussianBlur stdDeviation="22"/></filter></defs>
  <g filter="url(#sb)" fill="#000"><path d="${polyPath([...halfL, ...halfR])}"/><ellipse cx="800" cy="470" rx="110" ry="170"/><circle cx="800" cy="300" r="70"/><path d="M742,590L700,716Q800,746 900,716L858,590Z"/></g></svg>`;
}
