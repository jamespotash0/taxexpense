// Activity (TSNAP-038/039/044). A stat strip, one toolbar (search + period + category + status,
// exports on the right, matching the filters), then the expenses: a table on desktop, a feed on
// phone. Picking a month isolates it. What needs fixing lives on To do (/dashboard/cleanup).
// Server Component.
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/session';
import { getMonthlySummary, getReceiptMonths, listReceipts, periodRange } from '@/lib/receipts';
import { getSignedReceiptUrls } from '@/lib/ocr';
import { getOrgEntitlement } from '@/lib/subscription';
import { getUserAgencyIds, getOrgAgencyId } from '@/lib/agency';
import { CATEGORY_LABELS } from '@/lib/categories';
import { AppShell } from '@/components/AppShell';
import { Icon } from '@/components/AppIcons';
import { AutoSubmitSelect } from '@/components/AutoSubmitSelect';
import { ReceiptRow, ReceiptLedgerRow, LEDGER_COLS } from '@/components/ReceiptRow';
import { formatMoney } from '@/lib/format';
import { formatUsPhone } from '@/lib/phone';
import { getI18n } from '@/i18n/server';
import { fmt } from '@/i18n/config';
import { publicSmsNumber } from '@/lib/env';

type Params = { sub?: string; review?: string; period?: string; year?: string; category?: string; status?: string; q?: string; show?: string };

const monthName = (ym: string, opts: Intl.DateTimeFormatOptions = { month: 'long', year: 'numeric' }) =>
  new Date(`${ym}-01T00:00:00Z`).toLocaleDateString('en-US', { ...opts, timeZone: 'UTC' });

