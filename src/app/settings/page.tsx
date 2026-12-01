// Settings (DEC-014), tabbed: Profile, Team (owner only), Plan & billing, Account. One route,
// ?tab= picks the section. Billing hands off to the Stripe portal (DEC-021); beta copy per DEC-116.
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/session';
import { getSupabaseAdmin } from '@/lib/supabase';
import { SettingsForm } from '@/components/SettingsForm';
import { EmailAccountantButton } from '@/components/EmailAccountantButton';
import { DeleteAccountButton } from '@/components/DeleteAccountButton';
import { ManageBillingButton } from '@/components/ManageBillingButton';
import { CoOwners } from '@/components/CoOwners';
import { AppShell } from '@/components/AppShell';
import { getUserAgencyIds } from '@/lib/agency';
import { getOrgEntitlement } from '@/lib/subscription';
import { getOrgMembers, getOrgOwnerId } from '@/lib/users';
import { MAX_CO_OWNERS } from '@/lib/pricing';
import { getI18n } from '@/i18n/server';
import { fmt } from '@/i18n/config';
import { formatUsPhone } from '@/lib/phone';

type TabKey = 'profile' | 'team' | 'billing' | 'account';

function Section({ title, body, tone, children }: { title: string; body?: string; tone?: 'danger'; children: React.ReactNode }) {
  return (
    <section className="border-b border-border py-7 last:border-b-0 lg:grid lg:grid-cols-[14rem_minmax(0,1fr)] lg:gap-10">
      <div>
        <h2 className={`text-base font-semibold tracking-[-0.01em] ${tone === 'danger' ? 'text-error-700' : ''}`}>{title}</h2>
        {body && <p className="mt-1 text-sm text-muted">{body}</p>}
      </div>
      <div className="mt-4 lg:mt-0">{children}</div>
    </section>
  );
}

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const user = await getCurrentUser();
  if (!user) redirect('/login?returnTo=/settings');

  const { t } = await getI18n();
  const s = t.app.settings;

  const [{ data: org }, entitlement, members, ownerId, agencyIds] = await Promise.all([
    getSupabaseAdmin().from('organizations').select('name').eq('id', user.organization_id).maybeSingle(),
    getOrgEntitlement(user.organization_id),
    getOrgMembers(user.organization_id),
    getOrgOwnerId(user.organization_id),
    getUserAgencyIds(user.id),
  ]);
  const isOwner = ownerId === user.id;

  const tabs: { key: TabKey; label: string }[] = [
    { key: 'profile', label: 'Profile' },
    ...(isOwner ? [{ key: 'team' as TabKey, label: 'Team' }] : []),
    { key: 'billing', label: 'Plan & billing' },
    { key: 'account', label: 'Account' },
  ];
  const requested = (await searchParams).tab;
  const tab: TabKey = tabs.find((x) => x.key === requested)?.key ?? 'profile';

  const billingLine =
    entitlement.reason === 'beta'
      ? "You're in the private beta, so Tally is free for now."
      : entitlement.reason === 'active'
        ? s.billingActive
        : entitlement.reason === 'trialing'
          ? fmt(entitlement.trialDaysLeft === 1 ? s.billingTrialOne : s.billingTrialOther, { days: entitlement.trialDaysLeft })
          : s.billingLapsed;

  return (
    <AppShell nav={t.app.nav} active="settings" showAgency={agencyIds.length > 0} width="max-w-4xl">
      <h1 className="text-[1.75rem] font-semibold tracking-[-0.03em]">{s.title}</h1>
      <p className="mt-1 text-sm text-muted">{fmt(s.loggedInAs, { phone: formatUsPhone(user.phone_number) })}</p>

      <nav aria-label="Settings sections" className="-mx-4 mt-6 overflow-x-auto border-b border-border px-4 sm:mx-0 sm:px-0">
        <div className="flex gap-6">
          {tabs.map((x) => (
            <Link
              key={x.key}
              href={x.key === 'profile' ? '/settings' : `/settings?tab=${x.key}`}
              aria-current={x.key === tab ? 'page' : undefined}
              className={`-mb-px whitespace-nowrap border-b-2 py-2.5 text-sm font-medium transition-colors ${
                x.key === tab ? 'border-foreground text-foreground' : 'border-transparent text-muted hover:text-foreground'
              }`}
            >
              {x.label}
            </Link>
          ))}
        </div>
      </nav>

      <div className="mt-2">
        {tab === 'profile' && (
          <>
            <Section title="Your details" body="Your name, business, and your accountant's email.">
              <SettingsForm
                t={t.app.settingsForm}
                initial={{
                  full_name: user.full_name ?? '',
                  email: user.email ?? '',
                  organization_name: (org?.name as string | null) ?? '',
                  accountant_email: user.accountant_email ?? '',
                  business_type: user.business_type ?? '',
                }}
              />
            </Section>
            <Section title={s.accountant} body={s.accountantBody}>
              <EmailAccountantButton hasAccountantEmail={!!user.accountant_email} t={t.app.emailAccountant} />
            </Section>
          </>
        )}

        {tab === 'team' && isOwner && (
          <div className="py-7">
            <CoOwners
              t={t.app.coOwners}
              members={members}
              currentUserId={user.id}
              entitled={entitlement.entitled}
              atCap={members.length >= 1 + MAX_CO_OWNERS}
            />
          </div>
        )}

        {tab === 'billing' && (
          <Section title="Subscription" body={billingLine}>
            {entitlement.reason === 'beta' ? (
              <p className="text-sm text-muted">Nothing to set up. We&rsquo;ll let you know before anything changes.</p>
            ) : (
              <>
                <ManageBillingButton t={t.app.billing} />
                <p className="mt-3 text-sm text-muted">Change your plan, update your card, see invoices, or cancel on Stripe.</p>
              </>
            )}
          </Section>
        )}

        {tab === 'account' && (
          <Section title={s.dangerZone} body={s.dangerBody} tone="danger">
            <DeleteAccountButton t={t.app.deleteAccount} />
          </Section>
        )}
      </div>
    </AppShell>
  );
}
