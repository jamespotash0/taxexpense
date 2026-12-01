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
import { CategoryLink, StatusDot } from '@/components/ReceiptRow';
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
  return (
    <AppShell nav={t.app.nav} showAgency={agencyIds.length > 0} width="max-w-5xl">
      <Link href="/dashboard" className="inline-flex items-center gap-1 text-sm font-medium text-muted transition-colors hover:text-foreground">
        <Icon name="back" size={18} />
        {t.app.nav.back.replace(/^←\s*/, '')}
      </Link>

      <header className="mt-5 flex flex-wrap items-start justify-between gap-x-6 gap-y-1 border-b border-border pb-5">
        <div className="min-w-0">
          <h1 className="truncate text-[1.5rem] font-semibold tracking-[-0.02em]">{receipt.vendor ?? r.title}</h1>
          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted">
            <span className="num">{formatDate(receipt.transaction_date)}</span>
            <span aria-hidden>·</span>
            {receipt.irc_section ? <CategoryLink category={receipt.category} irc={receipt.irc_section} /> : <span>{category}</span>}
            <span aria-hidden>·</span>
            <StatusDot r={receipt} labels={t.app.badge} />
          </p>
        </div>
        <p className="num text-[1.5rem] font-semibold tracking-[-0.02em]">{formatMoney(receipt.amount_cents)}</p>
      </header>

      <div className="mt-6">
        <ReceiptEditor receipt={receipt} photoUrl={photoUrl} downloadUrl={downloadUrl} t={r} categories={t.app.categories} />
      </div>
    </AppShell>
  );
}
