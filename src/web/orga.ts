import type { OrgaState, Person, Status } from '../shared/api.ts';
import { describe, details, headline, mergeOrder, orderText, summary, titleOf, variantKey, type MergedOrder, type Variant } from '../shared/merge.ts';
import { deadlineText, fromInput, toInput } from '../shared/deadline.ts';
import { EXAMPLE, EXAMPLE_TITLE, exampleText } from '../shared/example.ts';
import { LIMITS, tooManyPeople } from '../shared/limits.ts';
import { euro } from '../shared/money.ts';
import { groupText, inviteText, whatsappLink } from '../shared/texts.ts';
import { copyButton, h, icon, type Child } from './dom.ts';
import { ask, cleanAddress, codeFromAddress, type Answer } from './net.ts';

const app = document.getElementById('app')!;
let state: OrgaState;
let view: 'people' | 'order' | 'gets' = 'people';
/** The order view shows the invented order instead of the real one. */
let example = false;

const names = (list: Person[]): string => list.map((p) => p.name).join(', ');
const merged = (): MergedOrder => mergeOrder(state.people.flatMap((p) => p.items));
const only = (status: Status): Person[] => state.people.filter((p) => p.status === status);
const answered = (): number => state.people.length - only('missing').length;
/** Whoever never opened the link isn't on the list. Only the expected number shows that they are missing. */
const missingCount = (): number => Math.max(only('missing').length, state.expected - answered());

function missingText(): Child {
  const listed = only('missing'), n = missingCount();
  if (!n) return null;
  if (n === listed.length) return [n === 1 ? 'Eine Person fehlt noch: ' : `${n} Leute fehlen noch: `, h('b', {}, names(listed))];
  return [`${n} von ${state.expected} fehlen noch.`, listed.length > 0 && [' Auf der Liste stehen davon ', h('b', {}, names(listed)), '.']];
}

// ------------------------------------------------------------------ dialog
// All input happens in a dialog, so the page behind it can refresh any time.

const box = h('dialog', { class: 'sheet asking' });
document.body.append(box);
const close = (): void => { box.close(); box.replaceChildren(); };
box.addEventListener('click', (e) => { if (e.target === box) close(); });

function dialog(title: string, content: Child[], button: string, action: () => Promise<Answer<OrgaState>>): void {
  const error = h('p', { class: 'error', role: 'alert' });
  const go = h('button', { class: 'main', type: 'submit' }, button);
  box.setAttribute('aria-label', title);
  box.replaceChildren(
    h('button', { class: 'x', type: 'button', 'aria-label': 'Schließen', onclick: close }, icon('close')),
    h('form', {
      class: 'in',
      onsubmit: async (e: Event) => {
        e.preventDefault();
        if (go.disabled) return;
        go.disabled = true;
        const r = await action();
        go.disabled = false;
        if (r.ok) { state = r.data; close(); render(); } else if (r.reason === 'login') { close(); showLogin(); } else error.textContent = r.error;
      },
    }, h('h2', {}, title), content, error, go));
  box.showModal();
}

const field = (label: string, input: HTMLElement): HTMLElement => h('label', { class: 'field' }, label, input);

function askNames(): void {
  const input = h('textarea', { rows: 6, autocomplete: 'off' });
  dialog('Wer kommt?', [field('Ein Name pro Zeile', input)], 'Dazuschreiben', () => ask('POST', 'orga/people', { names: input.value.split('\n') }));
  input.focus();
}

function askTexts(): void {
  const title = h('input', { value: state.title, maxlength: 60, autocomplete: 'off' });
  const until = h('input', { type: 'datetime-local', value: state.closesAt ? toInput(state.closesAt) : '' });
  const expected = h('input', { type: 'number', inputmode: 'numeric', min: 0, max: LIMITS.people, value: state.expected || '', placeholder: 'weiß ich nicht' });
  dialog('Titel und Frist', [
    field('Titel', title),
    field('Bestellen geht bis', until), h('p', { class: 'help' }, 'Danach ist automatisch zu. Leer heißt, du schließt selbst.'),
    field('Wie viele kommen?', expected),
  ], 'Speichern', async () => {
    const closesAt = until.value ? fromInput(until.value) : null;
    if (until.validity.badInput || (until.value && closesAt === null)) return { ok: false, error: 'Den Zeitpunkt gibt es nicht.' };
    if (Number(expected.value) > LIMITS.people) return { ok: false, error: tooManyPeople() };
    return ask('PUT', 'orga/settings', { title: title.value, closesAt, expected: Number(expected.value) });
  });
}

