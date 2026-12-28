import { describe, expect, it } from 'vitest';
import { Rng } from '../src/art/core.ts';
import { ALPHABET, cleanCode, newCode } from '../src/shared/codes.ts';
import { mergeOrder, orderText } from '../src/shared/merge.ts';
import { CATEGORIES, DISHES, dishByNr, GROUPS, MEAT_OPTIONAL, sizesOf, VEGGIE, VEGGIE_KINDS, WITH_MEAT } from '../src/shared/menu.ts';
import { checkItem, checkOrder, priceOf } from '../src/shared/order.ts';
import { euro } from '../src/shared/money.ts';
import { wishesFor } from '../src/shared/wishes.ts';
import { clean, randomInput, shuffle } from './random.ts';

const pizza = (nr: number, size: string, extra: string[] = []) => ({ nr, size, choices: { extra_belag: extra } });
const message = (input: unknown): string => { const r = checkOrder(input); return r.ok ? 'ok' : r.message; };

describe('the two limits', () => {
  it('accepts exactly 20,00 €', () => {
    expect(message([pizza(81, 'gross'), pizza(82, 'gross')])).toBe('ok');
    expect(message([pizza(72, 'gross', ['Mais', 'Ei']), pizza(81, 'gross')])).toBe('ok');
  });
  it('refuses 20,50 €', () => {
    const items = [pizza(81, 'gross', ['Mais']), { nr: 48, choices: { ueberbacken: ['ja'] } }];
    expect(message([pizza(72, 'klein', Array.from(GROUPS.extra_belag.values!).slice(0, 5)), pizza(81, 'gross')])).toBe('ok');
    const over = [pizza(72, 'klein', Array.from(GROUPS.extra_belag.values!).slice(0, 6)), pizza(81, 'gross')];
    expect(over.reduce((s, i) => s + priceOf(clean(i)), 0)).toBe(2050);
    expect(message(over)).toBe('Damit wärst du über 20 €. Nimm lieber was Kleineres.');
    expect(message(items)).toBe('Damit wärst du über 20 €. Nimm lieber was Kleineres.');
  });
  it('refuses a third item, also when it is the same dish', () => {
    const fries = { nr: 170, size: 'klein' };
    expect(message([fries, fries])).toBe('ok');
    expect(message([fries, fries, fries])).toBe('Mehr als zwei Sachen gehen leider nicht.');
  });
  it('counts extras only towards the price', () => {
    expect(message([pizza(72, 'klein', ['Mais', 'Ei', 'Salami']), pizza(72, 'klein', ['Mais', 'Ei', 'Salami'])])).toBe('ok');
  });
});

describe('checking an item', () => {
  const missing = (input: unknown) => { const r = checkItem(input); return r.ok ? null : r.missing; };
  it('asks for everything that is required', () => {
    expect(missing({ nr: 72 })).toBe('size');
    expect(missing({ nr: 3 })).toBe('fleisch');
    expect(missing({ nr: 3, choices: { fleisch: ['Kalb'] } })).toBe('sosse');
    expect(missing({ nr: 6, choices: { fleisch: ['Kalb'], sosse: [] } })).toBe('beilage_box');
    expect(missing({ nr: 106, size: 'klein', choices: {} })).toBe('wunsch_belag');
    expect(missing({ nr: 175 })).toBe('dip');
  });
  it('takes "ohne Soße" as an answer', () => {
    expect(checkItem({ nr: 3, choices: { fleisch: ['Kalb'], sosse: [] } }).ok).toBe(true);
  });
  it('allows at most five toppings on a Pizza Wunsch, all included', () => {
    const wunsch = (n: number) => ({ nr: 106, size: 'gross', choices: { wunsch_belag: GROUPS.wunsch_belag.values!.slice(0, n) } });
    for (const n of [1, 3, 5]) expect(priceOf(clean(wunsch(n)))).toBe(1100);
    expect(checkItem(wunsch(6)).ok).toBe(false);
  });
  it.each([
    ['unknown dish', { nr: 107, size: 'klein' }],
    ['drink', { nr: 200 }],
    ['size that does not exist', { nr: 149, size: 'klein' }],
    ['size on a dish without sizes', { nr: 110, size: 'gross' }],
    ['Family size', { nr: 72, size: 'family' }],
    ['choice of another dish', { nr: 72, size: 'klein', choices: { fleisch: ['Kalb'] } }],
    ['invented value', { nr: 3, choices: { fleisch: ['Lamm'], sosse: [] } }],
    ['two kinds of meat', { nr: 3, choices: { fleisch: ['Kalb', 'Geflügel'], sosse: [] } }],
    ['same topping twice', { nr: 72, size: 'klein', choices: { extra_belag: ['Mais', 'Mais'] } }],
    ['wish that is not offered', { nr: 72, size: 'klein', wishes: ['ohne Ananas'] }],
    ['price from the client', { nr: 72, size: 'klein', price: 1 }],
    ['text that is too long', { nr: 72, size: 'klein', note: 'x'.repeat(121) }],
    ['with and without at once', { nr: 77, size: 'klein', choices: { extra_belag: ['Zwiebeln'] }, wishes: ['ohne Zwiebeln'] }],
    ['number as text', { nr: '72', size: 'klein' }],
    ['prototype tricks', { nr: 72, size: 'klein', choices: { __proto__: null, constructor: ['x'] } }],
    ['nothing', null],
  ])('refuses: %s', (_, input) => {
    expect(checkItem(input).ok).toBe(false);
  });
  it('forgets the order things were tapped in', () => {
    for (let seed = 0; seed < 300; seed++) {
      const rng = new Rng(seed), a = randomInput(rng);
      const b = { ...a, wishes: shuffle(a.wishes, rng), choices: Object.fromEntries(shuffle(Object.entries(a.choices), rng).map(([k, v]) => [k, shuffle(v, rng)])) };
      expect(JSON.stringify(clean(b))).toBe(JSON.stringify(clean(a)));
      // Checking twice changes nothing.
      expect(clean(clean(a))).toEqual(clean(a));
    }
  });
});

