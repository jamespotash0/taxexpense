'use client';

// Server renders in UTC; format in the viewer's own timezone.
export function LocalTime({ iso }: { iso: string }) {
  const label = new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  return <time dateTime={iso} suppressHydrationWarning>{label}</time>;
}
