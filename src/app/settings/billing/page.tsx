// Plan & billing. Subscription changes, payment cards, invoices and cancel all live in the Stripe
// Billing Portal (DEC-021); this page just states the plan and hands off. Hidden copy in beta (DEC-116).
// ponytail: bank/card linking (Stripe Financial Connections, DEC-124) gets its own section when built.
import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/session';
import { ManageBillingButton } from '@/components/ManageBillingButton';
import { AppShell } from '@/components/AppShell';
import { getUserAgencyIds } from '@/lib/agency';
import { getOrgEntitlement } from '@/lib/subscription';
import { getI18n } from '@/i18n/server';
import { fmt } from '@/i18n/config';

export default async function BillingPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login?returnTo=/settings/billing');

  const { t } = await getI18n();
  const s = t.app.settings;
  const [entitlement, agencyIds] = await Promise.all([getOrgEntitlement(user.organization_id), getUserAgencyIds(user.id)]);

  const line =
    entitlement.reason === 'beta'
      ? "You're in the private beta, so Tally is free for now."
      : entitlement.reason === 'active'
        ? s.billingActive
        : entitlement.reason === 'trialing'
          ? fmt(entitlement.trialDaysLeft === 1 ? s.billingTrialOne : s.billingTrialOther, { days: entitlement.trialDaysLeft })
          : s.billingLapsed;

  return (
    <AppShell nav={t.app.nav} active="billing" showAgency={agencyIds.length > 0} width="max-w-xl">
      <h1 className="text-[2rem] font-bold leading-tight tracking-[-0.03em]">Plan & billing</h1>
      <section className="mt-8 border-t border-border py-8">
        <h2 className="text-lg font-bold tracking-[-0.02em]">Subscription</h2>
        <p className="mb-4 mt-1 text-[0.9375rem] text-muted">{line}</p>
        {entitlement.reason !== 'beta' && (
          <>
            <ManageBillingButton t={t.app.billing} />
            <p className="mt-3 text-sm text-muted">Change your plan, update your card, see invoices, or cancel on Stripe.</p>
          </>
        )}
      </section>
    </AppShell>
  );
}