function askClose(): void {
  const missing = missingCount(), broken = only('broken');
  dialog('Bestellung schließen?', [
    h('p', {}, missing ? missingText() : state.people.length ? 'Alle auf der Liste haben geantwortet.' : 'Es steht noch niemand auf der Liste.'),
    broken.length > 0 && h('p', {}, 'Nochmal bestellen müssen: ', h('b', {}, names(broken))),
    h('p', {}, 'Danach kann niemand mehr was ändern.'),
  ], missing || broken.length ? 'Trotzdem schließen' : 'Schließen', () => ask('PUT', 'orga/open', { open: false }));
}

const askOpen = (): void =>
  dialog('Wieder öffnen?', [h('p', {}, 'Dann können alle wieder bestellen und ändern.', state.late && ' Die alte Frist gilt dann nicht mehr. Eine neue kannst du unter Titel und Frist eintragen.')], 'Wieder öffnen', () => ask('PUT', 'orga/open', { open: true }));

function askRename(p: Person): void {
  const name = h('input', { value: p.name, maxlength: 40, autocomplete: 'off' });
  dialog(`${p.name} umbenennen`, [field('Name', name)], 'Speichern', () => ask('PATCH', `orga/people/${p.id}`, { name: name.value }));
}

const askCode = (p: Person): void =>
  dialog(`Neuer Code für ${p.name}?`, [h('p', {}, 'Der alte Link geht dann nicht mehr, du musst den neuen schicken. Die Bestellung bleibt.')], 'Neuer Code',
    () => ask('POST', `orga/people/${p.id}/code`));

const askRemove = (p: Person): void =>
  dialog(`${p.name} rausnehmen?`, [h('p', {}, p.status === 'order' ? 'Die Bestellung ist dann auch weg.' : 'Der Link geht dann nicht mehr.')], 'Rausnehmen',
    () => ask('DELETE', `orga/people/${p.id}`));

// ------------------------------------------------------------------ views

const STATE: Record<Status, string> = { order: 'hat bestellt', none: 'isst nicht mit', missing: 'fehlt noch', broken: 'muss nochmal bestellen' };

function peopleView(): Child {
  const all = groupText(location.origin, state.closesAt);
  return [
    h('div', { class: 'share' },
      h('p', {}, h('b', {}, 'Link für alle'), ' Jeder trägt sich damit selbst ein.'),
      h('div', { class: 'row' },
        h('a', { class: 'small fill', href: whatsappLink(all), target: '_blank', rel: 'noopener noreferrer' }, 'WhatsApp'),
        copyButton('Link kopieren', () => location.origin))),
    h('div', { class: 'row' },
      h('button', { class: 'small', type: 'button', onclick: askNames }, 'Leute dazuschreiben'),
      h('button', { class: 'small', type: 'button', onclick: askTexts }, 'Titel und Frist')),
    h('ul', { class: 'people' }, state.people.map((p) => h('li', { class: p.status },
      h('p', { class: 'who' }, h('b', {}, p.name), h('span', { class: 'state' }, STATE[p.status])),
      h('button', { class: 'small', type: 'button', 'aria-label': `Mehr zu ${p.name}`, onclick: () => more(p) }, 'Mehr')))),
  ];
}

function more(p: Person): void {
  const text = inviteText(p.name, location.origin, p.code);
  const go = (label: string, then: (p: Person) => void): HTMLElement =>
    h('button', { class: 'small', type: 'button', onclick: () => { close(); then(p); } }, label);
  box.setAttribute('aria-label', p.name);
  box.replaceChildren(
    h('button', { class: 'x', type: 'button', 'aria-label': 'Schließen', onclick: close }, icon('close')),
    h('div', { class: 'in' },
      h('h2', {}, p.name),
      h('p', {}, `Mit dem eigenen Link kommt ${p.name} auch auf einem anderen Handy wieder an die Bestellung.`), h('p', { class: 'code' }, `Code ${p.code}`),
      h('div', { class: 'row' },
        h('a', { class: 'small fill', href: whatsappLink(text), target: '_blank', rel: 'noopener noreferrer' }, 'WhatsApp'),
        copyButton('Link kopieren', () => `${location.origin}/#${p.code}`)),
      h('div', { class: 'row rest' }, go('Umbenennen', askRename), go('Neuer Code', askCode), go('Rausnehmen', askRemove))));
  box.showModal();
}

/** What could still make the order wrong. */
function warnings(): Child {
  const broken = only('broken');
  return [
    broken.length > 0 && h('p', { class: 'banner bad' }, `Passt nicht mehr zur Karte und ist hier nicht dabei: ${names(broken)}`),
    state.open && h('p', { class: 'banner' }, 'Die Bestellung ist noch offen, hier kann sich noch was ändern. ', missingText()),
  ];
}

