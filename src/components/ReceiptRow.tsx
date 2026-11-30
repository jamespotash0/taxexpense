// One expense as a list row (dashboard + agency view): Name, Amount, Date, Memo, the same four
// fields the export carries. The IRC section rides along as a quiet on-screen reference only.
// Anything that needs the user shows as an amber monogram (phone) or dot (desktop).
import Link from 'next/link';
import { Icon } from '@/components/AppIcons';
import { formatMoney, formatDate } from '@/lib/format';

interface Row {
  id: string;
  vendor: string | null;
  amount_cents: number;
  transaction_date: string | null;
  business_purpose?: string | null;
  notes?: string | null;
  irc_section: string | null;
  substantiation_complete: boolean;
  needs_receipt: boolean;
  substantiation_missing_fields: string[] | null;
  needs_review?: boolean;
  review_reason?: string | null;
}

interface Labels {
  needsReceipt: string;
  needsContext: string;
  review: string;
}

interface Props {
  r: Row;
  href?: string;
  vendorFallback: string;
  labels: Labels;
}

/** What still needs the user, or null. */
function needLabel(r: Row, labels: Labels): string | null {
  if (r.substantiation_complete) return null;
  if (r.needs_receipt) return labels.needsReceipt;
  return (r.substantiation_missing_fields?.length ?? 0) > 0 ? labels.needsContext : null;
}

const memoOf = (r: Row) => r.business_purpose || r.notes || null;

function ReviewEye({ r, labels }: { r: Row; labels: Labels }) {
  if (!r.needs_review) return null;
  const label = r.review_reason ? `${labels.review}: ${r.review_reason}` : labels.review;
  return <span className="shrink-0 text-warning-700" title={label}><Icon name="eye" size={16} label={label} /></span>;
}

/** Phone feed row. */
export function ReceiptRow({ r, href, vendorFallback, labels }: Props) {
  const vendor = r.vendor ?? vendorFallback;
  const need = needLabel(r, labels);
  const memo = memoOf(r);

  const body = (
    <>
      <span
        aria-hidden="true"
        className={`flex size-11 shrink-0 items-center justify-center rounded-full text-[1.0625rem] font-bold ${
          need ? 'bg-warning-50 text-warning-700' : 'bg-fill text-foreground'
        }`}
      >
        {vendor.trim().charAt(0).toUpperCase() || '·'}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5">
          <span className="truncate text-[0.9375rem] font-semibold">{vendor}</span>
          <ReviewEye r={r} labels={labels} />
        </span>
        <span className="mt-0.5 block truncate text-[0.8125rem] text-muted">
          <span className="num">{formatDate(r.transaction_date)}</span>
          {memo ? ` · ${memo}` : ''}
        </span>
        {need && <span className="mt-0.5 block text-xs font-semibold text-warning-700">{need}</span>}
      </span>
      <span className="flex shrink-0 flex-col items-end gap-0.5">
        <span className="num text-[0.9375rem] font-semibold">{formatMoney(r.amount_cents)}</span>
        {r.irc_section && <span className="num text-xs text-muted">§{r.irc_section}</span>}
      </span>
    </>
  );

  const cls = 'flex items-center gap-3.5 rounded-2xl px-3 py-3 -mx-3';
  return href ? (
    <Link href={href} className={`${cls} row-press`}>{body}</Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}

/** Desktop ledger grid, shared by the header row and every ledger row. */
export const LEDGER_COLS = 'grid grid-cols-[5.5rem_minmax(0,14rem)_minmax(0,1fr)_7rem_4.5rem] gap-4';

/** Desktop ledger row: Date, Name, Memo, Amount, then the quiet IRC reference. */
export function ReceiptLedgerRow({ r, href, vendorFallback, labels }: Props & { href: string }) {
  const need = needLabel(r, labels);
  const memo = memoOf(r);
  return (
    <Link href={href} className={`row-press ${LEDGER_COLS} items-center rounded-xl px-3 py-3 text-sm`}>
      <span className="num text-muted">{formatDate(r.transaction_date)}</span>
      <span className="flex min-w-0 items-center gap-2">
        {need && <span className="size-2 shrink-0 rounded-full bg-warning-500" title={need} role="img" aria-label={need} />}
        <span className="truncate text-[0.9375rem] font-semibold">{r.vendor ?? vendorFallback}</span>
        <ReviewEye r={r} labels={labels} />
      </span>
      <span className={`truncate ${memo ? '' : 'text-muted'}`}>{memo ?? '-'}</span>
      <span className="num text-right text-[0.9375rem] font-semibold">{formatMoney(r.amount_cents)}</span>
      <span className="num text-right text-xs text-muted">{r.irc_section ? `§${r.irc_section}` : ''}</span>
    </Link>
  );
}
