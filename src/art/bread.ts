import { C, closed, cut, dot, nudge, num, open, ring, Rng, shape, stroke, turn, type Picture, type Point } from './core.ts';
import { KINDS, put, type Piece } from './pieces.ts';

export type Sauce = 'hell' | 'Kräuter' | 'Knoblauch' | 'Spezial' | 'Chili';

const SAUCE: Record<Sauce, string> = {
  hell: C.cream, Kräuter: C.cream, Knoblauch: C.white, Spezial: '#f3b27a', Chili: '#d8351f',
};

/** A thick wavy line of sauce. */
export function drizzle(pic: Picture, rng: Rng, line: Point[], sauce: Sauce, w = 7): void {
  const d = open(nudge(line, rng, 1), 1.15);
  pic.add(stroke(d, C.line, w + 4), stroke(d, SAUCE[sauce], w));
  if (sauce === 'Kräuter') {
    for (const [x, y] of line) pic.add(dot(x + rng.range(-3, 3), y + rng.range(-1.5, 1.5), 1.2, C.green), dot(x + rng.range(-6, 6), y + rng.range(-1.5, 1.5), 1, C.green));
  }
}

/** A row of lettuce leaves along a line, bulging up in the middle. */
export function leaves(pic: Picture, rng: Rng, from: Point, to: Point, high: number, n: number, s: number, leaf: Piece = 'salat'): void {
  for (const i of [...Array(n).keys()].sort((a, b) => Math.abs(b - (n - 1) / 2) - Math.abs(a - (n - 1) / 2))) {
    const t = i / (n - 1);
    put(pic, rng, leaf, from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t - Math.sin(t * Math.PI) * high,
      { s: s * rng.range(0.92, 1.08), squash: 1, rot: rng.range(-30, 30) + (t - 0.5) * 60, cut: i });
  }
}

export interface Filling {
  /** In order from the back to the front. */
  back: Piece[];
  front: Piece[];
  salat: boolean;
  sauces: Sauce[];
}

const without = (list: Piece[], no: Set<string>): Piece[] => list.filter((p) => !no.has(p));

/**
 * Pieces of the filling, spread along the opening of the bread. `rows` go from
 * the back to the front.
 */
function heap(pic: Picture, rng: Rng, list: Piece[], from: Point, to: Point, lift: number, n: number, s: number): void {
  if (!list.length) return;
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0.5 : i / (n - 1);
    const name = list[i % list.length]!;
    const x = from[0] + (to[0] - from[0]) * t, y = from[1] + (to[1] - from[1]) * t - Math.sin(t * Math.PI) * lift;
    const spin = KINDS[name].spin;
    put(pic, rng, name, x + rng.range(-2, 2), y + rng.range(-3, 3), { squash: 1, s, rot: rng.range(-1, 1) * Math.min(spin, 38) });
  }
}

