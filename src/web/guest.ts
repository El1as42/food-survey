import { drawDish } from '../art/dish.ts';
import type { Evening, GuestState } from '../shared/api.ts';
import { cleanCode } from '../shared/codes.ts';
import { deadlineText } from '../shared/deadline.ts';
import { LIMITS } from '../shared/limits.ts';
import { describe } from '../shared/merge.ts';
import { CATEGORIES, DISHES, dishByNr, GROUPS, MEAT_OPTIONAL, MEATLESS, SIZE_NAME, sizesOf, valuesOf, VEGGIE, VEGGIE_KINDS, WITH_MEAT, type Dish, type GroupId, type Size } from '../shared/menu.ts';
import { euro } from '../shared/money.ts';
import { basePrice, checkItem, NOTE_MAX, overLimit, priceOf, totalOf, YES, type Item } from '../shared/order.ts';
import { START } from '../shared/texts.ts';
import { CONTRADICTS, wishesFor } from '../shared/wishes.ts';
import { copyButton, h, icon, type Child } from './dom.ts';
import { ask, cleanAddress, codeFromAddress } from './net.ts';
import { haystack, matches } from './search.ts';

declare const ART: string;

/** A dish that is being put together in the sheet. */
interface Pick {
  nr: number;
  size: Size | null;
  choices: Partial<Record<GroupId, string[]>>;
  wishes: string[];
  note: string;
  /** Position in the order when an item is being changed. */
  index: number | null;
  /** The dish on the other side of the switch between meat and vegetarian, to come back to. */
  other?: number;
}

interface Draft { rev: number; items: Item[]; pick: Pick | null; choosing: boolean }

const app = document.getElementById('app')!;
let me: GuestState;
let items: Item[] = [];
let pick: Pick | null = null;
/** True while somebody is on the menu although an order has already been saved. */
let choosing = false;

const picture = (nr: number): string => `${ART}/${nr}.webp`;
const drawn = (d: Dish, look: { choices: Item['choices']; wishes: string[] }): string => `data:image/svg+xml,${encodeURIComponent(drawDish(d, look).toString())}`;
const pricedFrom = (d: Dish): string => {
  const sizes = sizesOf(d), low = euro(Math.min(...(sizes.length ? sizes.map((s) => basePrice(d, s)) : [basePrice(d, null)])));
  return sizes.length > 1 ? `ab ${low}` : low;
};
const same = (a: Item[], b: Item[]): boolean => JSON.stringify(a) === JSON.stringify(b);
const savedItems = (): Item[] => me.order?.items ?? [];

// ------------------------------------------------------------------ draft
// Everything that has been tapped is kept on the phone until it is saved, so a
// reload loses nothing, not even a dish that is only half put together.

const draftKey = (): string => `essen.${me.id}`;

function keep(): void {
  try {
    const draft: Draft = { rev: me.rev, items, pick, choosing };
    localStorage.setItem(draftKey(), JSON.stringify(draft));
  } catch { /* Private mode without storage. The page works anyway. */ }
}

function restore(): void {
  items = savedItems();
  pick = null;
  choosing = false;
  try {
    const d = JSON.parse(localStorage.getItem(draftKey()) ?? 'null') as Draft | null;
    // An older draft would undo what was saved on another device.
    if (!d || d.rev !== me.rev || !me.open) return;
    items = d.items.flatMap((i) => { const r = checkItem(i); return r.ok ? [r.value] : []; });
    pick = d.pick && dishByNr(d.pick.nr) ? d.pick : null;
    // Whoever only looked around finds their order again, not the menu.
    choosing = d.choosing && (!!pick || !same(items, savedItems()));
  } catch { /* Unreadable draft, start fresh. */ }
}

// ------------------------------------------------------------------ sheet
// One dialog for everything that slides up. While it is open there is one extra
// entry in the history, so the back button of the phone closes it.

const sheet = h('dialog', { class: 'sheet' });
document.body.append(sheet);
let whenClosed: (() => void) | null = null;

function openSheet(content: Child[], label: string, kind: string, closed: (() => void) | null = null): void {
  sheet.className = `sheet ${kind}`;
  sheet.setAttribute('aria-label', label);
  sheet.replaceChildren(h('button', { class: 'x', type: 'button', 'aria-label': 'Schließen', onclick: closeSheet }, icon('close')), h('div', { class: 'in', tabindex: -1, autofocus: true }, content));
  whenClosed = closed;
  if (!sheet.open) {
    sheet.showModal();
    document.documentElement.classList.add('locked');
    if (!history.state?.sheet) history.pushState({ sheet: true }, '');
  }
}

function sheetIsClosed(): void {
  sheet.close();
  sheet.replaceChildren();
  document.documentElement.classList.remove('locked');
  const then = whenClosed;
  whenClosed = null;
  then?.();
}

function closeSheet(): void {
  if (!sheet.open) return;
  sheetIsClosed();
  if (history.state?.sheet) history.back();
}

