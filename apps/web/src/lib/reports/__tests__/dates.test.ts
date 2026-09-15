import { describe, expect, it } from 'vitest';
import {
  localDateString,
  startOfLocalDay,
  endOfLocalDay,
  startOfLocalMonth,
  addDays,
} from '../dates';

describe('clinic-timezone day boundaries', () => {
  it('returns local date string in the clinic timezone', () => {
    const date = new Date('2026-08-02T22:30:00Z');
    expect(localDateString(date, 'Asia/Beirut')).toBe('2026-08-03');
    expect(localDateString(date, 'UTC')).toBe('2026-08-02');
  });

  it('computes start/end of local day around the date line', () => {
    const date = new Date('2026-08-02T22:30:00Z');
    const start = startOfLocalDay(date, 'Asia/Beirut');
    expect(start.toISOString()).toBe('2026-08-02T21:00:00.000Z');
    const end = endOfLocalDay(date, 'Asia/Beirut');
    expect(end.toISOString()).toBe('2026-08-03T21:00:00.000Z');
  });

  it('handles UTC timezone cleanly', () => {
    const date = new Date('2026-08-02T12:00:00Z');
    expect(startOfLocalDay(date, 'UTC').toISOString()).toBe('2026-08-02T00:00:00.000Z');
    expect(endOfLocalDay(date, 'UTC').toISOString()).toBe('2026-08-03T00:00:00.000Z');
  });

  it('computes start of local month', () => {
    const date = new Date('2026-08-15T12:00:00Z');
    expect(startOfLocalMonth(date, 'UTC').toISOString()).toBe('2026-08-01T00:00:00.000Z');
    expect(startOfLocalMonth(date, 'Asia/Beirut').toISOString()).toBe('2026-07-31T21:00:00.000Z');
  });

  it('addDays moves by whole days', () => {
    const base = new Date('2026-08-02T00:00:00Z');
    expect(addDays(base, -13).toISOString()).toBe('2026-07-20T00:00:00.000Z');
    expect(addDays(base, 1).toISOString()).toBe('2026-08-03T00:00:00.000Z');
  });
});
