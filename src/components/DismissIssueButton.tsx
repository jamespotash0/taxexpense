'use client';

// "Dismiss" on a To do item the user knows is wrong (DEC-125). Clears it, then refreshes the list.
import { useRouter } from 'next/navigation';
import { useFormSubmit } from '@/lib/use-form-submit';

export function DismissIssueButton({ type, receiptIds }: { type: string; receiptIds: string[] }) {
  const router = useRouter();
  const { busy, error, submit } = useFormSubmit();
  return (
    <button
      type="button"
      disabled={busy}
      title={error ?? 'Not needed? Clear it from your list.'}
      onClick={async () => {
        const { ok } = await submit('/api/cleanup/dismiss', {
          body: { type, receipt_ids: receiptIds },
          errorMessage: 'Could not dismiss. Try again.',
        });
        if (ok) router.refresh();
      }}
      className={`relative z-10 shrink-0 rounded-lg px-2.5 py-1.5 text-sm font-medium transition-colors hover:bg-fill ${error ? 'text-error-600' : 'text-muted hover:text-foreground'}`}
    >
      {busy ? 'Dismissing…' : error ? 'Retry' : 'Dismiss'}
    </button>
  );
}
