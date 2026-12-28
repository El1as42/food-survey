import { describe, expect, it } from 'vitest';
import { EXAMPLE, exampleText } from '../src/shared/example.ts';
import { expand, mergeOrder, variantKey } from '../src/shared/merge.ts';
import { checkItem } from '../src/shared/order.ts';

describe('the example for the organiser', () => {
  it('only has things a guest could really order, in the form the server keeps them', () => {
    for (const item of EXAMPLE) expect(checkItem(item)).toEqual({ ok: true, value: item });
  });
  it('loses nothing on the way', () => {
    expect(expand(mergeOrder(EXAMPLE)).map(variantKey).sort()).toEqual(EXAMPLE.map(variantKey).sort());
  });
  it('is marked as an example and reads like the real order', () => {
    expect(exampleText(mergeOrder(EXAMPLE))).toBe(`BEISPIEL, KEINE ECHTE BESTELLUNG

DÖNER
3x Nr. 3 Döner
   2x Kalb, Soße: Kräuter + Knoblauch
   1x Geflügel, ohne Soße, „bitte halbieren“
6x Nr. 4 Döner mit Hirtenkäse
   3x Kalb, Soße: Kräuter + Knoblauch
   2x Geflügel, Soße: Kräuter, ohne Eisbergsalat
   1x Kalb, Soße: Chili, ohne Tomaten, extra scharf
3x Nr. 6 Döner Box
   2x Geflügel, Soße: Kräuter, mit Pommes
   1x Kalb, Soße: Knoblauch, mit Salat, ohne Gurke

PIZZA
1x Nr. 72 Pizza Salami, groß

VEGETARISCH
2x Nr. 131 Falafel Döner, Soße: Kräuter
1x Nr. 132 Halloumi Döner vegetarisch, Soße: Kräuter + Knoblauch, ohne Zwiebeln
1x Nr. 133 Falafel Halloumi Döner, Soße: Knoblauch + Spezial

FAST FOOD
2x Nr. 170 Pommes, groß

19 Teile, zusammen 137,00 €`);
  });
});
