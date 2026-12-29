// Walks through the whole evening in a real browser at phone width.
//
//   npm run e2e                     Chromium against a fresh local server
//   npm run e2e -- webkit           the same with Safari's engine
//   ORGA_SECRET=... npm run e2e -- chromium https://...   against the live site
//
// It only touches the people it adds and removes them at the end. It closes the
// order only when nobody else is on the list. Screenshots are saved in e2e/out.
import assert from 'node:assert/strict';
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium, webkit, type BrowserContext, type Page } from 'playwright';
import { deadlineText, fromInput, toInput } from '../src/shared/deadline.ts';
import { START } from '../src/shared/texts.ts';

const engine = process.argv[2] === 'webkit' ? 'webkit' : 'chromium';
const live = process.argv[3]?.replace(/\/$/, '');
const secret = live ? process.env.ORGA_SECRET! : 'nur-fuer-den-browsertest-0123456789';
assert(secret, 'ORGA_SECRET is missing');
const out = `e2e/out/${live ? 'live' : engine}`;
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

const NAMES = ['Testa', 'Testo', 'Testine'] as const;
const [A, B, C] = NAMES;

// ------------------------------------------------------------------ server

let server: ChildProcess | undefined;
const port = engine === 'webkit' ? 8794 : 8793;
const base = live ?? `http://localhost:${port}`;
const store = mkdtempSync(join(tmpdir(), 'mahlzeit-'));
if (!live) {
  const wrangler = 'node_modules/wrangler/bin/wrangler.js';
  const made = spawnSync('node', [wrangler, 'd1', 'migrations', 'apply', 'DB', '--local', '--persist-to', store], { encoding: 'utf8' });
  assert.equal(made.status, 0, made.stderr);
  server = spawn('node', [wrangler, 'dev', '--port', String(port), '--inspector-port', String(port + 100), '--persist-to', store, '--var', `ORGA_SECRET:${secret}`], { stdio: 'ignore' });
  for (let i = 0; ; i++) {
    if (await fetch(base, { signal: AbortSignal.timeout(1000) }).then((r) => r.ok, () => false)) break;
    assert(i < 80, 'The local server did not start');
    await new Promise((r) => setTimeout(r, 250));
  }
}

// ------------------------------------------------------------------ helpers

