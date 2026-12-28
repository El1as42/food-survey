import type { Size } from './menu.ts';
import { orderText, type MergedOrder } from './merge.ts';
import type { Item } from './order.ts';

/** Stands above the example wherever it can leave the page, so nobody ever cooks it. */
export const EXAMPLE_TITLE = 'Beispiel, keine echte Bestellung';

type Rest = Partial<Pick<Item, 'wishes' | 'note'>>;
const doener = (nr: 3 | 4, meat: string, sauces: string[], rest: Rest = {}): Item =>
  ({ nr, size: null, choices: { fleisch: [meat], sosse: sauces }, wishes: [], note: '', ...rest });
const box = (side: string, meat: string, sauces: string[], rest: Rest = {}): Item =>
  ({ nr: 6, size: null, choices: { beilage_box: [side], fleisch: [meat], sosse: sauces }, wishes: [], note: '', ...rest });
const veggie = (nr: 131 | 132, sauces: string[], rest: Rest = {}): Item =>
  ({ nr, size: null, choices: { sosse: sauces }, wishes: [], note: '', ...rest });
const plain = (nr: number, size: Size): Item => ({ nr, size, choices: {}, wishes: [], note: '' });

/** An invented evening, mostly Döner. Goes through the same merging as the real one. */
export const EXAMPLE: Item[] = [
  doener(3, 'Kalb', ['Kräuter', 'Knoblauch']),
  doener(3, 'Kalb', ['Kräuter', 'Knoblauch']),
  doener(3, 'Geflügel', [], { note: 'bitte halbieren' }),
  doener(4, 'Kalb', ['Kräuter', 'Knoblauch']),
  doener(4, 'Kalb', ['Kräuter', 'Knoblauch']),
  doener(4, 'Kalb', ['Kräuter', 'Knoblauch']),
  doener(4, 'Kalb', ['Chili'], { wishes: ['ohne Tomaten', 'extra scharf'] }),
  veggie(131, ['Kräuter']),
  veggie(131, ['Kräuter']),
  veggie(131, ['Kräuter'], { wishes: ['ohne Eisbergsalat'] }),
  veggie(131, ['Kräuter'], { wishes: ['ohne Eisbergsalat'] }),
  veggie(132, ['Kräuter', 'Knoblauch'], { wishes: ['ohne Zwiebeln'] }),
  veggie(132, ['Kräuter', 'Knoblauch'], { wishes: ['ohne Zwiebeln'] }),
  box('Pommes', 'Geflügel', ['Kräuter']),
  box('Pommes', 'Geflügel', ['Kräuter']),
  box('Salat', 'Kalb', ['Knoblauch'], { wishes: ['ohne Gurke'] }),
  plain(72, 'gross'),
  plain(170, 'gross'),
  plain(170, 'gross'),
];

export const exampleText = (order: MergedOrder): string => `${EXAMPLE_TITLE.toLocaleUpperCase('de')}\n\n${orderText(order)}`;
