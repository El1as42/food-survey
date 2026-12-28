import { Rng } from '../src/art/core.ts';
import { DISHES, GROUPS, sizesOf, valuesOf, type Dish } from '../src/shared/menu.ts';
import { checkItem, YES, type Item } from '../src/shared/order.ts';
import { CONTRADICTS, wishesFor } from '../src/shared/wishes.ts';

export const shuffle = <T>(list: readonly T[], rng: Rng): T[] => {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = rng.int(i + 1);
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
};

const some = <T>(list: readonly T[], max: number, rng: Rng): T[] => shuffle(list, rng).slice(0, rng.int(max + 1));

/** Few texts with traps in them, so that items really do meet in a group. */
const NOTES = [
  '', '', '', '', 'gut durch', ' Gut  durch', 'GUT DURCH ', 'nicht so gut durch', 'ohne Zwiebeln', 'Ohne  zwiebeln ', 'ohne zwiebel',
  'extra Champignons', 'wie auf der Karte', 'Kalb, Kräuter', 'viel Soße “bitte”', 'Größe egal', 'GRÖSSE EGAL', '2x schneiden\nbitte',
];

/** An item the way the page would send it, tapped in any order. */
export function randomInput(rng: Rng, dish: Dish = rng.pick(DISHES)): Item {
  const sizes = sizesOf(dish);
  const choices: Item['choices'] = {};
  for (const id of shuffle(dish.options ?? [], rng)) {
    const g = GROUPS[id];
    if (g.choose === 'one') choices[id] = [rng.pick(valuesOf(dish, id))];
    else if (g.choose === 'yes_no') { if (rng.next() > 0.5) choices[id] = [YES]; }
    else if (g.choose === 'at_least_one') choices[id] = shuffle(g.values!, rng).slice(0, 1 + rng.int(g.max!));
    else if (g.choose === 'any') { const v = some(g.values!, 2, rng); if (v.length || rng.next() > 0.5) choices[id] = v; }
    else choices[id] = some(g.values!, 2, rng);
  }
  const extras = [...(choices.extra_belag ?? []), ...(choices.wunsch_belag ?? [])].map((x) => CONTRADICTS[x]);
  const wishes = some(wishesFor(dish), 2, rng).filter((w) => !extras.includes(w));
  let note = rng.pick(NOTES);
  if (/zwiebeln/i.test(note) && extras.includes('ohne Zwiebeln')) note = '';
  return { nr: dish.nr, size: sizes.length ? rng.pick(sizes) : null, choices, wishes, note };
}

export function clean(input: unknown): Item {
  const r = checkItem(input);
  if (!r.ok) throw new Error(`${r.message} ${JSON.stringify(input)}`);
  return r.value;
}