const browser = await { chromium, webkit }[engine].launch();
const problems: string[] = [];
const phone = async (): Promise<BrowserContext> => {
  const c = await browser.newContext({
    viewport: { width: 375, height: 667 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'de-DE', reducedMotion: 'reduce',
    ...(engine === 'chromium' ? { permissions: ['clipboard-read', 'clipboard-write'] } : {}),
  });
  c.setDefaultTimeout(6000);
  c.on('response', (r) => { if (r.status() >= 400 && !r.url().includes('/api/')) problems.push(`${r.status()} for ${r.url()}`); });
  c.on('request', (r) => { if (!r.url().startsWith(base) && !r.url().startsWith('data:')) problems.push(`Request to another server: ${r.url()}`); });
  return c;
};
const open = async (c: BrowserContext, path: string): Promise<Page> => {
  const p = await c.newPage();
  p.on('pageerror', (e) => problems.push(`Script error: ${e.message} ${(e.stack ?? '').split('\n').slice(1, 4).join(' ')}`));
  // Playwright adds a style of its own while it takes a screenshot, which the page rightly refuses.
  p.on('console', (m) => { if (!shooting.has(p) && /Content.Security|Refused/i.test(m.text())) problems.push(m.text()); });
  p.on('dialog', (d) => { problems.push(`Unexpected dialog: ${d.message()}`); void d.dismiss(); });
  await p.goto(base + path);
  return p;
};

/** No semicolons and no dashes in anything people see or hear. */
const FORBIDDEN = /[;\u002d\u00ad\u2010-\u2015\u2212]/;
// On the real page the organiser's own title may have a dash.
const title = live ? (await (await fetch(`${base}/api/me`)).json() as { evening: { title: string } }).evening.title : '';
function clean(text: string, where: string): void {
  for (const line of text.split('\n')) if (FORBIDDEN.test(line.replace(START, '').replace(title, ''))) problems.push(`Dash or semicolon (${where}): ${line}`);
}
let step = 0;
const shooting = new Set<Page>();
async function look(p: Page, name: string, full = false): Promise<void> {
  await p.waitForTimeout(120);
  shooting.add(p);
  await p.screenshot({ path: `${out}/${String(++step).padStart(2, '0')}-${name}.png`, fullPage: full });
  await p.waitForTimeout(30);
  shooting.delete(p);
  const text = await p.evaluate(() => [
    document.title, document.body.innerText,
    ...[...document.querySelectorAll('[aria-label],[placeholder],[alt],[title]')].flatMap((e) => ['aria-label', 'placeholder', 'alt', 'title'].map((a) => e.getAttribute(a) ?? '')),
  ].join('\n'));
  clean(text, name);
  const wide = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  if (wide > 0) problems.push(`${name} is ${wide}px too wide`);
}
const sees = async (p: Page, text: string): Promise<void> => { await p.getByText(text, { exact: false }).filter({ visible: true }).first().waitFor(); };
const opt = (p: Page, text: string): Promise<void> => p.locator('.sheet .opt').filter({ hasText: new RegExp(`^${text}`) }).first().click();
const dish = async (p: Page, nr: number): Promise<void> => { await p.locator(`.dish[data-nr="${nr}"] .open`).click(); await p.locator('.sheet[open] h2').waitFor(); };
const take = (p: Page): Promise<void> => p.locator('.sheet .foot .main').click();
const closed = (p: Page): Promise<void> => p.locator('.sheet[open]').waitFor({ state: 'hidden' });
const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true });
/** The line with the mail address: at the very end of the page, not covered by anything. */
async function contact(p: Page, name: string, shoot = true): Promise<void> {
  if (!live && !existsSync('support-mail.txt')) return;
  const where = await p.evaluate(() => {
    scrollTo(0, document.documentElement.scrollHeight);
    const a = document.querySelector<HTMLAnchorElement>('.support a')!, r = a.getBoundingClientRect();
    return { free: document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === a, right: a.href === `mailto:${a.textContent}` && a.textContent.includes('@'), high: r.height };
  });
  assert.deepEqual({ ...where, high: where.high >= 36 }, { free: true, right: true, high: true }, `Mail address on ${name}`);
  if (shoot) await look(p, `${name}-end`);
  await p.evaluate(() => scrollTo(0, 0));
}
const begin = Date.now();
const say = (text: string): void => console.log(`  ok  ${text} (${((Date.now() - begin) / 1000).toFixed(1)} s)`);

/** Nobody may be left in front of "Moment noch". Runs next to everything else because it has to wait. */
async function stuck(): Promise<void> {
  const c = await phone();
  c.setDefaultTimeout(12_000);
  const silent = await c.newPage(), bare = await c.newPage();
  await silent.route('**/api/me', () => {});
  await bare.route('**/a/guest*', () => {});
  await Promise.all([
    silent.goto(base, { waitUntil: 'commit' }).then(() => sees(silent, 'Kein Netz. Versuch es gleich nochmal.')),
    bare.goto(base, { waitUntil: 'commit' }).then(() => sees(bare, 'Lade die Seite am besten einmal neu.')),
  ]);
  for (const [p, name] of [[silent, 'offline'], [bare, 'stuck']] as const) await contact(p, name, false);
  await silent.unroute('**/api/me');
  await button(silent, 'Nochmal').click();
  await silent.locator('#name').waitFor();
  // Right after a release: the page of another version, whose files are gone
  const mixed = await c.newPage();
  for (const path of ['/', '/orga']) {
    await mixed.route(base + path, async (r) => { const res = await fetch(base + path); await r.fulfill({ contentType: 'text/html', body: (await res.text()).replace(/(\/a\/(?:guest|orga|style)\.)[0-9a-f]+/g, '$10123456789') }); });
    await mixed.goto(base + path);
    await mixed.locator(path === '/' ? '#name' : '#code').waitFor();
    assert((await mixed.evaluate(() => getComputedStyle(document.body).fontFamily)).includes('Rubik'));
  }
  for (const [path, status] of [['/a/guest.0123456789.js', 200], ['/a/else.0123456789.js', 404], ['/a/guest.0123456789.css', 404], ['/nothing', 404]] as const) {
    const res = await fetch(base + path);
    assert.equal(res.status, status, path);
    if (status === 200) assert.equal(res.headers.get('cache-control'), 'no-store');
  }
  await c.close();
}
const waiting = stuck().catch((e: Error) => { problems.push(`Stuck: ${e.message}`); });

