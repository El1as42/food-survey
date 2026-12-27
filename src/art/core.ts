// Drawing tools shared by all pictures. Everything is seeded, so a dish
// always gets the same drawing.

export type Point = [number, number];

export class Rng {
  private s: number;
  constructor(seed: number) {
    this.s = (Math.imul(seed + 1, 0x9e3779b1) ^ 0x5bd1e995) >>> 0;
    for (let i = 0; i < 4; i++) this.next();
  }
  next(): number {
    this.s = (this.s + 0x6d2b79f5) >>> 0;
    let t = this.s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  range(a: number, b: number): number {
    return a + (b - a) * this.next();
  }
  int(n: number): number {
    return Math.floor(this.next() * n);
  }
  pick<T>(list: readonly T[]): T {
    return list[this.int(list.length)]!;
  }
}

/** The one set of colours used in every picture. */
export const C = {
  line: '#3b2116',
  crust: '#eab05c', crustDark: '#c67f35', crustLight: '#f6cd86',
  dough: '#f3d59c', doughDark: '#d9ac66', toast: '#b8702f',
  cheese: '#fbd968', cheeseDark: '#eeb63f', cheeseLight: '#fdeba6',
  sauce: '#cf4a2c', sauceDark: '#a83420',
  cream: '#fff6e2', creamDark: '#eadcc0',
  white: '#ffffff', shade: '#e6ddcf',
  meat: '#a5633a', meatDark: '#7a4326', meatLight: '#c58453',
  poultry: '#e8bd84', poultryDark: '#c48a4d', poultryLight: '#f6dcb0',
  mince: '#8d4f30', minceDark: '#683620',
  ham: '#f3a7a0', hamDark: '#dc7f7a', hamLight: '#fbd0c9',
  salami: '#c9452f', salamiDark: '#9c2f20', fat: '#f4bba4',
  tomato: '#e2432d', tomatoDark: '#b92d1e', tomatoLight: '#f58a68',
  leaf: '#86bb45', leafDark: '#5c9132', leafLight: '#b5d973',
  green: '#4d8f3c', greenDark: '#34692b',
  cabbage: '#96508a', cabbageLight: '#c48abb',
  pineapple: '#ffd52e', pineappleDark: '#e0a11b',
  tuna: '#d9a68c', tunaDark: '#b37c62',
  olive: '#453a49', oliveLight: '#76687c',
  pepper: '#b3c945', pepperDark: '#86992c',
  mushroom: '#f2e4cc', mushroomDark: '#b99470',
  yolk: '#f9b22f',
  plate: '#ffffff', plateDark: '#ded5c7',
  shadow: '#d9cdbb',
} as const;

const f = (n: number): string => {
  const r = Math.round(n * 10) / 10;
  return Object.is(r, -0) ? '0' : String(r);
};

/** Points on an ellipse, each one nudged a little so it looks drawn. */
export function ring(
  cx: number, cy: number, rx: number, ry: number, n: number, rng: Rng, wobble = 0.04, start = 0,
): Point[] {
  const out: Point[] = [];
  for (let i = 0; i < n; i++) {
    const a = start + (i / n) * Math.PI * 2 + rng.range(-0.5, 0.5) * wobble;
    const k = 1 + rng.range(-wobble, wobble);
    out.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]);
  }
  return out;
}

/** Smooth closed outline through the points. */
export function closed(p: Point[], tension = 1): string {
  const n = p.length;
  let d = `M${f(p[0]![0])} ${f(p[0]![1])}`;
  for (let i = 0; i < n; i++) {
    const a = p[(i - 1 + n) % n]!, b = p[i]!, c = p[(i + 1) % n]!, e = p[(i + 2) % n]!;
    const k = tension / 6;
    d += `C${f(b[0] + (c[0] - a[0]) * k)} ${f(b[1] + (c[1] - a[1]) * k)} ${f(c[0] - (e[0] - b[0]) * k)} ${f(c[1] - (e[1] - b[1]) * k)} ${f(c[0])} ${f(c[1])}`;
  }
  return d + 'Z';
}

