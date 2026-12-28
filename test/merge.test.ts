import { describe, expect, it } from 'vitest';
import { Rng } from '../src/art/core.ts';
import { AS_PRINTED, details, expand, headline, mergeOrder, orderText, variantKey } from '../src/shared/merge.ts';
import { DISHES } from '../src/shared/menu.ts';
import { priceOf, type Item } from '../src/shared/order.ts';
import { clean, randomInput, shuffle } from './random.ts';

const item = (nr: number, more: Partial<Item> = {}): Item => clean({ nr, size: null, choices: {}, wishes: [], note: '', ...more });
const doener = (meat: string, sauces: string[], note = ''): Item => item(3, { choices: { fleisch: [meat], sosse: sauces }, note });

const EXAMPLE: Item[] = [
  item(72, { size: 'gross' }),
  item(72, { size: 'gross' }), item(170, { size: 'klein' }),
  item(72, { size: 'gross', choices: { extra_belag: ['Champignons'] } }),
  item(72, { size: 'klein' }),
  doener('Kalb', ['Knoblauch', 'Kräuter']),
  doener('Kalb', ['Kräuter', 'Knoblauch']), item(170, { size: 'klein' }),
  doener('Geflügel', ['Kräuter'], 'ohne Zwiebeln'),
  item(132, { choices: { sosse: ['Kräuter'] } }),
  doener('Geflügel', ['Kräuter'], 'Ohne  zwiebeln '),
];

const TEXT = `DÖNER
Nr. 3 Döner:
   2x Geflügel, Soße: Kräuter, ohne Zwiebeln
   2x Kalb, Soße: Kräuter + Knoblauch

PIZZA
1x Nr. 72 Pizza Salami, klein

Nr. 72 Pizza Salami, groß:
   2x wie auf der Karte
   1x extra Champignons

VEGETARISCH
1x Nr. 132 Halloumi Döner vegetarisch, Soße: Kräuter

FAST FOOD
2x Nr. 170 Pommes, klein

11 Teile, zusammen 75,50 €`;

describe('the example from the brief', () => {
  it('comes out word for word', () => {
    expect(orderText(mergeOrder(EXAMPLE))).toBe(TEXT);
  });
  it('is the same when the wish was tapped instead of typed', () => {
    const tapped = EXAMPLE.map((i) => (i.wishes.length ? item(3, { choices: i.choices, wishes: ['ohne Zwiebeln'] }) : i));
    expect(orderText(mergeOrder(tapped))).toBe(TEXT);
  });
  it('does not depend on who ordered first', () => {
    for (let i = 0; i < 50; i++) expect(orderText(mergeOrder(shuffle(EXAMPLE, new Rng(i))))).toBe(TEXT);
  });
});

describe('free text', () => {
  const labels = (...notes: string[]): string[] => mergeOrder(notes.map((n) => doener('Kalb', [], n))).sections[0]!.lines[0]!.variants.map((v) => `${v.count} ${v.label}`);
  it('is merged when only spaces and case differ', () => {
    expect(labels('gut durch', ' Gut   durch ', 'gut durch')).toEqual(['3 Kalb, ohne Soße, „gut durch“']);
  });
  it('is never merged on a guess', () => {
    expect(labels('ohne Zwiebeln', 'ohne Zwiebel', 'keine Zwiebeln')).toHaveLength(3);
  });
  it('can not be mistaken for a paid extra', () => {
    const typed = item(72, { size: 'klein', note: 'extra Champignons' });
    const paid = item(72, { size: 'klein', choices: { extra_belag: ['Champignons'] } });
    expect(details(mergeOrder([typed, paid]).sections[0]!.lines[0]!).map((v) => v.label)).toEqual(['„extra Champignons“', 'extra Champignons']);
  });
  it('stays next to tapped wishes', () => {
    const both = item(3, { choices: { fleisch: ['Kalb'], sosse: ['Chili'] }, wishes: ['extra scharf'], note: 'bitte halbieren' });
    expect(headline(mergeOrder([both]).sections[0]!.lines[0]!)).toBe('Nr. 3 Döner, Kalb, Soße: Chili, extra scharf, „bitte halbieren“');
  });
});

