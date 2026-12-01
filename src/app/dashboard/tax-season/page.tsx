// In-app tax season (DEC-121): the public page's content, tailored to the user's business type
// from Settings (switchable with ?type=). Information and links only.
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/session';
import { getUserAgencyIds } from '@/lib/agency';
import { taxGroup } from '@/lib/tax-deadlines';
import { AppShell } from '@/components/AppShell';
import { TaxSeasonSections, TYPES } from '@/components/TaxSeasonContent';
import { getI18n } from '@/i18n/server';

export default async function AppTaxSeasonPage({ searchParams }: { searchParams: Promise<{ type?: string }> }) {
  const user = await getCurrentUser();
  if (!user) redirect('/login?returnTo=/dashboard/tax-season');
  const { type } = await searchParams;
  const group = type ? taxGroup(type === 'individual' ? 'sole_prop' : type) : taxGroup(user.entity_type);
  const [{ t }, agencyIds] = await Promise.all([getI18n(), getUserAgencyIds(user.id)]);

  return (
    <AppShell nav={t.app.nav} active="tax" showAgency={agencyIds.length > 0} width="max-w-3xl">
      <h1 className="text-[1.75rem] font-semibold tracking-[-0.03em] lg:text-[2rem]">Tax season</h1>
      <p className="mt-1 text-[0.9375rem] text-muted">Dates, extensions, and where to go, for your business type.</p>
      <nav className="seg mt-5 max-w-full overflow-x-auto" aria-label="Business type">
        {TYPES.map((x) => (
          <Link key={x.group} href={`/dashboard/tax-season?type=${x.group}`} aria-current={x.group === group ? 'page' : undefined}>
            {x.label}
          </Link>
        ))}
      </nav>
      <div className="-mt-6">
        <TaxSeasonSections group={group} />
      </div>
    </AppShell>
  );
}
