// Builds everything that gets served into dist/.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { build, type Plugin } from 'esbuild';
import sharp from 'sharp';
import { drawDish } from '../src/art/dish.ts';
import { DISHES } from '../src/shared/menu.ts';

/** Collected first and written in one go, so a running dev server never sees half a site. */
const files = new Map<string, string | Buffer>();

const hash = (s: string | Buffer): string => createHash('sha256').update(s).digest('hex').slice(0, 10);
/** Files in /a have their content in the name, so browsers may keep them forever. */
const put = (name: string, ext: string, data: string | Buffer): string => {
  const file = `/a/${name}.${hash(data)}.${ext}`;
  files.set(file, data);
  return file;
};

// The list shows up to 142 pictures. As SVG each of them costs an older phone a
// noticeable moment while scrolling, so the list gets them as small bitmaps. The
// sheet draws the SVG itself, because there it changes with the toppings.
const pictures = await Promise.all(DISHES.map(async (d) =>
  [d.nr, await sharp(Buffer.from(drawDish(d).toString())).resize(240, 200).webp({ quality: 80, effort: 4 }).toBuffer()] as const));
const art = `/bilder/${hash(Buffer.concat(pictures.map(([, b]) => b)))}`;
for (const [nr, webp] of pictures) files.set(`${art}/${nr}.webp`, webp);
// On the first page and in the browser tab: the big Döner, it fills the frame best.
files.set('/icon.svg', drawDish(DISHES.find((d) => d.nr === 7)!).toString());

/** The page doesn't need the notes for us, the printed codes or the photo names. */
const slimMenu: Plugin = {
  name: 'slim-menu',
  setup(b) {
    b.onLoad({ filter: /menu\.json$/ }, ({ path }) => {
      const menu = JSON.parse(readFileSync(path, 'utf8'));
      delete menu.code_legend;
      for (const c of menu.categories) for (const d of c.items) { delete d.codes; delete d.check; delete d.page; }
      return { contents: JSON.stringify(menu), loader: 'json' };
    });
  },
};

const font = put('schrift', 'woff2', readFileSync('node_modules/@fontsource-variable/rubik/files/rubik-latin-wght-normal.woff2'));

async function bundle(entry: string): Promise<string> {
  const css = entry.endsWith('.css');
  const r = await build({
    entryPoints: [entry], bundle: true, minify: true, write: false, format: css ? undefined : 'esm',
    // <dialog> needs at least these, everything newer gets translated.
    target: ['safari15.4', 'chrome88', 'firefox98'], legalComments: 'none', plugins: [slimMenu], external: ['%FONT%'],
    define: { ART: JSON.stringify(art) },
  });
  const text = r.outputFiles[0]!.text.replaceAll('%FONT%', font);
  return put(entry.split('/').pop()!.split('.')[0]!, css ? 'css' : 'js', text);
}

// The address is a real person's, so it stays out of the repo like the login link.
// It goes straight into the page, so it is there even when nothing else loads.
const mail = existsSync('support-mail.txt') ? readFileSync('support-mail.txt', 'utf8').trim() : '';
if (mail && !/^[\w.+-]+@[\w-]+(\.[\w-]+)+$/.test(mail)) throw new Error('support-mail.txt has to contain one mail address and nothing else.');
const support = mail && `<footer class="support">Fragen oder Probleme? Schreib mir an <a href="mailto:${mail}">${mail}</a></footer>`;

const [guest, orga, css] = await Promise.all(['src/web/guest.ts', 'src/web/orga.ts', 'src/web/style.css'].map(bundle));
for (const page of ['index', 'orga']) {
  const html = readFileSync(`src/web/${page}.html`, 'utf8')
    .replace('%GUEST%', guest!).replace('%ORGA%', orga!).replace('%CSS%', css!).replace('%FONT%', font).replace('%SUPPORT%', support);
  files.set(`/${page}.html`, html);
}

files.set('/_headers', `/*
  Content-Security-Policy: default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'
  Referrer-Policy: no-referrer
  X-Content-Type-Options: nosniff
  X-Robots-Tag: noindex
/a/*
  ! Cache-Control
  Cache-Control: public, max-age=31536000, immutable
/bilder/*
  ! Cache-Control
  Cache-Control: public, max-age=31536000, immutable
`);
files.set('/robots.txt', 'User-agent: *\nDisallow: /\n');

rmSync('dist', { recursive: true, force: true });
for (const [file, data] of files) {
  mkdirSync(dirname(`dist${file}`), { recursive: true });
  writeFileSync(`dist${file}`, data);
}
console.log(`Built ${pictures.length} pictures, ${guest}, ${orga}, ${css}`);
if (!mail) console.log('No support-mail.txt, so the page has no line with a mail address at the bottom.');
