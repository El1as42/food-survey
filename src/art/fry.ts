import { C, closed, cut, dot, nudge, open, ring, Rng, shape, stroke, turn, type Picture, type Point } from './core.ts';
import { put } from './pieces.ts';
import { dip, pile, plate } from './plates.ts';

const KETCHUP = ['#d8351f', '#f58a68'] as const, MAYO = [C.cream, C.creamDark] as const;
export type Dip = 'Ketchup' | 'Mayo';

export function dips(pic: Picture, rng: Rng, list: Dip[], at: Point[], r: number): void {
  list.forEach((d, i) => { const [f, e] = d === 'Ketchup' ? KETCHUP : MAYO; dip(pic, rng, at[i]![0], at[i]![1], r, f, e); });
}

/** Fries in a paper tray. */
export function fries(pic: Picture, dipList: Dip[]): void {
  const rng = new Rng(pic.seed);
  pic.ground(112, 176, 78, 13);
  pic.add(shape(cut([[44, 78], [166, 78], [156, 56], [54, 56]], 4), C.shade, { w: 3.2 }));
  for (let i = 0; i < 26; i++) put(pic, rng, 'pommes', 52 + (i * 37 % 104) + rng.range(-3, 3), rng.range(38, 78) - (i < 13 ? 8 : 0), { s: 1.4, squash: 1, rot: 90 + rng.range(-28, 28) });
  const d = cut(nudge([[34, 82], [74, 92], [136, 92], [176, 82], [154, 178], [56, 178]], rng, 1), 6);
  pic.add(shape(d, C.white, { w: 3.2 }));
  const id = pic.clip(d);
  pic.add(`<g clip-path="url(#${id})">`);
  for (const x of [52, 78, 105, 132, 158]) pic.add(stroke(open([[x, 78], [105 + (x - 105) * 0.72, 182]]), C.sauce, 9));
  pic.add('</g>', shape(d, 'none', { w: 3.2 }));
  dips(pic, rng, dipList, dipList.length > 1 ? [[190, 128], [204, 160]] : [[196, 150]], 24);
}

function crumbs(pic: Picture, rng: Rng, x: number, y: number, rx: number, ry: number, n: number): void {
  for (let i = 0; i < n; i++) pic.add(dot(x + rng.range(-rx, rx), y + rng.range(-ry, ry), rng.range(1, 1.9), i % 2 ? C.toast : C.crustLight));
}

function nugget(pic: Picture, rng: Rng, x: number, y: number, r: number): void {
  const d = closed(ring(x, y, r * 1.15, r * 0.86, 9, rng, 0.09));
  pic.add(shape(closed(ring(x, y + 4, r * 1.13, r * 0.85, 9, rng, 0.07)), C.crustDark, { w: 2.7 }), shape(d, '#e9a043', { w: 2.7 }), stroke(open([[x - r * 0.6, y - r * 0.2], [x - r * 0.15, y - r * 0.5], [x + r * 0.35, y - r * 0.46]]), C.crustLight, 3));
  crumbs(pic, rng, x, y, r * 0.75, r * 0.5, 8);
}

const EIGHT: Point[] = [[86, 58], [130, 52], [172, 64], [58, 92], [106, 90], [152, 96], [84, 126], [130, 130]];
const TEN: Point[] = [[78, 52], [116, 46], [154, 54], [54, 82], [94, 82], [134, 82], [174, 86], [74, 114], [114, 118], [150, 118]];

/** Chicken nuggets, counted: ten alone or eight with fries. */
export function nuggets(pic: Picture, count: 8 | 10, pommes: boolean, dipList: Dip[]): void {
  const rng = new Rng(pic.seed);
  plate(pic, rng);
  if (pommes) {
    pile(pic, rng, ['pommes'], 20, 168, 74, 40, 28, 1.05, 12);
    pic.shown.add('pommes');
    for (const [x, y] of [[74, 50], [108, 56], [50, 80], [86, 82], [62, 112], [98, 112], [128, 92], [88, 140]] as Point[]) nugget(pic, rng, x, y, 18);
  } else for (const [x, y] of count === 10 ? TEN : EIGHT) nugget(pic, rng, x, y, 19);
  pic.shown.add('nuggets');
  dips(pic, rng, dipList, dipList.length > 1 ? [[pommes ? 150 : 186, 128], [pommes ? 192 : 206, pommes ? 122 : 156]] : [[180, 136]], 22);
}

/** Eight breaded cheese bites, one of them open. */
export function chiliCheese(pic: Picture): void {
  const rng = new Rng(pic.seed);
  plate(pic, rng);
  EIGHT.forEach(([x, y], i) => {
    const px = x + (i > 5 ? 6 : 2), tri = turn([[px - 22, y + 13], [px - 4, y - 19], [px + 8, y - 19], [px + 23, y + 12], [px, y + 17]], rng.range(-30, 30), px, y);
    pic.add(shape(closed(tri.map(([a, b]) => [a, b + 5]), 0.7), C.crustDark, { w: 2.7 }), shape(closed(tri, 0.7), '#e08a34', { w: 2.7 }));
    crumbs(pic, rng, px, y, 11, 8, 9);
    if (i === 4 || i === 7) {
      pic.add(shape(closed(ring(px + 1, y + 1, 13, 9.5, 8, rng, 0.08)), C.cheese, { w: 2 }), shape(closed([[px - 4, y + 6], [px + 8, y + 6], [px + 6, y + 18], [px + 1, y + 21], [px - 3, y + 16]]), C.cheese, { w: 2 }));
      for (const [dx, dy, c] of [[-5, -1, C.tomato], [3, -3, C.green], [6, 3, C.tomato], [-1, 4, C.green], [2, 12, C.tomato]] as const) pic.add(shape(closed(ring(px + dx, y + dy, 2.4, 1.9, 5, rng, 0.15)), c, { w: 0.8 }));
    }
  });
  pic.shown.add('chilikaese');
}