window.addEventListener('popstate', () => { if (sheet.open && !history.state?.sheet) sheetIsClosed(); });
sheet.addEventListener('cancel', (e) => { e.preventDefault(); closeSheet(); });
sheet.addEventListener('click', (e) => { if (e.target === sheet) closeSheet(); });

// ------------------------------------------------------------------ login

const BACK = 'Zurück zu deiner Bestellung';

/** The first page of the shared link, and the same again for the next name in this browser. */
function showJoin(now?: Evening, another = false): void {
  document.body.classList.remove('has-bar');
  if (sheet.open) closeSheet();
  document.title = now?.title ?? START;
  const input = h('input', { class: 'plain', id: 'name', name: 'name', autocomplete: another ? 'off' : 'given-name', autocapitalize: 'words', spellcheck: 'false', enterkeyhint: 'go', maxlength: 40, 'aria-describedby': 'name-error' });
  const message = h('p', { class: 'error', id: 'name-error', role: 'alert' });
  const button = h('button', { class: 'main', type: 'submit' }, 'Los');
  const shut = now && !now.open;
  const toCode = (): HTMLElement => h('button', { class: 'second', type: 'button', onclick: () => { showLogin(); scrollTo(0, 0); } }, 'Code eingeben');
  // Two ways in: a name makes a new order, a code leads back to one that exists.
  const back = !another && h('div', { class: 'back' }, h('p', {}, h('b', {}, 'Schon bestellt?'), ' Mit deinem Code kommst du wieder an deine Bestellung.'), toCode());
  const choice = h('div', {});
  app.replaceChildren(h('main', { class: 'login' },
    h('img', { src: '/icon.svg', alt: '', width: 240, height: 200 }),
    now && h('p', { class: 'which' }, now.title),
    h('h1', {}, shut ? (now.late ? 'Die Zeit ist um.' : 'Die Bestellung ist raus.') : another ? 'Für wen noch?' : START),
    shut ? h('p', { class: 'quiet' }, now.late ? 'Schreib mir schnell, vielleicht geht noch was.' : 'Hier geht leider nichts mehr.')
      : [
        h('form', {
          onsubmit: async (e: Event) => {
            e.preventDefault();
            if (button.disabled) return;
            if (!input.value.trim()) { message.textContent = 'Schreib erst einen Namen rein.'; input.focus(); return; }
            button.disabled = true;
            const r = await ask<GuestState>('POST', 'join', { name: input.value });
            button.disabled = false;
            if (r.ok) { enter(r.data); scrollTo(0, 0); return; }
            message.textContent = r.error;
            // Right where the question "is that you?" is asked, instead of further down.
            const taken = r.reason === 'taken';
            choice.replaceChildren(...(taken ? [toCode()] : []));
            if (back) back.hidden = taken;
          },
        }, h('label', { for: 'name' }, another ? 'Name' : 'Neu hier? Wie heißt du?'), input, message, choice, button),
        now?.closesAt && h('p', { class: 'quiet' }, `Bestellen geht bis ${deadlineText(now.closesAt)}.`),
      ],
    another ? h('button', { class: 'link', type: 'button', onclick: () => enter(me) }, 'Doch nicht') : back));
}

/** For the personal link or its code, when somebody comes back in another browser. */
function showLogin(error = '', code = ''): void {
  document.body.classList.remove('has-bar');
  if (sheet.open) closeSheet();
  document.title = BACK;
  const input = h('input', {
    id: 'code', name: 'code', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', enterkeyhint: 'go',
    maxlength: 20, value: code, 'aria-describedby': 'code-error',
  });
  const message = h('p', { class: 'error', id: 'code-error', role: 'alert' }, error);
  app.replaceChildren(h('main', { class: 'login' },
    h('img', { src: '/icon.svg', alt: '', width: 240, height: 200 }),
    h('h1', {}, BACK),
    h('form', {
      onsubmit: async (e: Event) => {
        e.preventDefault();
        if (!cleanCode(input.value)) { message.textContent = 'Gib erst deinen Code ein.'; input.focus(); return; }
        await login(input.value);
      },
    },
    h('label', { for: 'code' }, 'Dein Code'), input, message,
    h('button', { class: 'main', type: 'submit' }, 'Los')),
    h('p', { class: 'quiet' }, 'Der Code stand nach dem Bestellen auf der Seite. Findest du ihn nicht mehr, schreib mir kurz.'),
    h('button', { class: 'link', type: 'button', onclick: () => { cleanAddress(); void start(); } }, me ? 'Doch nicht' : 'Ich bin neu hier')));
}

async function login(code: string): Promise<void> {
  const r = await ask<GuestState>('POST', 'login', { code });
  if (!r.ok) {
    // Without a network the code stays in the address, so a reload can use it.
    if (r.reason !== 'offline') cleanAddress();
    showLogin(r.error, cleanCode(code));
    return;
  }
  cleanAddress();
  enter(r.data);
}

