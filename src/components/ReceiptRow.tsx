// One expense as a list row (dashboard + agency view): Date, Name, Category, Memo, Amount.
// Status is color, not words: a green left edge when documentation is complete, amber when it
// needs the user. The category links to its IRC page. A receipt photo shows as a thumbnail that
// opens full size. The whole row opens the receipt (stretched link), so the inner links sit above it.
import Link from 'next/link';
import { Icon } from '@/components/AppIcons';
import { formatMoney, formatDate } from '@/lib/format';
import { categoryLabel } from '@/lib/categories';

interface Row {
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

/** Left-edge color: amber needs you, green complete, none otherwise. */
export function statusEdge(r: Row, labels: Labels): string {
  return needLabel(r, labels) ? 'border-l-warning-500' : r.substantiation_complete ? 'border-l-success-500' : 'border-l-transparent';
}

const memoOf = (r: Row) => r.business_purpose || r.notes || null;
const isPdf = (r: Row) => r.photo_url?.toLowerCase().endsWith('.pdf') ?? false;

function ReviewEye({ r, labels }: { r: Row; labels: Labels }) {
  if (!r.needs_review) return null;
  const label = r.review_reason ? `${labels.review}: ${r.review_reason}` : labels.review;
  return <span className="relative z-10 shrink-0 text-warning-700" title={label}><Icon name="eye" size={16} label={label} /></span>;
}

function CategoryLink({ r }: { r: Row }) {
  if (!r.category) return null;
  const label = categoryLabel(r.category);
  return r.irc_section ? (
    <Link href={`/irc/${r.irc_section}`} title={`IRC §${r.irc_section}`} className="relative z-10 truncate text-muted underline decoration-border underline-offset-[3px] hover:text-foreground hover:decoration-foreground">
      {label}
    </Link>
  ) : (
    <span className="truncate text-muted">{label}</span>
  );
}

function Thumb({ r, photo, size }: { r: Row; photo?: string | null; size: string }) {
  if (!photo) return null;
  return (
    <a href={photo} target="_blank" rel="noopener noreferrer" aria-label="Open receipt photo" className={`relative z-10 ${size} shrink-0 overflow-hidden rounded-lg bg-fill ring-1 ring-border transition hover:ring-foreground/30`}>
      {isPdf(r) ? (
        <span className="flex h-full w-full items-center justify-center text-muted"><Icon name="file" size={16} /></span>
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
    <div className={`relative flex items-center gap-3 border-l-[3px] py-3 pl-3 pr-1 ${statusEdge(r, labels)} ${href ? 'row-press' : ''}`}>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5">
          {href ? (
            <Link href={href} className="truncate text-[0.9375rem] font-semibold after:absolute after:inset-0">{vendor}</Link>
          ) : (
            <span className="truncate text-[0.9375rem] font-semibold">{vendor}</span>
          )}
          {need && <span className="sr-only">({need})</span>}
          <ReviewEye r={r} labels={labels} />
        </span>
        <span className="mt-0.5 flex min-w-0 gap-1 text-[0.8125rem] text-muted">
          <span className="num shrink-0">{formatDate(r.transaction_date)}</span>
          {memo && <span className="truncate">· {memo}</span>}
        </span>
      </span>
      <span className="flex shrink-0 flex-col items-end gap-0.5 text-xs">
        <span className="num text-[0.9375rem] font-semibold">{formatMoney(r.amount_cents)}</span>
        <CategoryLink r={r} />
      </span>
      <Thumb r={r} photo={photo} size="size-10" />
    </div>
  );
}

/** Desktop ledger grid, shared by the header row and every ledger row. */
export const LEDGER_COLS = 'grid grid-cols-[5.5rem_minmax(0,13rem)_minmax(0,11rem)_minmax(0,1fr)_7rem_2.25rem] gap-4';

/** Desktop ledger row: Date, Name, Category (→ IRC page), Memo, Amount, Photo. */
export function ReceiptLedgerRow({ r, href, vendorFallback, labels, photo }: Props & { href: string }) {
  const need = needLabel(r, labels);
  const memo = memoOf(r);
  return (
    <div className={`row-press relative ${LEDGER_COLS} items-center border-l-[3px] py-2.5 pl-3 pr-3 text-sm ${statusEdge(r, labels)}`} title={need ?? undefined}>
      <span className="num text-muted">{formatDate(r.transaction_date)}</span>
      <span className="flex min-w-0 items-center gap-2">
        <Link href={href} className="truncate text-[0.9375rem] font-semibold after:absolute after:inset-0">{r.vendor ?? vendorFallback}</Link>
        {need && <span className="sr-only">({need})</span>}
        <ReviewEye r={r} labels={labels} />
      </span>
      <span className="flex min-w-0"><CategoryLink r={r} /></span>
      <span className={`truncate ${memo ? '' : 'text-muted'}`}>{memo ?? '-'}</span>
      <span className="num text-right text-[0.9375rem] font-semibold">{formatMoney(r.amount_cents)}</span>
      <span className="flex justify-end"><Thumb r={r} photo={photo} size="size-8" /></span>
    </div>
  );
}
