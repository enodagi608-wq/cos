import { NextResponse } from 'next/server';
import { toCsv, CsvColumn } from './csv';
import { escapeFileName } from './csv';

/**
 * PostgREST embedded resources are typed as arrays when the parent
 * select returns many rows; object when single. Normalize at runtime.
 */
export function first<T>(value: T | T[] | null | undefined): T | null {
  if (Array.isArray(value)) return value[0] ?? null;
  return value ?? null;
}

export function csvResponse<T>(columns: Array<CsvColumn<T>>, rows: T[], filename: string): NextResponse {
  const body = toCsv(columns, rows);
  return new NextResponse(body, {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${escapeFileName(filename)}"`,
      'Cache-Control': 'no-store',
    },
  });
}

export function pdfResponse(pdf: Uint8Array, filename: string): NextResponse {
  return new NextResponse(new Uint8Array(pdf), {
    status: 200,
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${escapeFileName(filename)}"`,
      'Cache-Control': 'no-store',
    },
  });
}
