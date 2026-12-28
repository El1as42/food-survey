import { C, closed, cut, dot, nudge, open, ring, Rng, shape, stroke, turn, type Picture, type Point } from './core.ts';
import { drizzle, leaves, type Sauce } from './bread.ts';
import { KINDS, put, type Piece } from './pieces.ts';
import { pile, plate } from './plates.ts';

/** Folded pizza with a cut in the front that shows what is inside. */
export function calzone(pic: Picture, list: Piece[], sauce: 'rot' | 'weiss' | null): void {
  const rng = new Rng(pic.seed);
  const cx = 120, cy = 104, tilt = -6;
  const p = (l: Point[]): Point[] => turn(l.map(([x, y]): Point => [cx + x, cy + y]), tilt, cx, cy);
  const q = (x: number, y: number): Point => p([[x, y]])[0]!;
  pic.ground(cx, cy + 34, 106, 44);
  const body = p([[-108, 20], [-98, -22], [-62, -56], [0, -70], [62, -56], [98, -22], [108, 20], [96, 44], [54, 60], [0, 65], [-54, 60], [-96, 44]]);
  const d = closed(nudge(body, rng, 1.5), 0.95);
  pic.add(shape(closed(body.map(([x, y]) => [x, y + 6]), 0.95), C.crustDark, { w: 3.2 }), shape(d, C.crust, { w: 3.2 }));
  const id = pic.clip(d);
  pic.add(`<g clip-path="url(#${id})">`);
  pic.add(shape(closed(p([[-112, 34], [-60, 48], [0, 54], [60, 46], [114, 14], [114, 84], [-112, 84]])), C.crustDark, null));
  pic.add(stroke(open(p([[-84, -18], [-52, -44], [0, -57], [46, -48]])), C.crustLight, 7));
  for (const [x, y] of [[-70, -14], [-34, -42], [22, -46], [66, -26], [86, 6], [-90, 18]] as const) {
    const m = q(x, y);
    pic.add(shape(closed(ring(m[0], m[1], rng.range(7, 12), rng.range(4, 6), 7, rng, 0.15)), C.toast, null));
  }
  pic.add('</g>', shape(d, 'none', { w: 3.2 }));
  // Pressed edge
  for (let i = 0; i < 13; i++) {
    const t = i / 12, x = -98 + 196 * t, y = 34 + Math.sin(t * Math.PI) * 25;
    const m = q(x, y);
    pic.add(shape(closed(ring(m[0], m[1], 10.5, 8, 8, rng, 0.05)), i % 2 ? C.crust : C.crustLight, { w: 2.4 }));
  }
  // The opening
  const hole = p([[-74, 10], [-48, -16], [0, -27], [48, -17], [74, 8], [46, 27], [0, 33], [-46, 28]]);
  const hd = closed(nudge(hole, rng, 1), 0.95);
  pic.add(shape(hd, C.sauceDark, { w: 3 }));
  const hid = pic.clip(hd);
  pic.add(`<g clip-path="url(#${hid})">`);
  const inside = sauce === 'rot' ? C.sauce : sauce === 'weiss' ? C.cream : C.cheese;
  pic.add(shape(closed(ring(cx, cy + 4, 70, 26, 12, rng, 0.05)), inside, null));
  for (const x of [-46, -14, 20, 50]) { const m = q(x, rng.range(-4, 12)); pic.add(shape(closed(ring(m[0], m[1], 17, 9, 8, rng, 0.14)), x % 4 ? C.cheeseLight : C.cheese, { w: 1.6, color: '#c98a2b' })); }
  pic.add('</g>');
  const spots = 11;
  const at: { x: number; y: number; n: Piece }[] = [];
  for (let i = 0; i < spots; i++) {
    const t = i / (spots - 1), m = q(-58 + 116 * t, (i % 2 ? 13 : -7) - Math.sin(t * Math.PI) * 5);
    at.push({ x: m[0], y: m[1], n: list[i % list.length]! });
  }
  at.sort((a, b) => a.y - b.y).forEach((s) => put(pic, rng, s.n, s.x, s.y, { s: 1.12, rot: rng.range(-1, 1) * Math.min(40, KINDS[s.n].spin) }));
  pic.add(stroke(hd, C.line, 3));
}

/** Ten rolls on a plate, because the card says ten. */
export function rolls(pic: Picture, list: Piece[]): void {
  const rng = new Rng(pic.seed);
  plate(pic, rng);
  const spots: Point[] = [[84, 56], [122, 50], [160, 57], [58, 86], [98, 84], [140, 84], [181, 88], [80, 120], [121, 122], [162, 120]];
  spots.forEach(([x, y], i) => {
    const d = closed(ring(x, y, 24, 20, 10, rng, 0.035));
    pic.add(shape(closed(ring(x, y + 5, 24, 20, 10, rng, 0.03)), C.crustDark, { w: 2.8 }), shape(d, C.crust, { w: 2.8 }), stroke(open([[x - 15, y - 7], [x - 6, y - 14], [x + 5, y - 15]]), C.crustLight, 3.6));
    pic.add(shape(closed(ring(x, y + 1, 15, 11.5, 9, rng, 0.05)), C.sauce, { w: 2.2 }), shape(closed(ring(x, y + 1, 10.5, 7.6, 8, rng, 0.12)), i % 2 ? C.cheese : C.cheeseLight, { w: 1.5, color: '#c98a2b' }));
    const n = list[i % (list.length || 1)];
    if (n) put(pic, rng, n, x + rng.range(-1, 1), y - 1, { s: 0.86, thick: 1.8 });
  });
}

