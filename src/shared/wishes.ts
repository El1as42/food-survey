import type { Dish } from './menu.ts';
import { ingredientsOf, type Ingredient } from './ingredients.ts';

/** Things people often leave out, in the order they are offered. */
const LEAVE_OUT: [Ingredient, string][] = [
  ['zwiebeln', 'ohne Zwiebeln'],
  ['tomaten', 'ohne Tomaten'],
  ['gurke', 'ohne Gurke'],
  ['kraut', 'ohne Kraut'],
  ['knoblauch', 'ohne Knoblauch'],
  ['champignons', 'ohne Champignons'],
  ['peperoni', 'ohne Peperoni'],
  ['oliven', 'ohne Oliven'],
  ['paprika', 'ohne Paprika'],
  ['mais', 'ohne Mais'],
  ['ei', 'ohne Ei'],
];

const HOT = new Set(['doener', 'dueruem', 'doenerteller', 'vegetarisch', 'spaghetti', 'penne', 'auflaeufe', 'pizza', 'calzone', 'pide', 'lahmacun']);

/** An extra topping and the wish that contradicts it. */
export const CONTRADICTS: Record<string, string> = {
  Zwiebeln: 'ohne Zwiebeln', Tomaten: 'ohne Tomaten', Knoblauch: 'ohne Knoblauch', Champignons: 'ohne Champignons',
  Peperoni: 'ohne Peperoni', Oliven: 'ohne Oliven', Paprika: 'ohne Paprika', Mais: 'ohne Mais', Ei: 'ohne Ei',
};

/** The wishes that can be tapped for a dish. */
export function wishesFor(dish: Dish): string[] {
  const has = ingredientsOf(dish);
  // For the salads it is the dish, and at the Döner Box you pick between salad and fries anyway.
  const salad = (has.has('salat') || has.has('eisbergsalat')) && dish.category !== 'salate' && !dish.options?.includes('beilage_box');
  // "mit Salat" is the usual mix at a Döner place, the card doesn't spell it out.
  if (has.has('salat')) for (const i of ['zwiebeln', 'tomaten', 'gurke', 'kraut'] as const) has.add(i);
  const out: string[] = [];
  if (dish.nr === 170) out.push('ohne Mayo', 'ohne Ketchup');
  if (salad) out.push('ohne Salat');
  // A pizza with a single topping would be left with nothing.
  const only = has.size === 1;
  // For onion rings the onion is the dish.
  if (!only && dish.nr !== 180) for (const [i, wish] of LEAVE_OUT) if (has.has(i)) out.push(wish);
  if (HOT.has(dish.category)) out.push('extra scharf');
  return out;
}