function enter(state: GuestState): void {
  if (sheet.open) closeSheet();
  me = state;
  watchDeadline();
  restore();
  render();
  if (pick) openPick(pick);
}

async function start(): Promise<void> {
  const code = codeFromAddress();
  if (cleanCode(code)) return login(code);
  const r = await ask<GuestState>('GET', 'me');
  if (r.ok) return enter(r.data);
  if (r.reason === 'login') return showJoin(r.evening);
  app.replaceChildren(h('main', { class: 'login' }, h('p', { class: 'error', role: 'alert' }, r.error), h('button', { class: 'main', type: 'button', onclick: start }, 'Nochmal')));
}

/** Somebody opened another code in this tab while the page was still there. */
window.addEventListener('hashchange', () => { if (cleanCode(codeFromAddress())) void start(); });

/** Coming back from WhatsApp: ordering may be closed by now, or another code may have been opened. */
async function refresh(): Promise<void> {
  // Nothing to refresh on the first page, and typing a name must not be interrupted.
  if (document.visibilityState !== 'visible' || !me || app.querySelector('.login')) return;
  const r = await ask<GuestState>('GET', 'me');
  if (!r.ok) { if (r.reason === 'login') showJoin(r.evening); return; }
  const now = r.data;
  if (now.id !== me.id || now.rev !== me.rev || now.open !== me.open || now.late !== me.late) enter(now);
  else if (JSON.stringify(now) !== JSON.stringify(me)) { me = now; watchDeadline(); if (!sheet.open) render(); }
}
document.addEventListener('visibilitychange', refresh);

let alarm = 0;
/** Looks again when the deadline is over. The server decides, so a phone with a wrong clock does no harm. */
function watchDeadline(): void {
  clearTimeout(alarm);
  if (!me.open || !me.closesAt) return;
  const wait = Math.min(Math.max(me.closesAt - Date.now() + 1000, 20_000), 86_400_000);
  alarm = window.setTimeout(async () => { await refresh(); watchDeadline(); }, wait);
}

async function switchTo(id: number): Promise<void> {
  const r = await ask<GuestState>('POST', 'switch', { id });
  if (r.ok) { enter(r.data); scrollTo(0, 0); } else void start();
}

// ------------------------------------------------------------------ pages

function render(): void {
  document.body.classList.remove('has-bar');
  document.title = me.title;
  if (!me.open) showClosed();
  else if (me.order && !choosing && same(items, savedItems())) showDone();
  else showMenu();
}

/** With several names in one browser, one tap leads from one to the other. */
const mine = (): Child => me.mine.length > 1 && h('div', { class: 'mine', role: 'group', 'aria-label': 'Namen auf diesem Handy' },
  me.mine.map((p) => h('button', { type: 'button', 'aria-pressed': p.id === me.id ? 'true' : 'false', onclick: () => { if (p.id !== me.id) void switchTo(p.id); } }, p.name)));
const head = (...more: Child[]): HTMLElement => h('header', { class: 'top' }, h('div', { class: 'wrap' }, mine(), h('p', { class: 'evening' }, me.title), more));

/** One item the way it was ordered, with everything that was chosen. */
/** Above the name, because "3 Döner" reads like three of them. */
const nrTag = (nr: number): HTMLElement => h('span', { class: 'nr' }, `Nr. ${nr}`);

function itemRow(item: Item, ...more: Child[]): HTMLElement {
  const dish = dishByNr(item.nr)!;
  const what = describe(item);
  return h('li', { class: 'item' },
    h('img', { src: drawn(dish, item), alt: '', width: 72, height: 60 }),
    h('div', { class: 'text' },
      h('p', { class: 'name' }, nrTag(item.nr), dish.order_name, item.size && sizesOf(dish).length > 1 ? `, ${SIZE_NAME[item.size]}` : ''),
      what && h('p', { class: 'what' }, what),
      more),
    h('p', { class: 'price' }, euro(priceOf(item))));
}

const sumRow = (list: Item[]): HTMLElement => h('p', { class: 'sum' }, h('span', {}, 'Zusammen'), h('b', {}, euro(totalOf(list))));

/** Without the cookie, the code is the only way back. So everybody gets to see it once they have ordered. */
const codeBox = (): Child => me.code && h('div', { class: 'share' },
  h('p', {}, me.mine.length > 1 ? `Code für ${me.name}` : 'Dein Code'),
  h('div', { class: 'row' }, h('b', { class: 'big' }, me.code), copyButton('Code kopieren', () => me.code)),
  h('p', { class: 'help' }, 'Schreib ihn dir auf oder mach einen Screenshot. Damit kommst du auch auf einem anderen Handy oder in einem anderen Browser wieder an diese Bestellung.'));

