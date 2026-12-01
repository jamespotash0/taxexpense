// To do (was "Year-end cleanup", TSNAP-EPIC-9): the one place for what needs the user. Server Component. Scans a tax year's
// receipts and lists fixable gaps, each linking to the receipt to resolve.
// Deterministic by default; ?memo=1 adds the vague-memo Haiku pass. We SUGGEST,
// never advise (CLAUDE.md #1); copy says "documentation complete" (CLAUDE.md #5).
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/session';
import { getReceiptsForYear, getReceiptYears } from '@/lib/receipts';
import { scanReceipts, scanWithMemoReview, type CleanupIssueType } from '@/lib/cleanup';
import { getUserAgencyIds } from '@/lib/agency';
import { AppShell } from '@/components/AppShell';
import { Icon } from '@/components/AppIcons';
import { DismissIssueButton } from '@/components/DismissIssueButton';
import { getI18n } from '@/i18n/server';
import { fmt } from '@/i18n/config';
import { formatMoney, formatDate } from '@/lib/format';
import { LocalTime } from '@/components/LocalTime';

const GROUP_LABEL = {
  needs_receipt: 'groupNeedsReceipt',
  missing_context: 'groupMissingContext',
  gift_cap: 'groupGiftCap',
  duplicate: 'groupDuplicate',
  mixed_account: 'groupMixedAccount',
  vehicle_method: 'groupVehicleMethod',
  vague_memo: 'groupVagueMemo',
} as const satisfies Record<CleanupIssueType, string>;

const GROUP_ORDER: CleanupIssueType[] = [
  'needs_receipt',
  'missing_context',
  'gift_cap',
  'duplicate',
  'mixed_account',
  'vehicle_method',
  'vague_memo',
];

export default async function CleanupPage({
  searchParams,
}: {
  searchParams: Promise<{ year?: string; memo?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect('/login?returnTo=/dashboard/cleanup');

  const { t } = await getI18n();
  const c = t.app.cleanup;

  const { year: yearParam, memo: memoParam } = await searchParams;
  const parsed = Number(yearParam);
  const year =
    Number.isInteger(parsed) && parsed >= 2000 && parsed <= 2100
      ? parsed
      : new Date().getFullYear();
  const withMemo = memoParam === '1';
  const memoQuery = withMemo ? '&memo=1' : '';

  const [receipts, years, agencyIds] = await Promise.all([
    getReceiptsForYear(user.organization_id, year),
    getReceiptYears(user.organization_id),
    getUserAgencyIds(user.id),
  ]);
  // Make sure the requested year is always selectable, even if it has no receipts.
  const yearOptions = years.includes(year) ? years : [year, ...years].sort((a, b) => b - a);
  const report = withMemo
    ? await scanWithMemoReview(receipts, year)
    : scanReceipts(receipts, year);

  // Group issues by type, preserving the resolve-priority order.
  const grouped = GROUP_ORDER.map((type) => ({
    type,
    issues: report.issues.filter((i) => i.type === type),
  })).filter((g) => g.issues.length > 0);

  const byId = new Map(receipts.map((r) => [r.id, r]));
  const total = report.issues.length;

  return (
    <AppShell nav={t.app.nav} active="cleanup" showAgency={agencyIds.length > 0} width="max-w-5xl">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[1.75rem] font-semibold tracking-[-0.03em]">To do</h1>
          <p className="mt-1 text-sm text-muted">
            {total > 0 ? `${total} to fix in ${year}` : fmt(c.scanned, { count: report.scanned_count, year })}
            <span className="ml-1.5 text-xs italic">(as of <LocalTime iso={new Date().toISOString()} />)</span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {yearOptions.length > 1 && (
            <nav className="seg" aria-label="Year">
              {yearOptions.map((y) => (
                <Link key={y} href={`/dashboard/cleanup?year=${y}${memoQuery}`} aria-current={y === year ? 'page' : undefined} className="num">{y}</Link>
              ))}
            </nav>
          )}
          {/* Plain <a> so a re-run always reloads and runs the memo review again. */}
          <a href={`/dashboard/cleanup?year=${year}&memo=1`} className="btn btn-secondary btn-sm">
            <Icon name="sparkle" size={15} />
            {withMemo ? 'Re-run memo review' : 'Review memos'}
          </a>
        </div>
      </div>

      {grouped.length === 0 ? (
        <div className="mt-8 flex flex-col items-center rounded-xl border border-border px-6 py-14 text-center">
          <span className="flex size-10 items-center justify-center rounded-full bg-success-50 text-success-600"><Icon name="check" size={22} /></span>
          <p className="mt-3 font-medium">Nothing to fix in {year}</p>
          <p className="mt-1 text-sm text-muted">{fmt(c.scanned, { count: report.scanned_count, year })}</p>
        </div>
      ) : (
        <div className="mt-6 overflow-hidden rounded-xl border border-border">
          {grouped.map((g) => (
            <section key={g.type}>
              <h2 className="flex items-center gap-2 border-b border-border bg-[#fafaf8] px-4 py-2 text-[0.8125rem] font-medium">
                <span aria-hidden className="size-1.5 rounded-full bg-warning-500" />
                {c[GROUP_LABEL[g.type]]}
                <span className="num text-muted">{g.issues.length}</span>
              </h2>
              <ul className="divide-y divide-border border-b border-border">
                {g.issues.map((issue, idx) => {
                  const r = byId.get(issue.receipt_ids[0]);
                  return (
                    <li key={`${issue.type}-${idx}`} className="relative flex items-center gap-4 px-4 py-3 transition-colors hover:bg-[#fafaf8]">
                      <div className="min-w-0 flex-1">
                        <p className="flex items-baseline gap-2 text-sm">
                          <span className="truncate font-medium">{r?.vendor ?? 'Expense'}</span>
                          {r?.transaction_date && <span className="num shrink-0 text-muted">{formatDate(r.transaction_date)}</span>}
                        </p>
                        <p className="mt-0.5 text-[0.8125rem] text-muted">{issue.message}</p>
                      </div>
                      {r && <span className="num hidden shrink-0 text-sm font-semibold sm:block">{formatMoney(r.amount_cents)}</span>}
                      <DismissIssueButton type={issue.type} receiptIds={issue.receipt_ids} />
                      <Link href={`/receipts/${issue.receipt_ids[0]}`} className="btn btn-secondary btn-sm shrink-0 after:absolute after:inset-0">
                        {issue.receipt_ids.length > 1 ? `Review ${issue.receipt_ids.length}` : 'Fix'}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      )}
    </AppShell>
  );
}
