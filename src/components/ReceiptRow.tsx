// One expense as a list row (dashboard + agency view). Desktop: a table row of Date, Expense
// (vendor + memo), Category (→ its IRC page), Status, Amount, Receipt. Phone: a two-line feed row.
// Status is a colored dot with a short label. The whole row opens the receipt (stretched link),
// so the inner links sit above it.
import Link from 'next/link';
import { Icon } from '@/components/AppIcons';
import { formatMoney, formatDate } from '@/lib/format';
import { categoryLabel } from '@/lib/categories';

export interface Row {
  id: string;
  vendor: string | null;
  amount_cents: number;
  transaction_date: string | null;
  business_purpose?: string | null;
  notes?: string | null;
  category?: string | null;
  irc_section: string | null;
  photo_url?: string | null;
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
  /** Signed URL for the receipt photo, when there is one. */
  photo?: string | null;
}

/** What still needs the user, or null. */
export function needLabel(r: Row, labels: Labels): string | null {
  if (r.substantiation_complete) return null;
  if (r.needs_receipt) return labels.needsReceipt;
  return (r.substantiation_missing_fields?.length ?? 0) > 0 ? labels.needsContext : null;
}

/** Colored dot + short label. Amber = needs you, green = complete. */
export function StatusDot({ r, labels, quiet = false }: { r: Row; labels: Labels; quiet?: boolean }) {
  const need = needLabel(r, labels);
  if (!need && !r.substantiation_complete) return null;
  return (
    <span className={`inline-flex items-center gap-1.5 text-[0.8125rem] ${need ? 'text-warning-700' : 'text-muted'}`}>
      <span aria-hidden className={`size-1.5 shrink-0 rounded-full ${need ? 'bg-warning-500' : 'bg-success-500'}`} />
      <span className={quiet && !need ? 'sr-only' : ''}>{need ?? 'Complete'}</span>
    </span>
  );
}

const memoOf = (r: Row) => r.business_purpose || r.notes || null;
const isPdf = (r: Row) => r.photo_url?.toLowerCase().endsWith('.pdf') ?? false;

function ReviewEye({ r, labels }: { r: Row; labels: Labels }) {
  if (!r.needs_review) return null;
  const label = r.review_reason ? `${labels.review}: ${r.review_reason}` : labels.review;
  return <span className="relative z-10 shrink-0 text-warning-700" title={label}><Icon name="eye" size={15} label={label} /></span>;
}

export function CategoryLink({ category, irc }: { category?: string | null; irc: string | null }) {
  if (!category) return null;
  const label = categoryLabel(category);
  return irc ? (
    <Link href={`/irc/${irc}`} title={`IRC §${irc}`} className="relative z-10 truncate underline decoration-black/15 underline-offset-[3px] transition-colors hover:text-foreground hover:decoration-foreground">
      {label}
    </Link>
  ) : (
    <span className="truncate">{label}</span>
  );
}

function Thumb({ r, photo, size }: { r: Row; photo?: string | null; size: string }) {
  if (!photo) return null;
  return (
    <a href={photo} target="_blank" rel="noopener noreferrer" aria-label="Open receipt photo" className={`relative z-10 ${size} shrink-0 overflow-hidden rounded-md bg-fill ring-1 ring-black/10 transition hover:ring-black/30`}>
      {isPdf(r) ? (
        <span className="flex h-full w-full items-center justify-center text-muted"><Icon name="file" size={15} /></span>
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={photo} alt="" loading="lazy" className="h-full w-full object-cover" />
      )}
    </a>
  );
}

/** Phone feed row. */
export function ReceiptRow({ r, href, vendorFallback, labels, photo }: Props) {
  const vendor = r.vendor ?? vendorFallback;
  const need = needLabel(r, labels);
  const memo = memoOf(r);
  return (
    <div className={`relative flex items-center gap-3 py-3 ${href ? 'row-press -mx-2 rounded-xl px-2' : ''}`}>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5">
          {need && <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-warning-500" />}
          {href ? (
            <Link href={href} className="truncate text-[0.9375rem] font-medium after:absolute after:inset-0">{vendor}</Link>
          ) : (
            <span className="truncate text-[0.9375rem] font-medium">{vendor}</span>
          )}
          {need && <span className="sr-only">({need})</span>}
          <ReviewEye r={r} labels={labels} />
        </span>
        <span className="mt-0.5 flex min-w-0 gap-1 text-[0.8125rem] text-muted">
          <span className="num shrink-0">{formatDate(r.transaction_date)}</span>
          <span className="shrink-0">·</span>
          <CategoryLink category={r.category} irc={r.irc_section} />
        </span>
        {memo && <span className="mt-0.5 block truncate text-[0.8125rem] text-muted">{memo}</span>}
      </span>
      <span className="num shrink-0 text-[0.9375rem] font-semibold">{formatMoney(r.amount_cents)}</span>
      <Thumb r={r} photo={photo} size="size-9" />
    </div>
  );
}

/** Desktop table grid, shared by the header row and every row. */
export const LEDGER_COLS = 'grid grid-cols-[5rem_minmax(0,1fr)_minmax(0,11rem)_8.5rem_6.5rem_2rem] items-center gap-x-5';

/** Desktop table row. */
export function ReceiptLedgerRow({ r, href, vendorFallback, labels, photo }: Props & { href: string }) {
  const memo = memoOf(r);
  return (
    <div className={`relative ${LEDGER_COLS} px-4 py-3 text-sm transition-colors hover:bg-[#fafaf8]`}>
      <span className="num text-muted">{formatDate(r.transaction_date)}</span>
      <span className="min-w-0">
        <span className="flex items-center gap-1.5">
          <Link href={href} className="truncate font-medium after:absolute after:inset-0">{r.vendor ?? vendorFallback}</Link>
          <ReviewEye r={r} labels={labels} />
        </span>
        <span className="block truncate text-[0.8125rem] text-muted">{memo ?? 'No memo'}</span>
      </span>
      <span className="flex min-w-0 text-muted"><CategoryLink category={r.category} irc={r.irc_section} /></span>
      <span><StatusDot r={r} labels={labels} /></span>
      <span className="num text-right font-semibold">{formatMoney(r.amount_cents)}</span>
      <span className="flex justify-end"><Thumb r={r} photo={photo} size="size-7" /></span>
    </div>
  );
}