export default async function DashboardPage({ searchParams }: { searchParams: Promise<Params> }) {
  const sp = await searchParams;
  // Older auto-draft texts link here with ?review=<runId>.
  if (sp.review) redirect(`/dashboard/review?run=${encodeURIComponent(sp.review)}`);

  const user = await getCurrentUser();
  if (!user) redirect('/login?returnTo=/dashboard');

  const { t } = await getI18n();
  const d = t.app.dashboard;

  // Filters (all optional, all in the URL so they're shareable and survive reloads).
  const rawPeriod = sp.period ?? sp.year;
  const period = periodRange(rawPeriod) ? rawPeriod : undefined;
  const category = sp.category && sp.category in CATEGORY_LABELS ? sp.category : undefined;
  const status = sp.status === 'open' || sp.status === 'done' ? sp.status : undefined;
  const search = sp.q?.trim().slice(0, 80) || undefined;
  const filtered = !!(period || category || status || search);
  const PAGE = 50;
  const show = Math.min(Math.max(Number(sp.show) || PAGE, PAGE), 500);
  const query = (patch: Record<string, string | number | undefined> = {}) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ period, category, status, q: search, ...patch })) if (v !== undefined && v !== '') p.set(k, String(v));
    return p.toString();
  };

  const [summary, { rows, hasMore }, entitlement, agencyIds, managedAgencyId, months] = await Promise.all([
    getMonthlySummary(user.organization_id),
    listReceipts(user.organization_id, { limit: show, period, category, status, search, byDate: true }),
    getOrgEntitlement(user.organization_id),
    getUserAgencyIds(user.id),
    getOrgAgencyId(user.organization_id),
    getReceiptMonths(user.organization_id),
  ]);
  const photos = await getSignedReceiptUrls(rows.flatMap((r) => (r.photo_url ? [r.photo_url] : [])));
  const hasHistory = months.length > 0;
  const isManaged = managedAgencyId !== null;
  const oneMonth = !!period && period.length === 7;

  const smsNumber = publicSmsNumber();
  const tallyNumber = smsNumber ? formatUsPhone(smsNumber) : 'your Tally number';
  const needCount = summary.needs_attention_count;

  const groups: { key: string; label: string; total: number; rows: typeof rows }[] = [];
  for (const r of rows) {
    const key = r.transaction_date?.slice(0, 7) ?? 'none';
    let g = groups.find((m) => m.key === key);
    if (!g) groups.push((g = { key, label: key === 'none' ? d.noDate : monthName(key), total: 0, rows: [] }));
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
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-warning-50 px-4 py-3">
      <div>
        <p className="text-sm font-semibold text-warning-700">{d.trialEndedTitle}</p>
        <p className="text-sm text-warning-700/85">{d.trialEndedBody}</p>
      </div>
      <Link href="/pricing" className="btn btn-primary btn-sm">{d.seePlans}</Link>
    </div>
  ) : entitlement.reason === 'trialing' ? (
    <div className="flex items-center justify-between gap-3 rounded-xl bg-fill py-2 pl-4 pr-2 text-sm">
      <span className="text-muted">
        {fmt(entitlement.trialDaysLeft === 1 ? d.trialDaysLeftOne : d.trialDaysLeftOther, { days: entitlement.trialDaysLeft })}
      </span>
      <Link href="/pricing" className="btn btn-white btn-sm">{d.subscribe}</Link>
    </div>
  ) : null;

  // One strip, three cells. Color only as a small dot on the To do cell.
  const cell = 'min-w-0 px-4 py-3 sm:px-5 sm:py-4';
  const big = 'num mt-0.5 truncate text-lg font-semibold tracking-[-0.02em] sm:text-2xl';
  const stats = (
    <div className="grid grid-cols-3 divide-x divide-border rounded-xl border border-border">
      <div className={cell}>
        <p className="truncate text-xs text-muted sm:text-sm">Spent<span className="hidden sm:inline"> in {monthName(new Date().toISOString().slice(0, 7), { month: 'long' })}</span></p>
        <p className={big}>{formatMoney(summary.total_cents)}</p>
      </div>
      <div className={cell}>
        <p className="truncate text-xs text-muted sm:text-sm">{d.deductible}<span className="hidden sm:inline"> this month</span></p>
        <p className={big}>{formatMoney(summary.deductible_cents)}</p>
      </div>
      <Link href="/dashboard/cleanup" className={`${cell} group transition-colors hover:bg-[#fafaf8]`}>
        <p className="flex items-center gap-1.5 truncate text-xs text-muted sm:text-sm">
          <span aria-hidden className={`size-1.5 rounded-full ${needCount > 0 ? 'bg-warning-500' : 'bg-success-500'}`} />
          To do
        </p>
        <p className={`${big} flex items-center justify-between`}>
          {needCount > 0 ? needCount : <span className="text-base font-medium sm:text-lg">All done</span>}
          <Icon name="chevron" size={18} className="hidden text-muted transition-transform group-hover:translate-x-0.5 sm:block" />
        </p>
      </Link>
    </div>
  );

  // Period options: every year with data, each followed by its months.
  const years = [...new Set(months.map((m) => m.slice(0, 4)))];
  const toolbar = (
    <form action="/dashboard" role="search" className="flex flex-wrap items-center gap-2">
      <label className="relative min-w-0 flex-1 basis-full sm:basis-56 lg:max-w-xs">
        <span className="sr-only">{d.searchPlaceholder}</span>
        <svg viewBox="0 0 20 20" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden><circle cx="9" cy="9" r="5.5" /><path d="m13.5 13.5 3.5 3.5" strokeLinecap="round" /></svg>
        <input type="search" name="q" defaultValue={search} placeholder={d.searchPlaceholder} className="field w-full !pl-9" />
      </label>
      <AutoSubmitSelect name="period" defaultValue={period ?? ''} aria-label="Period" className="field !w-auto min-w-0 flex-1 sm:flex-none">
        <option value="">All time</option>
        {years.map((y) => (
          <optgroup key={y} label={y}>
            <option value={y}>All of {y}</option>
            {months.filter((m) => m.startsWith(y)).map((m) => <option key={m} value={m}>{monthName(m)}</option>)}
          </optgroup>
        ))}
      </AutoSubmitSelect>
      <AutoSubmitSelect name="category" defaultValue={category ?? ''} aria-label="Category" className="field !w-auto min-w-0 flex-1 sm:flex-none">
        <option value="">All categories</option>
        {Object.entries(CATEGORY_LABELS).sort((a, b) => a[1].localeCompare(b[1])).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
      </AutoSubmitSelect>
      <AutoSubmitSelect name="status" defaultValue={status ?? ''} aria-label="Status" className="field !w-auto min-w-0 flex-1 sm:flex-none">
        <option value="">Any status</option>
        <option value="open">Needs attention</option>
        <option value="done">Complete</option>
      </AutoSubmitSelect>
      {filtered && <Link href="/dashboard" className="px-2 text-sm font-medium text-muted hover:text-foreground">Clear</Link>}
      <div className="ml-auto flex gap-2">
        <a href={`/api/receipts/export?format=csv&${query()}`} className="btn btn-secondary btn-sm"><Icon name="download" size={15} />{d.exportCsv}</a>
        <a href={`/api/receipts/export?format=xlsx&${query()}`} className="btn btn-secondary btn-sm"><Icon name="download" size={15} />{d.exportExcel}</a>
      </div>
    </form>
  );

  const groupHeader = (g: (typeof groups)[number]) => (
    <>
      <span className="font-medium text-foreground">{g.label}</span>
      <span className="text-muted">
        {fmt(g.rows.length === 1 ? d.monthCountOne : d.monthCount, { count: g.rows.length })} · <span className="num font-semibold text-foreground">{formatMoney(g.total)}</span>
      </span>
    </>
  );

  return (
    <AppShell nav={t.app.nav} active="home" showAgency={agencyIds.length > 0} width="max-w-6xl">
      <h1 className="text-[1.75rem] font-semibold tracking-[-0.03em] lg:text-[1.75rem]">{d.activity}</h1>

      {(sp.sub === 'success' || trial) && (
        <div className="mt-5 space-y-3">
          {sp.sub === 'success' && (
            <div className="rise-in rounded-xl bg-success-50 px-4 py-3">
              <p className="text-sm font-semibold text-success-700">{d.subSuccessTitle}</p>
              <p className="text-sm text-success-700/80">{d.subSuccessBody}</p>
            </div>
          )}
          {trial}
        </div>
      )}

      {!hasHistory ? (
        <section className="mt-6 rounded-2xl bg-primary px-6 py-8 text-white sm:px-8 sm:py-10">
          <h2 className="max-w-xl text-[1.75rem] font-semibold leading-[1.15] tracking-[-0.03em] text-balance sm:text-[2.25rem]">{emptyLine}</h2>
        </section>
      ) : (
        <>
          <div className="mt-5">{stats}</div>
          <div className="mt-8">{toolbar}</div>

          {rows.length === 0 ? (
            <div className="mt-4 rounded-xl border border-dashed border-border px-6 py-12 text-center text-sm text-muted">
              {filtered ? <>No expenses match these filters. <Link href="/dashboard" className="font-medium text-foreground underline">Clear filters</Link></> : d.noMatches}
            </div>
          ) : (
            <>
              {/* Phone: feed */}
              <div className="mt-2 lg:hidden">
                {groups.map((g) => (
                  <section key={g.key}>
                    {!oneMonth && (
                      <h2 className="sticky top-14 z-20 -mx-4 flex items-baseline justify-between gap-3 bg-white/95 px-4 pb-1 pt-4 text-sm backdrop-blur sm:top-16">{groupHeader(g)}</h2>
                    )}
                    <ul className="divide-y divide-border">
                      {g.rows.map((r) => <li key={r.id}><ReceiptRow {...rowProps(r)} /></li>)}
                    </ul>
                  </section>
                ))}
              </div>

              {/* Desktop: table */}
              <div className="mt-4 hidden overflow-hidden rounded-xl border border-border lg:block">
                <div className={`${LEDGER_COLS} border-b border-border bg-[#fafaf8] px-4 py-2 text-xs font-medium text-muted`}>
                  <span>{t.app.receipt.date}</span>
                  <span>Expense</span>
                  <span>Category</span>
                  <span>Status</span>
                  <span className="text-right">{d.colAmount}</span>
                  <span className="sr-only">Receipt</span>
                </div>
                {groups.map((g) => (
                  <section key={g.key}>
                    {!oneMonth && (
                      <h2 className="flex items-baseline justify-between gap-3 border-b border-border bg-[#fafaf8]/60 px-4 py-2 text-[0.8125rem]">{groupHeader(g)}</h2>
                    )}
                    <ul className="divide-y divide-border border-b border-border">
                      {g.rows.map((r) => <li key={r.id}><ReceiptLedgerRow {...rowProps(r)} /></li>)}
                    </ul>
                  </section>
                ))}
                {oneMonth && groups[0] && (
                  <div className="-mt-px flex justify-end gap-3 border-t border-border bg-[#fafaf8] px-4 py-2.5 text-sm">{groupHeader(groups[0])}</div>
                )}
              </div>
              {hasMore && (
                <Link href={`/dashboard?${query({ show: show + PAGE })}`} scroll={false} className="btn btn-secondary btn-sm mt-4 w-full">{d.loadMore}</Link>
              )}
            </>
          )}
        </>
      )}
    </AppShell>
  );
}