/** Döner in half a Fladenbrot: a flat pocket, straight edge on top, the filling bulging out. */
export function doener(pic: Picture, fill: Filling, size = 1, no: Set<string> = new Set()): void {
  const rng = new Rng(pic.seed);
  const k = size, cx = 120, cy = 100 + (1 - k) * 60, tilt = -7;
  const p = (list: Point[]): Point[] => turn(list.map(([x, y]): Point => [cx + x * k, cy + y * k]), tilt, cx, cy);
  const q = (x: number, y: number): Point => p([[x, y]])[0]!;
  pic.ground(cx + 2, cy + 78 * k, 70 * k, 12 * k);
  // Back half, only its rim shows behind the filling
  const back = p([[-100, 2], [-90, -20], [-56, -36], [0, -42], [56, -36], [90, -20], [100, 2], [70, 40], [-70, 40]]);
  pic.add(shape(closed(nudge(back, rng, 1.4), 0.9), C.crustDark, { w: 3.2 }));
  const leaf = fill.salat && !no.has('eisbergsalat');
  if (leaf) {
    leaves(pic, rng, q(-76, -12), q(76, -12), 44 * k, 7, 1.75 * k);
  }
  const side = without(fill.back, no);
  if (fill.salat && !no.has('kraut')) heap(pic, rng, ['kraut'], q(-70, -8), q(70, -8), 40 * k, 6, 1.15 * k);
  const main = without(fill.front, no);
  if (side.length) heap(pic, rng, side, q(-74, -6), q(74, -6), 30 * k, 7, 1.25 * k);
  else heap(pic, rng, main, q(-66, -10), q(66, -10), 34 * k, 6, 1.35 * k);
  heap(pic, rng, main, q(-76, 2), q(76, 2), 24 * k, 8, 1.35 * k);
  fill.sauces.slice(0, 3).forEach((sauce, i) => {
    drizzle(pic, rng, [[-54, -4], [-38, -24], [-20, -10], [0, -32], [20, -12], [38, -26], [56, -4]].map(([x, y]) => q(x!, y! + i * 11 - (fill.sauces.length - 1) * 4)), sauce, 6.5 * k);
  });
  heap(pic, rng, main, q(-62, 12), q(62, 12), 10 * k, 6, 1.35 * k);
  // Front half
  const front = p([[-102, 8], [-60, 13], [0, 16], [60, 13], [102, 8], [100, 28], [78, 60], [42, 78], [0, 84], [-42, 78], [-78, 60], [-100, 28]]);
  const fd = closed(nudge(front, rng, 1.2), 0.92);
  pic.add(shape(fd, C.crust, { w: 3.2 }));
  const id = pic.clip(fd);
  pic.add(`<g clip-path="url(#${id})">`);
  pic.add(shape(closed(p([[-104, 40], [-70, 62], [0, 74], [66, 58], [110, 18], [110, 100], [-104, 100]])), C.crustDark, null));
  pic.add(stroke(open(p([[-92, 17], [-50, 22], [0, 25], [50, 22], [92, 17]])), C.crustLight, 6));
  // The baker's finger marks and toasted spots
  for (const [x, y] of [[-58, 40], [-22, 45], [16, 45], [54, 38], [-38, 60], [0, 63], [36, 58]] as const) {
    const m = q(x + rng.range(-4, 4), y + rng.range(-3, 3));
    pic.add(shape(closed(ring(m[0], m[1], rng.range(7, 11) * k, rng.range(3.4, 5) * k, 7, rng, 0.14)), C.toast, null));
  }
  for (let i = 0; i < 16; i++) {
    const m = q(rng.range(-78, 78), rng.range(30, 66));
    pic.add(`<ellipse cx="${num(m[0])}" cy="${num(m[1])}" rx="2.6" ry="1.5" transform="rotate(${Math.round(rng.range(-60, 60))} ${num(m[0])} ${num(m[1])})" fill="${C.cream}"/>`);
  }
  pic.add('</g>', shape(fd, 'none', { w: 3.2 }));
  // A few pieces hang over the edge
  if (leaf) {
    for (const x of [-66, 4, 70]) { const m = q(x, 12); put(pic, rng, 'eisbergsalat', m[0], m[1], { s: 0.72 * k, squash: 0.8 }); }
  }
  for (const [i, x] of [-34, 36].entries()) if (main.length) { const m = q(x, 13); put(pic, rng, main[i % main.length]!, m[0], m[1], { s: 1.3 * k, squash: 1, rot: rng.range(-25, 25) }); }
}

export { cut };

