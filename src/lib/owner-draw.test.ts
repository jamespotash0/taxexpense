// DEC-119: owner's draws are listed but never counted as spending, and a missing rule never
// turns a non-deductible category into a 100% deduction.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { countsAsSpending, canonicalizeCategory, qboAccount } from './categories';
import { withRecategorizedTaxLine } from './expense';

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

test('moving an expense to owner_draw says it is not deductible', () => {
  const m = withRecategorizedTaxLine('Got it!', { category: 'owner_draw', sectionId: null, summary: null, deductionPct: 0 });
  assert.match(m, /owner's draw.*not deductible/);
});
