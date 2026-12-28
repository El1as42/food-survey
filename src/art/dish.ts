import { MEATLESS, type Dish } from '../shared/menu.ts';
import { ingredientsOf, type Ingredient } from '../shared/ingredients.ts';
import { C, open, Picture, Rng, stroke, type Point } from './core.ts';
import { put, type Piece } from './pieces.ts';
import { pizzaBase, pizzaToppings } from './pizza.ts';
import { baguette, box, burger, doener, drizzle, dueruem, type Filling, type Sauce } from './bread.ts';
import { breadWedges, dip, dish as ovenDish, melted, pile, plate, pool, salad, scatter, spaghetti } from './plates.ts';
import { calzone, lahmacun, pide, rolls } from './oven.ts';
import { chiliCheese, fries, mozzaSticks, nuggets, onionRings, schnitzel, type Dip } from './fry.ts';

/** What the guest has tapped so far. Without it the picture shows the dish as printed. */
export interface Look {
  choices?: Partial<Record<string, string[]>>;
  wishes?: string[];
}

/** Names of the extra toppings on the card and the drawing they get. */
export const TOPPING: Record<string, Piece> = {
  Ananas: 'ananas', Broccoli: 'broccoli', Champignons: 'champignons', Dönerfleisch: 'doenerfleisch', Ei: 'ei',
  Geflügelfleisch: 'gefluegel', Hackfleisch: 'hackfleisch', Hirtenkäse: 'hirtenkaese', Knoblauch: 'knoblauch',
  Mais: 'mais', Mozzarella: 'mozzarella', Oliven: 'oliven', Paprika: 'paprika', Peperoni: 'peperoni',
  Putenschinken: 'schinken', Rucola: 'rucola', Salami: 'salami', Spinat: 'spinat', Thunfisch: 'thunfisch',
  Tomaten: 'tomaten', Zwiebeln: 'zwiebeln',
};

const WITHOUT: Record<string, Piece> = {
  'ohne Salat': 'salat',
  'ohne Zwiebeln': 'zwiebeln', 'ohne Tomaten': 'tomaten', 'ohne Gurke': 'gurke', 'ohne Kraut': 'kraut',
  'ohne Knoblauch': 'knoblauch', 'ohne Champignons': 'champignons', 'ohne Peperoni': 'peperoni', 'ohne Oliven': 'oliven',
  'ohne Paprika': 'paprika', 'ohne Mais': 'mais', 'ohne Ei': 'ei',
};

const SALAD_BITS: Piece[] = ['tomaten', 'gurke', 'zwiebeln'];

