// Month-end review: the user's own look at the month that just ended (no month picker), then an
// optional note to their accountant (the review agent). Summary is deterministic (lib/month-review).
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/session';
import { getUserAgencyIds } from '@/lib/agency';
import { listMonthEndRuns, previousMonth } from '@/lib/agents/month-end-review';
import { getReviewRows, summarizeMonth, findRecurring, type CategoryLine } from '@/lib/month-review';
import { categoryLabel } from '@/lib/categories';
import { AppShell } from '@/components/AppShell';
import { MonthEndReview } from '@/components/MonthEndReview';
import { formatMoney } from '@/lib/format';
import { getI18n } from '@/i18n/server';

const MOVED_LABEL: Record<string, { label: string; note: string }> = {
  wages: { label: 'Wages and payroll', note: 'Paid to employees' },
  contract_labor: { label: 'Contractors', note: 'May need a 1099-NEC in January' },
  owner_draw: { label: "Owner's draw", note: 'Money you paid yourself. Not an expense' },
  personal: { label: 'Personal and loan payments', note: 'Not deductible. Loan interest can be' },
};

export default async function ReviewPage({ searchParams }: { searchParams: Promise<{ run?: string }> }) {
  const { run } = await searchParams;
  const user = await getCurrentUser();
  if (!user) redirect(`/login?returnTo=${encodeURIComponent(`/dashboard/review${run ? `?run=${run}` : ''}`)}`);

  const { t } = await getI18n();
  const month = previousMonth();
  const [rows, runs, agencyIds] = await Promise.all([
    getReviewRows(user.organization_id, month),
    listMonthEndRuns(user.organization_id).catch(() => []),
    getUserAgencyIds(user.id),
  ]);
  const s = summarizeMonth(rows.filter((r) => r.transaction_date?.startsWith(month)));
  const recurring = findRecurring(rows, month);
  const label = new Date(`${month}-01T00:00:00Z`).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const max = Math.max(1, ...s.byCategory.map((c) => c.total_cents));

  const stat = 'rounded-2xl border border-border px-3 py-3 sm:px-5 sm:py-4';
  const h2 = 'text-lg font-semibold tracking-[-0.02em]';
  const line = (c: CategoryLine, sub: string) => (
    <li key={c.category} className="flex items-baseline justify-between gap-4 py-3">
      <span className="min-w-0">
        <span className="block font-medium">{MOVED_LABEL[c.category]?.label ?? c.label}</span>
        <span className="block text-sm text-muted">{sub}</span>
      </span>
      <span className="num shrink-0 font-semibold">{formatMoney(c.total_cents)}</span>
    </li>
  );

  return (
    <AppShell nav={t.app.nav} active="review" showAgency={agencyIds.length > 0} width="max-w-6xl">
      <h1 className="text-[1.75rem] font-semibold tracking-[-0.03em] lg:text-[2rem]">{label} review</h1>
      <p className="mt-1 text-[0.9375rem] text-muted">Where your money went last month, what keeps charging you, and anything still open.</p>

      <div className="mt-8">
        <MonthEndReview hasAccountantEmail={!!user.accountant_email} month={month} initialRuns={runs} linkedRun={runs.find((r) => r.runId === run)}>
          <div className="grid grid-cols-3 gap-2 sm:gap-3">
            <div className={stat}>
              <p className="text-xs text-muted sm:text-sm"><span className="sm:hidden">Spending</span><span className="hidden sm:inline">Business spending</span></p>
              <p className="num mt-1 text-lg font-semibold tracking-[-0.03em] sm:text-[1.75rem]">{formatMoney(s.spent_cents)}</p>
            </div>
            <div className={stat}>
              <p className="text-xs text-muted sm:text-sm">Deductible</p>
              <p className="num mt-1 text-lg font-semibold tracking-[-0.03em] sm:text-[1.75rem]">{formatMoney(s.deductible_cents)}</p>
            </div>
            {s.open_count > 0 ? (
              <Link href="/dashboard/cleanup" className={`${stat} border-l-[3px] border-l-warning-500 transition-colors hover:bg-fill`}>
                <p className="text-xs text-muted sm:text-sm">Still open</p>
                <p className="num mt-1 text-lg font-semibold tracking-[-0.03em] sm:text-[1.75rem]">{s.open_count}</p>
              </Link>
            ) : (
              <div className={`${stat} border-l-[3px] border-l-success-500`}>
                <p className="text-xs text-muted sm:text-sm">Still open</p>
                <p className="mt-1.5 text-sm font-semibold sm:mt-2.5 sm:text-[0.9375rem]">{s.count > 0 ? 'All documented' : 'Nothing logged'}</p>
              </div>
            )}
          </div>

          <section>
            <h2 className={h2}>Where it went</h2>
            {s.byCategory.length === 0 ? (
              <p className="mt-2 text-sm text-muted">No business expenses logged in {label}.</p>
            ) : (
              <ul className="mt-3 space-y-3">
                {s.byCategory.map((c) => (
                  <li key={c.category}>
                    <div className="flex items-baseline justify-between gap-4 text-[0.9375rem]">
                      <span>{c.label} <span className="text-sm text-muted">· {c.count}</span></span>
                      <span className="num font-semibold">{formatMoney(c.total_cents)}</span>
                    </div>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-fill">
                      <div className="h-full rounded-full bg-foreground" style={{ width: `${(c.total_cents / max) * 100}%` }} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {s.moved.length > 0 && (
            <section>
              <h2 className={h2}>People and owner</h2>
              <p className="mt-1 text-sm text-muted">Bookkeeping lines kept apart from your spending.</p>
              <ul className="mt-2 divide-y divide-border">
                {s.moved.map((c) => line(c, MOVED_LABEL[c.category].note))}
              </ul>
            </section>
          )}

          <section>
            <div className="flex items-baseline justify-between gap-4">
              <h2 className={h2}>Recurring charges</h2>
              {recurring.length > 0 && (
                <span className="text-sm text-muted">about <span className="num font-semibold text-foreground">{formatMoney(recurring.reduce((a, r) => a + r.typical_cents, 0))}</span> a month</span>
              )}
            </div>
            {recurring.length === 0 ? (
              <p className="mt-2 text-sm text-muted">Nothing repeating yet. Subscriptions show up here once they charge you in two different months.</p>
            ) : (
              <ul className="mt-2 divide-y divide-border">
                {recurring.map((r) => (
                  <li key={r.vendor} className="flex items-baseline justify-between gap-4 py-3">
                    <span className="min-w-0">
                      <span className="block font-medium">{r.vendor}</span>
                      <span className="block text-sm text-muted">{categoryLabel(r.category)} · seen {r.months} months</span>
                    </span>
                    <span className="num shrink-0 font-semibold">{formatMoney(r.typical_cents)}<span className="font-normal text-muted">/mo</span></span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </MonthEndReview>
      </div>
    </AppShell>
  );
}
