import { test } from 'node:test';
import assert from 'node:assert/strict';
import { summarizeMonth, findRecurring } from './month-review';

const r = (vendor: string, cents: number, date: string, category = 'software', done = true) => ({
  id: `${vendor}-${date}`, vendor, amount_cents: cents, deductible_amount_cents: category === 'software' ? cents : 0,
  transaction_date: date, category, substantiation_complete: done,
});

test('draws, wages, contractors and personal sit outside spending', () => {
  const s = summarizeMonth([r('Adobe', 5000, '2026-11-03'), r('Me', 200000, '2026-11-05', 'owner_draw'), r('Gusto', 300000, '2026-11-15', 'wages'), r('Jo', 40000, '2026-11-20', 'contract_labor', false)]);
  assert.equal(s.spent_cents, 5000);
  assert.deepEqual(s.moved.map((l) => l.category), ['wages', 'contract_labor', 'owner_draw']);
  assert.equal(s.open_count, 1);
});

test('steady monthly vendor is recurring; one-offs and wild amounts are not', () => {
  const rows = [
    r('Adobe', 5499, '2026-09-03'), r('adobe ', 5499, '2026-10-03'), r('ADOBE', 5999, '2026-11-03'),
    r('Delta', 42000, '2026-10-10', 'travel_transportation'),
    r('Home Depot', 1200, '2026-10-01', 'office_supplies'), r('Home Depot', 30000, '2026-11-01', 'office_supplies'),
    r('Me', 100000, '2026-10-01', 'owner_draw'), r('Me', 100000, '2026-11-01', 'owner_draw'),
  ];
  const rec = findRecurring(rows, '2026-11');
  assert.deepEqual(rec.map((x) => x.vendor), ['ADOBE']);
  assert.equal(rec[0].months, 3);
});

test('a subscription that stopped two months ago is not listed', () => {
  assert.deepEqual(findRecurring([r('Zoom', 1500, '2026-08-01'), r('Zoom', 1500, '2026-09-01')], '2026-11'), []);
});
