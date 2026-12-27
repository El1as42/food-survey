// Every ingredient is drawn once here, in a few slightly different cuts.
// Coordinates are around 0,0. A slice of salami has a radius of about 13.
import { C, closed, cut, dot, num, nudge, open, ring, Rng, shape, stroke, turn, type Picture, type Point } from './core.ts';

export type Piece =
  | 'ananas' | 'broccoli' | 'champignons' | 'doenerfleisch' | 'ei' | 'gefluegel' | 'kalb' | 'hackfleisch'
  | 'hirtenkaese' | 'knoblauch' | 'mais' | 'mozzarella' | 'oliven' | 'paprika' | 'peperoni' | 'schinken'
  | 'rucola' | 'salami' | 'spinat' | 'thunfisch' | 'tomaten' | 'zwiebeln' | 'gurke' | 'kraut' | 'salat'
  | 'halloumi' | 'falafel' | 'gouda' | 'gemuese' | 'pommes' | 'penne' | 'fladenbrot' | 'petersilie'
  | 'curry' | 'gewuerze' | 'eisbergsalat' | 'kaese';

interface Drawn { top: string; outline: string }
interface Kind {
  /** Rough radius, used to keep pieces apart. */
  r: number;
  /** Colour of the visible edge below the piece. */
  edge: string;
  /** How far the piece may be turned to each side, in degrees. */
  spin: number;
  cuts: number;
  draw: (rng: Rng, cut: number) => Drawn;
}

const L = 2;
const o = (d: string, fill: string, w = L): string => shape(d, fill, { w });

function strip(rng: Rng, len: number, wide: number, fill: string, dark: string, light: string): Drawn {
  const h = len / 2, bend = rng.range(-4, 4);
  const up: Point[] = [], down: Point[] = [];
  const n = 5;
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), x = -h + len * t;
    const y = Math.sin(t * Math.PI) * bend;
    const w = (wide / 2) * (0.62 + 0.5 * Math.sin(t * Math.PI)) * rng.range(0.8, 1.2);
    up.push([x, y - w]);
    down.unshift([x + rng.range(-1, 1), y + w]);
  }
  const d = closed([...up, ...down], 0.9);
  const mid = (k: number): Point[] => up.map((p, i) => [p[0] * 0.8, p[1] + (down[n - 1 - i]![1] - p[1]) * k]);
  return {
    outline: d,
    top: o(d, fill) + stroke(open(mid(0.72).slice(1, 4)), dark, 2.4) + stroke(open(mid(0.3).slice(1, 4)), light, 1.8),
  };
}

function cube(rng: Rng, s: number, top: string, side: string, front: string): Drawn {
  const a = s * rng.range(0.9, 1.1), b = s * 0.5 * rng.range(0.9, 1.1), h = s * 0.62;
  const p: Point[] = nudge([[-a, -h * 0.4], [0, -b - h * 0.4], [a, -h * 0.4], [a, h * 0.8], [0, b + h * 0.8], [-a, h * 0.8]], rng, 0.8);
  const m: Point = [rng.range(-1, 1), b - h * 0.4];
  const d = cut(p, 2);
  return {
    outline: d,
    top: shape(d, front, null) + shape(cut([p[0]!, p[1]!, p[2]!, m], 1), top, null) + shape(cut([m, p[2]!, p[3]!, p[4]!], 1), side, null)
      + stroke(`M${num(p[0]![0])} ${num(p[0]![1])}L${num(m[0])} ${num(m[1])}L${num(p[2]![0])} ${num(p[2]![1])}M${num(m[0])} ${num(m[1])}L${num(p[4]![0])} ${num(p[4]![1])}`, C.line, 1.2)
      + shape(d, 'none', { w: L }),
  };
}

