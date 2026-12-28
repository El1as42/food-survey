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
 * These share their name with a vegetarian dish but come with meat. The value
 * is the number of the vegetarian one.
 */
export const MEAT_TWIN: Record<number, number> = { 20: 137, 28: 141 };

/** Dishes from the meat page that can be had without meat too. The card doesn't say so, the organiser does. */
export const MEAT_OPTIONAL = new Set([11]);
export const MEATLESS = 'ohne Fleisch';

/** What can be picked in a group for this dish. */
export const valuesOf = (dish: Dish, id: GroupId): string[] =>
  [...(GROUPS[id].values ?? []), ...(id === 'fleisch' && MEAT_OPTIONAL.has(dish.nr) ? [MEATLESS] : [])];
