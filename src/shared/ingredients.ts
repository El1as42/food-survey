import type { Dish } from './menu.ts';

/** Ingredients as the card words them. Different spellings end up as the same key. */
const WORDS = {
  ananas: /Ananas/,
  broccoli: /Broccoli/,
  champignons: /Champignons(?!oße)/,
  doenerfleisch: /Dönerfleisch/,
  ei: /\bEi\b/,
  gefluegel: /Geflügelfleisch/,
  kalb: /Kalbfleisch/,
  hackfleisch: /Hackfleisch/,
  hirtenkaese: /Hirtenkäse/,
  knoblauch: /Knoblauch(?!soße)/,
  mais: /Mais/,
  mozzarella: /Mozzarella/,
  oliven: /Oliven/,
  paprika: /Paprika/,
  peperoni: /Peperoni/,
  rucola: /Rucola/,
  salami: /Salami/,
  schinken: /[Ss]chinken/,
  spinat: /Spinat/,
  thunfisch: /Thunfisch/,
  tomaten: /(Tomate|Tomaten)(?![a-zäöüß])/,
  zwiebeln: /Zwiebeln?/,
  gurke: /Gurken?/,
  kraut: /\bKraut\b/,
  eisbergsalat: /Eisbergsalat/,
  salat: /\bSalat\b/,
  halloumi: /Halloumi|Grillkäse/,
  falafel: /Falafel/,
  gouda: /Gouda|\bKäse\b(?! überbacken)/,
  gemuese: /Gemüse/,
  pommes: /Pommes/,
  fladenbrot: /Fladenbrot/,
  petersilie: /Petersilie/,
  curry: /Curry/,
  gewuerze: /Gewürze/,
  vierkaese: /4 Sorten Käse/,
} as const;

export type Ingredient = keyof typeof WORDS;

export function ingredientsOf(dish: Dish): Set<Ingredient> {
  // Salads keep "Salat" in their name, so there only the description counts.
  // The one exception is the tuna salad, which names its tuna nowhere else.
  const text = dish.category === 'salate'
    ? `${dish.description} ${dish.nr === 150 ? dish.name : ''}`
    : `${dish.name ?? ''}, ${dish.description}`;
  const found = new Set<Ingredient>();
  for (const [key, re] of Object.entries(WORDS)) if (re.test(text)) found.add(key as Ingredient);
  if (found.has('vierkaese')) found.delete('gouda');
  return found;
}
