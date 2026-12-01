// Public IRC reference page (DEC-036). The "view in plain English" target for the §-link
// Tally appends to every categorization SMS. Reads the same irc_summaries the AI cites, so the
// explanation a user reads here is exactly what drove their categorization. Reference data only
// (no user data). Logged-in users see it inside the app shell. Recordkeeping, not tax advice.
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getIrcSummary } from '@/lib/irc';
import { SiteHeader } from '@/components/SiteHeader';
import { BackLink } from '@/components/BackLink';
import { legalLink } from '@/components/LegalPage';
import { getI18n } from '@/i18n/server';
import { geist } from '@/app/fonts';
import { getCurrentUser } from '@/lib/session';
import { getUserAgencyIds } from '@/lib/agency';
import { AppShell } from '@/components/AppShell';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: Promise<{ section: string }> }): Promise<Metadata> {
  const { section } = await params;
  const irc = await getIrcSummary(section);
  if (!irc) return {};
  return {
    title: `IRC §${irc.section_id}: ${irc.title}`,
    description: irc.short_summary.slice(0, 160),
    alternates: { canonical: `/irc/${irc.section_id}` },
  };
}

export default async function IrcPage({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  const irc = await getIrcSummary(section);
  if (!irc) notFound();

  const sections: { label: string; body: string | null }[] = [
    { label: 'In plain English', body: irc.short_summary },
    { label: 'How it usually works', body: irc.common_practice },
    { label: 'Worth noting', body: irc.worth_noting },
  ];

  const { t } = await getI18n();

  // Logged in → the same content inside the app (sidebar shell, desktop layout).
  const user = await getCurrentUser();
  if (user) {
    const agencyIds = await getUserAgencyIds(user.id);
    return (
      <AppShell nav={t.app.nav} showAgency={agencyIds.length > 0} width="max-w-6xl">
        <span className="text-sm text-muted [&_a]:hover:text-foreground"><BackLink href="/dashboard" /></span>
        <div className="mt-4">
          <p className="num text-sm font-medium text-accent">IRC §{irc.section_id}</p>
          <h1 className="mt-0.5 text-[1.75rem] font-semibold tracking-[-0.03em]">{irc.title}</h1>
        </div>
        <div className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-[17rem_minmax(0,1fr)] lg:gap-10">
          <aside className="lg:sticky lg:top-10 lg:self-start">
            <dl className="divide-y divide-border rounded-xl border border-border text-sm">
              {irc.deduction_percentage != null && (
                <div className="px-4 py-3">
                  <dt className="text-muted">Typically deductible</dt>
                  <dd className="num mt-0.5 text-xl font-semibold tracking-[-0.02em]">{irc.deduction_percentage}%</dd>
                </div>
              )}
              <div className="px-4 py-3">
                <dt className="text-muted">Section</dt>
                <dd className="mt-0.5 font-medium">26 U.S.C. §{irc.section_id}</dd>
              </div>
              {irc.source_url && (
                <div className="px-4 py-3">
                  <a href={irc.source_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium underline decoration-black/15 underline-offset-[3px] hover:decoration-foreground">
                    Read the statute
                    <svg viewBox="0 0 12 12" className="size-3 text-muted" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden><path d="M4.5 2.5h5v5M9.5 2.5 3 9" strokeLinecap="round" strokeLinejoin="round" /></svg>
                  </a>
                </div>
              )}
            </dl>
          </aside>
          <div className="min-w-0">
            <div className="divide-y divide-border rounded-xl border border-border">
              {sections.filter((x) => x.body).map((x) => (
                <section key={x.label} className="px-5 py-5 sm:px-6">
                  <h2 className="text-base font-semibold tracking-[-0.01em]">{x.label}</h2>
                  <p className="mt-1.5 max-w-[68ch] text-[0.9375rem] leading-relaxed text-[#4a4d48]">{x.body}</p>
                </section>
              ))}
            </div>
            <p className="mt-4 text-xs text-muted">Recordkeeping, not tax advice. For your specific situation, consult a licensed tax professional.</p>
          </div>
        </div>
      </AppShell>
    );
  }

  return (
    <div className={`${geist.className} min-h-screen bg-white text-[#101210] antialiased selection:bg-[#fdecea]`}>
      <SiteHeader login={t.nav.login} getStarted={t.nav.getStarted} pricing={t.nav.pricing} />

      <main className="px-5 pb-28 pt-10 sm:px-6 lg:pt-14">
        <article className="mx-auto max-w-[44rem]">
          <BackLink />
          <h1 className="mt-8 text-balance text-[clamp(2.5rem,5vw,4rem)] font-normal leading-[1.04] tracking-[-0.04em]">
            <span className="block text-[#d92d20]">IRC §{irc.section_id}</span>
            {irc.title}
          </h1>
          {irc.deduction_percentage != null && (
            <p className="mt-5 text-[1.05rem] text-[#6f726d]">Typically {irc.deduction_percentage}% deductible.</p>
          )}

          <div className="mt-14 border-t border-black/[0.08]">
            {sections
              .filter((s) => s.body)
              .map((s) => (
                <section key={s.label} className="border-b border-black/[0.08] py-8">
                  <h2 className="text-[1.3rem] font-normal tracking-[-0.015em]">{s.label}</h2>
                  <p className="mt-3 max-w-[62ch] text-[1rem] leading-relaxed text-[#4a4d48]">{s.body}</p>
                </section>
              ))}
          </div>

          {irc.source_url && (
            <p className="mt-10 text-[0.95rem] text-[#6f726d]">
              Read the statute:{' '}
              <a href={irc.source_url} target="_blank" rel="noopener noreferrer" className={`break-all ${legalLink}`}>
                {irc.source_url.replace(/^https?:\/\//, '')}
              </a>
            </p>
          )}

          <p className="mt-4 text-[0.95rem] text-[#6f726d]">
            Recordkeeping, not tax advice. For your specific situation, consult a licensed tax professional.
          </p>

          <Link href="/start" className="mt-10 inline-flex rounded-full bg-[#101210] px-5 py-3 text-[0.95rem] font-medium text-white transition-colors hover:bg-[#d92d20]">
            Capture the why with Tally
          </Link>
        </article>
      </main>
    </div>
  );
}