function showDone(): void {
  const order = me.order!;
  app.replaceChildren(
    head(h('h1', {}, order.eating ? 'Ist notiert.' : 'Alles klar, du isst nicht mit.'),
      h('p', { class: 'deadline' }, order.eating
        ? (me.closesAt ? `Du kannst es noch bis ${deadlineText(me.closesAt)} ändern.` : 'Du kannst es noch ändern, bis wir bestellen.')
        : (me.closesAt ? `Falls du doch Hunger kriegst, geht das noch bis ${deadlineText(me.closesAt)}.` : 'Falls du doch Hunger kriegst, such dir einfach was aus.'))),
    h('main', { class: 'wrap done' },
      order.eating && [h('h2', {}, `Das hast du bestellt, ${me.name}:`), h('ul', { class: 'items' }, order.items.map((i) => itemRow(i))), sumRow(order.items)],
      codeBox(),
      h('button', { class: 'main', type: 'button', onclick: () => { choosing = true; keep(); render(); scrollTo(0, 0); } }, order.eating ? 'Ändern' : 'Doch was essen'),
      order.eating && h('button', { class: 'link', type: 'button', onclick: askNotEating }, 'Ich esse doch nicht mit'),
      me.mine.length < LIMITS.names && h('button', { class: 'second more', type: 'button', onclick: () => { showJoin(me, true); scrollTo(0, 0); } }, 'Für noch jemanden bestellen')));
}

function showClosed(): void {
  const order = me.order;
  const eating = !!order?.eating;
  app.replaceChildren(
    head(h('h1', {}, me.late ? 'Die Zeit ist um.' : 'Die Bestellung ist raus.')),
    h('main', { class: 'wrap done' },
      h('h2', {}, eating ? 'Das hier hast du genommen:' : order ? 'Du wolltest nichts essen.' : 'Von dir war leider nichts dabei.'),
      !order && me.late && h('p', {}, 'Schreib mir schnell, vielleicht geht noch was.'),
      eating && [h('ul', { class: 'items' }, order!.items.map((i) => itemRow(i))), sumRow(order!.items)]));
}

// ------------------------------------------------------------------ menu

const hays = new Map(DISHES.map((d) => [d.nr, haystack(d)]));
let query = '';
let veggie = false;
let cart: HTMLElement, bar: HTMLElement;

const veggieTag = (d: Dish): Child =>
  d.vegetarian === 'marked' ? h('span', { class: 'tag green' }, 'vegetarisch')
    : d.vegetarian === 'by_ingredients' ? h('span', { class: 'tag' }, 'laut Zutaten ohne Fleisch')
      : MEAT_OPTIONAL.has(d.nr) ? h('span', { class: 'tag' }, 'mit oder ohne Fleisch') : null;

/** Some names already list everything, then the ingredients would be there twice. */
const ingredients = (d: Dish): string => (d.order_name.includes(d.description) ? '' : d.description);

function dishRow(d: Dish): HTMLElement {
  const error = h('p', { class: 'error', role: 'alert' });
  const row = h('li', { class: 'dish', 'data-nr': d.nr },
    h('button', { class: 'open', type: 'button', onclick: () => { clearErrors(); openDish(d); } },
      h('img', { src: picture(d.nr), alt: '', width: 96, height: 80, loading: 'lazy', decoding: 'async' }),
      h('span', { class: 'text' },
        h('span', { class: 'name' }, nrTag(d.nr), d.order_name),
        ingredients(d) && h('span', { class: 'what' }, ingredients(d)),
        veggieTag(d),
        h('span', { class: 'price' }, pricedFrom(d)))),
    h('button', { class: 'add', type: 'button', 'aria-label': `${d.order_name} dazunehmen`, onclick: () => quickAdd(d, error) }, icon('plus')),
    error);
  return row;
}

function clearErrors(): void {
  for (const e of app.querySelectorAll('.dish .error')) e.textContent = '';
}

/** The plus: straight into the order when there is nothing to decide, otherwise it opens the sheet. */
function quickAdd(d: Dish, error: HTMLElement): void {
  clearErrors();
  const ready = checkItem({ nr: d.nr, size: sizesOf(d).length === 1 ? sizesOf(d)[0] : null });
  // With a full order there is no point in choosing sauces first.
  const cheapest: Item = { nr: d.nr, size: sizesOf(d)[0] ?? null, choices: {}, wishes: [], note: '' };
  const over = overLimit([...items, ready.ok ? ready.value : cheapest]);
  if (over) { error.textContent = over; return; }
  if (!ready.ok) return openDish(d);
  items = [...items, ready.value];
  changed();
}

function changed(): void {
  choosing = true;
  keep();
  if (cart) drawCart();
}

