/**
 * RFC 4180 CSV generation. Pure, dependency-free, testable.
 */

export type CsvCell = string | number | boolean | null | undefined;

export interface CsvColumn<T> {
  key: string;
  header: string;
  value: (row: T) => CsvCell;
}

function escapeCell(value: CsvCell): string {
  if (value === null || value === undefined) return '';
  const text = String(value);
  if (/[",\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export function toCsv<T>(columns: Array<CsvColumn<T>>, rows: T[]): string {
  const lines: string[] = [columns.map((c) => escapeCell(c.header)).join(',')];
  for (const row of rows) {
    lines.push(columns.map((c) => escapeCell(c.value(row))).join(','));
  }
  return `${lines.join('\r\n')}\r\n`;
}

export function csvFileName(prefix: string, clinicSlug: string, date = new Date()): string {
  const iso = date.toISOString().slice(0, 10);
  const safe = clinicSlug.replace(/[^a-z0-9-_]/gi, '');
  return `${prefix}_${safe}_${iso}.csv`;
}

export function escapeFileName(name: string): string {
  return name.replace(/[^a-zA-Z0-9-_]/g, '');
}