describe('prices', () => {
  it('adds toppings by size and cheese on top', () => {
    expect(priceOf(clean(pizza(72, 'klein', ['Mais', 'Ei'])))).toBe(850);
    expect(priceOf(clean(pizza(72, 'gross', ['Mais', 'Ei'])))).toBe(1000);
    expect(priceOf(clean({ nr: 35, choices: { ueberbacken: ['ja'] } }))).toBe(850);
    expect(priceOf(clean({ nr: 35 }))).toBe(750);
  });
  it('are written the German way', () => {
    expect([50, 750, 2000, 12345].map(euro)).toEqual(['0,50 €', '7,50 €', '20,00 €', '123,45 €']);
  });
});

describe('the menu', () => {
  it('has the 142 dishes and none that were left out', () => {
    expect(DISHES).toHaveLength(142);
    expect(new Set(DISHES.map((d) => d.order_name)).size).toBe(142);
    for (const nr of [107, 108, 200, 205]) expect(dishByNr(nr)).toBeUndefined();
    expect(DISHES.filter((d) => sizesOf(d).length === 1).map((d) => d.nr)).toEqual([148, 149, 150, 151, 152]);
    expect(CATEGORIES.flatMap((c) => Object.keys(c.sizes ?? {})).every((s) => s === 'klein' || s === 'gross')).toBe(true);
  });
  it('has no dashes or semicolons', () => {
    expect(JSON.stringify(CATEGORIES.map((c) => [c.title, c.subtitle, c.sizes, c.items.map((d) => [d.name, d.order_name, d.description])]))).not.toMatch(/[;\u2010-\u2015\u2212-]/);
  });
  it('leads from every dish with meat to a vegetarian one and back', () => {
    const kind: Record<string, number[]> = { doener: [130, 131, 132, 133, 134], dueruem: [135, 136, 137, 138, 139], doenerteller: [140, 141, 142] };
    const meat = DISHES.filter((d) => d.category in kind), veggie = DISHES.filter((d) => d.category === 'vegetarisch');
    // The card has no vegetarian box and nothing vegetarian for "nur Fleisch".
    expect(meat.filter((d) => !VEGGIE[d.nr]).map((d) => d.nr)).toEqual([6, 9, 12, 21, 31]);
    expect(Object.keys(VEGGIE).length).toBe(meat.length - 5);
    for (const d of meat) if (VEGGIE[d.nr]) expect(kind[d.category], String(d.nr)).toContain(VEGGIE[d.nr]);
    expect(Object.keys(WITH_MEAT).map(Number)).toEqual(veggie.map((d) => d.nr));
    for (const d of veggie) {
      expect(d.vegetarian).toBe('marked');
      expect(kind[dishByNr(WITH_MEAT[d.nr]!)!.category], String(d.nr)).toContain(d.nr);
    }
    expect(VEGGIE_KINDS.map((list) => list.map(([nr]) => nr))).toEqual(Object.values(kind));
    // The switch carries no size along.
    for (const d of [...meat, ...veggie]) expect(sizesOf(d)).toEqual([]);
    // Same name on both sides of the card
    for (const nr of MEAT_OPTIONAL) expect(dishByNr(VEGGIE[nr]!)!.name).toBe(dishByNr(nr)!.name);
  });
  it('names the kinds after what is in them', () => {
    for (const [nr, label] of VEGGIE_KINDS.flat()) for (const word of label.split(/ \+ | oder /)) {
      const d = dishByNr(nr)!;
      expect(`${d.name} ${d.description}`.replace('Grillkäse', 'Halloumi'), String(nr)).toContain(word);
    }
  });
  it('has 11, 20 and 28 without meat too, but nothing else', () => {
    const meat = (nr: number, fleisch: string[]) => checkItem({ nr, choices: { fleisch, sosse: ['Kräuter'] } });
    for (const nr of [11, 20, 28]) {
      for (const f of ['Geflügel', 'Kalb', 'ohne Fleisch']) expect(meat(nr, [f])).toMatchObject({ ok: true, value: { choices: { fleisch: [f] } } });
      expect(meat(nr, [])).toMatchObject({ ok: false, missing: 'fleisch' });
      expect(meat(nr, ['Kalb', 'ohne Fleisch']).ok).toBe(false);
    }
    const withMeat = DISHES.filter((d) => d.options?.includes('fleisch') && !MEAT_OPTIONAL.has(d.nr));
    expect(withMeat.length).toBe(23);
    for (const d of withMeat) expect(meat(d.nr, ['ohne Fleisch']).ok, String(d.nr)).toBe(false);
    const all = [11, 20, 28].flatMap((nr) => { const r = meat(nr, ['ohne Fleisch']); return r.ok ? [r.value] : []; });
    expect(orderText(mergeOrder(all))).toBe(`DÖNER
1x Nr. 11 Halloumi Döner, ohne Fleisch, Soße: Kräuter

DÜRÜM
1x Nr. 20 Halloumi Dürüm, ohne Fleisch, Soße: Kräuter

DÖNERTELLER
1x Nr. 28 Halloumiteller, ohne Fleisch, Soße: Kräuter

3 Teile, zusammen 30,50 €`);
  });
  it('offers wishes that make sense', () => {
    const w = (nr: number) => wishesFor(dishByNr(nr)!);
    expect(w(3)).toEqual(['ohne Eisbergsalat', 'ohne Zwiebeln', 'ohne Tomaten', 'ohne Gurke', 'ohne Kraut', 'extra scharf']);
    expect(w(9)).toEqual(['extra scharf']);
    expect(w(71)).toEqual(['extra scharf']);
    expect(w(100)).toEqual(['ohne Zwiebeln', 'ohne Tomaten', 'extra scharf']);
    expect(w(170)).toEqual(['ohne Mayo', 'ohne Ketchup']);
    expect(w(175)).toEqual([]);
    expect(w(180)).toEqual([]);
  });
  it('offers "ohne Eisbergsalat" wherever salad comes with the dish', () => {
    for (const d of DISHES) {
      const comes = /\b(Eisbergs|S)alat\b/.test(d.description) && d.category !== 'salate';
      expect(wishesFor(d).includes('ohne Eisbergsalat'), `${d.nr} ${d.order_name}`).toBe(comes);
    }
    expect(wishesFor(dishByNr(188)!)).toEqual(['ohne Eisbergsalat']);
    const item = { nr: 3, size: null, choices: { fleisch: ['Kalb'], sosse: ['Kräuter'] } };
    expect(clean({ ...item, wishes: [], note: ' Ohne  eisbergsalat' })).toEqual(clean({ ...item, wishes: ['ohne Eisbergsalat'], note: '' }));
    expect(orderText(mergeOrder([clean({ ...item, wishes: ['ohne Eisbergsalat'] })]))).toContain('Kalb, Soße: Kräuter, ohne Eisbergsalat');
  });
  it('keeps "ohne Salat" from a page still open word for word', () => {
    const item = { nr: 3, size: null, choices: { fleisch: ['Kalb'], sosse: ['Kräuter'] } };
    expect(clean({ ...item, wishes: ['ohne Salat', 'ohne Gurke'] })).toMatchObject({ wishes: ['ohne Gurke'], note: 'ohne Salat' });
    expect(clean({ ...item, wishes: ['ohne Salat'], note: 'bitte halbieren' })).toMatchObject({ wishes: [], note: 'bitte halbieren, ohne Salat' });
    const again = clean({ ...item, wishes: ['ohne Salat'] });
    expect(clean(again)).toEqual(again);
    expect(checkItem({ nr: 9, choices: { fleisch: ['Kalb'], sosse: [] }, wishes: ['ohne Salat'] }).ok).toBe(false);
  });
});

describe('codes', () => {
  it('have six characters nobody can mix up', () => {
    const codes = Array.from({ length: 2000 }, newCode);
    for (const c of codes) expect(c).toMatch(new RegExp(`^[${ALPHABET}]{6}$`));
    expect(ALPHABET).not.toMatch(/[0O1IL]/);
    // Every character turns up about equally often.
    const seen = new Map<string, number>();
    for (const ch of codes.join('')) seen.set(ch, (seen.get(ch) ?? 0) + 1);
    const mean = 12000 / ALPHABET.length;
    expect(seen.size).toBe(ALPHABET.length);
    for (const n of seen.values()) expect(Math.abs(n - mean)).toBeLessThan(mean * 0.3);
  });
  it('can be typed carelessly', () => {
    expect(cleanCode(' k7m 4tq ')).toBe('K7M4TQ');
  });
});
