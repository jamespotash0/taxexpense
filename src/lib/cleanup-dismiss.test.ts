// To do dismissals (DEC-125).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withoutDismissed, type CleanupIssue } from './cleanup';
import { applyDismissals } from './expense';
import type { ReceiptRow } from './receipts';

const r = (id: string, dismissed: string[] = []) => ({ id, dismissed_checks: dismissed }) as unknown as ReceiptRow;

test('a dismissed check drops its issue; a duplicate needs every receipt dismissed', () => {
  const issues: CleanupIssue[] = [
    { type: 'missing_context', receipt_ids: ['a'], message: '' },
    { type: 'duplicate', receipt_ids: ['a', 'b'], message: '' },
    { type: 'needs_receipt', receipt_ids: ['a'], message: '' },
  ];
  const left = withoutDismissed([r('a', ['missing_context', 'duplicate']), r('b')], issues);
  assert.deepEqual(left.map((i) => i.type), ['duplicate', 'needs_receipt']);
  assert.equal(withoutDismissed([r('a', ['duplicate']), r('b', ['duplicate'])], issues).some((i) => i.type === 'duplicate'), false);
});

test('dismissed missing context stays documented through a recompute', () => {
  const recomputed = { needs_receipt: false, substantiation_complete: false, substantiation_missing_fields: ['business_miles'] };
  assert.deepEqual(applyDismissals(recomputed, ['missing_context']), { needs_receipt: false, substantiation_complete: true, substantiation_missing_fields: [] });
  // Receipt still missing → not complete just because context was dismissed.
  assert.equal(applyDismissals({ ...recomputed, needs_receipt: true }, ['missing_context']).substantiation_complete, false);
  assert.equal(applyDismissals(recomputed, []), recomputed);
});
