import type { Size } from './menu.ts';
import { orderText, type MergedOrder } from './merge.ts';
import type { Item } from './order.ts';

/** Stands above the example wherever it can leave the page, so nobody ever cooks it. */
export const EXAMPLE_TITLE = 'Beispiel, keine echte Bestellung';

type Rest = Partial<Pick<Item, 'wishes' | 'note'>>;
const doener = (meat: string, sauces: string[], rest: Rest = {}): Item =>
  ({ nr: 3, size: null, choices: { fleisch: [meat], sosse: sauces }, wishes: [], note: '', ...rest });
const box = (side: string, meat: string, sauces: string[], rest: Rest = {}): Item =>
  ({ nr: 6, size: null, choices: { beilage_box: [side], fleisch: [meat], sosse: sauces }, wishes: [], note: '', ...rest });
const plain = (nr: number, size: Size): Item => ({ nr, size, choices: {}, wishes: [], note: '' });

/** An invented evening, mostly Döner and Döner Box. Goes through the same merging as the real one. */
export const EXAMPLE: Item[] = [
  doener('Kalb', ['Kräuter', 'Knoblauch']),
  doener('Kalb', ['Kräuter', 'Knoblauch']),
  doener('Kalb', ['Kräuter', 'Knoblauch']),
  doener('Geflügel', ['Kräuter']),
  doener('Geflügel', ['Kräuter']),
  doener('Geflügel', ['Kräuter'], { wishes: ['ohne Zwiebeln'] }),
  doener('Geflügel', ['Kräuter'], { wishes: ['ohne Zwiebeln'] }),
  doener('Kalb', ['Chili'], { wishes: ['ohne Tomaten', 'extra scharf'] }),
  doener('Geflügel', [], { note: 'bitte halbieren' }),
  box('Pommes', 'Geflügel', ['Kräuter']),
  box('Pommes', 'Geflügel', ['Kräuter']),
  box('Pommes', 'Geflügel', ['Kräuter']),
  box('Pommes', 'Kalb', ['Spezial', 'Chili']),
  box('Pommes', 'Kalb', ['Spezial', 'Chili']),
  box('Salat', 'Geflügel', ['Knoblauch'], { wishes: ['ohne Gurke'] }),
  box('Pommes', 'Kalb', []),
  plain(72, 'klein'),
  plain(170, 'klein'),
  plain(170, 'klein'),
];

export const exampleText = (order: MergedOrder): string => `${EXAMPLE_TITLE.toLocaleUpperCase('de')}\n\n${orderText(order)}`;
