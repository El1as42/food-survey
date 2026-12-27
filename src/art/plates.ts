import { C, closed, dot, move, open, ring, Rng, shape, stroke, turn, type Picture, type Point } from './core.ts';
import { KINDS, put, type Piece } from './pieces.ts';

/** Spread pieces inside an ellipse. Pieces at the back come first. */
export function scatter(
  pic: Picture, rng: Rng, list: Piece[], each: (p: Piece) => number, cx: number, cy: number, rx: number, ry: number, s = 1,
): void {
  const spots: { x: number; y: number; r: number; name: Piece }[] = [];
  const queue: Piece[] = [];
  const left = list.map(each);
  while (left.some((n) => n > 0)) list.forEach((name, i) => { if (left[i]! > 0) { left[i]!--; queue.push(name); } });
  for (const name of queue) {
    const r = KINDS[name].r * s;
    let best = { x: cx, y: cy, r, name }, score = -Infinity;
    for (let k = 0; k < 30; k++) {
      const a = rng.range(0, Math.PI * 2), q = Math.sqrt(rng.next());
      const x = cx + Math.cos(a) * q * rx, y = cy + Math.sin(a) * q * ry;
      let room = 30;
      for (const o of spots) room = Math.min(room, Math.hypot(x - o.x, (y - o.y) / 0.8) - (r + o.r) * (o.name === name ? 1.25 : 0.9));
      if (room > score) { score = room; best = { x, y, r, name }; }
    }
    spots.push(best);
  }
  spots.sort((a, b) => a.y - b.y).forEach((p) => put(pic, rng, p.name, p.x, p.y, { s }));
}

/** Salad bowl, seen from the same height as the pizzas. */
export function bowl(pic: Picture, rng: Rng): void {
  const cx = 120, cy = 84;
  pic.ground(cx, 160, 74, 22);
  const body: Point[] = [[cx - 101, cy], [cx - 92, cy + 44], [cx - 62, cy + 82], [cx, cy + 94], [cx + 62, cy + 82], [cx + 92, cy + 44], [cx + 101, cy], [cx, cy + 30]];
  const d = closed(body, 0.8);
  pic.add(shape(d, '#e9b91f', { w: 3.2 }));
  const id = pic.clip(d);
  pic.add(`<g clip-path="url(#${id})">`, shape(closed([[cx + 10, cy + 60], [cx + 60, cy + 48], [cx + 110, cy], [cx + 110, cy + 100], [cx - 30, cy + 110], [cx - 40, cy + 84]]), '#c9971a', null), '</g>', shape(d, 'none', { w: 3.2 }));
  pic.add(shape(closed(ring(cx, cy, 102, 72, 18, rng, 0.006)), '#f8d73a', { w: 3.2 }));
  pic.add(shape(closed(ring(cx, cy + 1, 92, 63, 18, rng, 0.008)), '#c9971a', { w: 2 }));
}

export function salad(pic: Picture, leaf: Piece | null, list: Piece[], each: (p: Piece) => number): void {
  const rng = new Rng(pic.seed);
  bowl(pic, rng);
  const cx = 120, cy = 80;
  if (leaf) {
    for (let i = 0; i < 15; i++) {
      const a = Math.PI + (i / 15) * Math.PI * 2;
      put(pic, rng, leaf, cx + Math.cos(a) * 74, cy + Math.sin(a) * 46, { s: 1.35 });
    }
    scatter(pic, rng, [leaf], () => 9, cx, cy - 4, 50, 30, 1.35);
  }
  scatter(pic, rng, list, each, cx, cy - 4, 74, 42, 1.12);
}

export function dressing(pic: Picture, rng: Rng, line: Point[]): void {
  const d = open(line, 1.1);
  pic.add(stroke(d, C.line, 8), stroke(d, C.cream, 5));
}

/** Plain white plate with a rim. */
export function plate(pic: Picture, rng: Rng, cx = 120, cy = 102, rx = 110, ry = 84): void {
  pic.ground(cx, cy + 7, rx, ry);
  pic.add(shape(closed(ring(cx, cy + 6, rx, ry, 18, rng, 0.005)), C.plateDark, { w: 3 }));
  pic.add(shape(closed(ring(cx, cy, rx, ry, 18, rng, 0.006)), C.plate, { w: 3 }));
  pic.add(stroke(closed(ring(cx, cy + 1, rx - 17, ry - 14, 18, rng, 0.006)), C.plateDark, 3));
}

