import { CATEGORIES, valuesOf, type Dish } from '../shared/menu.ts';

/** "Döner", "Doener" and "doner" all become "doner", "Brokkoli" becomes "brocoli". */
const fold = (s: string): string =>
  s.toLocaleLowerCase('de').replace(/ß/g, 'ss').replace(/ae/g, 'a').replace(/oe/g, 'o').replace(/ue/g, 'u')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/kk/g, 'c').replace(/(.)\1/g, '$1');

/** What people call things that the card calls differently. */
const ALSO: [RegExp, string][] = [
  [/Champignon/, 'Pilze'],
  [/Hirtenkäse/, 'Feta Schafskäse Weichkäse'],
  [/Geflügel|Chicken/, 'Hähnchen Huhn Hühnchen Pute'],
  [/Putenschinken/, 'Schinken'],
  [/Halloumi|Grillkäse/, 'Halloumi Grillkäse'],
  [/Pommes/, 'Fritten'],
  [/Mayo/, 'Majo Mayonnaise'],
  [/Dürüm/, 'Yufka Wrap'],
  [/Spaghetti|Penne/, 'Nudeln Pasta'],
  [/Schnitzel/, 'Fleisch'],
  [/Dönerfleisch|Hackfleisch|Rindfleisch/, 'Hack Rind'],
];

export function haystack(dish: Dish): string {
  const category = CATEGORIES.find((c) => c.id === dish.category)!;
  const meat = dish.options?.includes('fleisch') ? `Fleisch ${valuesOf(dish, 'fleisch').join(' ')}` : '';
  const text = `${dish.order_name} ${dish.name ?? ''} ${dish.description} ${category.title} ${meat} ${dish.vegetarian ? 'vegetarisch' : ''}`;
  return fold(`${text} ${ALSO.filter(([re]) => re.test(text)).map(([, w]) => w).join(' ')}`);
}

/** Every word has to turn up somewhere. "Zwiebeln" also finds "Zwiebel". A number looks for the dish number. */
export function matches(query: string, dish: Dish, hay: string): boolean {
  const q = query.trim();
  if (/^(nr\.?\s*)?\d+$/i.test(q)) return String(dish.nr).startsWith(q.replace(/\D/g, ''));
  return fold(q).split(/[\s,]+/).filter(Boolean).every((w) => hay.includes(w) || (w.length > 4 && /[ns]$/.test(w) && hay.includes(w.slice(0, -1))));
}
