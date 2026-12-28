import data from '../../food-menu/menu.json' with { type: 'json' };

export type Size = 'klein' | 'gross';
export type GroupId =
  | 'fleisch' | 'sosse' | 'beilage_box' | 'beilage_teller' | 'beilage_veggi' | 'dip' | 'ueberbacken' | 'extra_belag' | 'wunsch_belag';

export interface OptionGroup {
  label: string;
  choose: 'one' | 'one_or_more_or_none' | 'yes_no' | 'any' | 'at_least_one';
  values?: string[];
  none_label?: string;
  max?: number;
  surcharge?: number;
  surcharge_each_by_size?: Record<Size, number>;
}

export interface Dish {
  nr: number;
  name: string | null;
  order_name: string;
  description: string;
  price?: number;
  prices?: Partial<Record<Size, number>>;
  options?: GroupId[];
  vegetarian: 'marked' | 'by_ingredients' | null;
  category: string;
}

export interface Category {
  id: string;
  title: string;
  subtitle: string | null;
  sizes: Record<Size, string> | null;
  items: Dish[];
}

interface Raw {
  option_groups: Record<GroupId, OptionGroup>;
  categories: (Omit<Category, 'items'> & { items: Omit<Dish, 'category'>[] })[];
}

const raw = data as unknown as Raw;

export const GROUPS: Record<GroupId, OptionGroup> = raw.option_groups;
export const CATEGORIES: Category[] = raw.categories.map((c) => ({
  ...c,
  items: c.items.map((d) => ({ ...d, category: c.id })),
}));
export const DISHES: Dish[] = CATEGORIES.flatMap((c) => c.items);

const byNr = new Map(DISHES.map((d) => [d.nr, d]));
export const dishByNr = (nr: number): Dish | undefined => byNr.get(nr);

export const SIZES: Size[] = ['klein', 'gross'];
export const SIZE_NAME: Record<Size, string> = { klein: 'klein', gross: 'groß' };

export const sizesOf = (d: Dish): Size[] => (d.prices ? SIZES.filter((s) => d.prices![s] !== undefined) : []);

/**
 * The vegetarian dish that comes closest to one with meat, so nobody has to
 * scroll from 3 to 130. The card has none for the box and for "nur Fleisch".
 */
export const VEGGIE: Record<number, number> = {
  1: 130, 2: 130, 3: 130, 4: 130, 5: 130, 7: 130, 8: 130, 10: 134, 11: 132,
  15: 135, 16: 135, 17: 135, 18: 135, 19: 139, 20: 137,
  25: 140, 26: 140, 27: 140, 28: 141, 29: 140, 30: 142,
};
/** And the other way round. */
export const WITH_MEAT: Record<number, number> = {
  130: 3, 131: 3, 132: 11, 133: 11, 134: 10,
  135: 15, 136: 15, 137: 20, 138: 20, 139: 19,
  140: 25, 141: 28, 142: 30,
};
/** Vegetarian dishes that only differ in what goes in. */
export const VEGGIE_KINDS: [nr: number, label: string][][] = [
  [[130, 'Hirtenkäse'], [131, 'Falafel'], [132, 'Halloumi'], [133, 'Falafel + Halloumi'], [134, 'Gemüse']],
  [[135, 'Hirtenkäse'], [136, 'Falafel'], [137, 'Halloumi'], [138, 'Falafel + Halloumi'], [139, 'Gemüse']],
  [[140, 'Falafel'], [141, 'Halloumi'], [142, 'Gemüse oder Halloumi']],
];

/**
 * These could be ordered as "ohne Fleisch" for a while. The page leads to the
 * cheaper vegetarian dish instead, but what has been picked stays valid.
 */
export const MEAT_OPTIONAL = new Set([11, 20, 28]);
export const MEATLESS = 'ohne Fleisch';

/** What can be picked in a group for this dish. */
export const valuesOf = (dish: Dish, id: GroupId): string[] =>
  [...(GROUPS[id].values ?? []), ...(id === 'fleisch' && MEAT_OPTIONAL.has(dish.nr) ? [MEATLESS] : [])];