function showMenu(): void {
  const sections = CATEGORIES.map((c) => {
    const rows = c.items.map((d) => ({ dish: d, el: dishRow(d) }));
    const el = h('section', { id: c.id, 'aria-labelledby': `h-${c.id}` },
      h('h2', { id: `h-${c.id}` }, c.title, c.subtitle && h('small', {}, c.subtitle)),
      h('ul', {}, rows.map((r) => r.el)));
    const tab = h('button', { type: 'button', onclick: () => { jumping = true; el.scrollIntoView(); mark(c.id); setTimeout(() => { jumping = false; }, 120); } }, c.title);
    return { id: c.id, el, tab, rows };
  });
  let jumping = false, current = '';

  const nothing = h('p', { class: 'nothing', hidden: true });
  const veggieNote = h('p', { class: 'hint', hidden: true },
    '„Vegetarisch“ sagt die Karte selbst. „Laut Zutaten ohne Fleisch“ heißt nur, dass kein Fleisch und kein Fisch dabeisteht. Versprochen hat das Restaurant das nicht.');
  const tabs = h('div', { class: 'tabs', role: 'group', 'aria-label': 'Kategorien' }, sections.map((s) => s.tab));
  const nav = h('nav', { class: 'bar', 'aria-label': 'Karte' },
    h('button', { class: 'find', type: 'button', 'aria-label': 'Suchen', onclick: () => { scrollTo(0, 0); search.focus(); } }, icon('search')), tabs);
  const search = h('input', {
    type: 'search', id: 'search', placeholder: 'Name, Zutat oder Nummer', 'aria-label': 'Karte durchsuchen', autocomplete: 'off', enterkeyhint: 'search', value: query,
    oninput: () => { query = search.value; filter(); },
    onkeydown: (e: KeyboardEvent) => { if (e.key === 'Enter') search.blur(); },
  });
  const veggieBox = h('input', { type: 'checkbox', checked: veggie, onchange: () => { veggie = veggieBox.checked; filter(); } });

  function filter(): void {
    let any = false;
    for (const s of sections) {
      let some = false;
      for (const { dish, el } of s.rows) {
        el.hidden = (veggie && !dish.vegetarian) || (!!query.trim() && !matches(query, dish, hays.get(dish.nr)!));
        some ||= !el.hidden;
      }
      s.el.hidden = s.tab.hidden = !some;
      any ||= some;
    }
    veggieNote.hidden = !veggie;
    nothing.hidden = any;
    nothing.textContent = `Zu „${query.trim()}“ finde ich nichts auf der Karte.`;
    follow();
  }

  function mark(id: string): void {
    if (id === current) return;
    current = id;
    for (const s of sections) {
      s.tab.classList.toggle('on', s.id === id);
      if (s.id === id) {
        s.tab.setAttribute('aria-current', 'true');
        tabs.scrollLeft = s.tab.offsetLeft - tabs.offsetLeft - (tabs.clientWidth - s.tab.offsetWidth) / 2;
      } else s.tab.removeAttribute('aria-current');
    }
  }

  /** Highlights the category that is under the bar right now. */
  function follow(): void {
    if (jumping || !nav.isConnected) return;
    const edge = nav.getBoundingClientRect().bottom + 24;
    const visible = sections.filter((s) => !s.el.hidden);
    let now = visible[0]?.id ?? '';
    for (const s of visible) if (s.el.getBoundingClientRect().top <= edge) now = s.id;
    if (visible.length && innerHeight + scrollY >= document.documentElement.scrollHeight - 4 && scrollY > 0) now = visible[visible.length - 1]!.id;
    mark(now);
  }
  let waiting = false;
  onscroll = () => {
    if (waiting) return;
    waiting = true;
    requestAnimationFrame(() => { waiting = false; follow(); });
  };

  cart = h('aside', { class: 'cart', 'aria-label': 'Deine Bestellung' });
  bar = h('div', { class: 'bottom', role: 'status' });
  app.replaceChildren(
    head(h('h1', {}, `Hallo ${me.name}, was willst du essen?`),
      me.closesAt && h('p', { class: 'deadline' }, `Bestellen geht bis ${deadlineText(me.closesAt)}.`),
      h('div', { class: 'search' }, icon('search'), search),
      h('div', { class: 'tools' },
        h('label', { class: 'toggle' }, veggieBox, h('span', {}, 'Vegetarisch')),
        !(me.order && !me.order.eating) && h('button', { class: 'link', type: 'button', onclick: askNotEating }, 'Ich esse nicht mit'))),
    nav,
    h('div', { class: 'wrap columns' },
      h('main', { class: 'menu' },
        h('p', { class: 'hint' }, 'Du hast eine Allergie? Dann frag bitte direkt bei Arena nach.'),
        veggieNote, nothing, sections.map((s) => s.el)),
      cart),
    bar);
  filter();
  drawCart();
}

// ------------------------------------------------------------------ order

/** The order next to the menu and the bar at the bottom of a phone. */
function drawCart(): void {
  if (!cart.isConnected) return;
  cart.replaceChildren(...orderContent());
  bar.hidden = items.length === 0 && !me.order;
  const names = items.map((i) => dishByNr(i.nr)!.order_name).join(', ');
  bar.replaceChildren(h('button', { type: 'button', onclick: openOrder },
    h('span', { class: 'names' }, h('span', {}, names || 'Noch nichts drin'), !same(items, savedItems()) && h('small', {}, 'noch nicht abgeschickt')),
    h('b', {}, euro(totalOf(items))),
    h('span', { class: 'go' }, 'Weiter')));
  document.body.classList.toggle('has-bar', !bar.hidden);
}

