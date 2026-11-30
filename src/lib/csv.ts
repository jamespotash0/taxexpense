// Expense export (TSNAP-042/043): one layout, as CSV (hand-escaped) or .xlsx (write-excel-file).
import type { ReceiptRow } from './receipts';
import writeXlsxFile, { type SheetData } from 'write-excel-file/node';
import { qboAccount } from './categories';

/** RFC-4180 field escaping. */
function cell(value: unknown): string {
  let s = value == null ? '' : String(value);
  // Formula injection: a vendor like "=HYPERLINK(...)" would execute in Excel/Sheets. Numbers
  // (e.g. "-12.50") pass through untouched.
  if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = `'${s}`;
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function row(cells: unknown[]): string {
  return cells.map(cell).join(',');
}

function dollars(cents: number | null | undefined): string {
  return ((cents ?? 0) / 100).toFixed(2);
}

// One export layout for every accounting tool (QuickBooks, Xero, Wave import Date/Name/Amount/Memo
// and map Category to an account). The IRC section is on-screen only, never exported (founder).
const HEADER = ['Date', 'Name', 'Amount', 'Memo', 'Category'];

/** Memo = the WHY: business purpose, else the user's note. */
function memo(r: ReceiptRow): string {
  return r.business_purpose || r.notes || '';
}

/** CSV export: Date, Name, Amount, Memo, Category. */
export function toCsv(receipts: ReceiptRow[]): string {
  const lines = receipts.map((r) =>
    row([r.transaction_date ?? '', r.vendor ?? '', dollars(r.amount_cents), memo(r), qboAccount(r.category)]),
  );
  return [row(HEADER), ...lines].join('\n');
}

/** Same layout as an .xlsx: Amount is a real number cell, Date a real date cell. Text cells are
 *  written as strings, never formulas, so no injection escaping is needed here. */
export async function toXlsx(receipts: ReceiptRow[]): Promise<Buffer> {
  const data: SheetData = [
    HEADER.map((h) => ({ value: h, fontWeight: 'bold' as const })),
    ...receipts.map((r) => [
      r.transaction_date ? { value: new Date(`${r.transaction_date}T00:00:00Z`), type: Date, format: 'yyyy-mm-dd' } : null,
      { value: r.vendor ?? '', type: String },
      { value: (r.amount_cents ?? 0) / 100, type: Number, format: '#,##0.00' },
      { value: memo(r), type: String },
      { value: qboAccount(r.category), type: String },
    ]),
  ];
  return writeXlsxFile(data, { columns: [{ width: 12 }, { width: 28 }, { width: 12 }, { width: 48 }, { width: 26 }] }).toBuffer();
}