/** Pieces in rows inside an ellipse, piled up in the middle. */
export function pile(pic: Picture, rng: Rng, list: Piece[], n: number, cx: number, cy: number, rx: number, ry: number, s: number, high = 10): void {
  if (!list.length) return;
  const spots: { x: number; y: number; z: number }[] = [];
  for (let i = 0; i < n; i++) {
    const a = i * 2.39996 + rng.range(-0.2, 0.2), q = Math.sqrt((i + 0.4) / n);
    spots.push({ x: cx + Math.cos(a) * q * rx, y: cy + Math.sin(a) * q * ry, z: (1 - q * q) * high });
  }
  spots.sort((a, b) => a.y - b.y).forEach((p, i) => {
    const name = list[i % list.length]!;
    put(pic, rng, name, p.x, p.y - p.z, { s, rot: rng.range(-1, 1) * Math.min(KINDS[name].spin, 80) });
  });
}

/** Two triangles of flatbread leaning on the edge of the plate. */
export function breadWedges(pic: Picture, rng: Rng, cx: number, cy: number): void {
  for (const [dx, dy, t] of [[-16, 2, -16], [14, -3, 10]] as const) {
    const tri: Point[] = turn([[cx + dx - 25, cy + dy + 15], [cx + dx - 6, cy + dy - 26], [cx + dx + 8, cy + dy - 27], [cx + dx + 27, cy + dy + 13], [cx + dx, cy + dy + 20]], t, cx + dx, cy + dy);
    pic.add(shape(closed(move(tri, 0, 5), 0.5), C.crustDark, { w: 2.6 }), shape(closed(tri, 0.5), C.crust, { w: 2.6 }));
    for (let i = 0; i < 4; i++) pic.add(shape(closed(ring(cx + dx + rng.range(-12, 12), cy + dy + rng.range(-8, 10), rng.range(3, 5), rng.range(2, 3), 6, rng, 0.15)), C.toast, null));
  }
  pic.shown.add('fladenbrot');
}

export function dollop(pic: Picture, rng: Rng, x: number, y: number, r: number, fill: string, edge: string, specks = false): void {
  pic.add(shape(closed(ring(x, y + 2.5, r, r * 0.74, 9, rng, 0.07)), edge, { w: 2.4 }), shape(closed(ring(x, y, r, r * 0.74, 9, rng, 0.07)), fill, { w: 2.4 }));
  pic.add(stroke(open([[x - r * 0.5, y + r * 0.1], [x, y - r * 0.3], [x + r * 0.45, y]]), edge, 2.2));
  if (specks) for (let i = 0; i < 5; i++) pic.add(dot(x + rng.range(-r * 0.6, r * 0.6), y + rng.range(-r * 0.4, r * 0.4), 1.2, C.green));
}

/** Small bowl with a dip. */
export function dip(pic: Picture, rng: Rng, x: number, y: number, r: number, fill: string, edge: string): void {
  pic.add(shape(closed([[x - r, y], [x - r * 0.75, y + r * 0.8], [x, y + r], [x + r * 0.75, y + r * 0.8], [x + r, y]], 0.8), C.plateDark, { w: 2.8 }));
  pic.add(shape(closed(ring(x, y, r, r * 0.62, 12, rng, 0.01)), C.white, { w: 2.8 }), shape(closed(ring(x, y + 0.5, r * 0.78, r * 0.45, 10, rng, 0.02)), fill, { w: 2 }), stroke(open([[x - r * 0.4, y + 1], [x, y - r * 0.18], [x + r * 0.35, y]]), edge, 2.4));
}