/** Looking around in the menu saves nothing, so it runs on a phone of its own next to everything else. */
async function browse(code: string): Promise<void> {
  const c = await phone();
  const p = await open(c, `/#${code}`);
  await p.locator('.dish').first().waitFor();
  // The limits are quiet: nothing on the page may give them away.
  const quiet = await p.evaluate(() => document.body.innerText);
  assert(!/höchstens|maximal|von 2|zwei Sachen|20 €|20,00/.test(quiet), 'The page mentions a limit');

  await p.locator('.tabs button', { hasText: 'Salate' }).click();
  await p.waitForTimeout(500);
  assert(Math.abs((await p.locator('#salate').boundingBox())!.y - 57) < 3, 'Salate should be at the top');
  assert.equal(await p.locator('.tabs .on').innerText(), 'Salate');
  await p.locator('.dish[data-nr="85"]').scrollIntoViewIfNeeded();
  await p.waitForTimeout(400);
  assert.equal(await p.locator('.tabs .on').innerText(), 'Pizza');
  await button(p, 'Suchen').click();
  const found = async (q: string): Promise<number[]> => {
    await p.locator('#search').fill(q);
    return p.locator('.dish:visible').evaluateAll((l) => l.map((e) => Number((e as HTMLElement).dataset.nr)));
  };
  assert.deepEqual(await found('132'), [132]);
  assert((await found('doner')).includes(3));
  assert((await found('Pilze')).includes(71));
  assert((await found('zwiebeln thunfisch')).length > 0);
  assert.deepEqual(await found('sushi'), []);
  await look(p, 'nothing-found');
  await found('halloumi');
  await look(p, 'search');
  await found('');
  await p.locator('.toggle').click();
  const veggie = await p.locator('.dish:visible').evaluateAll((l) => l.map((e) => Number((e as HTMLElement).dataset.nr)));
  assert(veggie.includes(132) && !veggie.includes(11) && !veggie.includes(20) && !veggie.includes(28));
  await look(p, 'vegetarian');
  await p.locator('.toggle').click();
  say('categories, search and vegetarian filter');

  // ---- from 3 to the vegetarian ones and back, without scrolling
  const isOpen = (nr: number): Promise<void> => p.locator('.sheet[open] h2', { hasText: new RegExp(`^Nr\\. ${nr}\\D`) }).waitFor();
  const ticked = (): Promise<string[]> => p.locator('.sheet .options .opt').filter({ has: p.locator('input:checked') }).allInnerTexts();
  await dish(p, 4);
  await opt(p, 'Kalb');
  await opt(p, 'Kräuter');
  await opt(p, 'ohne Zwiebeln');
  await opt(p, 'ohne Eisbergsalat');
  await look(p, 'with-meat');
  await button(p, 'vegetarisch').click();
  await isOpen(130);
  assert.deepEqual(await ticked(), ['Kräuter', 'ohne Eisbergsalat', 'ohne Zwiebeln']);
  await opt(p, 'Falafel \\+ Halloumi');
  await isOpen(133);
  await opt(p, 'Falafel 6,50');
  await isOpen(131);
  await look(p, 'vegetarian-side');
  await button(p, 'mit Fleisch').click();
  await isOpen(4);
  assert.deepEqual(await ticked(), ['Kräuter', 'ohne Eisbergsalat', 'ohne Zwiebeln']);
  await button(p, 'vegetarisch').click();
  await isOpen(131);
  await p.goBack();
  await closed(p);
  await dish(p, 141);
  await button(p, 'mit Fleisch').click();
  await isOpen(28);
  assert(!(await p.locator('.sheet .opt', { hasText: 'ohne Fleisch' }).count()));
  await take(p);
  await sees(p, 'Welches Fleisch willst du?');
  await p.goBack();
  await closed(p);
  await dish(p, 6);
  assert(!(await p.locator('.sides').count()));
  await p.goBack();
  await closed(p);
  say('switches between meat and vegetarian, back button closes the sheet');
  await c.close();
}

