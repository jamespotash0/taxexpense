// Expense export (TSNAP-042/043): one layout, as CSV (hand-escaped) or .xlsx (write-excel-file).
import type { ReceiptRow } from './receipts';
import writeXlsxFile, { type SheetData } from 'write-excel-file/node';
import { qboAccount, countsAsSpending } from './categories';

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
// and map Category to an account); the rest is what the accountant needs to review it.
const HEADER = ['Date', 'Name', 'Amount', 'Memo', 'Category', 'Account', 'IRC Section', 'Deductible'];

/** Which card paid: Business / Personal, blank when unknown. */
function account(r: ReceiptRow): string {
  return r.payment_account === 'business' ? 'Business' : r.payment_account === 'personal' ? 'Personal' : '';
}

// A draw isn't an expense, so it has no deductible value (DEC-119): blank, not 0.00.
const deductible = (r: ReceiptRow) => (countsAsSpending(r.category) ? (r.deductible_amount_cents ?? 0) / 100 : null);

const irc = (r: ReceiptRow) => (r.irc_section ? `§${r.irc_section}` : '');

/** Memo = the WHY: business purpose, else the user's note. */
function memo(r: ReceiptRow): string {
  return r.business_purpose || r.notes || '';
}

/** CSV export, columns as HEADER. */
export function toCsv(receipts: ReceiptRow[]): string {
  const lines = receipts.map((r) =>
    row([
      r.transaction_date ?? '', r.vendor ?? '', dollars(r.amount_cents), memo(r), qboAccount(r.category),
      account(r), irc(r), deductible(r) === null ? '' : dollars(r.deductible_amount_cents),
    ]),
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
      { value: account(r), type: String },
      { value: irc(r), type: String },
      countsAsSpending(r.category) ? { value: (r.deductible_amount_cents ?? 0) / 100, type: Number, format: '#,##0.00' } : null,
    ]),
  ];
  const columns = [12, 28, 12, 48, 26, 10, 12, 12].map((width) => ({ width }));
  return writeXlsxFile(data, { columns }).toBuffer();
}
