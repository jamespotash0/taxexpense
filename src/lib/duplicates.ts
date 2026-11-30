// Capture-time duplicate check (DEC-112). Before logging a new expense, look for one already logged
// with the same amount within a few days. A clear match or an uncertain one both HOLD the new expense
// and ask the user; nothing is double-counted if they never answer. The dashboard cleanup check
// (cleanup.ts checkDuplicates) still catches anything that slips past, after the fact.
import { getSupabaseAdmin } from './supabase';
import { formatDate, formatMoney, todayISO } from './format';

export const DUP_WINDOW_DAYS = 3;
const DAY_MS = 86_400_000;
const FILLER = new Set(['inc', 'llc', 'co', 'corp', 'the', 'com', 'www', 'store', 'payment']);

export type VendorMatch = 'same' | 'unsure' | 'different';

function norm(v: string | null | undefined): string[] {
  return (v ?? '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((t) => t && !FILLER.has(t));
}

/** "Lincoln" vs "LINCOLN" → same; "Lincoln Financial" vs "Lincoln Auto" or a missing vendor →
 *  unsure (double-check with the user); "Lincoln" vs "Adobe" → different. Pure.
 *  ponytail: token heuristic, swap for a Haiku compare if real users hit false misses (e.g. "AMZN" vs "Amazon"). */
export function compareVendors(a: string | null | undefined, b: string | null | undefined): VendorMatch {
  const x = norm(a);
  const y = norm(b);
  if (!x.length || !y.length) return 'unsure';
  const xs = x.join(' ');
  const ys = y.join(' ');
  if (xs === ys || xs.includes(ys) || ys.includes(xs)) return 'same';
  if (x[0] === y[0]) return 'unsure';
  return 'different';
}

export interface DuplicateCandidate {
  id: string;
  vendor: string | null;
  amount_cents: number;
  transaction_date: string | null;
  created_at: string;
}

export interface DuplicateHit {
  receipt: DuplicateCandidate;
  match: Exclude<VendorMatch, 'different'>;
}

/** Of `candidates` (same amount), the closest-in-time one within the window whose vendor isn't
 *  clearly different. 'same' beats 'unsure'. Pure, for tests. */
export function pickDuplicate(
  input: { vendor: string | null; amount_cents: number | null; transaction_date: string | null },
  candidates: DuplicateCandidate[],
  today: string = todayISO(),
): DuplicateHit | null {
  if (!input.amount_cents) return null;
  const day = Date.parse(input.transaction_date ?? today);
  let best: DuplicateHit | null = null;
  for (const r of candidates) {
    if (r.amount_cents !== input.amount_cents) continue;
    const rDay = Date.parse(r.transaction_date ?? r.created_at.slice(0, 10));
    if (Math.abs(rDay - day) > DUP_WINDOW_DAYS * DAY_MS) continue;
    const match = compareVendors(input.vendor, r.vendor);
    if (match === 'different') continue;
    if (!best || (match === 'same' && best.match === 'unsure')) best = { receipt: r, match };
  }
  return best;
}

/** Same-amount expenses logged recently for this org (multi-tenant filter on every query). */
export async function findLikelyDuplicate(
  orgId: string,
  input: { vendor: string | null; amount_cents: number | null; transaction_date: string | null },
): Promise<DuplicateHit | null> {
  if (!input.amount_cents) return null;
  const since = new Date(Date.now() - 30 * DAY_MS).toISOString();
  const { data, error } = await getSupabaseAdmin()
    .from('receipts')
    .select('id, vendor, amount_cents, transaction_date, created_at')
    .eq('organization_id', orgId)
    .eq('amount_cents', input.amount_cents)
    .gte('created_at', since)
    .order('created_at', { ascending: false })
    .limit(10);
  if (error) throw error;
  return pickDuplicate(input, (data ?? []) as DuplicateCandidate[]);
}

/** The one hold-and-ask question. YES logs it anyway, NO drops it. */
export function duplicateQuestion(hit: DuplicateHit): string {
  const r = hit.receipt;
  const what = `${formatMoney(r.amount_cents)}${r.vendor ? ` at ${r.vendor}` : ''}`;
  const when = formatDate(r.transaction_date ?? r.created_at.slice(0, 10));
  const lead = hit.match === 'same' ? `Looks like you already logged ${what} on ${when}.` : `This might be the ${what} you logged on ${when}.`;
  return `${lead} Is this a new one? Reply YES to log it or NO to skip.`;
}
