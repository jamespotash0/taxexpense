// In-app tax season (DEC-121): the public page's content in an app layout, tailored to the
// user's business type from Settings (switchable with ?type=). Desktop: next dates + section
// menu pinned on the left, compact sections on the right. Phone: stacked. Information only.
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/session';
import { getUserAgencyIds } from '@/lib/agency';
import { taxGroup, upcomingDeadlines, niceDate } from '@/lib/tax-deadlines';
import { AppShell } from '@/components/AppShell';
import { Icon } from '@/components/AppIcons';
import { taxSeasonContent, TAX_DISCLAIMER, TYPES } from '@/components/TaxSeasonContent';
import { getI18n } from '@/i18n/server';

export default async function AppTaxSeasonPage({ searchParams }: { searchParams: Promise<{ type?: string }> }) {
  const user = await getCurrentUser();
  if (!user) redirect('/login?returnTo=/dashboard/tax-season');
  const { type } = await searchParams;
  const group = type ? taxGroup(type === 'individual' ? 'sole_prop' : type) : taxGroup(user.entity_type);
  const [{ t }, agencyIds] = await Promise.all([getI18n(), getUserAgencyIds(user.id)]);
  const dates = upcomingDeadlines(new Date(), group, 4);
  const sections = taxSeasonContent(group);

  return (
    <AppShell nav={t.app.nav} active="tax" showAgency={agencyIds.length > 0} width="max-w-6xl">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[1.75rem] font-semibold tracking-[-0.03em]">Tax season</h1>
          <p className="mt-1 text-sm text-muted">Dates, extensions, and where to go, for your business type.</p>
        </div>
        <nav className="seg max-w-full overflow-x-auto" aria-label="Business type">
          {TYPES.map((x) => (
            <Link key={x.group} href={`/dashboard/tax-season?type=${x.group}`} aria-current={x.group === group ? 'page' : undefined}>
              {x.label}
            </Link>
          ))}
        </nav>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-[17rem_minmax(0,1fr)] lg:gap-10">
        <aside className="space-y-6 lg:sticky lg:top-10 lg:self-start">
          <section className="rounded-xl border border-border">
            <h2 className="flex items-center gap-2 border-b border-border px-4 py-2.5 text-sm font-medium">
              <Icon name="calendar" size={16} className="text-muted" />
              Your next dates
            </h2>
            <ul className="divide-y divide-border">
              {dates.map((d) => (
                <li key={d.dateISO} className="flex gap-3 px-4 py-2.5 text-sm">
                  <span className="num w-14 shrink-0 font-semibold">{niceDate(d.dateISO)}</span>
                  <span className="min-w-0 text-muted">
                    {d.labels.join(', ')}
                    <span className="block text-xs">in {d.daysUntil} {d.daysUntil === 1 ? 'day' : 'days'}</span>
                  </span>
                </li>
              ))}
            </ul>
          </section>
          <nav aria-label="On this page" className="hidden lg:block">
            <p className="px-3 text-xs font-medium text-muted">On this page</p>
            <ul className="mt-1.5">
              {sections.map((s) => (
                <li key={s.id}>
                  <a href={`#${s.id}`} className="block rounded-lg px-3 py-1.5 text-sm text-muted transition-colors hover:bg-fill hover:text-foreground">{s.label}</a>
                </li>
              ))}
            </ul>
          </nav>
        </aside>

        <div className="min-w-0">
          <div className="divide-y divide-border rounded-xl border border-border">
            {sections.map((s) => (
              <section key={s.id} id={s.id} className="scroll-mt-6 px-5 py-5 sm:px-6">
                <h2 className="text-base font-semibold tracking-[-0.01em]">{s.label}</h2>
                <p className="mt-1.5 max-w-[68ch] text-[0.9375rem] leading-relaxed text-[#4a4d48]">{s.body}</p>
                {s.links.length > 0 && (
                  <p className="mt-3 flex flex-wrap gap-2">
                    {s.links.map((l) => (
                      <a key={l.href} href={l.href} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1 text-[0.8125rem] font-medium transition-colors hover:border-foreground/30 hover:bg-fill">
                        {l.label}
                        <svg viewBox="0 0 12 12" className="size-3 text-muted" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden><path d="M4.5 2.5h5v5M9.5 2.5 3 9" strokeLinecap="round" strokeLinejoin="round" /></svg>
                      </a>
                    ))}
                  </p>
                )}
              </section>
            ))}
          </div>
          <p className="mt-4 text-xs leading-relaxed text-muted">{TAX_DISCLAIMER}</p>
        </div>
      </div>
    </AppShell>
  );
}
