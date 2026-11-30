// Public tax-season reference (DEC-121). Same template as /irc/[section]. Federal dates come from
// lib/tax-deadlines.ts (the same source as the reminder texts and Penny's replies), tailored by
// ?type= (individual | s_corp | c_corp). States: official links only, no summaries of state rules.
// Information and links, not filing help, not tax advice.
import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteHeader } from '@/components/SiteHeader';
import { BackLink } from '@/components/BackLink';
import { legalLink } from '@/components/LegalPage';
import { getI18n } from '@/i18n/server';
import { geist } from '@/app/fonts';
import { upcomingDeadlines, niceDate, taxGroup, TOPIC_ANCHOR, type TaxGroup } from '@/lib/tax-deadlines';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Tax season',
  description: 'Federal tax dates, estimated taxes, extensions, and 1099s for the self-employed, with links to the IRS and your state.',
  alternates: { canonical: '/tax-season' },
};

const TYPES: { group: TaxGroup; label: string }[] = [
  { group: 'individual', label: 'Sole prop or single-member LLC' },
  { group: 's_corp', label: 'S-corp' },
  { group: 'c_corp', label: 'C-corp' },
];

type Src = { label: string; href: string };
const IRS = {
  scheduleC: { label: 'Schedule C (IRS)', href: 'https://www.irs.gov/forms-pubs/about-schedule-c-form-1040' },
  seTax: { label: 'Self-employment tax (IRS)', href: 'https://www.irs.gov/businesses/small-businesses-self-employed/self-employment-tax-social-security-and-medicare-taxes' },
  f1120s: { label: 'Form 1120-S (IRS)', href: 'https://www.irs.gov/forms-pubs/about-form-1120-s' },
  scorpPay: { label: 'S-corp owner pay (IRS)', href: 'https://www.irs.gov/businesses/small-businesses-self-employed/s-corporation-compensation-and-medical-insurance-issues' },
  f1120: { label: 'Form 1120 (IRS)', href: 'https://www.irs.gov/forms-pubs/about-form-1120' },
  estimated: { label: 'Estimated taxes (IRS)', href: 'https://www.irs.gov/businesses/small-businesses-self-employed/estimated-taxes' },
  pay: { label: 'Pay the IRS', href: 'https://www.irs.gov/payments' },
  f4868: { label: 'Form 4868 (IRS)', href: 'https://www.irs.gov/forms-pubs/about-form-4868' },
  f7004: { label: 'Form 7004 (IRS)', href: 'https://www.irs.gov/forms-pubs/about-form-7004' },
  f1099: { label: 'Form 1099-NEC (IRS)', href: 'https://www.irs.gov/forms-pubs/about-form-1099-nec' },
  states: { label: 'State tax agencies (IRS list)', href: 'https://www.irs.gov/businesses/small-businesses-self-employed/state-links-1' },
  sba: { label: 'State business filing offices (SBA)', href: 'https://www.sba.gov/business-guide/launch-your-business/register-your-business' },
} satisfies Record<string, Src>;

