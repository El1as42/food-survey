import { C, closed, ring, Rng, shape, stroke, type Picture, type Point } from './core.ts';
import { KINDS, put, type Piece } from './pieces.ts';

const CX = 120, CY = 97, RX = 104, RY = 88;

export function pizzaBase(pic: Picture): void {
  const rng = new Rng(pic.seed);
  const crust = ring(CX, CY, RX, RY, 18, rng, 0.018);
  pic.ground(CX, CY + 6, RX, RY);
  pic.add(shape(closed(crust.map(([x, y]) => [x, y + 6])), C.crustDark, { w: 3 }));
  pic.add(shape(closed(crust), C.crust, { w: 3 }));
  // Lighter upper left of the rim, toasted spots all around.
  pic.add(stroke(closed(ring(CX, CY, RX - 6, RY - 6, 16, rng, 0.012)), C.crustLight, 4));
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + rng.range(-0.25, 0.25);
    pic.add(shape(closed(ring(CX + Math.cos(a) * (RX - 7), CY + Math.sin(a) * (RY - 6.5), rng.range(4, 8), rng.range(2.6, 4), 7, rng, 0.14)), i % 3 ? C.crustDark : C.toast, null));
  }
  pic.add(shape(closed(ring(CX, CY, RX - 14, RY - 13, 18, rng, 0.02)), C.sauce, { w: 2, color: C.sauceDark }));
  pic.add(shape(closed(ring(CX, CY - 0.5, RX - 19, RY - 17.5, 22, rng, 0.035)), C.cheese, null));
  for (let i = 0; i < 9; i++) {
    const a = rng.range(0, 6.28), q = Math.sqrt(rng.next()) * 0.72;
    pic.add(shape(closed(ring(CX + Math.cos(a) * q * RX, CY + Math.sin(a) * q * RY, rng.range(7, 14), rng.range(4, 8), 7, rng, 0.16)), i % 2 ? C.cheeseDark : C.cheeseLight, null));
  }
}

/** Big flat toppings go down first, small ones end up on top. */
const LAYER: Partial<Record<Piece, number>> = {
  mozzarella: 0, spinat: 1, schinken: 2, salami: 3, tomaten: 3, doenerfleisch: 4, gefluegel: 4, thunfisch: 4,
  champignons: 5, hackfleisch: 5, paprika: 6, zwiebeln: 6, broccoli: 7, ananas: 7, ei: 7, peperoni: 8,
  hirtenkaese: 8, rucola: 9, oliven: 9, mais: 9, knoblauch: 9, curry: 10, gewuerze: 10,
};
const COUNT: Partial<Record<Piece, number>> = {
  salami: 10, schinken: 9, tomaten: 8, mozzarella: 7, ei: 6, rucola: 11, spinat: 10, oliven: 11, mais: 12,
  knoblauch: 11, hackfleisch: 15, curry: 14, gewuerze: 14, doenerfleisch: 12, gefluegel: 11, broccoli: 8,
  peperoni: 8, thunfisch: 11, zwiebeln: 9, paprika: 10, champignons: 11, ananas: 11, hirtenkaese: 11,
};

interface Spot { x: number; y: number; r: number; name: Piece; first: boolean }

const edgeX = (r: number): number => RX - 20 - r * 0.7;
const edgeY = (r: number): number => RY - 18 - r * 0.58;

/** Lets the new pieces push each other apart. Those before `start` stay put. */
function settle(spots: Spot[], start: number): void {
  for (let round = 0; round < 40; round++) {
    for (let i = start; i < spots.length; i++) {
      const a = spots[i]!;
      for (let k = 0; k < spots.length; k++) {
        if (k === i) continue;
        const b = spots[k]!;
        const dx = a.x - b.x, dy = (a.y - b.y) / 0.86, d = Math.hypot(dx, dy) || 0.1;
        const want = (a.r + b.r) * (a.name === b.name ? 1.35 : 1);
        if (d < want) { a.x += (dx / d) * (want - d) * 0.18; a.y += (dy / d) * (want - d) * 0.15; }
      }
      const q = Math.hypot((a.x - CX) / edgeX(a.r), (a.y - CY) / edgeY(a.r));
      if (q > 1) { a.x = CX + (a.x - CX) / q; a.y = CY + (a.y - CY) / q; }
    }
  }
}

/**
 * Finds places for all toppings. Every new piece looks at a handful of random
 * spots and takes the one with the most room, so nothing clumps together. The
 * toppings of the card come first, so adding an extra never moves them.
 */
export function pizzaToppings(pic: Picture, card: Piece[], extra: Piece[]): void {
  const share = (n: number): number => Math.min(1.15, Math.max(0.34, 2.6 / (n + 1.1)));
  const spots: Spot[] = [];
  const lay = (list: Piece[], part: number, salt: number): void => {
    const rng = new Rng(pic.seed * 101 + salt);
    const start = spots.length;
    const queue: Piece[] = [];
    const left = list.map((name) => Math.max(4, Math.round((COUNT[name] ?? 9) * part)));
    while (left.some((n) => n > 0)) {
      list.forEach((name, i) => { if (left[i]! > 0) { left[i]!--; queue.push(name); } });
    }
    for (const name of queue) {
      const r = KINDS[name].r * 1.1;
      let best: Spot | null = null, score = -Infinity;
      for (let k = 0; k < 60; k++) {
        const a = rng.range(0, Math.PI * 2), q = Math.sqrt(rng.next());
        const x = CX + Math.cos(a) * q * edgeX(r), y = CY + Math.sin(a) * q * edgeY(r);
        let room = 60;
        for (const s of spots) {
          const d = Math.hypot(x - s.x, (y - s.y) / 0.86) - (r + s.r) * (s.name === name ? 1.25 : 0.86);
          room = Math.min(room, d);
        }
        if (room > score) { score = room; best = { x, y, r, name, first: false }; }
      }
      spots.push(best!);
    }
    settle(spots, start);
  };
  lay(card, share(card.length), 1);
  extra.forEach((name, i) => lay([name], share(card.length + extra.length), 50 + i));
  const rng = new Rng(pic.seed * 7 + 3);
  spots
    .map((s, i) => ({ ...s, i }))
    .sort((a, b) => (LAYER[a.name] ?? 5) - (LAYER[b.name] ?? 5) || a.y - b.y || a.i - b.i)
    .forEach((s) => put(pic, rng, s.name, s.x, s.y, { s: 1.1 }));
}

export const PIZZA: { cx: number; cy: number; rx: number; ry: number } = { cx: CX, cy: CY, rx: RX, ry: RY };
export type { Point };