/** Pide, a long boat with its filling, salad next to it. */
export function pide(pic: Picture, list: Piece[], cheese: boolean, salat: Piece[], leaf: boolean): void {
  const rng = new Rng(pic.seed);
  const cx = 120, cy = 96, tilt = -17;
  const p = (l: Point[]): Point[] => turn(l.map(([x, y]): Point => [cx + x, cy + y]), tilt, cx, cy);
  const q = (x: number, y: number): Point => p([[x, y]])[0]!;
  pic.ground(cx + 2, cy + 14, 108, 62);
  const outer = p([[-116, 0], [-96, -16], [-58, -40], [0, -49], [58, -40], [96, -16], [116, 0], [96, 17], [58, 40], [0, 48], [-58, 40], [-96, 17]]);
  const od = closed(nudge(outer, rng, 1.3), 0.95);
  pic.add(shape(closed(outer.map(([x, y]) => [x, y + 7]), 0.95), C.crustDark, { w: 3.2 }), shape(od, C.crust, { w: 3.2 }));
  pic.add(stroke(open(p([[-92, -10], [-54, -32], [0, -40], [54, -32], [92, -10]])), C.crustLight, 5));
  for (const [x, y] of [[-84, -13], [-30, -41], [36, -40], [84, -14], [-84, 16], [-28, 40], [34, 40], [82, 17], [-104, 1], [104, 1]] as const) {
    const m = q(x, y);
    pic.add(shape(closed(ring(m[0], m[1], rng.range(5, 9), rng.range(3, 4.4), 7, rng, 0.14)), C.toast, null));
  }
  const inner = p([[-88, 0], [-54, -23], [0, -31], [54, -23], [88, 0], [54, 23], [0, 30], [-54, 23]]);
  const id = closed(nudge(inner, rng, 1.2), 0.95);
  pic.add(shape(id, cheese ? C.cheese : '#e8c27e', { w: 2.6 }));
  const clip = pic.clip(id);
  pic.add(`<g clip-path="url(#${clip})">`);
  for (let i = 0; i < 7; i++) { const m = q(-66 + i * 22, rng.range(-12, 12)); pic.add(shape(closed(ring(m[0], m[1], rng.range(9, 14), rng.range(5, 8), 7, rng, 0.16)), cheese ? (i % 2 ? C.cheeseLight : C.cheeseDark) : C.crustLight, null)); }
  pic.add('</g>');
  const n = 22;
  const spots: { x: number; y: number; n: Piece }[] = [];
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), w = Math.sin(Math.PI * (0.12 + 0.76 * t));
    const m = q(-72 + 144 * t, [-15, 13, -2][i % 3]! * w);
    spots.push({ x: m[0], y: m[1], n: list[(i * (list.length === 3 ? 2 : 1) + Math.floor(i / list.length)) % list.length]! });
  }
  spots.sort((a, b) => a.y - b.y).forEach((s) => put(pic, rng, s.n, s.x, s.y, { s: 1.02 }));
  if (salat.length) {
    if (leaf) for (const [x, y] of [[168, 158], [204, 152], [186, 166], [150, 168], [214, 168]] as const) put(pic, rng, 'eisbergsalat', x, y, { s: 1.25 });
    pile(pic, rng, salat, 5, 184, 160, 26, 10, 0.95, 3);
    if (leaf) pic.shown.add('salat');
  }
}

/**
 * Lahmacun the way it is handed over: a thin round bread with a fine spread
 * baked onto it, folded over salad and sauce. Behind the filling the red side
 * shows, in front the pale outside.
 */
