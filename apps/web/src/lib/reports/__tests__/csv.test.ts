import { describe, expect, it } from 'vitest';
import { toCsv, csvFileName, escapeFileName } from '../csv';

interface Row {
  name: string;
  age: number;
  note: string | null;
}

const columns = [
  { key: 'name', header: 'Name', value: (r: Row) => r.name },
  { key: 'age', header: 'Age', value: (r: Row) => r.age },
  { key: 'note', header: 'Note', value: (r: Row) => r.note },
];

describe('toCsv', () => {
  it('emits a header line', () => {
    expect(toCsv(columns, [])).toBe('Name,Age,Note\r\n');
  });

  it('writes rows with CRLF line endings', () => {
    const csv = toCsv(columns, [{ name: 'Ali', age: 30, note: 'ok' }]);
    expect(csv).toBe('Name,Age,Note\r\nAli,30,ok\r\n');
  });

  it('quotes cells containing commas, quotes, and newlines', () => {
    const csv = toCsv(columns, [{ name: 'A, B', age: 1, note: 'said "hi"' }]);
    expect(csv).toBe('Name,Age,Note\r\n"A, B",1,"said ""hi"""\r\n');
  });

  it('emits empty cells for null and undefined', () => {
    const csv = toCsv(columns, [{ name: 'X', age: 2, note: null }]);
    expect(csv).toBe('Name,Age,Note\r\nX,2,\r\n');
  });

  it('round-trips multi-line notes', () => {
    const csv = toCsv(columns, [{ name: 'Y', age: 3, note: 'line1\nline2' }]);
    expect(csv).toBe('Name,Age,Note\r\nY,3,"line1\nline2"\r\n');
  });
});

describe('csvFileName', () => {
  it('builds a safe filename with date', () => {
    const name = csvFileName('appointments', 'My Clinic!', new Date('2026-08-02T10:00:00Z'));
    expect(name).toBe('appointments_MyClinic_2026-08-02.csv');
  });
});

describe('escapeFileName', () => {
  it('strips unsafe characters', () => {
    expect(escapeFileName('a/b\\c:*.d')).toBe('abcd');
  });
});
