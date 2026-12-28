import { describe, expect, it } from 'vitest';
import { orderText, mergeOrder } from '../src/shared/merge.ts';
import { DISHES, GROUPS } from '../src/shared/menu.ts';
import { groupText, inviteText, START, whatsappLink } from '../src/shared/texts.ts';
import { wishesFor } from '../src/shared/wishes.ts';
import { clean, randomInput } from './random.ts';
import { Rng } from '../src/art/core.ts';

declare global {
  interface ImportMeta { glob(paths: string[], options: object): Record<string, string> }
}

const FORBIDDEN = /[;\u002d\u00ad\u2010-\u2015\u2212]/;
const sources = import.meta.glob(['../src/web/*.ts', '../src/web/*.html', '../src/worker/index.ts', '../src/shared/*.ts'], { query: '?raw', import: 'default', eager: true });

/** Every piece of German text in the code, also messages that hardly ever show up. */
function texts(source: string, html: boolean): string[] {
  const code = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '');
  const found = html
    ? [...code.matchAll(/>([^<>]+)</g), ...code.matchAll(/name="description" content="([^"]*)"/g)].map((m) => m[1]!)
    : [...code.matchAll(/'((?:[^'\\\n]|\\.)*)'|`((?:[^`\\]|\\.)*)`/g)].map((m) => m[1] ?? m[2]!.replace(/\$\{[^}]*\}/g, 'X'));
  // Sentences and labels: they start with a capital letter or contain a space between words.
  return found.filter((t) => /^[A-ZÄÖÜ][a-zäöüß]+/.test(t) || /[a-zäöüß,.] [A-ZÄÖÜa-zäöüß]/.test(t))
    .filter((t) => !/^(Content|SELECT|INSERT|UPDATE|DELETE|Set|Cache|CF|Path)\b|^\s*INSERT|class=|SameSite|^image\/|is missing or|^guest\||nosniff/.test(t));
}

describe('wording', () => {
  it('uses no dashes and no semicolons anywhere people can see it', () => {
    const all = Object.entries(sources).flatMap(([file, s]) => texts(s, file.endsWith('.html')).map((t) => `${file}: ${t}`));
    expect(all.length).toBeGreaterThan(80);
    // Class names such as "warn two" are allowed to be odd, sentences are not.
    expect(all.filter((t) => FORBIDDEN.test(t.slice(t.indexOf(': ') + 2).replace(START, '').replace('Jugend-Weihnachtsfeier', '')))).toEqual([]);
  });
  it('keeps them out of the menu, the wishes and the copied order', () => {
    const shown = [...DISHES.flatMap((d) => [d.name, d.order_name, d.description, ...wishesFor(d)]), ...Object.values(GROUPS).flatMap((g) => [g.label, g.none_label, ...(g.values ?? [])])];
    expect(shown.filter((t) => t && FORBIDDEN.test(t))).toEqual([]);
    const rng = new Rng(5);
    expect(orderText(mergeOrder(Array.from({ length: 400 }, () => clean(randomInput(rng)))))).not.toMatch(FORBIDDEN);
  });
  it('writes the invitation with a link that survives WhatsApp', () => {
    const text = inviteText('Anna', 'https://essen.example', 'K7M4TQ');
    expect(text).toBe('Hi Anna, hier kannst du dir dein Essen aussuchen:\nhttps://essen.example/#K7M4TQ\nFalls der Link nicht geht, gib auf der Seite den Code K7M4TQ ein.');
    expect(text).not.toMatch(FORBIDDEN);
    expect(whatsappLink(text)).toContain('https%3A%2F%2Fessen.example%2F%23K7M4TQ');
    expect(whatsappLink(text)).not.toContain('#');
  });
  it('writes the message for the group', () => {
    const until = Date.UTC(2026, 11, 29, 15);
    expect(groupText('https://essen.example', until)).toBe('Hi zusammen, sucht euch hier euer Essen aus:\nhttps://essen.example\nBestellen geht bis Dienstag, 29.12. um 16\u00a0Uhr.');
    expect(groupText('https://essen.example', null)).toBe('Hi zusammen, sucht euch hier euer Essen aus:\nhttps://essen.example');
    expect(groupText('https://essen.example', until)).not.toMatch(FORBIDDEN);
  });
  it('never gives the limits away in advance', () => {
    expect(groupText('https://essen.example', null)).not.toMatch(/20|30|zwei|drei/);
    expect(inviteText('Anna', 'https://essen.example', 'K7M4TQ')).not.toMatch(/20|zwei/);
  });
});