describe('details', () => {
  it('keeps a single dish apart from the kinds of the dish above it', () => {
    const box = (meat: string): Item => item(6, { choices: { beilage_box: ['Pommes'], fleisch: [meat], sosse: [] } });
    const items = [box('Kalb'), box('Geflügel'), item(7, { choices: { fleisch: ['Kalb'], sosse: ['Chili'] } }), item(170, { size: 'klein' }), item(170, { size: 'gross' })];
    expect(orderText(mergeOrder(items)).split('\n\n').slice(0, 3)).toEqual([
      'DÖNER\nNr. 6 Döner Box:\n   1x Geflügel, ohne Soße, mit Pommes\n   1x Kalb, ohne Soße, mit Pommes',
      '1x Nr. 7 Super Döner, Kalb, Soße: Chili',
      'FAST FOOD\n1x Nr. 170 Pommes, klein\n1x Nr. 170 Pommes, groß',
    ]);
  });
  it('puts a single variant on one line', () => {
    const text = orderText(mergeOrder([item(106, { size: 'gross', choices: { wunsch_belag: ['Mais', 'Ananas'] } })]));
    expect(text).toBe('PIZZA\n1x Nr. 106 Pizza Wunsch, groß, mit Ananas + Mais\n\n1 Teil, zusammen 11,00 €');
  });
  it('names the side, the sauce that is missing and the cheese on top', () => {
    const box = item(6, { choices: { beilage_box: ['Pommes'], fleisch: ['Kalb'], sosse: [] } });
    expect(headline(mergeOrder([box]).sections[0]!.lines[0]!)).toBe('Nr. 6 Döner Box, Kalb, ohne Soße, mit Pommes');
    const pasta = item(35, { choices: { ueberbacken: ['ja'] } });
    expect(headline(mergeOrder([pasta]).sections[0]!.lines[0]!)).toBe('Nr. 35 Spaghetti Napoli, mit Käse überbacken');
  });
  it('is empty but valid without any orders', () => {
    expect(mergeOrder([])).toEqual({ sections: [], count: 0, total: 0 });
  });
});

describe('random orders', () => {
  const keys = (items: Item[]): string[] => items.map(variantKey).sort();
  const RUNS = 1500;

  it(`keeps every item in ${RUNS} random orders`, () => {
    for (let seed = 0; seed < RUNS; seed++) {
      const rng = new Rng(seed);
      // Only a few different dishes, so there is something to merge.
      const dishes = shuffle(DISHES, rng).slice(0, 1 + rng.int(6));
      const items = Array.from({ length: rng.int(45) }, () => clean(randomInput(rng, rng.pick(dishes))));
      const merged = mergeOrder(items);

      expect(keys(expand(merged))).toEqual(keys(items));
      expect(merged.count).toBe(items.length);
      expect(merged.total).toBe(items.reduce((s, i) => s + priceOf(i), 0));
      expect(expand(merged).reduce((s, i) => s + priceOf(i), 0)).toBe(merged.total);

      const lines = merged.sections.flatMap((s) => s.lines);
      expect(lines.reduce((s, l) => s + l.count, 0)).toBe(items.length);
      expect(new Set(lines.map((l) => l.title)).size).toBe(lines.length);
      expect(lines.map((l) => l.nr)).toEqual(lines.map((l) => l.nr).sort((a, b) => a - b));
      for (const l of lines) {
        expect(l.variants.reduce((s, v) => s + v.count, 0)).toBe(l.count);
        // Different variants must never read the same.
        expect(new Set(l.variants.map((v) => v.label || AS_PRINTED)).size).toBe(l.variants.length);
        for (let i = 1; i < l.variants.length; i++) expect(l.variants[i - 1]!.count).toBeGreaterThanOrEqual(l.variants[i]!.count);
      }

      const mixed = mergeOrder(shuffle(items, rng));
      expect(orderText(mixed)).toBe(orderText(merged));
    }
  }, 30_000);

  it('has counts in the plain text that add up to the number of items', () => {
    for (let seed = 0; seed < 300; seed++) {
      const rng = new Rng(9000 + seed);
      const items = Array.from({ length: 1 + rng.int(30) }, () => clean(randomInput(rng, rng.pick(DISHES.slice(0, 40)))));
      const rows = orderText(mergeOrder(items)).split('\n');
      expect(rows.reduce((sum, r) => sum + Number(/^ *(\d+)x /.exec(r)?.[1] ?? 0), 0)).toBe(items.length);
      rows.forEach((r, i) => {
        // A dish either has its count in front or is a heading with at least two kinds below it.
        const below = (k: number): boolean => /^   \d+x /.test(rows[i + k] ?? '');
        if (/^\d+x Nr\. /.test(r)) expect(below(1)).toBe(false);
        else if (/^Nr\. /.test(r)) expect([r.endsWith(':'), below(1), below(2)]).toEqual([true, true, true]);
        // The next dish never follows directly, or it would look like one more kind.
        else if (below(0) && !below(1)) expect(rows[i + 1]).toBe('');
      });
    }
  });
});