/** Rolled flatbread, lying diagonally, the lower half in paper. */
export function dueruem(pic: Picture, fill: Filling, size = 1, no: Set<string> = new Set()): void {
  const rng = new Rng(pic.seed);
  const k = size, cx = 112, cy = 108, tilt = -30;
  const p = (list: Point[]): Point[] => turn(list.map(([x, y]): Point => [cx + x * k, cy + y * k]), tilt, cx, cy);
  const q = (x: number, y: number): Point => p([[x, y]])[0]!;
  pic.ground(cx - 6, cy + 66 * k, 90 * k, 15 * k);
  // Filling first, it pokes out of the open end on the right.
  const side = without(fill.back, no), main = without(fill.front, no);
  const mouth = (r: number, y: number): Point => q(56 + r * 1.25, y * 1.32);
  if (fill.salat) {
    if (!no.has('eisbergsalat')) for (const [r, y, t] of [[12, -26, 20], [28, -14, 60], [33, 2, 90], [28, 17, 120], [11, 28, 160]] as const) {
      const m = mouth(r, y); put(pic, rng, 'salat', m[0], m[1], { s: 1.7 * k, squash: 1, rot: t });
    }
    if (!no.has('kraut')) for (const [r, y] of [[20, -20], [24, 20]] as const) { const m = mouth(r, y); put(pic, rng, 'kraut', m[0], m[1], { s: 1.2 * k, squash: 1 }); }
  }
  const slots = [[25, -9], [27, 10], [12, -22], [11, 23], [22, 1], [12, -8], [12, 11]] as const;
  slots.forEach(([r, y], i) => {
    const list = side.length && (i < 4 ? i % 2 === 0 || !main.length : false) ? side : main.length ? main : side;
    const name = list[(i >> (list === side && side.length > 1 ? 1 : 0)) % list.length];
    if (!name) return;
    const m = mouth(r, y);
    put(pic, rng, name, m[0], m[1], { s: 1.4 * k, squash: 1, rot: rng.range(-1, 1) * Math.min(KINDS[name].spin, 60) });
  });
  fill.sauces.slice(0, 2).forEach((sauce, i) => drizzle(pic, rng, [[74, -26 + i * 16], [92, -16 + i * 16], [76, -5 + i * 16], [92, 7 + i * 16], [78, 18 + i * 12]].map(([x, y]) => q(x!, y!)), sauce, 6 * k));
  // The roll
  const body = p([[-92, -24], [-60, -37], [0, -44], [46, -46], [66, -44], [55, -26], [51, 0], [54, 26], [64, 44], [36, 47], [-20, 45], [-70, 36], [-96, 22], [-102, 0]]);
  const d = closed(nudge(body, rng, 1.1), 0.85);
  pic.add(shape(d, C.dough, { w: 3.2 }));
  const id = pic.clip(d);
  pic.add(`<g clip-path="url(#${id})">`);
  pic.add(shape(closed(p([[-110, 18], [-40, 27], [40, 28], [90, 20], [90, 60], [-110, 60]])), C.doughDark, null));
  pic.add(stroke(open(p([[-20, -33], [16, -36], [50, -36]])), '#fbe6bd', 6));
  for (const [x, y] of [[4, -20], [26, -4], [40, -22], [8, 8], [40, 10], [28, 33], [-8, 32], [-6, -6]] as const) {
    const m = q(x + rng.range(-3, 3), y + rng.range(-2, 2));
    pic.add(shape(closed(turn(ring(m[0], m[1], rng.range(5, 8.5), rng.range(3, 4.4), 7, rng, 0.16), tilt, m[0], m[1])), rng.next() > 0.4 ? C.toast : C.crustDark, null));
  }
  pic.add(stroke(open(p([[54, 24], [24, 15], [-10, 18], [-44, 30]])), C.line, 2.2));
  pic.add('</g>', shape(d, 'none', { w: 3.2 }));
  // Paper
  const zig: Point[] = [];
  for (let i = 0; i <= 8; i++) zig.push([(i % 2 ? -33 : -23) + rng.range(-1, 1), -46 + i * 11.6]);
  const paper = cut(p([...zig, [-66, 41], [-101, 28], [-110, 0], [-101, -29], [-66, -41]]), 3);
  pic.add(shape(paper, C.white, { w: 3.2 }));
  const pid = pic.clip(paper);
  pic.add(`<g clip-path="url(#${pid})">`);
  pic.add(shape(closed(p([[-120, 16], [-60, 24], [0, 24], [0, 70], [-120, 70]])), C.shade, null));
  for (const x of [-94, -74, -54]) pic.add(stroke(open(p([[x, -50], [x + 5, 0], [x, 50]])), C.cheese, 6));
  pic.add('</g>', shape(paper, 'none', { w: 3.2 }));
}