function orderContent(): HTMLElement[] {
  const error = h('p', { class: 'error', role: 'alert' });
  const send = h('button', { class: 'main', type: 'button', onclick: () => save({ items }, send, error) }, me.order ? 'Änderung abschicken' : 'Abschicken');
  const back = me.order && h('button', {
    class: 'link', type: 'button',
    onclick: () => { items = savedItems(); choosing = false; keep(); closeSheet(); render(); scrollTo(0, 0); },
  }, me.order.eating ? 'Doch so lassen wie vorher' : 'Ich esse doch nicht mit');
  if (!items.length) return [h('h2', {}, 'Deine Bestellung'), h('p', { class: 'quiet' }, 'Noch nichts drin. Tipp auf ein Gericht.'), ...(back ? [back] : [])];
  return [
    h('h2', {}, 'Deine Bestellung'),
    h('ul', { class: 'items' }, items.map((item, index) => itemRow(item, h('p', { class: 'act' },
      h('button', { class: 'link', type: 'button', onclick: () => openPick({ ...copy(item), index }) }, 'Ändern'),
      h('button', { class: 'link', type: 'button', onclick: () => remove(index) }, 'Rausnehmen'))))),
    sumRow(items), error, send, ...(back ? [back] : []),
  ];
}

const copy = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

function openOrder(): void {
  openSheet(orderContent(), 'Deine Bestellung', 'order');
}

function remove(index: number): void {
  items = items.filter((_, i) => i !== index);
  changed();
  if (sheet.open) { if (items.length) openOrder(); else closeSheet(); }
}

async function save(body: { items: Item[] } | { eating: false }, button: HTMLButtonElement, error: HTMLElement): Promise<void> {
  if (button.disabled) return;
  button.disabled = true;
  error.textContent = '';
  const r = await ask<GuestState>('PUT', 'order', { id: me.id, ...body });
  button.disabled = false;
  if (r.ok) {
    me = r.data;
    items = savedItems();
    pick = null;
    choosing = false;
    keep();
    closeSheet();
    render();
    scrollTo(0, 0);
    return;
  }
  if (r.reason === 'closed' || r.reason === 'other' || r.reason === 'login') {
    const now = await ask<GuestState>('GET', 'me');
    if (now.ok) { enter(now.data); return; }
    if (now.reason === 'login') { showJoin(now.evening); return; }
  }
  error.textContent = r.error;
}

function askNotEating(): void {
  const error = h('p', { class: 'error', role: 'alert' });
  const yes = h('button', { class: 'main', type: 'button', onclick: () => save({ eating: false }, yes, error) }, 'Ich esse nicht mit');
  openSheet([
    h('h2', {}, 'Du willst nichts essen?'),
    h('p', {}, me.order?.eating || items.length ? 'Dann nehme ich raus, was du ausgesucht hast.' : 'Dann weiß ich Bescheid und warte nicht auf dich.'),
    error, yes, h('button', { class: 'link', type: 'button', onclick: closeSheet }, 'Doch, ich suche mir was aus'),
  ], 'Ich esse nicht mit', 'asking');
}

// ------------------------------------------------------------------ one dish

function openDish(d: Dish): void {
  const sizes = sizesOf(d);
  openPick({ nr: d.nr, size: sizes.length === 1 ? sizes[0]! : null, choices: {}, wishes: [], note: '', index: null });
}

/** Things worth knowing about single dishes, from the notes in menu.json. */
const NOTES: Record<number, string> = {
  12: 'Auf der Karte steht hier keine Soße dabei.',
  21: 'Auf der Karte steht hier keine Soße dabei.',
  31: 'Auf der Karte steht hier keine Soße dabei.',
  38: 'Heißt zwar Funghi, da ist aber auch Dönerfleisch drin.',
  152: 'Laut Karte könnte da Schinken drin sein, auch wenn er nicht dabeisteht. Frag im Zweifel bei Arena nach.',
};

