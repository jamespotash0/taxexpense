// Activity (TSNAP-038/039/044). Stat strip (this month, deductible, what needs you) over one
// full-width ledger grouped by month, matching the export. Status is the row's color edge.
// What needs fixing lives on To do (/dashboard/cleanup); the month-end review has its own page.
// Server Component.
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/session';
import { getMonthlySummary, getReceiptYears, listReceipts } from '@/lib/receipts';
import { getSignedReceiptUrls } from '@/lib/ocr';
import { getOrgEntitlement } from '@/lib/subscription';
import { getUserAgencyIds, getOrgAgencyId } from '@/lib/agency';
import { AppShell } from '@/components/AppShell';
import { Icon } from '@/components/AppIcons';
import { ReceiptRow, ReceiptLedgerRow, LEDGER_COLS } from '@/components/ReceiptRow';
import { formatMoney } from '@/lib/format';
import { formatUsPhone } from '@/lib/phone';
import { getI18n } from '@/i18n/server';
import { fmt } from '@/i18n/config';
import { publicSmsNumber } from '@/lib/env';

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ sub?: string; review?: string; year?: string; q?: string; show?: string }>;
}) {
  const { sub, review, year: yearParam, q, show: showParam } = await searchParams;
  // Older auto-draft texts link here with ?review=<runId>.
  if (review) redirect(`/dashboard/review?run=${encodeURIComponent(review)}`);

  const user = await getCurrentUser();
  if (!user) redirect('/login?returnTo=/dashboard');

  const { locale, t } = await getI18n();
  const d = t.app.dashboard;
  const dateLocale = locale === 'es' ? 'es-US' : 'en-US';

  const year = /^\d{4}$/.test(yearParam ?? '') ? Number(yearParam) : undefined;
  const search = q?.trim().slice(0, 80) || undefined;
  const PAGE = 50;
  const show = Math.min(Math.max(Number(showParam) || PAGE, PAGE), 500);
  const dashHref = (patch: Record<string, string | number | undefined> = {}) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ year, q: search, ...patch })) if (v !== undefined) p.set(k, String(v));
    const qs = p.toString();
    return qs ? `/dashboard?${qs}` : '/dashboard';
  };

  const [summary, { rows, hasMore }, entitlement, agencyIds, managedAgencyId, years] = await Promise.all([
    getMonthlySummary(user.organization_id),
    listReceipts(user.organization_id, { filter: 'all', limit: show, year, search }),
    getOrgEntitlement(user.organization_id),
    getUserAgencyIds(user.id),
    getOrgAgencyId(user.organization_id),
    getReceiptYears(user.organization_id),
  ]);
  const photos = await getSignedReceiptUrls(rows.flatMap((r) => (r.photo_url ? [r.photo_url] : [])));
  const hasHistory = years.length > 0;
  const isManaged = managedAgencyId !== null;

  const smsNumber = publicSmsNumber();
  const tallyNumber = smsNumber ? formatUsPhone(smsNumber) : 'your Tally number';
  const monthName = new Date().toLocaleDateString(dateLocale, { month: 'long' });
  const needCount = summary.needs_attention_count;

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
    photo: r.photo_url ? photos.get(r.photo_url) : null,
  });

  const emptyLine = (() => {
    const [before, after] = d.emptyState.split('{number}');
    return (<>{before}<span className="whitespace-nowrap font-semibold">{tallyNumber}</span>{after}</>);
  })();

  // Trial / paywall (DEC-021). Suppressed for managed creators (Spec 10).
  const trial = isManaged ? null : !entitlement.entitled ? (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-warning-50 px-5 py-4">
      <div>
        <p className="font-semibold text-warning-700">{d.trialEndedTitle}</p>
        <p className="mt-1 text-sm text-warning-700/85">{d.trialEndedBody}</p>
      </div>
      <Link href="/pricing" className="btn btn-primary btn-sm">{d.seePlans}</Link>
    </div>
  ) : entitlement.reason === 'trialing' ? (
    <div className="flex items-center justify-between gap-3 rounded-2xl bg-fill py-2 pl-4 pr-2 text-sm">
      <span className="text-muted">
        {fmt(entitlement.trialDaysLeft === 1 ? d.trialDaysLeftOne : d.trialDaysLeftOther, { days: entitlement.trialDaysLeft })}
      </span>
      <Link href="/pricing" className="btn btn-white btn-sm">{d.subscribe}</Link>
    </div>
  ) : null;

  const exportLink = (format: 'csv' | 'xlsx', label: string) => (
    <a href={`/api/receipts/export?format=${format}${year ? `&year=${year}` : ''}`} className="btn btn-secondary btn-sm">
      <Icon name="download" size={16} />{year ? `${label} ${year}` : label}
    </a>
  );

  const stat = 'rounded-2xl border border-border px-3 py-3 sm:px-5 sm:py-4';
  const stats = (
    <div className="grid grid-cols-3 gap-2 sm:gap-3">
      <div className={stat}>
        <p className="text-xs text-muted sm:text-sm">Spent<span className="hidden sm:inline"> in {monthName}</span></p>
        <p className="num mt-1 text-lg font-semibold tracking-[-0.03em] sm:text-[1.75rem]">{formatMoney(summary.total_cents)}</p>
      </div>
      <div className={stat}>
        <p className="text-xs text-muted sm:text-sm">{d.deductible}</p>
        <p className="num mt-1 text-lg font-semibold tracking-[-0.03em] sm:text-[1.75rem]">{formatMoney(summary.deductible_cents)}</p>
      </div>
      {needCount > 0 ? (
        <Link href="/dashboard/cleanup" className={`${stat} group border-l-[3px] border-l-warning-500 transition-colors hover:bg-fill`}>
          <p className="text-xs text-muted sm:text-sm">To do</p>
          <p className="mt-1 flex items-center justify-between text-lg font-semibold tracking-[-0.03em] sm:text-[1.75rem]">
            <span className="num">{needCount}</span>
            <Icon name="chevron" size={20} className="text-muted transition-transform group-hover:translate-x-0.5" />
          </p>
        </Link>
      ) : (
        <div className={`${stat} border-l-[3px] border-l-success-500`}>
          <p className="text-xs text-muted sm:text-sm">To do</p>
          <p className="mt-1.5 text-sm font-semibold sm:mt-2.5 sm:text-[0.9375rem]">All documented</p>
        </div>
      )}
    </div>
  );

  return (
    <AppShell nav={t.app.nav} active="home" showAgency={agencyIds.length > 0} width="max-w-6xl">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-[1.75rem] font-semibold tracking-[-0.03em] lg:text-[2rem]">{d.activity}</h1>
        {hasHistory && <div className="flex gap-2">{exportLink('csv', d.exportCsv)}{exportLink('xlsx', d.exportExcel)}</div>}
      </div>

      <div className="mt-6 space-y-3">
        {sub === 'success' && (
          <div className="rise-in rounded-2xl bg-success-50 px-5 py-4">
            <p className="font-semibold text-success-700">{d.subSuccessTitle}</p>
            <p className="mt-1 text-sm text-success-700/80">{d.subSuccessBody}</p>
          </div>
        )}
        {trial}
        {hasHistory && stats}
      </div>

      {!hasHistory ? (
        <section className="mt-6 rounded-3xl bg-primary px-6 py-8 text-white sm:px-8 sm:py-10">
          <h2 className="max-w-xl text-[1.75rem] font-semibold leading-[1.15] tracking-[-0.03em] text-balance sm:text-[2.25rem]">{emptyLine}</h2>
        </section>
      ) : (
        <section className="mt-8 min-w-0">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <form action="/dashboard" role="search" className="min-w-0 flex-1 sm:max-w-sm">
              {year && <input type="hidden" name="year" value={year} />}
              <input type="search" name="q" defaultValue={search} placeholder={d.searchPlaceholder} aria-label={d.searchPlaceholder} className="field w-full" />
            </form>
            {years.length > 1 && (
              <nav className="seg self-start overflow-x-auto" aria-label={d.yearLabel}>
                <Link href={dashHref({ year: undefined })} aria-current={year === undefined ? 'page' : undefined}>{d.allYears}</Link>
                {years.map((y) => (
                  <Link key={y} href={dashHref({ year: y })} aria-current={year === y ? 'page' : undefined}>{y}</Link>
                ))}
              </nav>
            )}
          </div>

          {rows.length === 0 ? (
            <p className="mt-6 rounded-2xl bg-fill px-6 py-10 text-center text-[0.9375rem] text-muted">{d.noMatches}</p>
          ) : (
            <>
              {/* Phone / tablet: feed */}
              <div className="lg:hidden">
                {months.map((m) => (
                  <section key={m.key} className="mt-6">
                    <h2 className="sticky top-14 z-20 -mx-4 flex items-baseline justify-between bg-white/95 px-4 py-2 backdrop-blur sm:top-16">
                      <span className="text-[0.9375rem] font-semibold capitalize">{m.label}</span>
                      <span className="num text-sm font-semibold text-muted">{formatMoney(m.total)}</span>
                    </h2>
                    <ul className="divide-y divide-border">
                      {m.rows.map((r) => <li key={r.id}><ReceiptRow {...rowProps(r)} /></li>)}
                    </ul>
                  </section>
                ))}
              </div>

              {/* Desktop: ledger */}
              <div className="mt-6 hidden overflow-hidden rounded-2xl border border-border lg:block">
                <div className={`${LEDGER_COLS} border-b border-border bg-[#fafaf8] py-2.5 pl-[15px] pr-3 text-xs font-medium text-muted`}>
                  <span>{t.app.receipt.date}</span>
                  <span>{d.colName}</span>
                  <span>Category</span>
                  <span>{d.colMemo}</span>
                  <span className="text-right">{d.colAmount}</span>
                  <span className="sr-only">Receipt</span>
                </div>
                {months.map((m) => (
                  <section key={m.key}>
                    <h2 className="flex items-baseline justify-between border-b border-border px-4 pb-2 pt-5">
                      <span className="text-[0.9375rem] font-semibold capitalize">{m.label}</span>
                      <span className="text-sm text-muted">
                        {fmt(m.rows.length === 1 ? d.monthCountOne : d.monthCount, { count: m.rows.length })} · <span className="num font-semibold text-foreground">{formatMoney(m.total)}</span>
                      </span>
                    </h2>
                    <ul className="divide-y divide-border border-b border-border last:border-b-0">
                      {m.rows.map((r) => <li key={r.id}><ReceiptLedgerRow {...rowProps(r)} /></li>)}
                    </ul>
                  </section>
                ))}
              </div>
              {hasMore && (
                <Link href={dashHref({ show: show + PAGE })} scroll={false} className="btn btn-secondary btn-sm mt-6 w-full">{d.loadMore}</Link>
              )}
            </>
          )}
        </section>
      )}
    </AppShell>
  );
}
