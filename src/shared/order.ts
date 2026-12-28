import { dishByNr, GROUPS, sizesOf, valuesOf, type Dish, type GroupId, type Size } from './menu.ts';
import { LIMITS, tooExpensive, tooManyItems } from './limits.ts';
import { CONTRADICTS, wishesFor } from './wishes.ts';

/** One thing somebody wants to eat. */
export interface Item {
  nr: number;
  size: Size | null;
  /**
   * What was chosen per option group. A group that is missing has not been
   * answered yet. An empty list is an answer too: "ohne Soße".
   */
  choices: Partial<Record<GroupId, string[]>>;
  /** Tapped wishes. */
  wishes: string[];
  /** Free text, word for word. */
  note: string;
}

export const NOTE_MAX = 120;
/** The value stored for a yes/no group that is switched on. */
export const YES = 'ja';

export type Problem = { ok: false; message: string; missing?: GroupId | 'size' };
export type Checked<T> = { ok: true; value: T } | Problem;

const bad = (message: string, missing?: GroupId | 'size'): Problem => (missing ? { ok: false, message, missing } : { ok: false, message });

export const tidy = (s: string): string => s.normalize('NFC').replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, ' ').replace(/\s+/g, ' ').trim();
/** Two free texts are the same wish when this is equal. Nothing smarter than that. */
export const noteKey = (s: string): string => tidy(s).toLocaleLowerCase('de');

const isObject = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const isStrings = (x: unknown): x is string[] => Array.isArray(x) && x.every((v) => typeof v === 'string');

const ASK: Partial<Record<GroupId | 'size', string>> = {
  size: 'Welche Größe willst du?',
  fleisch: 'Welches Fleisch willst du?',
  sosse: 'Welche Soße willst du?',
  dip: 'Welchen Dip willst du?',
  wunsch_belag: 'Was soll auf deine Pizza?',
};
export const askFor = (g: GroupId | 'size'): string => ASK[g] ?? 'Was willst du dazu?';

/**
 * Checks one item against the menu and brings it into one fixed form, so the
 * order in which things were tapped no longer matters. Used by the page and,
 * as the version that counts, by the server.
 */
