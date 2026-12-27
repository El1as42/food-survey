// Draws all pictures onto one page and takes a screenshot, to judge them by eye.
// node scripts/overview.ts <out folder> [first] [last]
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';
import { drawDish } from '../src/art/dish.ts';
import { DISHES } from '../src/shared/menu.ts';

const [, , out = 'e2e/out', first = '0', last = '999'] = process.argv;
mkdirSync(out, { recursive: true });
const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const cells = DISHES.filter((d) => d.nr >= +first && d.nr <= +last).map((d) => {
  const src = `data:image/svg+xml,${encodeURIComponent(drawDish(d).toString())}`;
  return `<figure><img class="big" src="${src}"><figcaption><img class="small" src="${src}"><span><b>${d.nr} ${esc(d.order_name)}</b><br>${esc(d.description)}</span></figcaption></figure>`;
});
const html = `<!doctype html><meta charset="utf-8"><title>Alle Bilder</title><style>
body{margin:16px;font:12px/1.3 system-ui,sans-serif;color:#3b2116;background:#fff;display:grid;grid-template-columns:repeat(auto-fill,minmax(270px,1fr));gap:18px 14px}
figure{margin:0}.big{width:100%;display:block}.small{width:84px;background:#f6efe2;border-radius:10px;flex:none}
figcaption{display:flex;gap:8px;align-items:center}</style>${cells.join('')}`;
const file = join(out, `bilder-${first}-${last}.html`);
writeFileSync(file, html);
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1480, height: 900 } });
await page.goto('file://' + resolve(file));
await page.screenshot({ path: file.replace('.html', '.png'), fullPage: true });
await browser.close();