/** Smooth open line through the points. */
export function open(p: Point[], tension = 1): string {
  const n = p.length;
  let d = `M${f(p[0]![0])} ${f(p[0]![1])}`;
  for (let i = 0; i < n - 1; i++) {
    const a = p[Math.max(0, i - 1)]!, b = p[i]!, c = p[i + 1]!, e = p[Math.min(n - 1, i + 2)]!;
    const k = tension / 6;
    d += `C${f(b[0] + (c[0] - a[0]) * k)} ${f(b[1] + (c[1] - a[1]) * k)} ${f(c[0] - (e[0] - b[0]) * k)} ${f(c[1] - (e[1] - b[1]) * k)} ${f(c[0])} ${f(c[1])}`;
  }
  return d;
}

/** Straight edges with slightly rounded corners, for cut things. */
export function cut(p: Point[], r = 2): string {
  const n = p.length;
  let d = '';
  for (let i = 0; i < n; i++) {
    const a = p[(i - 1 + n) % n]!, b = p[i]!, c = p[(i + 1) % n]!;
    const la = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1;
    const lc = Math.hypot(c[0] - b[0], c[1] - b[1]) || 1;
    const ra = Math.min(r, la / 2), rc = Math.min(r, lc / 2);
    const s: Point = [b[0] + ((a[0] - b[0]) / la) * ra, b[1] + ((a[1] - b[1]) / la) * ra];
    const e: Point = [b[0] + ((c[0] - b[0]) / lc) * rc, b[1] + ((c[1] - b[1]) / lc) * rc];
    d += `${i ? 'L' : 'M'}${f(s[0])} ${f(s[1])}Q${f(b[0])} ${f(b[1])} ${f(e[0])} ${f(e[1])}`;
  }
  return d + 'Z';
}

export const nudge = (p: Point[], rng: Rng, by: number): Point[] =>
  p.map(([x, y]) => [x + rng.range(-by, by), y + rng.range(-by, by)]);

export const move = (p: Point[], dx: number, dy: number): Point[] => p.map(([x, y]) => [x + dx, y + dy]);

export const turn = (p: Point[], deg: number, cx = 0, cy = 0): Point[] => {
  const a = (deg * Math.PI) / 180, s = Math.sin(a), c = Math.cos(a);
  return p.map(([x, y]) => [cx + (x - cx) * c - (y - cy) * s, cy + (x - cx) * s + (y - cy) * c]);
};

export interface Stroke { w?: number; color?: string; cap?: boolean }

export function shape(d: string, fill: string, stroke: Stroke | null = {}): string {
  if (!stroke) return `<path d="${d}" fill="${fill}"/>`;
  return `<path d="${d}" fill="${fill}" stroke="${stroke.color ?? C.line}" stroke-width="${stroke.w ?? 2.6}"/>`;
}

export function stroke(d: string, color: string, w: number): string {
  return `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}"/>`;
}

export const dot = (x: number, y: number, r: number, fill: string): string =>
  `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="${fill}"/>`;

export const num = f;

export const W = 240;
export const H = 200;

/**
 * One picture. Pieces that repeat (a slice of salami, a leaf) are drawn once
 * into <defs> and then placed.
 */
export class Picture {
  private defs = new Map<string, string>();
  private body: string[] = [];
  private clips = 0;
  /** Every ingredient that ended up in the drawing. The tests read this. */
  readonly shown = new Set<string>();
  readonly seed: number;

  constructor(seed: number) {
    this.seed = seed;
  }

  add(...parts: string[]): void {
    this.body.push(...parts);
  }

  define(id: string, make: () => string): void {
    if (!this.defs.has(id)) this.defs.set(id, make());
  }

  clip(d: string): string {
    const id = `k${this.clips++}`;
    this.defs.set(id, `<clipPath id="${id}"><path d="${d}"/></clipPath>`);
    return id;
  }

  /** Flat shadow on the table, always to the lower right. */
  ground(cx: number, cy: number, rx: number, ry: number): void {
    this.add(`<ellipse cx="${f(cx + 3)}" cy="${f(cy + 5)}" rx="${f(rx)}" ry="${f(ry)}" fill="${C.shadow}"/>`);
  }

  toString(): string {
    const defs = [...this.defs].map(([id, s]) => (s.startsWith('<clipPath') ? s : `<g id="${id}">${s}</g>`)).join('');
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" stroke-linejoin="round" stroke-linecap="round"><defs>${defs}</defs>${this.body.join('')}</svg>`;
  }
}