const leafy = (rng: Rng, r: number, fill: string, vein: string, light: string): Drawn => {
  const p: Point[] = [];
  const n = 13;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const k = (i % 2 ? 0.86 : 1.06) * rng.range(0.94, 1.06);
    p.push([Math.cos(a) * r * k, Math.sin(a) * r * 0.78 * k]);
  }
  const d = closed(p);
  return {
    outline: d,
    top: o(d, fill)
      + stroke(open([[-r * 0.62, r * 0.18], [0, rng.range(-2, 2)], [r * 0.6, -r * 0.2]]), light, 2)
      + stroke(open([[-r * 0.1, 0], [r * 0.1, -r * 0.4]]) + open([[0, 0], [r * 0.25, r * 0.36]]), vein, 1.5),
  };
};

export const KINDS: Record<Piece, Kind> = {
  salami: {
    r: 13.5, edge: C.salamiDark, spin: 180, cuts: 3,
    draw(rng) {
      const d = closed(ring(0, 0, 13.5, 13.5, 9, rng, 0.045));
      let top = o(d, C.salami);
      top += stroke(closed(ring(0, 0, 11, 11, 9, rng, 0.04)), C.salamiDark, 1.3);
      const n = 6;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + rng.range(-0.3, 0.3), q = i === 0 ? 1 : rng.range(5, 8);
        top += shape(closed(ring(Math.cos(a) * q, Math.sin(a) * q, rng.range(1.2, 2.2), rng.range(1.1, 1.8), 5, rng, 0.2)), C.fat, null);
      }
      return { top, outline: d };
    },
  },
  schinken: {
    r: 13, edge: C.hamDark, spin: 60, cuts: 3,
    draw(rng) {
      const p = nudge([[-13, -7], [-2, -10], [12, -8], [14, 3], [9, 10], [-5, 9], [-14, 6]], rng, 1.6);
      const d = closed(p, 0.7);
      return {
        outline: d,
        top: o(d, C.ham)
          + shape(closed([[-11, -5], [-2, -8], [9, -6], [2, -1], [-8, 1]], 0.7), C.hamLight, null)
          + stroke(open([[-9, 4], [0, 1], [11, 1]]), C.hamDark, 1.8),
      };
    },
  },
  champignons: {
    r: 11.5, edge: C.mushroomDark, spin: 55, cuts: 3,
    draw(rng) {
      const w = rng.range(11, 12.5), s = rng.range(3.2, 4.2);
      const d = closed([[-w, 1], [-w * 0.8, -6], [0, -10.5], [w * 0.8, -6], [w, 1], [w * 0.72, 4], [s, 3], [s * 1.05, 9.5], [0, 11.5], [-s * 1.05, 9.5], [-s, 3], [-w * 0.72, 4]], 0.85);
      return {
        outline: d,
        top: o(d, C.mushroom)
          + shape(closed([[-w * 0.68, 1.5], [-5, -3], [0, -3.6], [5, -3], [w * 0.68, 1.5], [3, 0.6], [-3, 0.6]], 0.8), C.mushroomDark, null)
          + stroke(open([[0, 2], [0, 8]]), C.mushroomDark, 1.2),
      };
    },
  },
  ananas: {
    r: 11, edge: C.pineappleDark, spin: 180, cuts: 3,
    draw(rng) {
      const p = nudge([[-11, 7], [-5, -7], [5, -7], [11, 7], [4, 9.5], [-4, 9.5]], rng, 1);
      const d = cut(p, 3);
      return {
        outline: d,
        top: o(d, C.pineapple)
          + stroke('M-3 -5L-6 6M0 -5L0 7M3 -5L6 6', C.pineappleDark, 1.6),
      };
    },
  },
  broccoli: {
    r: 13, edge: C.greenDark, spin: 35, cuts: 3,
    draw(rng) {
      const stem = cut(nudge([[-4, 0], [4, 0], [5, 12], [-4, 12]], rng, 0.6), 2);
      const p: Point[] = [];
      const n = 24;
      for (let i = 0; i < n; i++) {
        const a = Math.PI + (i / n) * Math.PI * 2;
        const k = [0.84, 1.07, 1.13, 1.07][i % 4]!;
        p.push([Math.cos(a) * 12 * k * rng.range(0.98, 1.02), -3 + Math.sin(a) * 9 * k * rng.range(0.98, 1.02)]);
      }
      const d = closed(p, 1);
      return {
        outline: d,
        top: o(stem, C.leafLight) + o(d, C.green)
          + shape(closed(ring(-4, -6.5, 4, 3, 6, rng, 0.1)), '#6dae52', null)
          + shape(closed(ring(4.5, -4, 3, 2.4, 6, rng, 0.1)), '#6dae52', null)
          + dot(-1, 1, 1.4, C.greenDark) + dot(7, 0.5, 1.2, C.greenDark) + dot(-7.5, -0.5, 1.2, C.greenDark),
      };
    },
  },
  doenerfleisch: {
    r: 12, edge: C.meatDark, spin: 90, cuts: 4,
    draw: (rng) => strip(rng, rng.range(23, 30), rng.range(9, 12), C.meat, C.meatDark, C.meatLight),
  },
  kalb: {
    r: 12, edge: C.minceDark, spin: 90, cuts: 4,
    draw: (rng) => strip(rng, rng.range(23, 30), rng.range(9, 12), '#8f4f2d', '#653420', '#b57247'),
  },
  gefluegel: {
    r: 12, edge: C.poultryDark, spin: 90, cuts: 4,
    draw: (rng) => strip(rng, rng.range(21, 27), rng.range(10, 13), C.poultry, C.poultryDark, C.poultryLight),
  },
  hackfleisch: {
    r: 9.5, edge: C.minceDark, spin: 180, cuts: 4,
    draw(rng) {
      let top = '', outline = '';
      for (const [x, y, r] of [[-7, -2, 4.4], [1, -6, 3.2], [3, 1.5, 5.4], [-4, 5.5, 3], [9.5, -3, 2.8]] as const) {
        const cx = x + rng.range(-1, 1), cy = y + rng.range(-1, 1);
        const d = cut(nudge([[cx - r * 1.2, cy], [cx - r * 0.3, cy - r], [cx + r, cy - r * 0.6], [cx + r * 1.1, cy + r * 0.5], [cx, cy + r * 0.9]], rng, r * 0.2), r * 0.6);
        outline += d;
        top += o(d, '#a9663e', 1.5) + dot(cx - r * 0.2, cy - r * 0.25, r * 0.24, '#d19a68');
      }
      return { top, outline };
    },
  },
  hirtenkaese: {
    r: 9.5, edge: C.shade, spin: 14, cuts: 3,
    draw: (rng) => cube(rng, 8.6, C.white, C.shade, '#f7f1e6'),
  },
  knoblauch: {
    r: 6.5, edge: C.creamDark, spin: 180, cuts: 3,
    draw(rng) {
      const d = closed(nudge([[-6.5, 1], [-3, -4.5], [4, -4], [7, 0], [4, 4], [-3, 4.6]], rng, 0.7));
      return { outline: d, top: o(d, C.cream, 1.7) + stroke(open([[-3, 1], [1, -0.6], [4, 0]]), '#d2bd8e', 1.4) };
    },
  },
  mais: {
    r: 7, edge: C.pineappleDark, spin: 180, cuts: 3,
    draw(rng) {
      let top = '', outline = '';
      for (const [x, y] of [[-4, 0], [3.5, -3.5], [3, 4]] as const) {
        const d = closed(nudge([[x - 3.4, y], [x, y - 3.4], [x + 3.4, y - 0.4], [x + 1, y + 3.4]], rng, 0.5));
        outline += d;
        top += o(d, C.pineapple, 1.5);
      }
      return { top, outline };
    },
  },
  mozzarella: {
    r: 14, edge: C.creamDark, spin: 180, cuts: 3,
    draw(rng) {
      const d = closed(ring(0, 0, 14, 14, 8, rng, 0.11));
      return {
        outline: d,
        top: o(d, C.cream) + shape(closed(ring(-3, -3, 6, 5, 7, rng, 0.12)), C.white, null)
          + stroke(open([[-2, 8], [5, 6], [9, 1]]), C.creamDark, 2),
      };
    },
  },
  oliven: {
    r: 7.5, edge: '#2b222e', spin: 180, cuts: 2,
    draw(rng) {
      const d = closed(ring(0, 0, 7.5, 7.5, 8, rng, 0.05));
      return {
        outline: d,
        top: o(d, C.olive, 1.7) + shape(closed(ring(0, 0, 3, 3, 7, rng, 0.08)), C.cheeseDark, { w: 1.4 })
          + stroke(open([[-5, -1.5], [-3.4, -4], [-1, -5.2]]), C.oliveLight, 1.6),
      };
    },
  },
  paprika: {
    r: 12, edge: C.tomatoDark, spin: 180, cuts: 3,
    draw(rng, i) {
      // A strip cut across the pepper, so it has the lobes of its outline.
      const [fill, light] = ([['#de3d26', '#f58a68'], ['#f0a51f', '#fbd05f'], ['#5fa03f', '#9ccb66']] as const)[i % 3]!;
      const line: Point[] = nudge([[-13, 5], [-9, -4], [-3, -2], [2, -6], [8, -3], [13, 5]], rng, 0.9);
      const d = open(line, 1.1);
      return {
        outline: '',
        top: stroke(d, C.line, 8.6) + stroke(d, fill, 5) + stroke(open(line.slice(1, 4).map(([x, y]) => [x, y - 1])), light, 1.5),
      };
    },
  },
  peperoni: {
    r: 12, edge: C.pepperDark, spin: 80, cuts: 3,
    draw(rng) {
      const b = rng.range(2, 5);
      const d = closed([[-12, -3 - b * 0.3], [-6, -5.5], [3, -4 + b * 0.3], [15, 3 + b * 0.8], [3, 4.5], [-7, 4.5], [-12, 2]], 0.9);
      return {
        outline: d,
        top: stroke(open([[-11, -1], [-15, -1.5], [-18, -4]]), C.line, 4.6) + stroke(open([[-11, -1], [-15, -1.5], [-18, -4]]), C.pepperDark, 2)
          + o(d, C.pepper) + stroke(open([[-8, -2], [-1, -2.2], [6, 0.2]]), '#dbe88a', 1.8),
      };
    },
  },
  rucola: {
    r: 14, edge: C.greenDark, spin: 180, cuts: 3,
    draw(rng) {
      const p: Point[] = nudge([
        [-17, 0], [-9, -1.6], [-8, -6], [-4, -5.6], [-3, -2], [2, -2.2], [3, -7.5], [8, -7], [9, -3.4], [15, -3], [17, 0.4],
        [14, 3.4], [9, 3.2], [7, 7.4], [2, 7], [2, 2.4], [-3, 2.2], [-5, 5.8], [-9, 5], [-9, 1.6],
      ], rng, 0.5);
      const d = closed(p, 0.8);
      return { outline: d, top: o(d, C.green, 1.8) + stroke(open([[-15, 0], [0, 0.4], [13, 0]]), C.leafLight, 1.4) };
    },
  },
  spinat: {
    r: 13, edge: C.greenDark, spin: 180, cuts: 3,
    draw(rng) {
      const d = closed(nudge([[-15, 1], [-9, -7], [0, -9], [9, -6], [15, 0], [8, 6], [1, 9], [-8, 7]], rng, 1.3));
      return {
        outline: d,
        top: o(d, C.greenDark) + stroke(open([[-12, 1], [0, -0.6], [11, 0]]), '#8fbf62', 1.8)
          + stroke('M-4 0L-7 -4M2 -0.5L0 -5.5M1 0L4 5M-5 0.5L-3 4.6', '#6ba64a', 1.4),
      };
    },
  },
  thunfisch: {
    r: 11, edge: C.tunaDark, spin: 70, cuts: 3,
    draw(rng) {
      const d = cut(nudge([[-12, -2], [-6, -8], [5, -8], [12, -2], [9, 7], [-3, 8], [-11, 5]], rng, 1.4), 4);
      return {
        outline: d,
        top: o(d, C.tuna)
          + stroke(open([[-9, 1], [-2, -4], [8, -4]]) + open([[-7, 5], [0, 0], [9, 0.6]]), C.tunaDark, 1.6)
          + stroke(open([[-5, -5], [0, -6.4], [4, -6]]), '#f1cfba', 1.6),
      };
    },
  },
  tomaten: {
    r: 13.5, edge: C.tomatoDark, spin: 180, cuts: 3,
    draw(rng) {
      const d = closed(ring(0, 0, 13.5, 13.5, 9, rng, 0.04));
      let top = o(d, C.tomato);
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 + rng.range(-0.1, 0.1);
        const at = (q: number, w: number): Point => [Math.cos(a + w) * q, Math.sin(a + w) * q];
        top += shape(closed([at(3.4, 0), at(7, -0.72), at(10.4, -0.5), at(10.8, 0), at(10.4, 0.5), at(7, 0.72)]), C.tomatoLight, null);
        for (const w of [-0.34, 0.34]) { const s = at(8, w); top += dot(s[0], s[1], 1.2, '#fde3a0'); }
      }
      return { outline: d, top };
    },
  },
  zwiebeln: {
    r: 12, edge: C.cabbage, spin: 180, cuts: 3,
    draw(rng) {
      // Two rings inside each other. A single wide one looks like a fried egg
      // as soon as it lands on a spot of cheese.
      const r = rng.range(10.4, 11.8);
      const one = (q: number, w: number): string => {
        const d = closed(ring(rng.range(-0.6, 0.6), 0, q, q * 0.88, 9, rng, 0.05));
        return stroke(d, C.line, w + 3) + stroke(d, '#f1dcec', w) + stroke(d, C.cabbageLight, 1);
      };
      return { outline: '', top: one(r, 2.6) + one(r * 0.45, 2.4) };
    },
  },
  ei: {
    r: 13, edge: C.creamDark, spin: 180, cuts: 3,
    draw(rng) {
      const d = closed(ring(0, 0, 14, 11.5, 9, rng, 0.05));
      return {
        outline: d,
        top: o(d, C.white) + shape(closed(ring(1, 0, 6.6, 6, 8, rng, 0.05)), C.yolk, { w: 1.4, color: '#d98a12' })
          + stroke(open([[-2.4, -1.6], [0, -3.4], [2.6, -3]]), '#fde3a0', 1.6),
      };
    },
  },
  gurke: {
    r: 12, edge: C.greenDark, spin: 180, cuts: 2,
    draw(rng) {
      const d = closed(ring(0, 0, 12, 12, 9, rng, 0.04));
      let top = o(d, C.green) + shape(closed(ring(0, 0, 9.4, 9.4, 9, rng, 0.04)), '#dcebae', null);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        top += `<ellipse cx="${num(Math.cos(a) * 5)}" cy="${num(Math.sin(a) * 5)}" rx="1.9" ry="1" transform="rotate(${num((a * 180) / Math.PI)} ${num(Math.cos(a) * 5)} ${num(Math.sin(a) * 5)})" fill="#a9c873"/>`;
      }
      return { outline: d, top };
    },
  },
  kraut: {
    r: 12, edge: C.cabbage, spin: 180, cuts: 3,
    draw(rng) {
      let a = '', b = '';
      for (let i = 0; i < 4; i++) {
        const y = -7 + i * 4.6;
        const d = open(nudge([[-13, y + 3], [-5, y - 2], [3, y + 2.4], [12, y - 2]], rng, 1.6), 1.1);
        a += stroke(d, C.line, 5.6);
        b += stroke(d, i % 2 ? C.cabbage : '#ad6aa2', 3);
      }
      return { outline: '', top: a + b };
    },
  },
  salat: {
    r: 17, edge: C.leafDark, spin: 180, cuts: 4,
    draw: (rng, i) => leafy(rng, 18, i % 2 ? C.leaf : '#9acb58', C.leafDark, C.leafLight),
  },
  eisbergsalat: {
    r: 17, edge: C.leafDark, spin: 180, cuts: 4,
    draw: (rng, i) => leafy(rng, 18, i % 2 ? '#a9d468' : '#c3e189', '#7fb04a', '#e2f2bd'),
  },
  halloumi: {
    r: 14, edge: '#d2b06a', spin: 25, cuts: 3,
    draw(rng) {
      const p = nudge([[-16, -7], [15, -9], [17, 7], [-14, 9]], rng, 1.2);
      const d = cut(p, 4);
      return {
        outline: d,
        top: o(d, '#fdeec2') + stroke('M-9 -7L-6 7.4M-1 -7.4L2 7M7 -8L10 6.4', C.toast, 2.8),
      };
    },
  },
  falafel: {
    r: 13, edge: C.minceDark, spin: 180, cuts: 3,
    draw(rng) {
      const d = closed(ring(0, 0, 13, 13, 12, rng, 0.06));
      let top = o(d, '#a86a2f') + shape(closed(ring(-3, -3.4, 7, 6, 8, rng, 0.12)), '#c78a45', null);
      for (let i = 0; i < 7; i++) {
        const a = rng.range(0, 6.3), q = rng.range(2, 10);
        top += dot(Math.cos(a) * q, Math.sin(a) * q, rng.range(0.9, 1.6), i % 2 ? '#7d4a1e' : '#7fa53d');
      }
      return { outline: d, top };
    },
  },
  gouda: {
    r: 11, edge: C.cheeseDark, spin: 180, cuts: 3,
    draw(rng) {
      let a = '', b = '';
      for (let i = 0; i < 3; i++) {
        const y = -5 + i * 5;
        const d = open(nudge([[-11, y], [0, y - 1.5], [11, y + 1]], rng, 2));
        a += stroke(d, C.line, 6);
        b += stroke(d, i % 2 ? C.cheeseDark : C.cheese, 3.2);
      }
      return { outline: '', top: a + b };
    },
  },
  kaese: {
    r: 9.5, edge: C.cheeseDark, spin: 14, cuts: 3,
    draw(rng) {
      const c = cube(rng, 9, '#ffe48f', '#e6a730', '#f8c94e');
      return { outline: c.outline, top: c.top + dot(-4.5, 3, 1.5, '#c98a2b') + dot(5, 4.5, 1.3, '#a86f1d') };
    },
  },
  gemuese: {
    r: 13, edge: '#8f7a35', spin: 180, cuts: 3,
    draw(rng, i) {
      if (i === 1) {
        // Aubergine
        const d = closed(ring(0, 0, 13, 10.5, 9, rng, 0.05));
        return { outline: d, top: o(d, '#6b4470') + shape(closed(ring(0, 0, 10, 7.6, 9, rng, 0.05)), '#e7cf9b', null) + stroke('M-5 -5L-3 5M1 -6L3 5.6', C.toast, 2) };
      }
      if (i === 2) {
        // Paprika
        const d = closed(nudge([[-13, 2], [-8, -7], [2, -6], [12, -7], [13, 3], [3, 7], [-6, 7]], rng, 1));
        return { outline: d, top: o(d, '#e2562f') + stroke('M-6 -4L-4 5M3 -5L5 4.6', '#8f2f18', 2) };
      }
      // Zucchini
      const d = closed(ring(0, 0, 12.5, 11, 9, rng, 0.05));
      return { outline: d, top: o(d, '#6d9a3c') + shape(closed(ring(0, 0, 9.8, 8.4, 9, rng, 0.05)), '#efe6a8', null) + stroke('M-5 -5L-3 5.4M1.6 -6L3.6 5', C.toast, 2) };
    },
  },
  pommes: {
    r: 13, edge: C.pineappleDark, spin: 180, cuts: 3,
    draw(rng) {
      const l = rng.range(15, 20), w = 4;
      const p = nudge([[-l, -w], [l, -w], [l, w * 0.6], [-l, w * 0.6]], rng, 0.8);
      const d = cut(p, 1.5);
      return { outline: d, top: o(d, '#fbd35c') + stroke(`M${num(-l + 3)} -1.8L${num(l - 3)} -1.8`, '#fdeaa0', 1.8) };
    },
  },
  penne: {
    r: 14, edge: C.doughDark, spin: 180, cuts: 3,
    draw(rng) {
      const l = rng.range(13, 16), w = 5.6;
      const d = cut([[-l - 2, -w], [l - 2, -w], [l + 3, w], [-l + 3, w]], 2.5);
      return {
        outline: d,
        top: o(d, '#f8dd95') + stroke(`M${num(-l + 5)} -2L${num(l - 5)} -2M${num(-l + 6)} 1.6L${num(l - 4)} 1.6`, C.doughDark, 1.3)
          + `<ellipse cx="${num(l - 0.6)}" cy="0" rx="2.6" ry="4.6" transform="rotate(-24 ${num(l - 0.6)} 0)" fill="${C.toast}" stroke="${C.line}" stroke-width="1.4"/>`,
      };
    },
  },
  fladenbrot: {
    r: 14, edge: C.crustDark, spin: 14, cuts: 3,
    draw: (rng) => cube(rng, 12, C.crustLight, C.crustDark, C.crust),
  },
  petersilie: {
    r: 6.5, edge: C.greenDark, spin: 180, cuts: 3,
    draw(rng) {
      let top = stroke('M0 1L1 8', C.line, 3.4);
      for (const [x, y] of [[-4, 0], [4, -0.5], [0, -5]] as const) top += o(closed(ring(x, y, 3.6, 3.2, 6, rng, 0.14)), C.green, 1.4);
      return { outline: '', top: top + stroke('M0 1L1 7', C.leaf, 1.4) };
    },
  },
  curry: {
    r: 9, edge: C.pineappleDark, spin: 180, cuts: 3,
    draw(rng) {
      let top = '';
      for (let i = 0; i < 9; i++) top += dot(rng.range(-9, 9), rng.range(-8, 8), rng.range(0.9, 1.9), i % 3 ? '#d98a12' : '#b96a10');
      return { outline: '', top };
    },
  },
  gewuerze: {
    r: 9, edge: C.toast, spin: 180, cuts: 3,
    draw(rng) {
      let top = '';
      for (let i = 0; i < 9; i++) top += dot(rng.range(-9, 9), rng.range(-8, 8), rng.range(0.9, 1.7), ['#b4531b', '#5d7d2a', '#7a3b1c'][i % 3]!);
      return { outline: '', top };
    },
  },
};