/** Döner in a paper box. */
export function box(pic: Picture, fill: Filling, sides: Piece[], no: Set<string> = new Set()): void {
  const rng = new Rng(pic.seed);
  const cx = 120;
  pic.ground(cx, 178, 66, 13);
  pic.add(shape(cut([[42, 78], [198, 78], [190, 60], [50, 60]], 3), C.shade, { w: 3.2 }));
  const salat = sides.includes('salat'), pommes = sides.includes('pommes');
  const half = salat && pommes;
  if (pommes) {
    const [a, b] = half ? [128, 190] : [50, 190];
    for (let i = 0; i < (half ? 9 : 15); i++) {
      put(pic, rng, 'pommes', rng.range(a, b), rng.range(36, 58), { s: 1.05, squash: 1, rot: 90 + rng.range(-32, 32) });
    }
  }
  if (salat) {
    const [a, b] = half ? [58, 116] : [58, 182];
    if (!no.has('eisbergsalat')) leaves(pic, rng, [a, 54], [b, 54], 18, half ? 4 : 7, 1.45);
    heap(pic, rng, without(['kraut', 'tomaten', 'gurke', 'zwiebeln'], no), [a, 62], [b, 62], 20, half ? 5 : 8, 1.1);
  }
  heap(pic, rng, fill.front, [54, 74], [186, 74], 22, 9, 1.35);
  fill.sauces.slice(0, 3).forEach((sauce, i) => drizzle(pic, rng, [[72, 72], [88, 54], [104, 68], [120, 50], [136, 67], [152, 53], [168, 71]].map(([x, y]) => [x!, y! + i * 9 - 2]), sauce, 6.5));
  heap(pic, rng, fill.front, [62, 82], [178, 82], 8, 7, 1.3);
  const d = cut(nudge([[34, 84], [206, 84], [186, 180], [54, 180]], rng, 1), 6);
  pic.add(shape(d, C.cheese, { w: 3.2 }));
  const id = pic.clip(d);
  pic.add(`<g clip-path="url(#${id})">`, shape('M150 80L210 80L210 190L134 190Z', C.cheeseDark, null), stroke('M36 96L204 96', C.cheeseLight, 5), '</g>', shape(d, 'none', { w: 3.2 }));
  // A small drawn kebab spit instead of a logo
  pic.add(stroke('M120 108L120 170', C.line, 4), shape(closed([[104, 116], [136, 116], [133, 134], [127, 152], [120, 160], [113, 152], [107, 134]], 0.8), C.meat, { w: 2.6 }), stroke('M108 126L132 126M110 138L130 138M115 149L126 149', C.meatDark, 2.4));
}

