// The party is in Germany, so a deadline always means German time, no matter
// how a phone is set.
const PARTS = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Berlin', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
});
const DAYS = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];

/** What a clock on the wall in Berlin shows, as if it were UTC. */
function wall(ms: number): number {
  const p = Object.fromEntries(PARTS.formatToParts(ms).map((x) => [x.type, Number(x.value)]));
  return Date.UTC(p.year!, p.month! - 1, p.day!, p.hour!, p.minute!);
}

/** The value for a date and time field: "2026-12-29T16:00" */
export const toInput = (ms: number): string => new Date(wall(ms)).toISOString().slice(0, 16);

/** The other way round. Null when there is no such moment. */
export function fromInput(value: string): number | null {
  const guess = Date.parse(`${value.slice(0, 16)}:00Z`);
  if (Number.isNaN(guess)) return null;
  // Twice, because the first guess may lie on the other side of a clock change.
  let ms = guess - (wall(guess) - guess);
  ms = guess - (wall(ms) - ms);
  return toInput(ms) === value.slice(0, 16) ? ms : null;
}

/** "Dienstag, 29.12. um 16 Uhr", with a space in "16 Uhr" that never breaks. */
export function deadlineText(ms: number): string {
  const d = new Date(wall(ms)), min = d.getUTCMinutes();
  return `${DAYS[d.getUTCDay()]}, ${d.getUTCDate()}.${d.getUTCMonth() + 1}. um ${d.getUTCHours()}${min ? `:${String(min).padStart(2, '0')}` : ''}\u00a0Uhr`;
}
