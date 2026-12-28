import { CATEGORIES, dishByNr, GROUPS, SIZE_NAME, SIZES, type GroupId, type Size } from './menu.ts';
import { euro } from './money.ts';
import { noteKey, priceOf, tidy, type Item } from './order.ts';

export interface Variant {
  count: number;
  /** "Kalb, Soße: Kräuter + Knoblauch", or empty when nothing was changed. */
  label: string;
  /** One item of this kind in its fixed form. */
  item: Item;
}

export interface Line {
  nr: number;
  size: Size | null;
  /** "Nr. 72 Pizza Salami, groß" */
  title: string;
  count: number;
  /** The counts always add up to `count`. */
  variants: Variant[];
}

export interface MergedOrder {
  sections: { id: string; title: string; lines: Line[] }[];
  count: number;
  total: number;
}

export const AS_PRINTED = 'wie auf der Karte';

const collator = new Intl.Collator('de');
const byText = (a: string, b: string): number => collator.compare(a, b) || (a < b ? -1 : a > b ? 1 : 0);

/** "Nr. 72 Pizza Salami, groß" */
export function titleOf(nr: number, size: Size | null): string {
  return `Nr. ${nr} ${dishByNr(nr)?.order_name ?? ''}${size ? `, ${SIZE_NAME[size]}` : ''}`;
}

const SIDES: GroupId[] = ['beilage_box', 'beilage_teller', 'beilage_veggi', 'dip'];

/** Everything about an item that the kitchen has to know besides the dish itself. */
export function describe(item: Item): string {
  const c = item.choices;
  const parts: string[] = [];
  if (c.fleisch?.length) parts.push(c.fleisch.join(' + '));
  if (c.sosse) parts.push(c.sosse.length ? `${GROUPS.sosse.label}: ${c.sosse.join(' + ')}` : GROUPS.sosse.none_label!);
  for (const id of SIDES) if (c[id]?.length) parts.push(`mit ${c[id].join(' + ')}`);
  if (c.ueberbacken?.length) parts.push(GROUPS.ueberbacken.label);
  if (c.wunsch_belag?.length) parts.push(`mit ${c.wunsch_belag.join(' + ')}`);
  if (c.extra_belag?.length) parts.push(`extra ${c.extra_belag.join(' + ')}`);
  parts.push(...item.wishes);
  // Quotation marks show where the guest's own words begin and end.
  if (item.note) parts.push(`„${item.note}“`);
  return parts.join(', ');
}

/** The same for two items exactly when the kitchen would make them the same way. */
export function variantKey(item: Item): string {
  const choices = Object.entries(item.choices)
    .filter(([id, list]) => list.length > 0 || GROUPS[id as GroupId].choose === 'one_or_more_or_none')
    .map(([id, list]) => [id, [...list].sort()] as const)
    .sort(([a], [b]) => (a < b ? -1 : 1));
  return JSON.stringify([item.nr, item.size, choices, [...item.wishes].sort(), noteKey(item.note)]);
}

/** Out of several spellings of one text: the most common, then the first in the alphabet. */
function spelling(notes: string[]): string {
  const seen = new Map<string, number>();
  for (const n of notes) seen.set(tidy(n), (seen.get(tidy(n)) ?? 0) + 1);
  return [...seen].sort(([a, n], [b, m]) => m - n || byText(a, b))[0]?.[0] ?? '';
}

/**
 * Turns everybody's items into the one order for the restaurant. Expects items
 * that went through checkItem. The sequence of the items makes no difference.
 */
export function mergeOrder(items: Item[]): MergedOrder {
  const same = new Map<string, Item[]>();
  for (const item of items) {
    const key = variantKey(item);
    same.set(key, [...(same.get(key) ?? []), item]);
  }

  const lines = new Map<string, Line>();
  for (const group of same.values()) {
    const { nr, size, choices, wishes } = group[0]!;
    const item: Item = { nr, size, choices, wishes, note: spelling(group.map((i) => i.note)) };
    const id = `${nr} ${size ?? ''}`;
    const line = lines.get(id) ?? { nr, size, title: titleOf(nr, size), count: 0, variants: [] };
    line.count += group.length;
    line.variants.push({ count: group.length, label: describe(item), item });
    lines.set(id, line);
  }

  const shown = (v: Variant): string => v.label || AS_PRINTED;
  for (const line of lines.values()) line.variants.sort((a, b) => b.count - a.count || byText(shown(a), shown(b)));
  const rank = (s: Size | null): number => (s ? SIZES.indexOf(s) : 0);
  const sorted = [...lines.values()].sort((a, b) => a.nr - b.nr || rank(a.size) - rank(b.size));

  return {
    sections: CATEGORIES.map((c) => ({ id: c.id, title: c.title, lines: sorted.filter((l) => dishByNr(l.nr)?.category === c.id) }))
      .filter((s) => s.lines.length > 0),
    count: items.length,
    total: items.reduce((sum, i) => sum + priceOf(i), 0),
  };
}

/** One entry per item again. The tests use it to prove that nothing got lost. */
export const expand = (order: MergedOrder): Item[] =>
  order.sections.flatMap((s) => s.lines.flatMap((l) => l.variants.flatMap((v) => Array.from({ length: v.count }, () => v.item))));

/**
 * The first line of a dish. With a single variant everything fits on it.
 * Otherwise it is only a heading and never shows a total: "3x", "2x" and "1x"
 * below each other read like six Döner.
 */
export function headline(line: Line): string {
  if (line.variants.length > 1) return `${line.title}:`;
  const only = line.variants[0]!.label;
  return only ? `${line.title}, ${only}` : line.title;
}

/** The lines below it, empty when there is only one variant. */
export const details = (line: Line): { count: number; label: string }[] =>
  line.variants.length === 1 ? [] : line.variants.map((v) => ({ count: v.count, label: v.label || AS_PRINTED }));

export const summary = (order: MergedOrder): string =>
  `${order.count} ${order.count === 1 ? 'Teil' : 'Teile'}, zusammen ${euro(order.total)}`;

/**
 * Plain text for WhatsApp. Indented with spaces, but nothing is lined up in columns.
 * All its counts add up to the number of items. A dish with several kinds has an
 * empty line on both sides, so that the next dish doesn't look like one more kind.
 */
export function orderText(order: MergedOrder): string {
  const several = (l: Line | undefined): boolean => !!l && l.variants.length > 1;
  const blocks = order.sections.map((s) =>
    s.title.toLocaleUpperCase('de') + s.lines.map((l, i) => {
      const gap = i > 0 && (several(l) || several(s.lines[i - 1])) ? '\n\n' : '\n';
      return gap + (several(l) ? [headline(l), ...details(l).map((v) => `   ${v.count}x ${v.label}`)].join('\n') : `${l.count}x ${headline(l)}`);
    }).join(''));
  return [...blocks, summary(order)].join('\n\n');
}