export interface Place { rot?: number; s?: number; squash?: number; thick?: number; cut?: number }

/** Put one piece at x,y. The dark edge below it gives all pieces the same thickness. */
export function put(pic: Picture, rng: Rng, name: Piece, x: number, y: number, at: Place = {}): void {
  const kind = KINDS[name];
  const i = (at.cut ?? rng.int(kind.cuts)) % kind.cuts;
  const id = `${name}${i}`;
  let drawn: Drawn | undefined;
  const make = (): Drawn => (drawn ??= kind.draw(new Rng(pic.seed * 31 + i * 7 + name.length), i));
  pic.define(id, () => make().top);
  const s = at.s ?? 1, q = s * (at.squash ?? 0.86);
  const rot = at.rot ?? rng.range(-kind.spin, kind.spin);
  const place = (dy: number): string =>
    `transform="translate(${num(x)} ${num(y + dy)})scale(${Math.round(s * 100) / 100} ${Math.round(q * 100) / 100})rotate(${Math.round(rot)})"`;
  const thick = at.thick ?? 2.6;
  if (thick) {
    pic.define(`${id}b`, () => {
      const d = make().outline;
      return d ? shape(d, kind.edge, { w: L }) : '';
    });
    pic.add(`<use href="#${id}b" ${place(thick)}/>`);
  }
  pic.add(`<use href="#${id}" ${place(0)}/>`);
  pic.shown.add(name);
}

export { turn };
