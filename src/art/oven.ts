import { C, closed, cut, dot, nudge, open, ring, Rng, shape, stroke, turn, type Picture, type Point } from './core.ts';
import { KINDS, put, type Piece } from './pieces.ts';
import { pile, plate, scatter } from './plates.ts';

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
export function pide(pic: Picture, list: Piece[], cheese: boolean, salat: Piece[]): void {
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
    for (const [x, y] of [[168, 158], [204, 152], [186, 166], [150, 168], [214, 168]] as const) put(pic, rng, 'eisbergsalat', x, y, { s: 1.25 });
    pile(pic, rng, salat, 5, 184, 160, 26, 10, 0.95, 3);
    pic.shown.add('salat');
  }
}

/** Lahmacun: thin round bread, meat spread, salad and sauce on one side. */
export function lahmacun(pic: Picture, list: Piece[], mince: boolean, sauce: ((rng: Rng) => void) | null): void {
  const rng = new Rng(pic.seed);
  const cx = 120, cy = 100;
  pic.ground(cx, cy + 3, 106, 84);
  pic.add(shape(closed(ring(cx, cy + 3, 106, 84, 16, rng, 0.02)), C.crustDark, { w: 3 }), shape(closed(ring(cx, cy, 106, 84, 16, rng, 0.022)), C.dough, { w: 3 }));
  for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.28 + rng.range(-0.2, 0.2); pic.add(shape(closed(ring(cx + Math.cos(a) * 98, cy + Math.sin(a) * 77, rng.range(4, 8), rng.range(2.4, 4), 6, rng, 0.15)), i % 2 ? C.toast : C.crustDark, null)); }
  pic.add(shape(closed(ring(cx, cy, 92, 72, 18, rng, 0.03)), mince ? '#b9532f' : '#d9774a', { w: 2.2, color: C.sauceDark }));
  for (let i = 0; i < 60; i++) {
    const a = rng.range(0, 6.28), k = Math.sqrt(rng.next()) * 0.93;
    pic.add(shape(closed(ring(cx + Math.cos(a) * 88 * k, cy + Math.sin(a) * 68 * k, rng.range(2.5, 5), rng.range(2, 3.6), 5, rng, 0.2)), mince ? [C.mince, C.minceDark, '#d2703f'][i % 3]! : ['#c25a34', '#eb9a62'][i % 2]!, null));
  }
  const count: Partial<Record<Piece, number>> = { hackfleisch: 11, doenerfleisch: 10, paprika: 5, zwiebeln: 5, tomaten: 4, petersilie: 9, knoblauch: 5 };
  scatter(pic, rng, list, (n) => count[n] ?? 5, cx, cy, 78, 58, 0.95);
  leavesAt(pic, rng, [[150, 132], [178, 122], [196, 102], [166, 146], [188, 134]], 1.3);
  pile(pic, rng, ['kraut', 'gurke'], 5, 178, 126, 20, 14, 0.95, 3);
  sauce?.(rng);
}

function leavesAt(pic: Picture, rng: Rng, at: Point[], s: number): void {
  for (const [x, y] of at) put(pic, rng, 'eisbergsalat', x, y, { s });
}

export { cut, dot };
