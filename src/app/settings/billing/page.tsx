// Billing moved into Settings as a tab; keep this URL working (old links, Stripe portal returns).
import { redirect } from 'next/navigation';

export default function BillingRedirect() {
  redirect('/settings?tab=billing');
}
