/** 750 becomes "7,50 €". Written by hand so it looks the same everywhere. */
export function euro(cents: number): string {
  return `${Math.floor(cents / 100)},${String(cents % 100).padStart(2, '0')} €`;
}
