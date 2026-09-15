/**
 * Generic report PDF builder (pdf-lib, pure JS — no native deps).
 * Renders a header band, optional subtitle, a column table with
 * page breaks, and a footer. English only (matches invoice PDFs).
 */

import { PDFDocument, PDFFont, PDFPage, StandardFonts, rgb, Color } from 'pdf-lib';

const PAGE_WIDTH = 595.28; // A4 portrait
const PAGE_HEIGHT = 841.89;
const MARGIN = 48;
const FOOTER_Y = 64;

const COLOR_PRIMARY = rgb(0.15, 0.3, 0.85);
const COLOR_TEXT = rgb(0.1, 0.11, 0.14);
const COLOR_MUTED = rgb(0.4, 0.42, 0.47);
const COLOR_LINE = rgb(0.89, 0.9, 0.93);
const COLOR_ALT = rgb(0.96, 0.97, 0.99);

export interface ReportColumn {
  header: string;
  width: number;
  align?: 'left' | 'right';
}

export interface ReportRow {
  cells: string[];
}

export interface BuildReportPdfOptions {
  title: string;
  subtitle: string;
  clinicName: string;
  columns: ReportColumn[];
  rows: ReportRow[];
  generatedAt: Date;
}

export async function buildReportPdf(options: BuildReportPdfOptions): Promise<Uint8Array> {
  const { title, subtitle, clinicName, columns, rows, generatedAt } = options;
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const fontMono = await doc.embedFont(StandardFonts.Courier);

  let page = doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  let y = PAGE_HEIGHT - 150;
  let pageNumber = 1;

  const drawHeader = (target: PDFPage): void => {
    target.drawRectangle({
      x: 0,
      y: PAGE_HEIGHT - 84,
      width: PAGE_WIDTH,
      height: 84,
      color: COLOR_PRIMARY,
    });
    target.drawText('COS', { x: MARGIN, y: PAGE_HEIGHT - 56, size: 22, font: fontBold, color: rgb(1, 1, 1) });
    target.drawText('Clinic Operating System', { x: MARGIN, y: PAGE_HEIGHT - 74, size: 10, font, color: rgb(0.92, 0.95, 1) });
    const titleWidth = fontBold.widthOfTextAtSize(title, 16);
    target.drawText(title, { x: PAGE_WIDTH - MARGIN - titleWidth, y: PAGE_HEIGHT - 52, size: 16, font: fontBold, color: rgb(1, 1, 1) });
    target.drawText(subtitle, { x: PAGE_WIDTH - MARGIN - 170, y: PAGE_HEIGHT - 70, size: 9, font, color: rgb(0.92, 0.95, 1) });
  };

  const drawFooter = (target: PDFPage, pageNo: number): void => {
    target.drawLine({ start: { x: MARGIN, y: FOOTER_Y + 12 }, end: { x: PAGE_WIDTH - MARGIN, y: FOOTER_Y + 12 }, thickness: 1, color: COLOR_LINE });
    target.drawText(clinicName, { x: MARGIN, y: FOOTER_Y, size: 8, font, color: COLOR_MUTED });
    target.drawText(
      `Generated ${generatedAt.toISOString().slice(0, 16).replace('T', ' ')} UTC  |  Page ${pageNo}`,
      { x: PAGE_WIDTH - MARGIN - 190, y: FOOTER_Y, size: 8, font: fontMono, color: COLOR_MUTED },
    );
  };

  const drawColumnHeaders = (target: PDFPage): void => {
    let x = MARGIN;
    for (const col of columns) {
      const textWidth = fontBold.widthOfTextAtSize(col.header, 9);
      const offset = col.align === 'right' ? Math.max(0, col.width - textWidth) : 0;
      target.drawText(col.header, { x: x + offset, y, size: 9, font: fontBold, color: COLOR_TEXT });
      x += col.width;
    }
    target.drawLine({ start: { x: MARGIN, y: y - 4 }, end: { x: PAGE_WIDTH - MARGIN, y: y - 4 }, thickness: 1, color: COLOR_LINE });
    y -= 18;
  };

  drawHeader(page);

  page.drawText(clinicName, { x: MARGIN, y, size: 13, font: fontBold, color: COLOR_TEXT });
  y -= 16;
  page.drawText(`Generated ${generatedAt.toISOString().slice(0, 16).replace('T', ' ')} UTC`, { x: MARGIN, y, size: 10, font, color: COLOR_MUTED });
  y -= 26;

  const totalWidth = columns.reduce((sum, c) => sum + c.width, 0);
  if (totalWidth > PAGE_WIDTH - MARGIN * 2) {
    throw new Error(`Report columns exceed page width (${totalWidth}px available: ${PAGE_WIDTH - MARGIN * 2}px)`);
  }

  drawColumnHeaders(page);

  let rowIndex = 0;
  for (const row of rows) {
    if (y < FOOTER_Y + 60) {
      drawFooter(page, pageNumber);
      page = doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
      drawHeader(page);
      y = PAGE_HEIGHT - 132;
      drawColumnHeaders(page);
      pageNumber += 1;
    }

    if (rowIndex % 2 === 1) {
      page.drawRectangle({ x: MARGIN, y: y - 13, width: PAGE_WIDTH - MARGIN * 2, height: 16, color: COLOR_ALT });
    }

    let x = MARGIN;
    for (let i = 0; i < columns.length; i += 1) {
      const col = columns[i] as ReportColumn;
      const cell = row.cells[i] ?? '';
      const textWidth = font.widthOfTextAtSize(cell, 9);
      const offset = col.align === 'right' ? Math.max(0, col.width - textWidth) : 0;
      page.drawText(cell, { x: x + offset, y, size: 9, font, color: COLOR_TEXT, maxWidth: col.width });
      x += col.width;
    }
    y -= 18;
    rowIndex += 1;
  }

  drawFooter(page, pageNumber);
  return doc.save();
}

export function pdfFileName(prefix: string, clinicSlug: string, date = new Date()): string {
  const iso = date.toISOString().slice(0, 10);
  const safe = clinicSlug.replace(/[^a-z0-9-_]/gi, '');
  return `${prefix}_${safe}_${iso}.pdf`;
}

export function truncateCell(text: string, max = 40): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

export type { Color, PDFFont, PDFPage };
