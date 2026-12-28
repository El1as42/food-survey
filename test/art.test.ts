import { describe, expect, it } from 'vitest';
import { drawDish, TOPPING } from '../src/art/dish.ts';
import { ingredientsOf } from '../src/shared/ingredients.ts';
import { DISHES, dishByNr, GROUPS, type Dish } from '../src/shared/menu.ts';
import { wishesFor } from '../src/shared/wishes.ts';

const MEAT = ['doenerfleisch', 'kalb', 'gefluegel', 'hackfleisch', 'salami', 'schinken', 'thunfisch', 'rind', 'nuggets', 'schnitzel'];
const shown = (d: Dish, look = {}): Set<string> => drawDish(d, look).shown;

/** What may be in the picture: the ingredients of the card and what a kind of dish always comes with. */
function allowed(d: Dish): Set<string> {
  const ok = new Set<string>(ingredientsOf(d));
  const add = (...x: string[]): void => x.forEach((i) => ok.add(i));
  if (d.options?.includes('fleisch')) add('doenerfleisch');
  if (ok.has('salat')) add('eisbergsalat', 'kraut', 'tomaten', 'gurke', 'zwiebeln');
  if (ok.has('vierkaese')) add('mozzarella', 'gouda', 'hirtenkaese', 'kaese');
  if (/verschiedenem Gemüse/.test(d.description)) add('paprika');
  if (['auflaeufe'].includes(d.category)) add('gouda', 'penne');
  if (d.category === 'penne' || /Nudeln/.test(d.description)) add('penne');
  if (d.category === 'baguettes') add('gouda');
  if (/^mit .*Käse/.test(d.description) && d.category === 'salate') add('hirtenkaese');
  const special: Record<number, string[]> = {
    171: ['rind'], 172: ['rind'], 173: ['rind'], 174: ['rind'], 175: ['nuggets'], 176: ['nuggets'], 177: ['schnitzel'],
    178: ['schnitzel', 'champignons'], 179: ['chilikaese'], 180: ['zwiebeln'], 181: ['mozzarella'],
  };
  add(...(special[d.nr] ?? []));
  return ok;
}

describe('pictures', () => {
  it.each(DISHES.map((d) => [d.nr, d.order_name, d] as const))('%i %s shows only what is in it', (_, __, d) => {
    const extra = [...shown(d)].filter((i) => !allowed(d).has(i));
    expect(extra).toEqual([]);
  });

  it('shows every ingredient the card lists', () => {
    const skip = new Set(['vierkaese']);
    for (const d of DISHES) {
      const s = shown(d), gone = [...ingredientsOf(d)].filter((i) => !skip.has(i) && !s.has(i) && !(i === 'gouda' && (d.category === 'pizza' || d.category === 'pide' || d.category === 'pizzabroetchen' || d.category === 'salate')));
      expect(gone, `${d.nr} ${d.order_name}`).toEqual([]);
    }
  });

  it('never shows meat or fish on a vegetarian dish', () => {
    const veggie = DISHES.filter((d) => d.vegetarian);
    expect(veggie.length).toBeGreaterThan(25);
    for (const d of veggie) expect(MEAT.filter((m) => shown(d).has(m)), String(d.nr)).toEqual([]);
  });

  it('shows the meat on 11, 20 and 28, unless it is left out', () => {
    for (const nr of [11, 20, 28]) expect(shown(dishByNr(nr)!)).toContain('doenerfleisch');
    for (const nr of [11, 20, 28]) {
      const without = shown(dishByNr(nr)!, { choices: { fleisch: ['ohne Fleisch'], sosse: [] } });
      expect(MEAT.filter((m) => without.has(m)), String(nr)).toEqual([]);
      expect(without).toContain('halloumi');
      expect(shown(dishByNr(nr)!, { choices: { fleisch: ['Kalb'] } })).toContain('kalb');
    }
    for (const nr of [132, 137, 141]) expect(shown(dishByNr(nr)!)).toContain('halloumi');
  });

  it('is the same every time and different for every dish', () => {
    const all = DISHES.map((d) => drawDish(d).toString());
    expect(DISHES.map((d) => drawDish(d).toString())).toEqual(all);
    expect(new Set(all).size).toBe(142);
  });

  it('can draw every extra topping, and follows the choices', () => {
    for (const t of GROUPS.extra_belag.values!) {
      expect(shown(dishByNr(70)!, { choices: { extra_belag: [t] } })).toContain(TOPPING[t]);
      expect(shown(dishByNr(106)!, { choices: { wunsch_belag: [t] } })).toEqual(new Set([TOPPING[t]]));
    }
    expect(shown(dishByNr(77)!, { wishes: ['ohne Zwiebeln'] })).not.toContain('zwiebeln');
    expect(shown(dishByNr(6)!, { choices: { beilage_box: ['Pommes'] } })).not.toContain('salat');
    expect(shown(dishByNr(27)!, { choices: { beilage_teller: ['Nudeln'] } })).not.toContain('pommes');
    expect(shown(dishByNr(142)!, { choices: { beilage_veggi: ['Halloumi'] } })).not.toContain('gemuese');
  });

  it('leaves the salad out, but not what the card lists on its own', () => {
    const list = DISHES.filter((d) => wishesFor(d).includes('ohne Salat'));
    expect(list.length).toBe(47);
    for (const d of list) {
      const has = ingredientsOf(d), s = shown(d, { wishes: ['ohne Salat'] });
      expect([...s].filter((i) => ['salat', 'eisbergsalat'].includes(i)), String(d.nr)).toEqual([]);
      for (const i of ['tomaten', 'gurke', 'zwiebeln', 'kraut'] as const) expect(s.has(i), `${d.nr} ${i}`).toBe(has.has(i));
    }
  });

  it('leaves the card toppings where they are when an extra is added', () => {
    const places = (svg: string): string[] => [...svg.matchAll(/href="#salami\d" transform="translate\(([^)]*)\)/g)].map((m) => m[1]!).sort();
    const plain = drawDish(dishByNr(72)!).toString();
    const more = drawDish(dishByNr(72)!, { choices: { extra_belag: ['Mais'] } }).toString();
    expect(places(plain).length).toBeGreaterThan(5);
    expect(places(more)).toEqual(places(plain));
  });
});