/** Baguette, filled, lying diagonally. */
export function baguette(pic: Picture, list: Piece[], sauces: Sauce[], no: Set<string> = new Set()): void {
  const rng = new Rng(pic.seed);
  const cx = 120, cy = 110, tilt = -12;
  const p = (l: Point[]): Point[] => turn(l.map(([x, y]): Point => [cx + x, cy + y]), tilt, cx, cy);
  const q = (x: number, y: number): Point => p([[x, y]])[0]!;
  pic.ground(cx, cy + 48, 96, 15);
  const low = closed(nudge(p([[-108, 14], [-90, 4], [0, 4], [90, 4], [108, 14], [100, 38], [60, 47], [0, 49], [-60, 47], [-100, 38]]), rng, 1), 0.8);
  pic.add(shape(low, C.crust, { w: 3.2 }));
  const id = pic.clip(low);
  pic.add(`<g clip-path="url(#${id})">`, shape(closed(p([[-112, 30], [0, 37], [112, 26], [112, 60], [-112, 60]])), C.crustDark, null), '</g>', shape(low, 'none', { w: 3.2 }));
  if (!no.has('eisbergsalat')) leaves(pic, rng, q(-88, 8), q(88, 8), 2, 10, 1.2, 'eisbergsalat');
  const use = without(list, no);
  for (let i = 0; i < 6; i++) {
    const m = q(-80 + i * 32, 2 + rng.range(-2, 2));
    // Goudakäse comes with every baguette.
    pic.add(shape(cut(turn([[m[0] - 18, m[1] - 9], [m[0] + 18, m[1] - 9], [m[0] + 16, m[1] + 8], [m[0], m[1] + 17], [m[0] - 16, m[1] + 8]], tilt + rng.range(-8, 8), m[0], m[1]), 3), C.cheese, { w: 2.2 }));
  }
  pic.shown.add('gouda');
  heap(pic, rng, use, q(-86, -14), q(86, -14), 6, 9, 1.35);
  heap(pic, rng, [...use].reverse(), q(-78, 0), q(78, 0), 4, 8, 1.3);
  sauces.slice(0, 2).forEach((sauce, i) => drizzle(pic, rng, [[-82, -12], [-60, -20], [-40, -11], [-18, -21], [4, -12], [26, -21], [48, -12], [70, -20]].map(([x, y]) => q(x!, y! + i * 9)), sauce, 5));
  const top = closed(nudge(p([[-104, -26], [-96, -52], [-60, -66], [0, -70], [60, -66], [96, -52], [104, -26], [60, -22], [0, -21], [-60, -22]]), rng, 1.2), 0.8);
  pic.add(shape(top, C.crust, { w: 3.2 }));
  const tid = pic.clip(top);
  pic.add(`<g clip-path="url(#${tid})">`, shape(closed(p([[-110, -33], [0, -32], [110, -37], [110, -10], [-110, -10]])), C.crustDark, null), stroke(open(p([[-84, -52], [-40, -61], [10, -63]])), C.crustLight, 6));
  for (const x of [-62, -22, 18, 58]) pic.add(shape(closed(p([[x - 14, -38], [x - 2, -58], [x + 14, -62], [x + 6, -46], [x - 6, -36]])), C.dough, { w: 1.8, color: C.crustDark }));
  pic.add('</g>', shape(top, 'none', { w: 3.2 }));
}