/** A tangle of spaghetti with sauce on top. */
export function spaghetti(pic: Picture, rng: Rng, cx: number, cy: number, rx: number, ry: number): void {
  const d = closed(ring(cx, cy, rx, ry, 16, rng, 0.035));
  pic.add(shape(closed(ring(cx, cy + 4, rx, ry, 16, rng, 0.03)), C.doughDark, { w: 2.6 }), shape(d, '#f8dd95', { w: 2.6 }));
  const id = pic.clip(d);
  pic.add(`<g clip-path="url(#${id})">`);
  for (let i = 0; i < 34; i++) {
    // Rings of noodles, wound like on a fork
    const a = rng.range(0, 6.28), q = 1.02 - (i / 34) * 0.85, len = rng.range(1.3, 2.6), drift = rng.range(-0.13, 0.13);
    const line: Point[] = [];
    for (let k = 0; k < 6; k++) line.push([cx + Math.cos(a + (len * k) / 5) * rx * (q + drift * (k / 5)), cy + Math.sin(a + (len * k) / 5) * ry * (q + drift * (k / 5))]);
    const l = open(line);
    pic.add(stroke(l, '#94602a', 6.4), stroke(l, i % 3 ? '#fbe5a6' : '#f0c970', 4));
  }
  pic.add('</g>', shape(d, 'none', { w: 2.6 }));
}

export function pool(pic: Picture, rng: Rng, cx: number, cy: number, rx: number, ry: number, fill: string, edge: string): void {
  pic.add(shape(closed(ring(cx, cy + 3, rx, ry, 14, rng, 0.045)), edge, { w: 2.4 }), shape(closed(ring(cx, cy, rx, ry, 14, new Rng(pic.seed + 5), 0.045)), fill, { w: 2.4 }));
}

/** Melted cheese with browned spots. */
export function melted(pic: Picture, rng: Rng, cx: number, cy: number, rx: number, ry: number, n: number): void {
  for (let i = 0; i < n; i++) {
    const a = i * 2.39996 + rng.range(-0.3, 0.3), q = Math.sqrt((i + 0.5) / n) * 0.82;
    const x = cx + Math.cos(a) * q * rx, y = cy + Math.sin(a) * q * ry, r = rng.range(12, 19);
    pic.add(shape(closed(ring(x, y, r, r * 0.66, 8, rng, 0.15)), i % 3 ? C.cheese : C.cheeseLight, { w: 1.8, color: '#c98a2b' }));
    pic.add(shape(closed(ring(x + rng.range(-3, 3), y + rng.range(-2, 2), r * 0.4, r * 0.24, 6, rng, 0.2)), i % 2 ? '#d98f36' : C.cheeseDark, null));
  }
}

/** Oven dish with two handles, filled with whatever `fill` draws. */
export function dish(pic: Picture, rng: Rng, sauce: string, sauceDark: string, fill: (cx: number, cy: number, rx: number, ry: number) => void): void {
  const cx = 120, cy = 92, rx = 96, ry = 66;
  pic.ground(cx, cy + 40, 96, 52);
  for (const s of [-1, 1]) pic.add(shape(closed([[cx + s * 88, cy - 18], [cx + s * 112, cy - 16], [cx + s * 116, cy + 2], [cx + s * 110, cy + 18], [cx + s * 88, cy + 20]], 0.7), C.sauceDark, { w: 3.2 }));
  const body = closed([[cx - rx, cy], [cx - rx + 6, cy + 34], [cx - 60, cy + 72], [cx, cy + 86], [cx + 60, cy + 72], [cx + rx - 6, cy + 34], [cx + rx, cy], [cx, cy + 30]], 0.85);
  pic.add(shape(body, C.sauce, { w: 3.2 }));
  const id = pic.clip(body);
  pic.add(`<g clip-path="url(#${id})">`, shape(closed([[cx + 20, cy + 60], [cx + 70, cy + 44], [cx + 110, cy], [cx + 110, cy + 100], [cx - 30, cy + 110]]), C.sauceDark, null), '</g>', shape(body, 'none', { w: 3.2 }));
  pic.add(shape(closed(ring(cx, cy, rx + 2, ry + 2, 18, rng, 0.005)), '#e06a48', { w: 3.2 }));
  const inner = closed(ring(cx, cy + 2, rx - 10, ry - 9, 18, rng, 0.01));
  pic.add(shape(inner, sauceDark, { w: 2.4 }));
  pic.add(shape(closed(ring(cx, cy + 5, rx - 14, ry - 13, 16, rng, 0.03)), sauce, null));
  fill(cx, cy + 1, rx - 20, ry - 18);
}

export { C, dot };
