// Receipt detail + edit (TSNAP-040). Server Component loads data + signed photo URLs (view +
// download), then hands off to the client editor. The category links to its IRC page.
import Link from 'next/link';
import { redirect, notFound } from 'next/navigation';
import { getCurrentUser } from '@/lib/session';
import { getReceipt } from '@/lib/receipts';
import { getSignedReceiptUrl } from '@/lib/ocr';
import { getUserAgencyIds } from '@/lib/agency';
import { AppShell } from '@/components/AppShell';
import { Icon } from '@/components/AppIcons';
import { ReceiptEditor } from '@/components/ReceiptEditor';
import { formatMoney, formatDate } from '@/lib/format';
import { getI18n } from '@/i18n/server';

export default async function ReceiptDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  const { id } = await params;
  if (!user) redirect(`/login?returnTo=/receipts/${id}`);

  const { t } = await getI18n();
  const r = t.app.receipt;

  const receipt = await getReceipt(user.organization_id, id);
  if (!receipt) notFound();

  const ext = receipt.photo_url?.split('.').pop() ?? 'jpg';
  const fileName = `${(receipt.vendor ?? 'receipt').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'receipt'}-${receipt.transaction_date ?? 'undated'}.${ext}`;
  const [photoUrl, downloadUrl, agencyIds] = await Promise.all([
    receipt.photo_url ? getSignedReceiptUrl(receipt.photo_url).catch(() => null) : Promise.resolve(null),
    receipt.photo_url ? getSignedReceiptUrl(receipt.photo_url, fileName).catch(() => null) : Promise.resolve(null),
    getUserAgencyIds(user.id),
  ]);
  const category =
    receipt.category && receipt.category in t.app.categories
      ? (t.app.categories as Record<string, string>)[receipt.category]
      : t.app.categories.uncategorized;
  // Status is the header's color edge: amber needs you, green complete.
  const needs = !receipt.substantiation_complete && (receipt.needs_receipt || (receipt.substantiation_missing_fields?.length ?? 0) > 0);
  const edge = needs ? 'border-l-warning-500' : receipt.substantiation_complete ? 'border-l-success-500' : 'border-l-border';

  return (
    <AppShell nav={t.app.nav} showAgency={agencyIds.length > 0} width="max-w-3xl">
      <Link href="/dashboard" className="inline-flex items-center gap-1 text-sm font-medium text-muted transition-colors hover:text-foreground">
        <Icon name="back" size={18} />
        {t.app.nav.back.replace(/^←\s*/, '')}
      </Link>

      <header className={`mt-6 border-l-4 pl-5 ${edge}`}>
        <h1 className="text-[1.375rem] font-semibold tracking-[-0.02em]">{receipt.vendor ?? r.title}</h1>
        <p className="display-amount mt-2">{formatMoney(receipt.amount_cents)}</p>
        <p className="mt-2 text-[0.9375rem] text-muted">
          {formatDate(receipt.transaction_date)} ·{' '}
          {receipt.irc_section ? (
            <Link href={`/irc/${receipt.irc_section}`} className="underline decoration-border underline-offset-[3px] hover:text-foreground hover:decoration-foreground">
              {category} <span className="num">§{receipt.irc_section}</span>
            </Link>
          ) : category}
        </p>
      </header>

      <div className="mt-8">
        <ReceiptEditor receipt={receipt} photoUrl={photoUrl} downloadUrl={downloadUrl} t={r} categories={t.app.categories} />
      </div>
    </AppShell>
  );
}
