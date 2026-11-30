// Dashboard (TSNAP-038/039/044). One rail (month, to-do, export/review) + activity rows of
// Name, Amount, Date, Memo (+ a quiet IRC reference), matching the export:
//  - Phone: rail stacks above an app-style feed grouped by month.
//  - Desktop (lg+): rail on the left beside a ledger table grouped by month.
// Server Component.
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/session';
import { getMonthlySummary, getReceiptYears, listReceipts, type ReceiptFilter } from '@/lib/receipts';
import { getOrgEntitlement } from '@/lib/subscription';
import { getUserAgencyIds, getOrgAgencyId } from '@/lib/agency';
import { AppShell } from '@/components/AppShell';
import { Icon } from '@/components/AppIcons';
import { ReceiptRow, ReceiptLedgerRow, LEDGER_COLS } from '@/components/ReceiptRow';
import { MonthEndReview } from '@/components/MonthEndReview';
import { listMonthEndRuns } from '@/lib/agents/month-end-review';
import { formatMoney } from '@/lib/format';
import { formatUsPhone } from '@/lib/phone';
import { getI18n } from '@/i18n/server';
import { fmt } from '@/i18n/config';
import { publicSmsNumber } from '@/lib/env';

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ filter?: string; sub?: string; review?: string; year?: string; q?: string; show?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect('/login?returnTo=/dashboard');

  const { locale, t } = await getI18n();
  const d = t.app.dashboard;
  const dateLocale = locale === 'es' ? 'es-US' : 'en-US';

  const FILTERS: { key: ReceiptFilter; label: string }[] = [
    { key: 'all', label: d.filterAll },
    { key: 'needs_attention', label: d.filterNeedsAttention },
    { key: 'this_month', label: d.filterThisMonth },
  ];

  const { filter: filterParam, sub, review, year: yearParam, q, show: showParam } = await searchParams;
  const filter: ReceiptFilter =
    filterParam === 'needs_attention' || filterParam === 'this_month' ? filterParam : 'all';
  const year = /^\d{4}$/.test(yearParam ?? '') ? Number(yearParam) : undefined;
  const search = q?.trim().slice(0, 80) || undefined;
  const PAGE = 50;
  const show = Math.min(Math.max(Number(showParam) || PAGE, PAGE), 500);
  // Dashboard URL keeping the current filter/year/search; `patch` overrides (undefined drops a key).
  const dashHref = (patch: Record<string, string | number | undefined> = {}) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ filter: filter === 'all' ? undefined : filter, year, q: search, ...patch })) {
      if (v !== undefined && v !== 'all') p.set(k, String(v));
    }
    const qs = p.toString();
    return qs ? `/dashboard?${qs}` : '/dashboard';
  };
  const justSubscribed = sub === 'success';
  // Auto-draft text links here with ?review=<runId>; org-scoped lookup, so a foreign id just finds nothing.
  const linkedRun = review
    ? (await listMonthEndRuns(user.organization_id).catch(() => [])).find((r) => r.runId === review)
    : undefined;

  const [summary, { rows, hasMore }, entitlement, agencyIds, managedAgencyId, years] = await Promise.all([
    getMonthlySummary(user.organization_id),
    listReceipts(user.organization_id, { filter, limit: show, year, search }),
    getOrgEntitlement(user.organization_id),
    getUserAgencyIds(user.id),
    getOrgAgencyId(user.organization_id),
    getReceiptYears(user.organization_id),
  ]);
  // "Text us to get started" only for an account that has never logged anything.
  const hasHistory = years.length > 0;
  // Agency staff get a link to the multi-client view (Spec 10). A MANAGED creator (their org is
  // owned by an agency) pays nothing and sees no billing UI. The agency covers them.
  const isAgencyStaff = agencyIds.length > 0;
  const isManaged = managedAgencyId !== null;

  const completePct = summary.count > 0 ? Math.round((summary.complete_count / summary.count) * 100) : 0;
  const smsNumber = publicSmsNumber();
  const tallyNumber = smsNumber ? formatUsPhone(smsNumber) : 'your Tally number';
  const monthName = new Date().toLocaleDateString(dateLocale, { month: 'long', year: 'numeric' });
  const needCount = summary.needs_attention_count;
  const needing = rows.filter(
    (r) => !r.substantiation_complete && (r.needs_receipt || (r.substantiation_missing_fields?.length ?? 0) > 0),
  );

  // Activity grouped by month (rows arrive newest first, so groups do too).
  const months: { key: string; label: string; total: number; rows: typeof rows }[] = [];
  for (const r of rows) {
    const key = r.transaction_date?.slice(0, 7) ?? 'none';
    let g = months.find((m) => m.key === key);
    if (!g) {
      const label = key === 'none' ? d.noDate : new Date(`${key}-01T00:00:00`).toLocaleDateString(dateLocale, { month: 'long', year: 'numeric' });
      g = { key, label, total: 0, rows: [] };
      months.push(g);
    }
    g.rows.push(r);
    g.total += r.amount_cents;
  }

  const rowProps = (r: (typeof rows)[number]) => ({
    r,
    href: `/receipts/${r.id}`,
    vendorFallback: d.unknownVendor,
    labels: t.app.badge,
  });

  const emptyLine = (() => {
    const [before, after] = d.emptyState.split('{number}');
    return (<>{before}<span className="whitespace-nowrap font-semibold">{tallyNumber}</span>{after}</>);
  })();

  // ── Shared pieces ─────────────────────────────────────────────────────────────
  const subscribed = justSubscribed && (
    <div className="rise-in rounded-3xl bg-success-50 px-5 py-4">
      <p className="font-semibold text-success-700">{d.subSuccessTitle}</p>
      <p className="mt-1 text-sm text-success-700/80">{d.subSuccessBody}</p>
    </div>
  );

  // Trial / paywall (DEC-021). Suppressed for managed creators (Spec 10).
  const trial = isManaged ? null : !entitlement.entitled ? (
    <div className="flex flex-col gap-3 rounded-3xl bg-warning-50 px-5 py-4">
      <div>
        <p className="font-semibold text-warning-700">{d.trialEndedTitle}</p>
        <p className="mt-1 text-sm text-warning-700/85">{d.trialEndedBody}</p>
      </div>
      <Link href="/pricing" className="btn btn-primary btn-sm self-start">{d.seePlans}</Link>
    </div>
  ) : entitlement.reason === 'trialing' ? (
    <div className="flex items-center justify-between gap-3 rounded-full bg-fill py-1.5 pl-4 pr-1.5 text-sm">
      <span className="text-muted">
        {fmt(entitlement.trialDaysLeft === 1 ? d.trialDaysLeftOne : d.trialDaysLeftOther, { days: entitlement.trialDaysLeft })}
      </span>
      <Link href="/pricing" className="btn btn-white btn-sm">{d.subscribe}</Link>
    </div>
  ) : null;

  // What still needs the user.
  const todo =
    needCount > 0 ? (
      <section className={"rounded-[28px] bg-primary p-6 text-white"}>
        <h1 className={"text-[1.5rem] font-bold leading-[1.15] tracking-[-0.03em] text-balance"}>
          {fmt(needCount === 1 ? d.todoOne : d.todoOther, { count: needCount })}
        </h1>
        <div className="mt-5 flex items-center gap-3">
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/20" role="progressbar" aria-valuenow={completePct} aria-valuemin={0} aria-valuemax={100} aria-label={fmt(d.documentedPct, { pct: completePct })}>
            <div className="bar-fill h-full rounded-full bg-white" style={{ width: `${completePct}%` }} />
          </div>
          <span className="num shrink-0 text-sm font-semibold">{fmt(d.documentedPct, { pct: completePct })}</span>
        </div>
        {needing.length > 0 && (
          <ul className="mt-5 space-y-2">
            {needing.slice(0, 3).map((r) => (
              <li key={r.id}>
                <Link href={`/receipts/${r.id}`} className="flex items-center gap-3 rounded-2xl bg-white/12 px-4 py-3 transition-colors hover:bg-white/20">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{r.vendor ?? d.unknownVendor}</span>
                    <span className="block truncate text-sm text-white/80">{r.needs_receipt ? t.app.badge.needsReceipt : t.app.badge.needsContext}</span>
                  </span>
                  <span className="num shrink-0 font-semibold">{formatMoney(r.amount_cents)}</span>
                  <Icon name="chevron" size={18} className="text-white/70" />
                </Link>
              </li>
            ))}
            {needCount > 3 && (
              <li>
                <Link href="/dashboard?filter=needs_attention" className="block px-1 pt-1 text-sm font-semibold text-white/85 hover:text-white">
                  {fmt(d.moreCount, { count: needCount - Math.min(3, needing.length) })}
                </Link>
              </li>
            )}
          </ul>
        )}
        <Link href="/dashboard?filter=needs_attention" className={"btn btn-white mt-5 w-full"}>
          {d.todoCta}
          <Icon name="chevron" size={18} />
        </Link>
      </section>
    ) : (
      <section className="flex items-start gap-4 rounded-[28px] bg-success-50 p-6">
        <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-success-500 text-white">
          <Icon name="check" size={26} />
        </span>
        <div>
          <h1 className="text-[1.25rem] font-bold leading-tight tracking-[-0.02em] text-success-700 text-balance">{d.allDoneTitle}</h1>
          <p className="mt-1 text-[0.9375rem] text-success-700/85">{d.allDoneBody}</p>
        </div>
      </section>
    );

  const stats = (
    <dl className="flex flex-wrap gap-x-8 gap-y-3 text-sm">
      <div><dt className="text-muted">{d.deductible}</dt><dd className="num mt-0.5 text-base font-semibold">{formatMoney(summary.deductible_cents)}</dd></div>
      <div><dt className="text-muted">{d.receipts}</dt><dd className="num mt-0.5 text-base font-semibold">{summary.count}</dd></div>
    </dl>
  );

  const filters = (
    <nav className="seg" aria-label={d.activity}>
      {FILTERS.map((f) => (
        <Link key={f.key} href={dashHref({ filter: f.key })} aria-current={filter === f.key ? 'page' : undefined}>
          {f.label}
        </Link>
      ))}
    </nav>
  );

  // Year pills only once there's more than one year to pick from.
  const yearPicker = years.length > 1 && (
    <nav className="seg" aria-label={d.yearLabel}>
      <Link href={dashHref({ year: undefined })} aria-current={year === undefined ? 'page' : undefined}>{d.allYears}</Link>
      {years.map((y) => (
        <Link key={y} href={dashHref({ year: y })} aria-current={year === y ? 'page' : undefined}>{y}</Link>
      ))}
    </nav>
  );

  const searchBox = (
    <form action="/dashboard" role="search" className="min-w-0 flex-1">
      {filter !== 'all' && <input type="hidden" name="filter" value={filter} />}
      {year && <input type="hidden" name="year" value={year} />}
      <input type="search" name="q" defaultValue={search} placeholder={d.searchPlaceholder} aria-label={d.searchPlaceholder} className="field w-full" />
    </form>
  );

  // Exports follow the selected year (all years when none is picked).
  const exportLinks = (cls: string) => (
    <>
      <a href={`/api/receipts/export?format=csv${year ? `&year=${year}` : ''}`} className={cls}><Icon name="download" size={16} />{year ? `${d.exportCsv} ${year}` : d.exportCsv}</a>
      <a href={`/api/receipts/export?format=xlsx${year ? `&year=${year}` : ''}`} className={cls}><Icon name="download" size={16} />{year ? `${d.exportExcel} ${year}` : d.exportExcel}</a>
    </>
  );

  const loadMore = hasMore && (
    <Link href={dashHref({ show: show + PAGE })} scroll={false} className="btn btn-secondary btn-sm mt-6 w-full">{d.loadMore}</Link>
  );

  const empty = <p className="mt-6 rounded-3xl bg-fill px-6 py-10 text-center text-[0.9375rem] text-muted">{d.noMatches}</p>;

  // Left rail on desktop, top of the feed on phone: the month, what needs doing, and the
  // tax-time actions. Rendered once (MonthEndReview holds draft state), so it's responsive.
  const rail = (
    <aside className="space-y-5">
      {subscribed}
      <section className="rounded-[28px] bg-fill px-6 py-6">
        <p className="text-sm font-semibold text-muted">{d.spent} · <span className="capitalize">{monthName}</span></p>
        <p className="display-amount mt-2">{formatMoney(summary.total_cents)}</p>
        <div className="mt-5">{stats}</div>
      </section>
      {hasHistory && (
        <>
          {todo}
          {trial}
          <div className="grid grid-cols-2 gap-2 [&_.btn]:w-full">
            {exportLinks('btn btn-secondary btn-sm')}
            <div className="col-span-2">
              <MonthEndReview hasAccountantEmail={!!user.accountant_email} linkedRun={linkedRun} />
            </div>
          </div>
        </>
      )}
    </aside>
  );

  return (
    <AppShell nav={t.app.nav} active="home" showAgency={isAgencyStaff} width="max-w-3xl lg:max-w-7xl">
      <div className="space-y-10 lg:grid lg:grid-cols-[22rem_minmax(0,1fr)] lg:items-start lg:gap-12 lg:space-y-0">
        {rail}

        {!hasHistory ? (
          // Brand-new account: one job, text the number.
          <section className="rounded-[28px] bg-primary px-6 py-8 text-white sm:px-8 sm:py-10">
            <h1 className="max-w-xl text-[1.75rem] font-bold leading-[1.15] tracking-[-0.03em] text-balance sm:text-[2.25rem]">{emptyLine}</h1>
          </section>
        ) : (
          <section className="min-w-0">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
              <h2 className="text-xl font-bold tracking-[-0.02em] lg:text-[1.75rem] lg:tracking-[-0.03em]">{d.activity}</h2>
              <div className="overflow-x-auto">{filters}</div>
            </div>
            <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
              {searchBox}
              {yearPicker && <div className="overflow-x-auto">{yearPicker}</div>}
            </div>

            {rows.length === 0 ? empty : (
              <>
                {/* Phone / tablet: app-style feed */}
                <div className="lg:hidden">
                  {months.map((m) => (
                    <section key={m.key} className="mt-6">
                      {/* Sticky month header under the top bar while scrolling that month. */}
                      <h3 className="sticky top-14 z-10 -mx-4 flex items-baseline justify-between bg-white/95 px-4 py-2 backdrop-blur sm:top-16">
                        <span className="text-[0.9375rem] font-bold capitalize">{m.label}</span>
                        <span className="num text-sm font-semibold text-muted">{formatMoney(m.total)}</span>
                      </h3>
                      <ul className="divide-y divide-border">
                        {m.rows.map((r) => <li key={r.id}><ReceiptRow {...rowProps(r)} /></li>)}
                      </ul>
                    </section>
                  ))}
                </div>

                {/* Desktop: month-by-month ledger */}
                <div className="mt-6 hidden lg:block">
                  <div className={`${LEDGER_COLS} border-b border-border px-3 pb-2 text-xs font-semibold text-muted`}>
                    <span>{t.app.receipt.date}</span>
                    <span>{d.colName}</span>
                    <span>{d.colMemo}</span>
                    <span className="text-right">{d.colAmount}</span>
                    <span className="text-right">{d.colIrc}</span>
                  </div>
                  {months.map((m) => (
                    <section key={m.key}>
                      <h3 className="sticky top-16 z-10 flex items-baseline justify-between border-b border-border bg-white/95 px-3 pb-2 pt-6 backdrop-blur">
                        <span className="text-base font-bold capitalize">{m.label}</span>
                        <span className="text-sm text-muted">
                          {fmt(m.rows.length === 1 ? d.monthCountOne : d.monthCount, { count: m.rows.length })} · <span className="num font-semibold text-foreground">{formatMoney(m.total)}</span>
                        </span>
                      </h3>
                      <ul className="divide-y divide-border">
                        {m.rows.map((r) => <li key={r.id}><ReceiptLedgerRow {...rowProps(r)} /></li>)}
                      </ul>
                    </section>
                  ))}
                </div>
                {loadMore}
              </>
            )}
          </section>
        )}
      </div>
    </AppShell>
  );
}
