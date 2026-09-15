import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import type { Invoice } from '@cos/shared';

/**
 * Invoice PDF generation (pdf-lib, pure JS — no native deps).
 * English invoices only; Arabic invoices remain downloadable via the
 * admin panel in English to avoid text-shaping requirements.
 */

const PAGE_WIDTH = 595.28; // A4 portrait
const PAGE_HEIGHT = 841.89;
const MARGIN = 48;

const COLOR_PRIMARY = rgb(0.15, 0.3, 0.85);
const COLOR_TEXT = rgb(0.1, 0.11, 0.14);
const COLOR_MUTED = rgb(0.4, 0.42, 0.47);
const COLOR_LINE = rgb(0.89, 0.9, 0.93);

export interface InvoicePdfOptions {
  invoice: Invoice;
  clinicName: string;
  clinicSlug: string;
  planName: string | null;
  currencySymbol?: string;
}

function money(value: number, currency: string, symbol?: string): string {
  const symbolMap: Record<string, string> = {
    USD: '$',
    SAR: 'SAR ',
    AED: 'AED ',
    EGP: 'EGP ',
    EUR: '€',
  };
  const prefix = symbol ?? symbolMap[currency] ?? `${currency} `;
  return `${prefix}${value.toFixed(2)}`;
}

export async function buildInvoicePdf(options: InvoicePdfOptions): Promise<Uint8Array> {
  const { invoice, clinicName, clinicSlug, planName, currencySymbol } = options;

  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const page = doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);

  const drawText = (
    text: string,
    x: number,
    y: number,
    size: number,
    color = COLOR_TEXT,
    bold = false,
  ): void => {
    page.drawText(text, {
      x,
      y,
      size,
      font: bold ? fontBold : font,
      color,
    });
  };

  // Header band
  page.drawRectangle({
    x: 0,
    y: PAGE_HEIGHT - 96,
    width: PAGE_WIDTH,
    height: 96,
    color: COLOR_PRIMARY,
  });
  drawText('COS', MARGIN, PAGE_HEIGHT - 62, 26, rgb(1, 1, 1), true);
  drawText('Clinic Operating System', MARGIN, PAGE_HEIGHT - 82, 11, rgb(0.92, 0.95, 1));
  drawText('INVOICE', PAGE_WIDTH - MARGIN - 74, PAGE_HEIGHT - 56, 24, rgb(1, 1, 1), true);
  drawText(invoice.invoice_number ?? 'DRAFT', PAGE_WIDTH - MARGIN - 90, PAGE_HEIGHT - 78, 11, rgb(0.92, 0.95, 1));

  // Clinic block
  let y = PAGE_HEIGHT - 140;
  drawText(clinicName, MARGIN, y, 15, COLOR_TEXT, true);
  y -= 18;
  drawText(`Slug: ${clinicSlug}`, MARGIN, y, 11, COLOR_MUTED);

  // Meta column
  const metaX = PAGE_WIDTH - MARGIN - 190;
  const metaRows: Array<[string, string]> = [
    ['Invoice number', invoice.invoice_number ?? 'DRAFT'],
    ['Issue date', invoice.created_at.slice(0, 10)],
    ['Due date', invoice.due_at?.slice(0, 10) ?? '—'],
    ['Status', invoice.status.toUpperCase()],
    ['Plan', planName ?? '—'],
  ];
  let my = PAGE_HEIGHT - 132;
  for (const [label, value] of metaRows) {
    drawText(label, metaX, my, 9, COLOR_MUTED);
    drawText(value, metaX + 70, my, 10, COLOR_TEXT, true);
    my -= 16;
  }

  // Items table
  y -= 36;
  const tableBottom = 200;

  drawText('Description', MARGIN, y, 10, COLOR_MUTED, true);
  drawText('Qty', MARGIN + 380, y, 10, COLOR_MUTED, true);
  drawText('Amount', PAGE_WIDTH - MARGIN - 90, y, 10, COLOR_MUTED, true);
  y -= 14;
  page.drawLine({ start: { x: MARGIN, y }, end: { x: PAGE_WIDTH - MARGIN, y }, thickness: 1, color: COLOR_LINE });

  const items = invoice.items ?? [];
  const rows = items.length > 0 ? items : [{ description: 'Subscription', quantity: 1, unit_price: invoice.amount, amount: invoice.amount }];

  for (const item of rows) {
    y -= 22;
    drawText(item.description, MARGIN, y, 10, COLOR_TEXT);
    drawText(String(item.quantity), MARGIN + 395, y, 10, COLOR_TEXT);
    drawText(money(item.amount, invoice.currency, currencySymbol), PAGE_WIDTH - MARGIN - 110, y, 10, COLOR_TEXT);
    if (y < tableBottom) break;
  }

  // Totals
  y = Math.max(y, tableBottom);
  const totalRow = (label: string, value: string, bold = false, color = COLOR_TEXT): void => {
    y -= 20;
    drawText(label, PAGE_WIDTH - MARGIN - 160, y, 10, COLOR_MUTED);
    drawText(value, PAGE_WIDTH - MARGIN - 70, y, 11, color, bold);
  };

  totalRow('Subtotal', money(invoice.subtotal, invoice.currency, currencySymbol));
  if (invoice.discount_amount > 0) {
    totalRow('Discount', `-${money(invoice.discount_amount, invoice.currency, currencySymbol)}`);
  }
  totalRow('Tax', money(invoice.tax_amount, invoice.currency, currencySymbol));
  page.drawLine({ start: { x: PAGE_WIDTH - MARGIN - 190, y: y + 12 }, end: { x: PAGE_WIDTH - MARGIN, y: y + 12 }, thickness: 1, color: COLOR_LINE });
  totalRow('Total due', money(invoice.amount, invoice.currency, currencySymbol), true, COLOR_PRIMARY);

  // Footer
  const footerY = 96;
  page.drawLine({ start: { x: MARGIN, y: footerY + 14 }, end: { x: PAGE_WIDTH - MARGIN, y: footerY + 14 }, thickness: 1, color: COLOR_LINE });
  drawText('COS — Clinic Operating System', MARGIN, footerY, 9, COLOR_MUTED);
  drawText('Questions about this invoice? Contact support@cos.example', MARGIN, footerY - 14, 9, COLOR_MUTED);

  return doc.save();
}