export function onionRings(pic: Picture): void {
  const rng = new Rng(pic.seed);
  plate(pic, rng);
  ([[84, 60], [128, 52], [170, 66], [56, 92], [104, 92], [150, 100], [82, 126], [128, 134]] as Point[]).forEach(([x, y]) => {
    const r = rng.range(20, 24), d = closed(ring(x, y, r, r * 0.8, 10, rng, 0.05)), e = closed(ring(x, y + 5, r, r * 0.8, 10, rng, 0.05));
    pic.add(stroke(e, C.line, 17.5), stroke(e, C.crustDark, 12.5), stroke(d, C.line, 16.5), stroke(d, '#eaa648', 11.5));
    pic.add(stroke(closed(ring(x - 1, y - 2, r + 1, r * 0.8, 10, rng, 0.03)), C.crustLight, 2));
    for (let i = 0; i < 9; i++) { const a = rng.range(0, 6.28); pic.add(dot(x + Math.cos(a) * r, y + Math.sin(a) * r * 0.8, rng.range(1, 1.8), i % 2 ? C.toast : C.cream)); }
  });
  pic.shown.add('zwiebeln');
}

/** Eight sticks, the front one broken so the cheese pulls. */
export function mozzaSticks(pic: Picture): void {
  const rng = new Rng(pic.seed);
  plate(pic, rng);
  const stick = (x: number, y: number, t: number, len = 38): void => {
    const p = turn([[x - len, y - 9], [x + len, y - 9], [x + len + 4, y], [x + len, y + 9], [x - len, y + 9], [x - len - 4, y]], t, x, y);
    pic.add(shape(cut(p.map(([a, b]) => [a, b + 5]), 7), C.crustDark, { w: 2.7 }), shape(cut(nudge(p, rng, 0.8), 7), '#eaa648', { w: 2.7 }));
    pic.add(stroke(open(turn([[x - len + 6, y - 4], [x, y - 5], [x + len - 8, y - 4]], t, x, y)), C.crustLight, 2.6));
    for (let i = 0; i < 9; i++) { const m = turn([[x + rng.range(-len, len) * 0.9, y + rng.range(-3, 6)]], t, x, y)[0]!; pic.add(dot(m[0], m[1], rng.range(1, 1.8), i % 2 ? C.toast : C.cream)); }
  };
  for (const [x, y, t] of [[92, 48, -10], [150, 54, 12], [70, 76, 6], [128, 80, -8], [176, 88, 14], [78, 106, -12], [136, 112, 8]] as const) stick(x, y, t);
  pic.add(shape(closed([[96, 136], [112, 131], [128, 137], [144, 132], [146, 143], [128, 143], [112, 145], [96, 147]], 0.9), C.cream, { w: 2.4 }));
  stick(74, 141, -4, 24); stick(166, 138, -4, 24);
  pic.shown.add('mozzarella');
}

/** Breaded schnitzel with fries and salad. */
export function schnitzel(pic: Picture, over: 'pilze' | null, sauce: ((rng: Rng) => void) | null, salat: ((rng: Rng) => void) | null): void {
  const rng = new Rng(pic.seed);
  plate(pic, rng, 120, 100, 113, 88);
  pile(pic, rng, ['pommes'], 24, 168, 62, 48, 24, 1.05, 12);
  salat?.(rng);
  const p = nudge([[34, 108], [48, 84], [84, 78], [116, 88], [150, 84], [176, 100], [174, 128], [146, 148], [104, 154], [62, 148], [38, 132]], rng, 2);
  pic.add(shape(closed(p.map(([x, y]) => [x, y + 6])), C.crustDark, { w: 3 }), shape(closed(p), '#e9a043', { w: 3 }));
  pic.add(stroke(open([[52, 100], [78, 90], [108, 97]]), C.crustLight, 5));
  for (let i = 0; i < 9; i++) { const a = rng.range(0, 6.28), k = Math.sqrt(rng.next()); pic.add(shape(closed(ring(106 + Math.cos(a) * 54 * k, 118 + Math.sin(a) * 24 * k, rng.range(5, 9), rng.range(3, 5), 7, rng, 0.2)), i % 2 ? '#cf7f2c' : '#f2b75f', null)); }
  crumbs(pic, rng, 106, 118, 54, 24, 26);
  if (over) {
    pic.add(shape(closed(ring(106, 119, 56, 23, 12, rng, 0.09)), '#e3c08f', { w: 2.6 }), shape(closed(ring(105, 116, 52, 20, 12, rng, 0.08)), '#f3dcb4', null));
    pile(pic, rng, ['champignons'], 9, 106, 116, 42, 13, 1.15, 2);
  }
  pic.shown.add('schnitzel');
  sauce?.(rng);
}