function openPick(p: Pick): void {
  pick = p;
  keep();
  const d = dishByNr(p.nr)!;
  const sizes = sizesOf(d);

  const img = h('img', { class: 'pic', alt: '', width: 240, height: 200 });
  const error = h('p', { class: 'error', role: 'alert' });
  const button = h('button', { class: 'main', type: 'button', onclick: add });
  const asks = new Map<string, HTMLElement>();
  const boxes: { group: GroupId | 'wishes'; value: string; box: HTMLInputElement }[] = [];
  const extraPrice = h('small');

  const draft = (): Omit<Item, 'size'> & { size: Size | null } => ({ nr: p.nr, size: p.size, choices: p.choices, wishes: p.wishes, note: p.note });

  let last = '';
  function update(): void {
    keep();
    const look = JSON.stringify([p.choices, p.wishes]);
    if (look !== last) {
      last = look;
      img.src = drawn(d, p);
    }
    const cents = sizes.length > 1 && !p.size ? null : priceOf(draft());
    button.replaceChildren(h('span', {}, p.index === null ? 'Nehm ich' : 'So ändern'), h('b', {}, cents === null ? pricedFrom(d) : euro(cents)));
    const each = GROUPS.extra_belag.surcharge_each_by_size!;
    extraPrice.textContent = p.size ? `je ${euro(each[p.size])}` : `klein je ${euro(each.klein)}, groß je ${euro(each.gross)}`;
    error.textContent = '';
  }

  const answered = (key: string): void => { const el = asks.get(key); if (el) el.textContent = ''; };

  function tick(group: GroupId | 'wishes', value: string, on: boolean): void {
    for (const b of boxes) if (b.group === group && b.value === value) b.box.checked = on;
    const list = (group === 'wishes' ? p.wishes : p.choices[group] ?? []).filter((v) => v !== value);
    if (on) list.push(value);
    if (group === 'wishes') p.wishes = list;
    else p.choices[group] = list;
  }

  /** "extra Zwiebeln" and "ohne Zwiebeln" switch each other off. */
  function noClash(value: string): void {
    for (const [extra, wish] of Object.entries(CONTRADICTS)) {
      if (value === extra && p.wishes.includes(wish)) tick('wishes', wish, false);
      if (value === wish) for (const g of ['extra_belag', 'wunsch_belag'] as const) if (p.choices[g]?.includes(extra)) tick(g, extra, false);
    }
  }

  function option(type: 'radio' | 'checkbox', group: GroupId | 'wishes', value: string, label: Child, checked: boolean, change: (on: boolean, box: HTMLInputElement) => string | void): HTMLElement {
    const box = h('input', { type, name: group, checked, onchange: () => { const refused = change(box.checked, box); update(); error.textContent = refused || ''; } });
    boxes.push({ group, value, box });
    return h('label', { class: 'opt' }, box, h('span', {}, label));
  }

  function field(key: string, title: Child, content: Child, note: Child = null): HTMLElement {
    const ask = h('p', { class: 'error', role: 'alert' });
    asks.set(key, ask);
    return h('fieldset', { 'data-key': key }, h('legend', {}, title, note && [' ', note]), ask, h('div', { class: 'opts' }, content));
  }

  function group(id: GroupId): HTMLElement {
    const g = GROUPS[id], chosen = p.choices[id];
    switch (g.choose) {
      case 'one':
        return field(id, g.label, valuesOf(d, id).filter((v) => v !== MEATLESS || chosen?.includes(v)).map((v) => option('radio', id, v, v, !!chosen?.includes(v), () => { p.choices[id] = [v]; answered(id); })));
      case 'one_or_more_or_none': {
        const none: HTMLElement = option('checkbox', id, '', g.none_label!, !!chosen && chosen.length === 0, (on) => {
          for (const b of boxes) if (b.group === id && b.value) b.box.checked = false;
          if (on) p.choices[id] = []; else delete p.choices[id];
          answered(id);
        });
        return field(id, g.label, [g.values!.map((v) => option('checkbox', id, v, v, !!chosen?.includes(v), (on) => {
          tick(id, v, on);
          if (!p.choices[id]!.length) delete p.choices[id];
          for (const b of boxes) if (b.group === id && !b.value) b.box.checked = false;
          answered(id);
        })), none], h('small', {}, 'auch mehrere'));
      }
      case 'yes_no':
        return field(id, 'Extra', option('checkbox', id, YES, [g.label, ' ', h('small', {}, `plus ${euro(g.surcharge ?? 0)}`)], !!chosen?.length, (on) => { p.choices[id] = on ? [YES] : []; }));
      default: {
        const wunsch = g.choose === 'at_least_one';
        return field(id, g.label, g.values!.map((v) => option('checkbox', id, v, v, !!chosen?.includes(v), (on, box) => {
          if (on && g.max && (p.choices[id]?.length ?? 0) >= g.max) {
            box.checked = false;
            return `Mehr als ${g.max} gehen nicht drauf.`;
          }
          tick(id, v, on);
          if (on) noClash(v);
          answered(id);
        })), wunsch ? h('small', {}, `such dir 1 bis ${g.max} aus, kostet nichts extra`) : extraPrice);
      }
    }
  }

  function add(): void {
    const r = checkItem(draft());
    if (!r.ok) {
      const at = r.missing && asks.get(r.missing);
      if (at) { at.textContent = r.message; at.closest('fieldset')!.scrollIntoView({ block: 'center' }); }
      else error.textContent = r.message;
      return;
    }
    const next = p.index === null ? [...items, r.value] : items.map((x, i) => (i === p.index ? r.value : x));
    const over = overLimit(next);
    if (over) { error.textContent = over; return; }
    items = next;
    pick = null;
    changed();
    // On a phone a change leads back to the order it was started from.
    if (p.index !== null && getComputedStyle(bar).display !== 'none') openOrder();
    else closeSheet();
  }

  const options = h('div', { class: 'options' });
  function drawOptions(): void {
    boxes.length = 0;
    asks.clear();
    const wishes = wishesFor(d);
    const label = CATEGORIES.find((c) => c.id === d.category)!.sizes;
    options.replaceChildren(...[
      sizes.length > 1 && field('size', 'Größe', sizes.map((s) =>
        option('radio', 'size' as GroupId, s, [label?.[s] ?? SIZE_NAME[s], ' ', h('small', {}, euro(basePrice(d, s)))], p.size === s, () => { p.size = s; answered('size'); }))),
      ...(d.options ?? []).filter((g) => g !== 'extra_belag' && g !== 'wunsch_belag').map(group),
      ...(d.options ?? []).filter((g) => g === 'extra_belag' || g === 'wunsch_belag').map(group),
      wishes.length > 0 && field('wishes', 'Wünsche', wishes.map((w) => option('checkbox', 'wishes', w, w, p.wishes.includes(w), (on) => { tick('wishes', w, on); if (on) noClash(w); }))),
      h('label', { class: 'note' }, h('span', {}, 'Noch was?'),
        h('input', {
          type: 'text', maxlength: NOTE_MAX, value: p.note, placeholder: 'zum Beispiel: bitte halbieren', autocomplete: 'off', enterkeyhint: 'done',
          oninput: (e: Event) => { p.note = (e.target as HTMLInputElement).value; keep(); error.textContent = ''; },
          onfocus: () => sheet.classList.add('typing'), onblur: () => sheet.classList.remove('typing'),
        })),
    ].filter((x): x is HTMLElement => !!x));
  }

  /** Another dish in the same sheet. What was already said about sauces and wishes comes along. */
  function hop(nr: number): void {
    const to = dishByNr(nr)!, can = wishesFor(to), top = sheet.querySelector('.in')!.scrollTop;
    openPick({
      nr, size: null, choices: p.choices.sosse ? { sosse: [...p.choices.sosse] } : {}, wishes: p.wishes.filter((w) => can.includes(w)), note: p.note, index: p.index,
      other: !!to.vegetarian === !!d.vegetarian ? p.other : d.nr,
    });
    const page = sheet.querySelector<HTMLElement>('.in')!;
    page.scrollTop = top;
    page.focus({ preventScroll: true });
  }

  /** Between the dish with meat and the vegetarian one, which are far apart on the card. */
  function kinds(): Child {
    const across = p.other ?? VEGGIE[d.nr] ?? WITH_MEAT[d.nr];
    if (!across) return null;
    const veggie = !!d.vegetarian;
    const side = (label: string, on: boolean): HTMLElement => h('button', { type: 'button', 'aria-pressed': on ? 'true' : 'false', onclick: () => { if (!on) hop(across); } }, label);
    const all = VEGGIE_KINDS.find((list) => list.some(([nr]) => nr === d.nr));
    return [
      h('div', { class: 'sides', role: 'group', 'aria-label': 'Mit Fleisch oder vegetarisch' }, side('mit Fleisch', !veggie), side('vegetarisch', veggie)),
      all && h('fieldset', { class: 'kinds' }, h('legend', {}, 'Womit?'), h('div', { class: 'opts' }, all.map(([nr, label]) =>
        h('label', { class: 'opt' }, h('input', { type: 'radio', name: 'kind', checked: nr === d.nr, onchange: () => hop(nr) }), h('span', {}, label, ' ', h('small', {}, euro(basePrice(dishByNr(nr)!, null)))))))),
    ];
  }

  drawOptions();
  update();
  openSheet([
    h('div', { class: 'picbox' }, img),
    h('div', { class: 'body' },
      h('h2', {}, nrTag(d.nr), d.order_name),
      ingredients(d) && h('p', { class: 'what' }, ingredients(d)),
      kinds() ?? veggieTag(d),
      NOTES[d.nr] && h('p', { class: 'heads' }, NOTES[d.nr]),
      options),
    h('div', { class: 'foot' }, error, button),
  ], d.order_name, d.category === 'pizza' ? 'pick pizza' : 'pick', () => { pick = null; keep(); });
}

// After a reload the history may still think that a sheet is open.
if (history.state?.sheet) history.replaceState(null, '');
// The page is built after loading, so the browser can't put it back to where it was.
history.scrollRestoration = 'manual';
window.addEventListener('pagehide', () => { try { sessionStorage.setItem('scroll', String(scrollY)); } catch { /* fine */ } });
void start().then(() => {
  const [nav] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
  try { if (nav && nav.type !== 'navigate') scrollTo(0, Number(sessionStorage.getItem('scroll') ?? 0)); } catch { /* fine */ }
});