/** Burger, optionally with cheese and with fries next to it. */
export function burger(pic: Picture, cheese: boolean, pommes: boolean, no: Set<string> = new Set()): void {
  const rng = new Rng(pic.seed);
  const cx = pommes ? 94 : 120, k = pommes ? 0.9 : 1, cy = 104 + (pommes ? 8 : 0);
  const p = (l: Point[]): Point[] => l.map(([x, y]) => [cx + x * k, cy + y * k]);
  pic.ground(cx + (pommes ? 26 : 0), 184, pommes ? 104 : 76, 12);
  if (pommes) {
    for (let i = 0; i < 15; i++) put(pic, rng, 'pommes', rng.range(176, 222), rng.range(82, 126), { s: 1.25, squash: 1, rot: 90 + rng.range(-30, 30) });
    const c = cut([[164, 118], [234, 118], [225, 184], [173, 184]], 4);
    pic.add(shape(c, C.white, { w: 3.2 }), stroke('M180 124L185 180M199 124L199 180M218 124L213 180', C.sauce, 6), shape(c, 'none', { w: 3.2 }));
  }
  const low = closed(nudge(p([[-70, 52], [0, 48], [70, 52], [70, 66], [54, 78], [0, 81], [-54, 78], [-70, 66]]), rng, 1), 0.8);
  pic.add(shape(low, C.crust, { w: 3.2 }), stroke(open(p([[-58, 70], [0, 74], [58, 70]])), C.crustDark, 6));
  if (!no.has('eisbergsalat')) leaves(pic, rng, p([[-64, 50]])[0]!, p([[64, 50]])[0]!, 0, 8, 1.05 * k, 'eisbergsalat');
  const patty = closed(nudge(p([[-74, 26], [-40, 20], [0, 19], [40, 20], [74, 26], [73, 42], [40, 48], [0, 49], [-40, 48], [-73, 42]]), rng, 1.6), 0.9);
  pic.add(shape(patty, C.mince, { w: 3.2 }), stroke(open(p([[-58, 41], [0, 44], [58, 41]])), C.minceDark, 4.5));
  for (const x of [-46, -20, 12, 40]) pic.add(dot(cx + x * k, cy + rng.range(29, 33) * k, 2, C.meatLight));
  pic.shown.add('rind');
  if (cheese) {
    pic.add(shape(cut(p([[-79, 15], [79, 15], [66, 28], [42, 25], [22, 46], [2, 25], [-32, 25], [-50, 39], [-63, 25]]), 4), C.cheese, { w: 2.8 }));
    pic.shown.add('gouda');
  }
  const slab = (x: number, y: number, w: number, h: number, fill: string, light: string): void => {
    pic.add(shape(closed(nudge(p([[x - w, y], [x, y - h * 0.55], [x + w, y], [x + w * 0.95, y + h * 0.6], [x, y + h], [x - w * 0.95, y + h * 0.6]]), rng, 0.6)), fill, { w: 2.5 }),
      stroke(open(p([[x - w * 0.65, y + 1], [x, y - h * 0.18], [x + w * 0.65, y + 1]])), light, 2.6));
  };
  if (!no.has('tomaten')) { for (const x of [-37, 37]) slab(x, 9, 35, 10, C.tomato, C.tomatoLight); pic.shown.add('tomaten'); }
  if (!no.has('gurke')) { for (const x of [-52, 0, 52]) slab(x, -2, 20, 9, C.green, '#dcebae'); pic.shown.add('gurke'); }
  // Hamburger sauce, dripping over the edge
  pic.add(shape(closed(p([[-68, -14], [68, -14], [62, -5], [48, -6], [36, 5], [24, -6], [-16, -6], [-28, 3], [-40, -6], [-60, -5]])), '#f3b27a', { w: 2.4 }));
  if (!no.has('zwiebeln')) {
    for (const x of [-46, 2, 48]) { const l = open(p([[x - 23, -14], [x, -20], [x + 23, -14]])); pic.add(stroke(l, C.line, 9), stroke(l, '#f4e4f0', 5.2), stroke(open(p([[x - 21, -16], [x, -21.4], [x + 21, -16]])), C.cabbageLight, 1.8)); }
    pic.shown.add('zwiebeln');
  }
  const top = closed(nudge(p([[-74, -26], [-70, -52], [-42, -76], [0, -84], [42, -76], [70, -52], [74, -26], [40, -20], [0, -18], [-40, -20]]), rng, 1.2), 0.9);
  pic.add(shape(top, C.crust, { w: 3.2 }));
  const id = pic.clip(top);
  pic.add(`<g clip-path="url(#${id})">`, shape(closed(p([[-80, -34], [0, -28], [46, -40], [80, -68], [90, -6], [-80, -6]])), C.crustDark, null), stroke(open(p([[-56, -50], [-34, -67], [-6, -74]])), C.crustLight, 6), '</g>', shape(top, 'none', { w: 3.2 }));
  for (const [x, y, t] of [[-34, -53, 20], [-12, -63, -20], [12, -53, 30], [34, -61, -30], [-50, -40, 50], [-8, -43, 0], [28, -41, -15], [52, -46, 40]] as const) {
    const m = p([[x, y]])[0]!;
    pic.add(`<ellipse cx="${num(m[0])}" cy="${num(m[1])}" rx="4" ry="2.3" transform="rotate(${t} ${num(m[0])} ${num(m[1])})" fill="${C.cream}" stroke="${C.line}" stroke-width="1.2"/>`);
  }
}
