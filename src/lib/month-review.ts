// The user's own month-end review (no AI): where the money went, money that moved to people or
// the owner, and recurring charges. Pure functions + one org-scoped fetch. The accountant draft
// (agents/month-end-review) is an optional step on the same page.
import { orgTable } from './db';
import { categoryLabel } from './categories';
import type { ReceiptRow } from './receipts';

type Row = Pick<ReceiptRow, 'id' | 'vendor' | 'amount_cents' | 'deductible_amount_cents' | 'transaction_date' | 'category' | 'substantiation_complete'>;

/** Bookkeeping lines that aren't ordinary spending: paying people, paying yourself, personal/loans. */
export const MONEY_MOVED = ['wages', 'contract_labor', 'owner_draw', 'personal'] as const;

export interface CategoryLine { category: string; label: string; total_cents: number; count: number }
export interface MonthSummary {
  spent_cents: number;
  deductible_cents: number;
  count: number;
  open_count: number;
  byCategory: CategoryLine[]; // business spending, largest first
  moved: CategoryLine[]; // MONEY_MOVED lines that have activity
}

function lines(rows: Row[]): CategoryLine[] {
  const m = new Map<string, CategoryLine>();
  for (const r of rows) {
    const c = r.category ?? 'other_business';
    const l = m.get(c) ?? { category: c, label: categoryLabel(c), total_cents: 0, count: 0 };
    l.total_cents += r.amount_cents ?? 0;
    l.count++;
    m.set(c, l);
  }
  return [...m.values()].sort((a, b) => b.total_cents - a.total_cents);
}

export function summarizeMonth(rows: Row[]): MonthSummary {
  const moved = new Set<string>(MONEY_MOVED);
  const biz = rows.filter((r) => !moved.has(r.category ?? ''));
  return {
    spent_cents: biz.reduce((s, r) => s + (r.amount_cents ?? 0), 0),
    deductible_cents: rows.reduce((s, r) => s + (r.deductible_amount_cents ?? 0), 0),
    count: rows.length,
    open_count: rows.filter((r) => !r.substantiation_complete).length,
    byCategory: lines(biz),
    moved: MONEY_MOVED.map((c) => lines(rows.filter((r) => r.category === c))[0]).filter(Boolean),
  };
}

export interface Recurring { vendor: string; typical_cents: number; months: number; last_date: string; category: string | null }

const vendorKey = (v: string) => v.toLowerCase().replace(/[^a-z0-9]/g, '');

/**
 * Vendors charged in 2+ different months at a steady amount (every charge within 20% of the
 * median), still active in `month` or the one before. ponytail: name + amount heuristic, no
 * merchant IDs; upgrade when bank data (V2 Plaid) gives real merchant/recurrence signals.
 */
export function findRecurring(rows: Row[], month: string): Recurring[] {
  const groups = new Map<string, Row[]>();
  for (const r of rows) {
    if (!r.vendor || !r.transaction_date || r.category === 'owner_draw') continue;
    const k = vendorKey(r.vendor);
    if (k) groups.set(k, [...(groups.get(k) ?? []), r]);
  }
  const [y, m] = month.split('-').map(Number);
  const prev = new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 7);
  const out: Recurring[] = [];
  for (const g of groups.values()) {
    const months = new Set(g.map((r) => r.transaction_date!.slice(0, 7)));
    if (months.size < 2 || !(months.has(month) || months.has(prev))) continue;
    const amounts = g.map((r) => r.amount_cents).sort((a, b) => a - b);
    const median = amounts[Math.floor(amounts.length / 2)];
    if (amounts.some((a) => Math.abs(a - median) > median * 0.2)) continue;
    const last = g.reduce((a, b) => (a.transaction_date! > b.transaction_date! ? a : b));
    out.push({ vendor: last.vendor!, typical_cents: median, months: months.size, last_date: last.transaction_date!, category: last.category });
  }
  return out.sort((a, b) => b.typical_cents - a.typical_cents);
}

/** Receipts from the 3 months ending with `month` ('YYYY-MM'), for the summary + recurring scan. */
export async function getReviewRows(orgId: string, month: string): Promise<Row[]> {
  const [y, m] = month.split('-').map(Number);
  const from = new Date(Date.UTC(y, m - 3, 1)).toISOString().slice(0, 10);
  const to = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
  const { data, error } = await orgTable('receipts', orgId)
    .select('id, vendor, amount_cents, deductible_amount_cents, transaction_date, category, substantiation_complete')
    .gte('transaction_date', from)
    .lte('transaction_date', to);
  if (error) throw error;
  return (data as unknown as Row[]) ?? [];
}