export function checkItem(input: unknown): Checked<Item> {
  if (!isObject(input)) return bad('Das kenne ich nicht.');
  const dish = typeof input.nr === 'number' ? dishByNr(input.nr) : undefined;
  if (!dish) return bad('Das Gericht gibt es nicht.');
  const known = new Set(['nr', 'size', 'choices', 'wishes', 'note']);
  if (Object.keys(input).some((k) => !known.has(k))) return bad('Das kenne ich nicht.');

  const sizes = sizesOf(dish);
  const size = (input.size ?? null) as Size | null;
  if (sizes.length === 0 ? size !== null : size !== null && !sizes.includes(size)) return bad('Die Größe gibt es nicht.');
  if (sizes.length > 0 && size === null) return bad(askFor('size'), 'size');

  const given = input.choices ?? {};
  if (!isObject(given)) return bad('Das kenne ich nicht.');
  const groups = dish.options ?? [];
  if (Object.keys(given).some((k) => !groups.includes(k as GroupId))) return bad('Die Auswahl passt nicht zum Gericht.');

  const choices: Item['choices'] = {};
  for (const id of groups) {
    const group = GROUPS[id], picked = given[id];
    if (picked !== undefined && !isStrings(picked)) return bad('Die Auswahl passt nicht zum Gericht.');
    const allowed = group.choose === 'yes_no' ? [YES] : valuesOf(dish, id);
    if (picked && (new Set(picked).size !== picked.length || picked.some((v) => !allowed.includes(v)))) return bad('Die Auswahl passt nicht zum Gericht.');
    const list = allowed.filter((v) => picked?.includes(v));
    switch (group.choose) {
      case 'one':
        if (list.length > 1) return bad('Die Auswahl passt nicht zum Gericht.');
        if (list.length === 0) return bad(askFor(id), id);
        choices[id] = list;
        break;
      case 'one_or_more_or_none':
        if (picked === undefined) return bad(askFor(id), id);
        choices[id] = list;
        break;
      case 'at_least_one':
        if (list.length === 0) return bad(askFor(id), id);
        if (group.max && list.length > group.max) return bad(`Such dir höchstens ${group.max} aus.`, id);
        choices[id] = list;
        break;
      default:
        // Optional groups are left out when nothing is picked.
        if (list.length) choices[id] = list;
    }
  }

  let tapped = input.wishes ?? [];
  if (input.note !== undefined && typeof input.note !== 'string') return bad('Das kenne ich nicht.');
  let note = tidy((input.note as string | undefined) ?? '');
  if ([...note].length > NOTE_MAX) return bad('Der Text ist zu lang. Fass dich etwas kürzer.');
  // Most dishes are ordered without any wish, then there is nothing to look up.
  const offered = note || !isStrings(tapped) || tapped.length ? wishesFor(dish) : [];
  // Was offered for a few minutes. A page still open may send it, then it stays word for word.
  if (isStrings(tapped) && tapped.includes('ohne Salat') && offered.includes('ohne Eisbergsalat')) {
    tapped = tapped.filter((w) => w !== 'ohne Salat');
    note = note ? `${note}, ohne Salat` : 'ohne Salat';
  }
  if (!isStrings(tapped) || tapped.some((w) => !offered.includes(w))) return bad('Den Wunsch gibt es bei dem Gericht nicht.');
  // Somebody typed exactly what could have been tapped. That is the same wish.
  const typed = note ? offered.find((w) => noteKey(w) === noteKey(note)) : undefined;
  if (typed) note = '';
  const picked = tapped;
  const wishes = offered.filter((w) => picked.includes(w) || w === typed);

  const extras = [...(choices.extra_belag ?? []), ...(choices.wunsch_belag ?? [])];
  const clash = extras.find((x) => wishes.includes(CONTRADICTS[x] ?? ''));
  if (clash) return bad(`Erst extra ${clash} und dann ohne, das passt nicht zusammen.`);

  return { ok: true, value: { nr: dish.nr, size, choices, wishes, note } };
}

/** Price of a dish without extras. */
export const basePrice = (dish: Dish, size: Size | null): number => dish.price ?? dish.prices?.[size ?? 'gross'] ?? 0;

/** Price in cents, including everything that costs extra. Never taken from the client. */
export function priceOf(item: Pick<Item, 'nr' | 'size' | 'choices'>): number {
  const dish = dishByNr(item.nr);
  if (!dish) throw new Error(`Unknown dish ${item.nr}`);
  let cents = basePrice(dish, item.size);
  for (const id of dish.options ?? []) {
    const group = GROUPS[id], n = item.choices[id]?.length ?? 0;
    if (group.surcharge && n) cents += group.surcharge;
    if (group.surcharge_each_by_size && n) cents += n * group.surcharge_each_by_size[item.size ?? 'gross'];
  }
  return cents;
}

export const totalOf = (items: Item[]): number => items.reduce((sum, i) => sum + priceOf(i), 0);

/** The message for an order that is too big, or null when it fits. */
export function overLimit(items: Item[]): string | null {
  if (items.length > LIMITS.items) return tooManyItems();
  if (totalOf(items) > LIMITS.total) return tooExpensive();
  return null;
}

export function checkOrder(input: unknown): Checked<Item[]> {
  if (!Array.isArray(input) || input.length === 0) return bad('Da ist noch nichts drin.');
  // Stops before a huge list is checked piece by piece.
  if (input.length > LIMITS.items) return bad(tooManyItems());
  const items: Item[] = [];
  for (const one of input) {
    const item = checkItem(one);
    if (!item.ok) return item;
    items.push(item.value);
  }
  const over = overLimit(items);
  return over ? bad(over) : { ok: true, value: items };
}