export function drawDish(dish: Dish, look: Look = {}): Picture {
  const pic = new Picture(dish.nr);
  const has = ingredientsOf(dish);
  const choice = (id: string): string[] | undefined => look.choices?.[id];
  const no = new Set<string>((look.wishes ?? []).map((w) => WITHOUT[w]).filter((p) => p !== undefined));
  // "mit Salat" stands for the whole mix, so without it the tomatoes and so on go too, unless the card lists them.
  const salat = has.has('salat') && !no.has('salat');
  const pieces = (order: Ingredient[]): Piece[] => order.filter((i) => has.has(i) && !no.has(i)) as Piece[];

  const meat: Piece[] = !dish.options?.includes('fleisch') || choice('fleisch')?.[0] === MEATLESS ? []
    : [choice('fleisch')?.[0] === 'Kalb' ? 'kalb' : choice('fleisch')?.[0] === 'Geflügel' ? 'gefluegel' : 'doenerfleisch'];
  const sauces: Sauce[] = (choice('sosse') as Sauce[] | undefined) ?? (/Soße/.test(dish.description) ? ['hell'] : []);

  const filling = (): Filling => {
    const other = pieces(['halloumi', 'falafel', 'gemuese', 'hirtenkaese', 'ananas', 'gouda']);
    const front = [...meat, ...other];
    return { salat, back: salat ? SALAD_BITS : has.has('gemuese') ? ['gemuese'] : [], front, sauces };
  };
  const size = /Schüler/.test(dish.name ?? '') ? 0.8 : /Super/.test(dish.name ?? '') ? 1.06 : 0.95;
  const saladHeap = (rng: Rng, cx: number, cy: number, s = 1): void => {
    for (const [x, y] of [[-26, -6], [0, -14], [26, -8], [-30, 10], [30, 10], [-10, 14], [14, 15]] as const) put(pic, rng, x % 4 ? 'salat' : 'eisbergsalat', cx + x * s, cy + y * s, { s: 1.35 * s });
    pile(pic, rng, (['kraut', ...SALAD_BITS] as Piece[]).filter((p) => !no.has(p)), 8, cx, cy + 2, 28 * s, 15 * s, 1.02, 5);
  };

  switch (dish.category) {
    case 'doener':
      if (/Box/.test(dish.name ?? '')) {
        const side = choice('beilage_box')?.[0];
        box(pic, filling(), side ? [side === 'Salat' ? 'salat' : 'pommes'] : ['salat', 'pommes'], no);
      } else doener(pic, filling(), size, no);
      break;
    case 'dueruem':
      dueruem(pic, filling(), size === 0.95 ? 0.97 : size, no);
      break;
    case 'vegetarisch':
      if (/Dürüm/.test(dish.name ?? '')) dueruem(pic, filling(), 0.97, no);
      else if (/[Tt]eller/.test(dish.name ?? '')) platter();
      else doener(pic, filling(), size, no);
      break;
    case 'doenerteller':
      platter();
      break;
    case 'spaghetti':
    case 'penne':
      pasta();
      break;
    case 'auflaeufe':
      gratin();
      break;
    case 'pizza': {
      pizzaBase(pic);
      const card = pieces(['mozzarella', 'spinat', 'schinken', 'salami', 'thunfisch', 'doenerfleisch', 'gefluegel', 'hackfleisch', 'champignons', 'tomaten', 'broccoli', 'zwiebeln', 'paprika', 'peperoni', 'ananas', 'ei', 'hirtenkaese', 'rucola', 'oliven', 'mais', 'knoblauch', 'curry', 'gewuerze']);
      if (has.has('vierkaese')) card.push('mozzarella', 'gouda', 'hirtenkaese', 'kaese');
      const extra = [...(choice('extra_belag') ?? []), ...(choice('wunsch_belag') ?? [])].map((t) => TOPPING[t]!).filter((p) => !no.has(p));
      pizzaToppings(pic, card, extra);
      break;
    }
    case 'calzone':
      calzone(pic, pieces(['doenerfleisch', 'gefluegel', 'kalb', 'schinken', 'salami', 'ananas', 'champignons', 'tomaten', 'hirtenkaese', 'peperoni', 'paprika', 'zwiebeln', 'mozzarella', 'gouda', 'knoblauch']),
        /Napolisoße|Fleischsoße/.test(dish.description) ? 'rot' : /Tzatziki/.test(dish.description) ? 'weiss' : null);
      break;
    case 'pizzabroetchen':
      rolls(pic, pieces(['schinken', 'salami', 'doenerfleisch']));
      break;
    case 'salate': {
      const n: Partial<Record<Piece, number>> = { tomaten: 6, gurke: 6, kraut: 4, hirtenkaese: 8, peperoni: 4, mais: 6, oliven: 6, gefluegel: 7, kalb: 5, ananas: 7, zwiebeln: 5, ei: 5, thunfisch: 9, schinken: 7, gouda: 6, mozzarella: 8 };
      const list = pieces(['tomaten', 'gurke', 'kraut', 'gefluegel', 'kalb', 'thunfisch', 'schinken', 'mozzarella', 'ananas', 'ei', 'zwiebeln', 'peperoni', 'mais', 'oliven', 'gouda']);
      // "Käse" on a Hirtensalat or Bauernsalat is the white one, only 151 says Gouda.
      const cheese = list.map((p): Piece => (p === 'gouda' && !/Gouda/.test(dish.description) ? 'hirtenkaese' : p));
      if (dish.nr === 152) Object.assign(n, { tomaten: 17, mozzarella: 12, oliven: 9 });
      salad(pic, has.has('eisbergsalat') ? 'eisbergsalat' : null, cheese, (p) => Math.round((n[p] ?? 5) * (list.length > 7 ? 0.72 : 1)));
      break;
    }
    case 'pide':
      pide(pic, has.has('gemuese') ? (['gemuese', 'hirtenkaese', 'paprika'] as Piece[]).filter((p) => !no.has(p))
        : pieces(['doenerfleisch', 'gefluegel', 'hackfleisch', 'schinken', 'spinat', 'ei', 'champignons', 'mozzarella', 'paprika', 'peperoni', 'broccoli', 'ananas', 'hirtenkaese', 'curry']),
        has.has('gouda') || has.has('mozzarella'), salat ? (['tomaten', 'gurke', 'kraut'] as Piece[]).filter((p) => !no.has(p)) : []);
      break;
    case 'lahmacun':
      lahmacun(pic, pieces(['hackfleisch', 'petersilie', 'paprika', 'knoblauch']),
        [...pieces(['tomaten', 'zwiebeln', 'doenerfleisch']), ...(['gurke', 'kraut'] as Piece[]).filter((p) => salat && !no.has(p))], has.has('hackfleisch'), salat, sauces);
      break;
    case 'baguettes':
      baguette(pic, pieces(['salami', 'schinken', 'thunfisch', 'doenerfleisch', 'ei', 'tomaten', 'gurke', 'zwiebeln']), choice('sosse') ? sauces : ['hell'], no);
      break;
    case 'fastfood':
      fastfood();
      break;
  }
  return pic;

  function platter(): void {
    const rng = new Rng(dish.nr);
    plate(pic, rng);
    const side = choice('beilage_teller')?.[0], veg = choice('beilage_veggi')?.[0];
    if (dish.options?.includes('beilage_teller')) {
      if (side !== 'Nudeln') pile(pic, rng, ['pommes'], side ? 20 : 12, side ? 82 : 64, 62, side ? 44 : 32, 22, 1, 12);
      if (side !== 'Pommes') pile(pic, rng, ['penne'], side ? 15 : 8, side ? 84 : 114, side ? 62 : 54, side ? 42 : 26, side ? 22 : 16, 1, 10);
    }
    if (has.has('fladenbrot')) breadWedges(pic, rng, 78, 56);
    if (salat) saladHeap(rng, 168, 76);
    const other = pieces(['gemuese', 'halloumi', 'falafel', 'hirtenkaese', 'ananas']).filter((p) => !(veg && (p === 'halloumi' || p === 'gemuese')) || (veg === 'Halloumi') === (p === 'halloumi'));
    const only = !salat && other.length === 0;
    if (!meat.length) {
      // Vegetarian plates: the main thing goes where the meat would be.
      if (salat) pile(pic, rng, other, 12, 98, 122, 56, 26, 1.35, 12);
      else if (other.length > 1) { pile(pic, rng, [other[0]!], 12, 164, 84, 36, 28, 1.3, 10); pile(pic, rng, [other[1]!], 9, 94, 124, 46, 24, 1.35, 10); }
      else pile(pic, rng, other, 20, 128, 108, 66, 38, 1.35, 14);
    } else if (only) pile(pic, rng, meat, 30, 134, 108, 66, 38, 1.35, 20);
    else {
      if (other.includes('gemuese')) pile(pic, rng, ['gemuese'], 13, 166, 82, 36, 26, 1.3, 10);
      pile(pic, rng, meat, 19, 92, 118, 58, 28, 1.3, 16);
      const small = other.filter((p) => p !== 'gemuese');
      if (small.length) pile(pic, rng, small, small[0] === 'halloumi' ? 6 : 8, 158, 132, 34, 17, small[0] === 'halloumi' ? 1.3 : 1.35, 6);
    }
    const [sx, sy] = only || (!salat && other.length === 1 && !meat.length) ? [112, 98] : [72, 108];
    sauces.slice(0, 3).forEach((s, i) => drizzle(pic, rng, [[0, 6], [14, -10], [28, 7], [42, -10], [56, 7]].map(([x, y]): Point => [sx! + x!, sy! + y! + i * 12]), s, 6.5));
  }

  function pasta(): void {
    const rng = new Rng(dish.nr);
    plate(pic, rng);
    const t = dish.description;
    const [fill, edge] = /Fleischsahne/.test(t) ? ['#d99a66', '#b87645'] : /Tomatensahne/.test(t) ? ['#ec8a57', '#c9653a'] : /Tomatensoße/.test(t) ? [C.sauce, C.sauceDark]
      : /Curry/.test(t) ? ['#f6cf5a', '#d9a52e'] : [C.cream, '#dcc79c'];
    if (dish.category === 'spaghetti') {
      spaghetti(pic, rng, 120, 98, 82, 60);
      pool(pic, rng, 120, 94, 52, 36, fill!, edge!);
      for (let i = 0; i < 6; i++) {
        // A few strands on top of the sauce
        const a = rng.range(0, 6.28), at = (t: number, q: number): Point => [120 + Math.cos(a + t) * 40 * q, 93 + Math.sin(a + t) * 26 * q];
        const l = open([at(0, 1.05), at(0.7, 0.8), at(1.5, 0.75), at(2.2, 1)]);
        pic.add(stroke(l, '#7a3b1c', 6.6), stroke(l, i % 2 ? '#fbe5a6' : '#f3cf7c', 4));
      }
    } else {
      pool(pic, rng, 120, 100, 82, 60, fill!, edge!);
      pile(pic, rng, ['penne'], 24, 120, 104, 70, 46, 1.12, 12);
      pool(pic, rng, 120, 90, 34, 21, fill!, edge!);
    }
    const list = pieces(['schinken', 'salami', 'hackfleisch', 'doenerfleisch', 'gefluegel', 'thunfisch', 'champignons', 'tomaten', 'ei', 'zwiebeln', 'knoblauch', 'curry']);
    if (has.has('vierkaese')) list.push('mozzarella', 'gouda', 'hirtenkaese', 'kaese');
    const n: Partial<Record<Piece, number>> = { hackfleisch: 11, ei: 3, knoblauch: 4, tomaten: 4, zwiebeln: 4, curry: 6, mozzarella: 3 };
    if (list.length) scatter(pic, rng, list, (p) => Math.max(3, Math.round((n[p] ?? 6) * Math.min(1, 3.2 / list.length + 0.2))), 120, 93, 60, 40, 1.02);
    if (choice('ueberbacken')?.length) { melted(pic, rng, 120, 94, 72, 50, 13); pic.shown.add('gouda'); }
  }

  function gratin(): void {
    const rng = new Rng(dish.nr);
    const t = dish.description;
    const [fill, edge] = /Tomatensahne/.test(t) ? ['#ec8a57', '#c9653a'] : /Tomatensoße/.test(t) ? [C.sauce, C.sauceDark] : ['#fbeecb', '#dcc79c'];
    ovenDish(pic, rng, fill!, edge!, (cx, cy, rx, ry) => {
      const base: Piece = has.has('fladenbrot') ? 'fladenbrot' : 'penne';
      scatter(pic, rng, [base], () => (base === 'penne' ? 17 : 15), cx, cy, rx, ry, 1.02);
      melted(pic, rng, cx, cy, rx, ry, 9);
      const list = pieces(['doenerfleisch', 'gefluegel', 'hackfleisch', 'schinken', 'spinat', 'broccoli', 'champignons', 'tomaten', 'ananas', 'paprika', 'peperoni', 'zwiebeln']);
      scatter(pic, rng, list, (p) => Math.max(3, Math.round((p === 'hackfleisch' ? 13 : 9) * Math.min(1, 2.4 / list.length + 0.1))), cx, cy - 2, rx * 0.94, ry * 0.9, 1.05);
      if (/Knoblauchsoße/.test(t)) drizzle(pic, rng, [[64, 96], [82, 80], [100, 98], [120, 80], [140, 98], [160, 80], [178, 96]], 'Knoblauch', 6);
    });
    pic.shown.add('gouda');
  }

  function fastfood(): void {
    const chosen = choice('dip') as Dip[] | undefined;
    const both: Dip[] = (['Mayo', 'Ketchup'] as Dip[]).filter((d) => !look.wishes?.includes(`ohne ${d}`));
    const greens = salat ? (rng: Rng): void => saladHeap(rng, 74, 58, 0.86) : null;
    switch (dish.nr) {
      case 170: return fries(pic, both);
      case 171: case 172: return burger(pic, false, dish.nr === 172, no);
      case 173: case 174: return burger(pic, true, dish.nr === 174, no);
      case 175: return nuggets(pic, 10, false, chosen ?? both);
      case 176: return nuggets(pic, 8, true, chosen ?? both);
      case 177: return schnitzel(pic, null, (rng) => dip(pic, rng, 206, 132, 22, C.cream, C.creamDark), greens);
      case 178: return schnitzel(pic, 'pilze', null, greens);
      case 179: return chiliCheese(pic);
      case 180: return onionRings(pic);
      case 181: return mozzaSticks(pic);
    }
  }
}