let orga: Page | undefined;
let mayClose = false, didClose = false;
const codes = new Map<string, string>();

async function removeAll(p: Page): Promise<void> {
  await p.locator('.views button').first().click();
  for (const name of NAMES) {
    const row = p.locator('.people > li').filter({ has: p.getByText(name, { exact: true }) });
    if (!(await row.count())) continue;
    await row.getByRole('button').click();
    await button(p, 'Rausnehmen').click();
    await p.locator('.sheet .main').click();
    await closed(p);
    await row.waitFor({ state: 'detached' });
  }
}

// ------------------------------------------------------------------ the evening

try {
  console.log(`${engine}, ${live ? 'live' : 'local'}`);
  const desk = await phone();
  orga = await open(desk, '/orga');
  await button(orga, 'Los').waitFor();
  await look(orga, 'orga-login');
  await orga.goto(`${base}/orga#${secret}`);
  await orga.reload();
  await orga.locator('.views').waitFor();
  assert.equal(await orga.evaluate(() => location.hash), '', 'The secret has to leave the address bar');
  say('organiser logs in with the link');
  if (live) await removeAll(orga);
  // With real guests on the list, the order stays open.
  mayClose = (await orga.locator('.people > li').count()) === 0;

  await button(orga, 'Leute dazuschreiben').click();
  await orga.locator('textarea').fill(C);
  await look(orga, 'orga-names');
  await orga.locator('.sheet .main').click();
  await closed(orga);
  const deadline = toInput(Date.now() + 86_400_000).slice(0, 11) + '16:00';
  const until = deadlineText(fromInput(deadline)!);
  if (!live) {
    await button(orga, 'Titel und Frist').click();
    await orga.getByLabel('Titel', { exact: true }).fill('Spieleabend');
    await orga.getByLabel('Bestellen geht bis').fill(deadline);
    await orga.getByLabel('Wie viele kommen?').fill('31');
    await orga.locator('.sheet .main').click();
    assert(await orga.locator('.sheet[open]').isVisible(), 'More than 30 people must be refused');
    await orga.getByLabel('Wie viele kommen?').fill('20');
    await look(orga, 'orga-title');
    await orga.locator('.sheet .main').click();
    await closed(orga);
    await sees(orga, `Bis ${until}. 0 von 20 haben geantwortet.`);
    assert.equal(await orga.locator('.counts li').last().innerText(), '20\nfehlen noch');
  }
  const shared = new URL((await orga.locator('.share a').getAttribute('href'))!).searchParams.get('text')!;
  assert(shared.startsWith(`Hi zusammen, sucht euch hier euer Essen aus:\n${base}`), shared);
  if (!live) assert(shared.endsWith(`\nBestellen geht bis ${until}.`), shared);
  clean(shared.replace(base, ''), 'WhatsApp group');
  if (engine === 'chromium') {
    await orga.locator('.share').getByRole('button', { name: 'Link kopieren' }).click();
    await sees(orga, 'Kopiert');
    assert.equal(await orga.evaluate(() => navigator.clipboard.readText()), base);
  }
  await look(orga, 'orga-people');
  say('one link for everybody, deadline and expected number');

  // ---- first guest
  const pocket = await phone();
  let p = await open(pocket, '/');
  await p.locator('#name').waitFor();
  if (!live) await sees(p, `Bestellen geht bis ${until}.`);
  await sees(p, START);
  await look(p, 'join');
  await contact(p, 'join');
  await button(p, 'Los').click();
  await sees(p, 'Schreib erst einen Namen rein.');
  await p.locator('#name').fill(` ${A} `);
  await button(p, 'Los').click();
  await sees(p, `Hallo ${A}, was willst du essen?`);
  await p.reload();
  await sees(p, `Hallo ${A}, was willst du essen?`);
  say('typing a name is enough');

  // The second phone of the same person, with the link the organiser sends
  await orga.reload();
  const link = async (name: string): Promise<string> => {
    await orga!.locator('.people > li').filter({ has: orga!.getByText(name, { exact: true }) }).getByRole('button').click();
    const href: string = (await orga!.locator('.sheet a').getAttribute('href'))!;
    let copied = '';
    if (engine === 'chromium') {
      await orga!.locator('.sheet').getByRole('button', { name: 'Link kopieren' }).click();
      await orga!.locator('.sheet').getByText('Kopiert').waitFor();
      copied = await orga!.evaluate(() => navigator.clipboard.readText());
    }
    await orga!.locator('.x').click();
    assert(href.startsWith('https://wa.me/?text=') && href.includes('%23') && !href.includes('#'), href);
    const text = new URL(href).searchParams.get('text')!;
    const code = /\/#([A-Z0-9]{6})\n/.exec(text)![1]!;
    assert.equal(text, `Hi ${name}, hier kannst du dir dein Essen aussuchen:\n${base}/#${code}\nFalls der Link nicht geht, gib auf der Seite den Code ${code} ein.`);
    clean(text.replace(base, ''), 'WhatsApp');
    if (engine === 'chromium') assert.equal(copied, `${base}/#${code}`);
    return code;
  };
  codes.set(A, await link(A));
  const other = await phone();
  p = await open(other, '/');
  await p.locator('#name').fill(A.toUpperCase());
  await button(p, 'Los').click();
  await sees(p, 'gibt es schon. Bist du das? Dann gib deinen Code ein.');
  assert.equal(await button(p, 'Code eingeben').count(), 1);
  await look(p, 'name-taken');
  await button(p, 'Code eingeben').click();
  await button(p, 'Ich bin neu hier').click();
  await p.locator('#name').waitFor();
  await button(p, 'Code eingeben').click();
  await look(p, 'code');
  await p.locator('#code').fill('AAAAAA');
  await button(p, 'Los').click();
  await sees(p, 'Den Code kenne ich nicht. Schau nochmal genau hin');
  await look(p, 'wrong-code');
  const spoken = codes.get(A)!.toLowerCase();
  await p.locator('#code').fill(` ${spoken.slice(0, 3)} ${spoken.slice(3)} `);
  await button(p, 'Los').click();
  await sees(p, `Hallo ${A}, was willst du essen?`);
  await p.close();
  p = await open(other, `/#${codes.get(A)}`);
  await p.locator('.dish').first().waitFor();
  assert.equal(p.url(), `${base}/`);
  await p.reload();
  await sees(p, `Hallo ${A}`);
  assert.equal(await p.locator('.dish[data-nr="3"] .name').innerText(), 'Nr. 3\nDöner');
  await look(p, 'menu');
  await contact(p, 'menu');
  say('wrong code, typed code, link and reload');

  const browsing = browse(codes.get(A)!).catch((e: Error) => { problems.push(`Looking around: ${e.message.split('\n').slice(0, 6).join('\n')}`); });

  // ---- half finished selection survives a reload
  await dish(p, 3);
  await take(p);
  await sees(p, 'Welches Fleisch willst du?');
  await look(p, 'missing-choice');
  await opt(p, 'Kalb');
  await opt(p, 'Knoblauch');
  await opt(p, 'Kräuter');
  await opt(p, 'ohne Zwiebeln');
  await p.locator('.note input').fill('<img src=x onerror=alert(1)>');
  await p.reload();
  await p.locator('.sheet[open]').waitFor();
  assert.deepEqual(await p.locator('.sheet input:checked').evaluateAll((l) => l.map((e) => (e.parentElement as HTMLElement).innerText)), ['Kalb', 'Kräuter', 'Knoblauch', 'ohne Zwiebeln']);
  assert.equal(await p.locator('.note input').inputValue(), '<img src=x onerror=alert(1)>');
  await look(p, 'after-reload');
  await take(p);
  await closed(p);
  await p.reload();
  await p.locator('.bottom b', { hasText: '7,00 €' }).waitFor();
  say('a reload loses nothing');

  // ---- both limits
  await dish(p, 81);
  const pic = await p.locator('.pic').getAttribute('src');
  await take(p);
  await sees(p, 'Welche Größe willst du?');
  await opt(p, 'groß');
  await opt(p, 'Mais');
  assert.notEqual(await p.locator('.pic').getAttribute('src'), pic, 'The picture has to follow the toppings');
  await look(p, 'pizza-toppings');
  await opt(p, 'Ei');
  await opt(p, 'Ananas');
  await opt(p, 'Salami');
  await take(p);
  await sees(p, 'Damit wärst du über 20 €. Nimm lieber was Kleineres.');
  await look(p, 'too-expensive');
  assert.equal(await p.locator('.sheet input:checked').count(), 5, 'The selection has to stay');
  await opt(p, 'Salami');
  await take(p);
  await closed(p);
  await p.locator('.bottom b', { hasText: '20,00 €' }).waitFor();
  await p.locator('.dish[data-nr="170"] .add').click();
  await sees(p, 'Mehr als zwei Sachen gehen leider nicht.');
  await look(p, 'too-many');
  await p.locator('.bottom b', { hasText: '20,00 €' }).waitFor();
  await contact(p, 'menu-with-bar');
  say('21,00 € and a third item are refused, exactly 20,00 € is fine');

  // ---- save, look, change
  await p.locator('.bottom button').click();
  await look(p, 'summary');
  await button(p, 'Abschicken').click();
  await sees(p, 'Ist notiert.');
  await sees(p, 'Kalb, Soße: Kräuter + Knoblauch, ohne Zwiebeln, „<img src=x onerror=alert(1)>“');
  assert.equal(await p.locator('.share .big').innerText(), codes.get(A));
  if (engine === 'chromium') {
    await button(p, 'Code kopieren').click();
    await sees(p, 'Kopiert');
    assert.equal(await p.evaluate(() => navigator.clipboard.readText()), codes.get(A));
    await button(p, 'Code kopieren').waitFor();
  }
  await look(p, 'done');
  await contact(p, 'done');
  await p.reload();
  await sees(p, 'Ist notiert.');
  await button(p, 'Ändern').click();
  await p.locator('.bottom button').click();
  await button(p, 'Rausnehmen').first().click();
  await button(p, 'Ändern').first().click();
  await opt(p, 'klein');
  await take(p);
  await look(p, 'changed-summary');
  await button(p, 'Änderung abschicken').click();
  await sees(p, 'Ist notiert.');
  assert.equal(await p.locator('.item').count(), 1);
  assert.equal(await p.locator('.sum b').innerText(), '10,00 €');
  say('saved, changed, replaced');

  // ---- Pizza Wunsch
  await button(p, 'Ändern').click();
  await dish(p, 106);
  await opt(p, 'klein');
  await sees(p, 'such dir 1 bis 5 aus, kostet nichts extra');
  for (const t of ['Mais', 'Spinat', 'Ananas', 'Salami', 'Paprika']) await opt(p, t);
  await opt(p, 'Oliven');
  assert.equal(await p.locator('.sheet .foot .error').innerText(), 'Mehr als 5 gehen nicht drauf.');
  await look(p, 'pizza-wunsch');
  await p.locator('.x').click();
  await closed(p);

  // ---- a second name in the same browser
  await p.reload();
  await sees(p, 'Ist notiert.');
  await button(p, 'Für noch jemanden bestellen').click();
  await sees(p, 'Für wen noch?');
  await look(p, 'join-another');
  await p.locator('#name').fill(B);
  await button(p, 'Los').click();
  await sees(p, `Hallo ${B}`);
  await look(p, 'two-names');
  await p.locator('.mine button', { hasText: A }).click();
  await sees(p, `Das hast du bestellt, ${A}:`);
  await look(p, 'two-names-done');
  await orga.reload();
  codes.set(B, await link(B));

  // ---- another code while the page is still open
  await p.evaluate((code) => { location.hash = code; }, codes.get(B)!);
  await sees(p, `Hallo ${B}`);
  assert.equal(p.url(), `${base}/`);
  assert(await p.locator('.bottom').isHidden(), 'The next person must not see the other order');
  await button(p, 'Ich esse nicht mit').click();
  await look(p, 'not-eating');
  await p.locator('.sheet .main').click();
  await sees(p, 'Alles klar, du isst nicht mit.');
  await look(p, 'not-eating-done');
  say('two names in one browser, the new code wins, not eating is saved');

  // ---- a name from the list, typed by its owner
  const third = await phone();
  const c = await open(third, '/');
  await c.locator('#name').fill(C.toLowerCase());
  await button(c, 'Los').click();
  await sees(c, `Hallo ${C}`);
  // How it looks after the deadline
  const now = await c.evaluate(() => fetch('/api/me').then((r) => r.json() as Promise<object>));
  await c.route('**/api/me', (r) => r.fulfill({ json: { ...now, open: false, late: true } }));
  await c.reload();
  await sees(c, 'Die Zeit ist um.');
  await look(c, 'late');
  await contact(c, 'late');
  await third.close();
  say('a name from the list is taken over');

  // Closing the order would get in its way.
  await browsing;
  // ---- close
  await orga.reload();
  await orga.locator('.views').waitFor();
  await orga.locator('.topline .link').click();
  await sees(orga, C);
  await look(orga, 'orga-close');
  if (mayClose) {
    await p.goto(`${base}/#${codes.get(A)}`);
    await p.reload();
    await button(p, 'Ändern').click();
    await p.locator('.bottom button').click();
    await button(orga, 'Trotzdem schließen').click();
    didClose = true;
    await sees(orga, 'Bestellung ist zu');
    await button(p, 'Änderung abschicken').click();
    await sees(p, 'Die Bestellung ist raus.');
    await sees(p, 'Das hier hast du genommen:');
    assert.equal(await p.locator('main button:visible').count(), 0);
    await look(p, 'closed');
    say('closed: missing people are named, guests can only read');
  } else await orga.locator('.x').click();

  // ---- merged order
  await orga.locator('.views button').nth(1).click();
  await look(orga, 'orga-order', true);
  await sees(orga, 'Nr. 81');
  if (engine === 'chromium') {
    await button(orga, 'Text kopieren').click();
    await sees(orga, 'Kopiert');
    const text = await orga.evaluate(() => navigator.clipboard.readText());
    clean(text, 'copied order');
    assert(!NAMES.some((n) => text.includes(n)), 'No names in the order');
    if (!live) assert.match(text, /^PIZZA\n1x Nr\. 81 .*, klein, extra Ananas \+ Ei \+ Mais\n\n1 Teil, zusammen 10,00 €$/);
  }
  await orga.emulateMedia({ media: 'print' });
  await look(orga, 'orga-print', true);
  await orga.emulateMedia({ media: 'screen' });
  // ---- boxes to tick, remembered in this browser and always empty on paper
  const boxes = orga.locator('.merged input');
  await boxes.first().click();
  await orga.reload();
  await orga.locator('.views button').nth(1).click();
  assert(await boxes.first().isChecked(), 'The tick should survive a reload');
  await orga.emulateMedia({ media: 'print' });
  assert.equal(await boxes.first().evaluate((e) => getComputedStyle(e).backgroundImage), 'none');
  await orga.emulateMedia({ media: 'screen' });
  await boxes.first().click();
  assert.equal(await orga.evaluate(() => localStorage.getItem('abgehakt')), '[]');
  await button(orga, 'Beispiel ansehen').click();
  await sees(orga, 'Nr. 3 Döner:');
  await look(orga, 'orga-example', true);
  // No totals above the kinds of a dish: whatever has a number in front is made exactly that often.
  const counts = await orga.locator('.merged .n').allTextContents();
  assert.equal(`${counts.reduce((sum, n) => sum + parseInt(n), 0)} Teile`, (await orga.locator('.merged .all').textContent())!.split(',')[0]);
  assert.equal(await boxes.count(), 11);
  // A single dish starts at the edge, the kinds of a dish are indented.
  const left = (which: string): Promise<number[]> => orga!.locator(`.merged ${which} .n`).evaluateAll((l) => l.map((e) => e.getBoundingClientRect().x));
  assert(Math.min(...await left('.part')) - Math.max(...await left('label:not(.part)')) > 15, 'A dish looks like a kind of the one above it');
  await orga.locator('.merged label', { hasText: 'bitte halbieren' }).click();
  await orga.locator('.merged label', { hasText: 'Pizza Salami' }).click();
  assert.equal(await orga.locator('.merged .ticked').count(), 2);
  assert.equal(await orga.evaluate(() => localStorage.getItem('abgehakt')), '[]');
  await look(orga, 'orga-example-ticked', true);
  if (engine === 'chromium') {
    await button(orga, 'Text kopieren').click();
    await sees(orga, 'Kopiert');
    assert((await orga.evaluate(() => navigator.clipboard.readText())).startsWith('BEISPIEL, KEINE ECHTE BESTELLUNG\n\nDÖNER\nNr. 3 Döner:\n   2x '));
  }
  await orga.emulateMedia({ media: 'print' });
  await sees(orga, 'Beispiel, keine echte Bestellung');
  await look(orga, 'orga-example-print', true);
  await orga.emulateMedia({ media: 'screen' });
  await button(orga, 'Zur echten Bestellung').click();
  await button(orga, 'Beispiel ansehen').click();
  // Coming back to the tab always shows the real order.
  await orga.locator('.views button').nth(1).click();
  await button(orga, 'Beispiel ansehen').waitFor();
  assert.equal(await orga.locator('.printtitle').textContent(), 'Bestellung');
  await orga.locator('.views button').nth(2).click();
  await sees(orga, 'Wer bekommt was');
  await look(orga, 'orga-who', true);
  // ---- on paper without prices, or with them and then the PDF says so in its name
  const prices = (): Promise<number> => orga!.locator('.gets .owes:visible, .owed:visible').count();
  const all = await prices();
  assert(all >= 2, 'The page itself shows prices');
  await orga.evaluate(() => { window.print = () => { document.body.dataset.pdf = document.title; }; });
  const pdf = (): Promise<string> => orga!.evaluate(() => document.body.dataset.pdf!);
  await button(orga, 'Drucken').click();
  const usual = await pdf();
  assert(usual.startsWith('Bestellung ') && !usual.includes('Preis'), usual);
  await orga.emulateMedia({ media: 'print' });
  assert.equal(await prices(), 0);
  assert(!(await orga.locator('.merged').innerText()).includes('€'));
  await look(orga, 'orga-who-print', true);
  await orga.emulateMedia({ media: 'screen' });
  await button(orga, 'Drucken mit Preisen').click();
  assert.equal(await pdf(), `${usual} mit Preisen`);
  await orga.emulateMedia({ media: 'print' });
  assert.equal(await prices(), all);
  await look(orga, 'orga-who-print-prices', true);
  await orga.emulateMedia({ media: 'screen' });
  await button(orga, 'Drucken').click();
  assert.equal(await pdf(), usual);
  await orga.emulateMedia({ media: 'print' });
  assert.equal(await prices(), 0, 'The next print is without prices again');
  await orga.emulateMedia({ media: 'screen' });
  say('merged order, print page and Wer bekommt was');

  // ---- new code
  await orga.locator('.views button').first().click();
  await orga.locator('.people > li').filter({ has: orga.getByText(A, { exact: true }) }).getByRole('button').click();
  await look(orga, 'orga-more');
  await button(orga, 'Neuer Code').click();
  await look(orga, 'orga-new-code');
  await orga.locator('.sheet .main').click();
  await closed(orga);
  await p.goto(`${base}/#${codes.get(A)}`);
  await p.reload();
  await sees(p, 'Den Code kenne ich nicht.');
  say('a new code replaces the old link');
  await waiting;
  say('nobody waits forever when something does not arrive');
} catch (e) {
  problems.push(e instanceof Error ? e.message.split('\n').slice(0, 6).join('\n') : String(e));
  let i = 0;
  for (const c of browser.contexts()) for (const p of c.pages()) { shooting.add(p); await p.screenshot({ path: `${out}/failed-${++i}.png` }).catch(() => {}); }
} finally {
  if (orga) {
    try {
      await orga.reload();
      await orga.locator('.views').waitFor();
      await removeAll(orga);
      say('test people removed');
      if (didClose) {
        await orga.locator('.topline .link').click();
        await orga.locator('.sheet .main').click();
        await sees(orga, 'Bestellung ist offen');
        say('ordering is open again');
      }
    } catch (e) { problems.push(`Could not remove ${NAMES.join(', ')}: ${(e as Error).message.split('\n')[0]}`); }
  }
  await browser.close();
  server?.kill();
  rmSync(store, { recursive: true, force: true });
}

if (problems.length) {
  console.log(`\n${[...new Set(problems)].map((x) => `  !!  ${x.replaceAll(secret, '***')}`).join('\n')}`);
  process.exitCode = 1;
} else console.log(`All fine, ${step} screenshots in ${out}`);