const printButton = (): HTMLElement => h('button', { class: 'small', type: 'button', onclick: () => print() }, 'Drucken');

/** Paper shows no prices in "Wer bekommt was" unless asked for. The title of the page is what a saved PDF is called. */
function pricesOnPaper(on: boolean): void {
  document.documentElement.classList.toggle('prices', on);
  document.title = `Bestellung ${state.title}${on ? ' mit Preisen' : ''}`;
}
const pricesAreOn = (): boolean => document.documentElement.classList.contains('prices');
// Back to normal with the next touch and not with "afterprint", which phones may send while they still draw the preview.
for (const type of ['pointerdown', 'keydown']) window.addEventListener(type, () => { if (pricesAreOn()) pricesOnPaper(false); }, true);

function orderView(): Child {
  const flip = (label: string): HTMLElement => h('button', { class: 'small', type: 'button', onclick: () => { example = !example; render(); scrollTo(0, 0); } }, label);
  if (example) {
    const m = mergeOrder(EXAMPLE);
    return [
      h('p', { class: 'banner' }, h('b', {}, 'Nur ein Beispiel.'), ' Alles hier ist ausgedacht. So sieht die Bestellung für den Laden aus, wenn viele Döner nehmen.'),
      h('div', { class: 'row' }, flip('Zur echten Bestellung'), copyButton('Text kopieren', () => exampleText(m)), printButton()),
      sheetFor(m, EXAMPLE_TITLE),
    ];
  }
  const m = merged();
  if (!m.count) return [warnings(), h('p', { class: 'nothing' }, 'Noch hat niemand was bestellt.'), flip('Beispiel ansehen')];
  return [
    warnings(),
    h('div', { class: 'row' }, copyButton('Text kopieren', () => orderText(m), 'small fill'), printButton(), flip('Beispiel ansehen')),
    sheetFor(m, 'Bestellung'),
  ];
}

const TICKS = 'abgehakt';
/** The count belongs to it: one more Döner of a kind that is already ticked has to be noticed. */
const tickKey = (v: Variant): string => `${v.count} ${variantKey(v.item)}`;

function savedTicks(): Set<string> {
  try { return new Set(JSON.parse(localStorage.getItem(TICKS) ?? '[]') as string[]); } catch { return new Set(); }
}

/** What the restaurant gets, on the screen and on paper. Every line that is made in the kitchen has a box to tick. */
function sheetFor(m: MergedOrder, title: string): HTMLElement {
  const real = title !== EXAMPLE_TITLE;
  const there = new Set(m.sections.flatMap((s) => s.lines.flatMap((l) => l.variants.map(tickKey))));
  const ticks = real ? savedTicks() : new Set<string>();
  const row = (v: Variant, kind: string, ...text: Child[]): HTMLElement => {
    const key = tickKey(v);
    const el = h('label', { class: `${kind} ${ticks.has(key) ? 'ticked' : ''}` }, h('span', { class: 'n' }, `${v.count}x`), h('span', { class: 'text' }, text),
      h('input', {
        type: 'checkbox', checked: ticks.has(key),
        onchange: (e: Event) => {
          const on = (e.target as HTMLInputElement).checked;
          el.classList.toggle('ticked', on);
          if (on) ticks.add(key); else ticks.delete(key);
          if (real) try { localStorage.setItem(TICKS, JSON.stringify([...ticks].filter((k) => there.has(k)))); } catch { /* Then they last until the next reload. */ }
        },
      }));
    return el;
  };
  return h('div', { class: 'merged' },
    h('h1', { class: 'printtitle' }, title),
    m.sections.map((s) => h('section', {}, h('h2', {}, s.title), s.lines.map((l) => {
      const parts = details(l);
      return h('div', { class: 'line' }, parts.length
        ? [h('p', { class: 'kinds' }, headline(l)), l.variants.map((v, i) => row(v, 'part', parts[i]!.label))]
        : row(l.variants[0]!, '', h('b', {}, l.title), headline(l).slice(l.title.length)));
    }))),
    h('p', { class: 'all' }, summary(m)));
}

