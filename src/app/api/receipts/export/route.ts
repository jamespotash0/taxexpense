// GET /api/receipts/export?format=csv|xlsx[&period=YYYY|YYYY-MM&category=&status=open|done&q=]
// Download receipts as CSV or Excel (TSNAP-042/043), matching the dashboard filters. `year` is the
// older name for period. No filters = every receipt.
import { NextResponse } from 'next/server';
import { requireUser } from '@/lib/api';
import { getAllReceiptsForExport, periodRange } from '@/lib/receipts';
import { toCsv, toXlsx } from '@/lib/csv';
import { todayISO } from '@/lib/format';

export async function GET(req: Request): Promise<NextResponse> {
  const user = await requireUser();
  if (user instanceof NextResponse) return user;

  const params = new URL(req.url).searchParams;
  const xlsx = params.get('format') === 'xlsx';
  const period = params.get('period') ?? params.get('year') ?? undefined;
  const status = params.get('status');
  const receipts = await getAllReceiptsForExport(user.organization_id, {
    period,
    category: params.get('category') || undefined,
    status: status === 'open' || status === 'done' ? status : undefined,
    search: params.get('q')?.slice(0, 80) || undefined,
  });
  const filename = `tally-export-${periodRange(period) ? period : todayISO()}.${xlsx ? 'xlsx' : 'csv'}`;

  return new NextResponse(xlsx ? new Uint8Array(await toXlsx(receipts)) : toCsv(receipts), {
    status: 200,
    headers: {
      'Content-Type': xlsx
        ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        : 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename}"`,
    },
  });
}
