// DEC-119: owner's draws are listed but never counted as spending, and a missing rule never
// turns a non-deductible category into a 100% deduction.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { countsAsSpending, canonicalizeCategory, qboAccount } from './categories';
import { withRecategorizedTaxLine, fallbackLogMessage } from './expense';
import { toCsv } from './csv';
import type { ExpenseInput } from './categorize';
import type { SubstantiationResult } from './substantiation';
import type { ReceiptRow } from './receipts';

test('owner_draw is a real category but not spending', () => {
  for (const c of ['owner_draw', 'wages', 'contract_labor']) assert.equal(canonicalizeCategory(c).status, 'ok');
  assert.equal(countsAsSpending('owner_draw'), false);
  assert.equal(countsAsSpending('wages'), true);
  assert.equal(countsAsSpending(null), true);
});

test('exports to the right QuickBooks accounts', () => {
  assert.equal(qboAccount('owner_draw'), "Owner's Draw");
  assert.equal(qboAccount('wages'), 'Payroll Expenses');
  assert.equal(qboAccount('contract_labor'), 'Contract Labor');
});

test('owner_draw never mentions deductions or an IRC section', () => {
  const m = withRecategorizedTaxLine('Got it!', { category: 'owner_draw', sectionId: null, summary: null, deductionPct: 0 });
  assert.match(m, /owner's draw/);
  assert.doesNotMatch(m, /deduct|§/i);
  const f = fallbackLogMessage({ amount_cents: 200000, vendor: null } as ExpenseInput, 'owner_draw', null, { deduction_percentage: 0, missing_context_fields: [] } as unknown as SubstantiationResult, null);
  assert.equal(f, "$2000.00, logged as an owner's draw.");
});

test('export leaves Deductible blank for a draw', () => {
  const csv = toCsv([{ category: 'owner_draw', amount_cents: 200000, deductible_amount_cents: 0, irc_section: null } as ReceiptRow]);
  assert.match(csv.split('\n')[1], /,$/);
});
