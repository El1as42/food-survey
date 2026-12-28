import { describe, expect, it } from 'vitest';
import { deadlineText, fromInput, toInput } from '../src/shared/deadline.ts';

describe('the deadline', () => {
  it('means German time in winter and in summer', () => {
    expect(new Date(fromInput('2026-12-29T16:00')!).toISOString()).toBe('2026-12-29T15:00:00.000Z');
    expect(new Date(fromInput('2027-07-01T16:00')!).toISOString()).toBe('2027-07-01T14:00:00.000Z');
  });
  it('is written the way people say it', () => {
    expect(deadlineText(fromInput('2026-12-29T16:00')!)).toBe('Dienstag, 29.12. um 16\u00a0Uhr');
    expect(deadlineText(fromInput('2027-01-02T09:05')!)).toBe('Samstag, 2.1. um 9:05\u00a0Uhr');
    expect(deadlineText(fromInput('2027-01-03T00:00')!)).toBe('Sonntag, 3.1. um 0\u00a0Uhr');
  });
  it('survives the way into the field and back, also around the clock changes', () => {
    for (let ms = Date.UTC(2026, 11, 1); ms < Date.UTC(2027, 11, 1); ms += 5 * 3600_000 + 7 * 60_000) {
      const back = fromInput(toInput(ms))!;
      // The hour that happens twice in October may come back as its twin.
      expect([0, 3600_000]).toContain(Math.abs(back - ms));
      expect(toInput(back)).toBe(toInput(ms));
    }
  });
  it('knows moments that do not exist', () => {
    for (const x of ['', 'morgen', '2027-02-31T10:00', '2027-03-28T02:30']) expect(fromInput(x)).toBeNull();
  });
});
