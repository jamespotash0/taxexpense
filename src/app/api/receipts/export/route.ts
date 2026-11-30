// GET /api/receipts/export?format=csv|xlsx&year=YYYY — download receipts as CSV or Excel (TSNAP-042/043).
// No year = every receipt.
import { NextResponse } from 'next/server';
import { requireUser } from '@/lib/api';
import { getAllReceiptsForExport } from '@/lib/receipts';
import { toCsv, toXlsx } from '@/lib/csv';
import { todayISO } from '@/lib/format';

export async function GET(req: Request): Promise<NextResponse> {
  const user = await requireUser();
  if (user instanceof NextResponse) return user;

  const params = new URL(req.url).searchParams;
  const xlsx = params.get('format') === 'xlsx';
  const year = /^\d{4}$/.test(params.get('year') ?? '') ? Number(params.get('year')) : undefined;
  const receipts = await getAllReceiptsForExport(user.organization_id, year);
  const filename = `tally-export-${year ?? todayISO()}.${xlsx ? 'xlsx' : 'csv'}`;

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
