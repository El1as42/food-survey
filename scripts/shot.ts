// node scripts/shot.ts <page.html or url> <out.png> [width] [height] [full]
import { chromium } from 'playwright';
import { resolve } from 'node:path';
const [, , src, out, w = '1200', h = '900', full] = process.argv;
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: 2 });
await p.goto(/^(https?|file|data):/.test(src!) ? src! : 'file://' + resolve(src!));
await p.screenshot({ path: out!, fullPage: full === 'full' });
await b.close();
