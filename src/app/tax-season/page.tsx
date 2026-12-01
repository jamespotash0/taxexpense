// Public tax-season reference (DEC-121). Same template as /irc/[section]; content is shared with
// the in-app page (components/TaxSeasonContent), tailored by ?type= (individual | s_corp | c_corp).
import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteHeader } from '@/components/SiteHeader';
import { BackLink } from '@/components/BackLink';
import { legalLink } from '@/components/LegalPage';
import { TaxSeasonSections, TYPES } from '@/components/TaxSeasonContent';
import { getI18n } from '@/i18n/server';
import { geist } from '@/app/fonts';
import { taxGroup } from '@/lib/tax-deadlines';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Tax season',
  description: 'Federal tax dates, estimated taxes, extensions, and 1099s for the self-employed, with links to the IRS and your state.',
  alternates: { canonical: '/tax-season' },
};

export default async function TaxSeasonPage({ searchParams }: { searchParams: Promise<{ type?: string }> }) {
  const { type } = await searchParams;
  const group = taxGroup(type === 'individual' ? 'sole_prop' : type);
  const { t } = await getI18n();

  return (
    <div className={`${geist.className} min-h-screen bg-white text-[#101210] antialiased selection:bg-[#fdecea]`}>
      <SiteHeader login={t.nav.login} getStarted={t.nav.getStarted} pricing={t.nav.pricing} />

      <main className="px-5 pb-28 pt-10 sm:px-6 lg:pt-14">
        <article className="mx-auto max-w-[44rem]">
          <BackLink />
          <h1 className="mt-8 text-balance text-[clamp(2.5rem,5vw,4rem)] font-normal leading-[1.04] tracking-[-0.04em]">
            <span className="block text-[#d92d20]">Tax season</span>
            Dates, extensions, and where to go
          </h1>
          <p className="mt-5 flex flex-wrap gap-x-4 gap-y-1 text-[1.05rem] text-[#6f726d]">
            {TYPES.map((x) =>
              x.group === group ? (
                <span key={x.group} className="text-[#101210]" aria-current="page">{x.label}</span>
              ) : (
                <Link key={x.group} href={`/tax-season?type=${x.group}`} className={legalLink}>{x.label}</Link>
              ),
            )}
          </p>

          <TaxSeasonSections group={group} />

          <Link href="/start" className="mt-10 inline-flex rounded-full bg-[#101210] px-5 py-3 text-[0.95rem] font-medium text-white transition-colors hover:bg-[#d92d20]">
            Capture the why with Tally
          </Link>
        </article>
      </main>
    </div>
  );
}