export function lahmacun(pic: Picture, spread: Piece[], filling: Piece[], mince: boolean, leaf: boolean, sauces: Sauce[]): void {
  const rng = new Rng(pic.seed);
  const cx = 120, cy = 104, tilt = -6;
  const p = (list: Point[]): Point[] => turn(list.map(([x, y]): Point => [cx + x, cy + y]), tilt, cx, cy);
  const q = (x: number, y: number): Point => p([[x, y]])[0]!;
  pic.ground(cx + 2, cy + 70, 84, 13);

  // Back half with the spread
  const dome = (rx: number, top: number, low: number): Point[] =>
    [[-rx, low - 26], [-rx * 0.93, -34 * (rx / 106)], [-rx * 0.66, top * 0.72], [-rx * 0.34, top * 0.95], [0, top], [rx * 0.34, top * 0.95], [rx * 0.66, top * 0.72], [rx * 0.93, -34 * (rx / 106)], [rx, low - 26], [rx * 0.7, low], [-rx * 0.7, low]];
  const back = closed(p(nudge(dome(106, -86, 50), rng, 2.2)), 0.95);
  pic.add(shape(back, C.dough, { w: 3.2 }));
  const burnt = [[-90, -40, 7], [-56, -72, 8], [-14, -84, 7], [40, -80, 8], [82, -50, 7], [104, -8, 6], [-105, -4, 6]].map(([x, y, r]) => {
    const [a, b] = q(x!, y!);
    return shape(closed(ring(a, b, r! * 1.2, r! * 0.9, 7, rng, 0.16)), C.toast, null);
  });
  pic.add(`<g clip-path="url(#${pic.clip(back)})">${burnt.join('')}</g>`, stroke(back, C.line, 3.2));
  const red = closed(p(nudge(dome(99, -78, 48), rng, 1.8)), 0.95);
  pic.add(shape(red, mince ? '#b34a2b' : '#d2653c', { w: 2.2, color: C.sauceDark }));
  const crumbs: string[] = [];
  for (let i = 0; i < 120; i++) {
    const a = rng.range(Math.PI, Math.PI * 2), k = Math.sqrt(rng.next()) * 0.95, [x, y] = q(Math.cos(a) * 95 * k, 6 + Math.sin(a) * 80 * k);
    crumbs.push(shape(closed(ring(x, y, rng.range(2.2, 4.4), rng.range(1.8, 3.2), 5, rng, 0.22)), mince ? [C.minceDark, '#cf6d3f', C.mince, '#dd8650'][i % 4]! : ['#b84d2b', '#ec9a62', '#c65a34'][i % 3]!, null));
  }
  pic.add(`<g clip-path="url(#${pic.clip(red)})">${crumbs.join('')}</g>`);
  const spots: Point[] = [[-70, -34], [-50, -52], [-26, -63], [0, -58], [24, -64], [48, -53], [70, -35], [-36, -44], [14, -48], [36, -42], [-10, -46], [-84, -14], [84, -14], [58, -28], [-56, -24]];
  spots.forEach(([x, y], i) => { const [a, b] = q(x, y); put(pic, rng, spread[i % spread.length]!, a + rng.range(-3, 3), b + rng.range(-3, 3), { s: 0.72, thick: 1.6 }); });

  // Filling along the fold
  if (leaf) leaves(pic, rng, q(-84, 8), q(84, 8), 24, 8, 1.4);
  const row = (list: Piece[], from: Point, to: Point, lift: number, n: number, s: number): void => {
    for (let i = 0; list.length && i < n; i++) {
      const t = i / (n - 1), name = list[i % list.length]!;
      put(pic, rng, name, from[0] + (to[0] - from[0]) * t + rng.range(-2, 2), from[1] + (to[1] - from[1]) * t - Math.sin(t * Math.PI) * lift + rng.range(-2, 2),
        { squash: 1, s, rot: rng.range(-1, 1) * Math.min(KINDS[name].spin, 40) });
    }
  };
  const meat = filling.filter((x) => x === 'doenerfleisch'), salad = filling.filter((x) => x !== 'doenerfleisch');
  row(salad, q(-80, 6), q(80, 6), meat.length ? 20 : 15, 10, 1.1);
  row(meat, q(-78, 9), q(78, 7), 9, 9, 1.25);
  sauces.slice(0, 2).forEach((sauce, i) => drizzle(pic, rng, ([[-56, 10], [-42, -9], [-24, 5], [-6, -15], [14, 3], [32, -14], [50, 4], [60, -6]] as Point[]).map(([x, y]) => q(x, y + i * 9)), sauce, 6));

  // Front half, folded over. Thin and a little wavy, its red side just shows at the edge.
  const flap = (up: number): Point[] => p([[-107, 25 - up], [-84, 16 - up], [-56, 20 - up], [-26, 11 - up], [6, 17 - up], [38, 10 - up], [68, 18 - up], [90, 14 - up], [107, 24 - up], [101, 44], [78, 58], [40, 66], [0, 69], [-40, 67], [-78, 59], [-101, 45]]);
  pic.add(shape(closed(flap(4.5), 0.95), '#b34a2b', { w: 3.2 }));
  const front = closed(flap(0), 0.95);
  pic.add(shape(front, C.dough, { w: 2.4 }));
  const inside: string[] = [stroke(open(p([[-101, 47], [-78, 61], [-40, 69], [0, 71], [40, 68], [78, 60], [101, 46]])), C.doughDark, 7)];
  for (const [x, y, r] of [[-84, 34, 5], [-62, 48, 6.5], [-40, 32, 4.5], [-18, 45, 5], [2, 31, 3.5], [20, 50, 7], [44, 30, 5], [64, 46, 5.5], [84, 32, 6], [-34, 58, 3.5], [44, 58, 3.5], [-98, 40, 3]] as const) {
    const [a, b] = q(x + rng.range(-3, 3), y + rng.range(-2, 2));
    inside.push(shape(closed(ring(a, b, r * 1.3, r * 0.72, 7, rng, 0.14)), r > 5 ? C.toast : C.crustDark, null));
  }
  pic.add(`<g clip-path="url(#${pic.clip(front)})">${inside.join('')}</g>`, stroke(front, C.line, 2.4));
}

export { cut, dot };