function content(g: TaxGroup): { id: string; label: string; body: string; links: Src[] }[] {
  const ret =
    g === 's_corp'
      ? {
          body: 'The S-corp files its own return, Form 1120-S, due March 15. It usually doesn’t pay income tax itself: the profit passes through to you on a Schedule K-1, and you report it on your personal Form 1040, due April 15. If you work in the business, you’re expected to pay yourself a reasonable salary through payroll.',
          links: [IRS.f1120s, IRS.scorpPay],
        }
      : g === 'c_corp'
        ? {
            body: 'The corporation files Form 1120 and pays its own income tax. For a calendar-year corporation it’s due April 15. Salary or dividends the corporation pays you go on your personal return.',
            links: [IRS.f1120],
          }
        : {
            body: 'Your business income and expenses go on Schedule C, filed with your personal Form 1040 by April 15. A single-member LLC is taxed the same way unless it chose to be taxed as a corporation. On top of income tax, you typically owe self-employment tax (Social Security and Medicare) on your net profit.',
            links: [IRS.scheduleC, IRS.seTax],
          };
  return [
    { id: TOPIC_ANCHOR.filing, label: 'Your federal return', ...ret },
    {
      id: TOPIC_ANCHOR.estimated,
      label: 'Estimated taxes',
      body:
        g === 'c_corp'
          ? 'Corporations that expect to owe $500 or more typically pay estimated tax four times a year: April 15, June 15, September 15, and December 15 for a calendar-year corporation.'
          : 'The IRS expects tax to be paid during the year, not only in April. If you expect to owe $1,000 or more when you file, you typically pay estimated tax four times a year: April 15, June 15, September 15, and January 15.',
      links: [IRS.estimated, IRS.pay],
    },
    {
      id: TOPIC_ANCHOR.extended,
      label: 'Extensions',
      body:
        g === 'individual'
          ? 'Request an extension by the original due date, April 15, with Form 4868. It’s automatic, no reason needed, and gives you until October 15 to file. It doesn’t give you more time to pay: estimate what you owe and pay it by April 15, or interest and penalties can apply. If you pay electronically by April 15 and mark the payment as an extension, that counts as your request.'
          : g === 's_corp'
            ? 'Request extensions by the original due dates: Form 7004 for the S-corp by March 15 (extends the 1120-S to September 15), and Form 4868 for your personal return by April 15 (extends it to October 15). Both are automatic, and neither gives you more time to pay.'
            : 'Request an extension by the original due date, April 15, with Form 7004. It’s automatic and extends Form 1120 to October 15. It doesn’t give the corporation more time to pay: tax owed is still due April 15.',
      links: g === 'individual' ? [IRS.f4868] : [IRS.f7004, IRS.f4868],
    },
    {
      id: TOPIC_ANCHOR['1099'],
      label: '1099s for contractors',
      body: 'If you paid a freelancer or contractor (not an employee) for work, you may need to send them a Form 1099-NEC and file it with the IRS by January 31, or the next business day. Whether you need one depends on how much you paid and who you paid. Tally logs these payments as Contract Labor, so your export shows who you paid.',
      links: [IRS.f1099],
    },
    {
      id: 'your-state',
      label: 'Your state',
      body: 'Most states have their own income tax, and many charge LLCs and corporations an annual fee or require an annual report, even in a year you made no money. The rules differ a lot from state to state, so check with your state directly.',
      links: [IRS.states, IRS.sba],
    },
    {
      id: 'good-habits',
      label: 'Good habits',
      body: 'Log expenses as they happen, with the why. Meals, travel, gifts, and car expenses need more detail than most, and a receipt for anything $75 or more (lodging always). Keep a separate card or account for the business, and log your miles if you drive for work.',
      links: [],
    },
    {
      id: 'for-your-cpa',
      label: 'What to bring your CPA',
      body: 'Your Tally export (CSV or Excel, from your dashboard), any 1099s you received from clients, records of the estimated payments you made, and last year’s return.',
      links: [],
    },
  ];
}

export default async function TaxSeasonPage({ searchParams }: { searchParams: Promise<{ type?: string }> }) {
  const { type } = await searchParams;
  const group = taxGroup(type === 'individual' ? 'sole_prop' : type);
  const dates = upcomingDeadlines(new Date(), group, 4);
  const { t } = await getI18n();

  return (
    <div className={`${geist.className} min-h-screen bg-white text-[#101210] antialiased selection:bg-[#fdecea]`}>
      <SiteHeader login={t.nav.login} getStarted={t.nav.getStarted} pricing={t.nav.pricing} beta={t.nav.beta} />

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

          <div className="mt-14 border-t border-black/[0.08]">
            <section id="next-dates" className="border-b border-black/[0.08] py-8">
              <h2 className="text-[1.3rem] font-normal tracking-[-0.015em]">Your next dates</h2>
              <ul className="mt-3 space-y-2 text-[1rem] leading-relaxed text-[#4a4d48]">
                {dates.map((d) => (
                  <li key={d.dateISO}>
                    <span className="text-[#101210]">{niceDate(d.dateISO)}</span>: {d.labels.join(', ')}
                  </li>
                ))}
              </ul>
            </section>

            {content(group).map((s) => (
              <section key={s.id} id={s.id} className="scroll-mt-24 border-b border-black/[0.08] py-8">
                <h2 className="text-[1.3rem] font-normal tracking-[-0.015em]">{s.label}</h2>
                <p className="mt-3 max-w-[62ch] text-[1rem] leading-relaxed text-[#4a4d48]">{s.body}</p>
                {s.links.length > 0 && (
                  <p className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-[0.95rem]">
                    {s.links.map((l) => (
                      <a key={l.href} href={l.href} target="_blank" rel="noopener noreferrer" className={legalLink}>{l.label}</a>
                    ))}
                  </p>
                )}
              </section>
            ))}
          </div>

          <p className="mt-10 text-[0.95rem] text-[#6f726d]">
            Dates are for calendar-year filers; a date that lands on a weekend moves to the next business day. General information, not tax advice, and Tally doesn’t file or prepare returns. For your specific situation, consult a licensed tax professional.
          </p>

          <Link href="/start" className="mt-10 inline-flex rounded-full bg-[#101210] px-5 py-3 text-[0.95rem] font-medium text-white transition-colors hover:bg-[#d92d20]">
            Capture the why with Tally
          </Link>
        </article>
      </main>
    </div>
  );
}
