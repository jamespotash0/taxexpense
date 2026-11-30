import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toCsv, toXlsx } from './csv';
import type { ReceiptRow } from './receipts';

function receipt(partial: Partial<ReceiptRow>): ReceiptRow {
  return {
    id: 'r1', organization_id: 'o1', user_id: 'u1', vendor: 'Morton\'s', amount_cents: 34000,
    transaction_date: '2026-04-15', payment_account: 'business', category: 'meals_business',
    irc_section: '274', deduction_percentage: 50, deductible_amount_cents: 17000,
    business_purpose: 'Q3, with "the team"', attendees: 'John', business_relationship: 'client',
    location_city: null, business_miles: null, photo_url: null, needs_receipt: false,
    receipt_reason: null, substantiation_complete: true, substantiation_missing_fields: [],
    raw_extracted_data: null, notes: null, flagged_for_cpa: false,
    needs_review: false, review_reason: null, category_confidence: null,
    created_at: '2026-04-15T00:00:00Z',
    ...partial,
  } as ReceiptRow;
}

test('CSV: accountant columns with escaping', () => {
  const [header, row] = toCsv([receipt({})]).split('\n');
  assert.equal(header, 'Date,Name,Amount,Memo,Category,Account,IRC Section,Deductible');
  assert.equal(row, `2026-04-15,Morton's,340.00,"Q3, with ""the team""",Meals and Entertainment,Business,§274,170.00`);
});

test('CSV: memo falls back to notes; unknown account and missing IRC stay blank', () => {
  const row = toCsv([receipt({ business_purpose: null, notes: 'site visit', payment_account: 'unknown', irc_section: null })]).split('\n')[1];
  assert.match(row, /,site visit,Meals and Entertainment,,,170\.00$/);
});

test('CSV: text that starts like a formula is neutralized (export goes to a CPA spreadsheet)', () => {
  const row = toCsv([receipt({ vendor: '=HYPERLINK("http://x","y")', business_purpose: '@SUM(A1)' })]).split('\n')[1];
  assert.match(row, /'=HYPERLINK/);
  assert.match(row, /'@SUM/);
  assert.match(row, /,340\.00,/); // amounts untouched
});

test('xlsx: builds a real zip workbook', async () => {
  const buf = await toXlsx([receipt({}), receipt({ transaction_date: null, vendor: null })]);
  assert.ok(buf.length > 1000);
  assert.equal(buf.subarray(0, 2).toString(), 'PK');
});