function getsView(): Child {
  const eating = only('order'), none = only('none'), missing = only('missing');
  if (!eating.length) return [warnings(), h('p', { class: 'nothing' }, 'Noch hat niemand was bestellt.')];
  return [
    warnings(),
    h('div', { class: 'row' }, printButton(), h('button', { class: 'small', type: 'button', onclick: () => { pricesOnPaper(true); print(); } }, 'Drucken mit Preisen')),
    h('div', { class: 'merged' },
      h('h1', { class: 'printtitle' }, 'Wer bekommt was'),
      h('ul', { class: 'gets people' }, eating.map((p) => h('li', {}, h('div', {}, h('b', {}, p.name), p.items.map((i) => h('p', {}, [titleOf(i.nr, i.size), describe(i)].filter(Boolean).join(', ')))), h('span', { class: 'owes' }, euro(p.total))))),
      h('p', { class: 'all owed' }, `Zusammen ${euro(merged().total)}`),
      none.length > 0 && h('p', { class: 'also' }, `Nicht dabei: ${names(none)}`),
      missing.length > 0 && !state.open && h('p', { class: 'also' }, `Nicht geantwortet: ${names(missing)}`)),
  ];
}

function render(): void {
  pricesOnPaper(pricesAreOn());
  const tab = (id: typeof view, label: string): HTMLElement =>
    h('button', { type: 'button', class: view === id && 'on', 'aria-current': view === id && 'page', onclick: () => { view = id; example = false; render(); scrollTo(0, 0); } }, label);
  const count = (n: number, label: string): HTMLElement => h('li', {}, h('b', {}, n), label);
  const missing = missingCount();
  const about = [
    state.closesAt && (state.open ? `Bis ${deadlineText(state.closesAt)}.` : state.late ? `Die Frist war ${deadlineText(state.closesAt)}.` : ''),
    state.expected && `${answered()} von ${state.expected} haben geantwortet.`,
  ].filter(Boolean).join(' ');
  app.replaceChildren(
    h('header', { class: 'top' }, h('div', { class: 'wrap' },
      h('p', { class: 'evening' }, state.title),
      h('div', { class: 'topline' },
        h('h1', {}, state.open ? 'Bestellung ist offen' : 'Bestellung ist zu'),
        h('button', { class: 'link', type: 'button', onclick: state.open ? askClose : askOpen }, state.open ? 'Schließen' : 'Wieder öffnen')),
      about && h('p', { class: 'about' }, about),
      h('ul', { class: 'counts' }, count(only('order').length, 'bestellt'), count(only('none').length, 'ohne Essen'), count(missing, missing === 1 ? 'fehlt noch' : 'fehlen noch')),
      h('nav', { class: 'views' }, tab('people', 'Leute'), tab('order', 'Bestellung'), tab('gets', 'Wer bekommt was')))),
    h('main', { class: 'wrap view' }, view === 'people' ? peopleView() : view === 'order' ? orderView() : getsView()));
}

// ------------------------------------------------------------------ login

function showLogin(error = ''): void {
  if (box.open) close();
  const input = h('input', { id: 'code', type: 'password', class: 'secret', autocomplete: 'current-password' });
  app.replaceChildren(h('main', { class: 'login' },
    h('h1', {}, 'Bestellung'),
    h('form', { onsubmit: (e: Event) => { e.preventDefault(); void login(input.value); } },
      h('label', { for: 'code' }, 'Dein Schlüssel'), input,
      h('p', { class: 'error', role: 'alert' }, error),
      h('button', { class: 'main', type: 'submit' }, 'Los'))));
}

function enter(r: Answer<OrgaState>, wasLogin: boolean): void {
  if (r.ok) { state = r.data; render(); return; }
  if (r.reason === 'login' || r.reason === 'wait') return showLogin(wasLogin ? r.error : '');
  app.replaceChildren(h('main', { class: 'login' }, h('p', { class: 'error', role: 'alert' }, r.error), h('button', { class: 'main', type: 'button', onclick: start }, 'Nochmal')));
}

async function login(code: string): Promise<void> {
  const r = await ask<OrgaState>('POST', 'orga/login', { code });
  if (r.ok || r.reason !== 'offline') cleanAddress();
  enter(r, true);
}

async function start(): Promise<void> {
  const code = codeFromAddress();
  if (code) return login(code);
  enter(await ask<OrgaState>('GET', 'orga/state'), false);
}

window.addEventListener('hashchange', () => { if (codeFromAddress()) void start(); });

async function refresh(): Promise<void> {
  if (document.visibilityState !== 'visible' || !state || !app.querySelector('.view')) return;
  const r = await ask<OrgaState>('GET', 'orga/state');
  if (r.ok && JSON.stringify(r.data) !== JSON.stringify(state)) { state = r.data; render(); }
}
document.addEventListener('visibilitychange', refresh);
setInterval(refresh, 20_000);
void start();
