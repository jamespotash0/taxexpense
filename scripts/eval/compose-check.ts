// DEC-118 false-positive rate: compose real Sonnet log replies and count how many the fact check
// rejects (each rejection = a user gets the plain fallback instead of Penny's wording).
//
//   node --import tsx --env-file=.env.local scripts/eval/compose-check.ts [runs=3]
//
// ~30 Sonnet calls at the default, roughly $0.30.

import { composeResponse, type ExpenseInput } from '../../src/lib/categorize';
import { evaluateSubstantiation, type SubstantiationRule } from '../../src/lib/substantiation';
import type { AppUser } from '../../src/lib/users';

const RUNS = Number(process.argv[2] ?? 3);
const USER = { id: 'eval', organization_id: 'eval', business_type: 'freelance designer', entity_type: 'sole_prop', default_payment_account: 'mixed', agent_name: 'Penny' } as unknown as AppUser;

const rule = (category: string, irc: string, strict: boolean, pct: number, fields: string[] = [], over: Partial<SubstantiationRule> = {}): SubstantiationRule => ({
  category, irc_section: irc, substantiation_level: strict ? 'strict' : 'general', receipt_threshold_cents: strict ? 7500 : null,
  always_receipt: false, required_context_fields: fields, deduction_percentage: pct, deduction_cap_cents: null, ...over,
});
const inp = (o: Partial<ExpenseInput>): ExpenseInput => ({
  amount_cents: null, vendor: null, transaction_date: '2026-11-30', attendees: null, business_purpose: null, business_relationship: null,
  location_city: null, business_miles: null, has_photo: false, raw_text: null, items: [], ...o,
});

const MEALS = rule('meals_business', '274', true, 50, ['attendees', 'business_purpose']);
const CASES: Array<{ id: string; input: ExpenseInput; rule: SubstantiationRule; uncertain?: boolean }> = [
  { id: 'software', input: inp({ vendor: 'Anthropic', amount_cents: 10000, raw_text: '100 anthropic' }), rule: rule('software', '162', false, 100) },
  { id: 'supplies-cents', input: inp({ vendor: 'Staples', amount_cents: 6499, raw_text: '64.99 printer ink staples' }), rule: rule('office_supplies', '162', false, 100) },
  { id: 'big-comma', input: inp({ vendor: 'Apple', amount_cents: 184216, raw_text: '1842.16 macbook for work' }), rule: rule('equipment', '179', false, 100) },
  { id: 'meal-complete-photo', input: inp({ vendor: 'Sweetgreen', amount_cents: 9240, has_photo: true, attendees: 'Sarah from Acme', business_purpose: 'client lunch', raw_text: 'Client lunch w/ Sarah from Acme' }), rule: MEALS },
  { id: 'meal-missing-who', input: inp({ vendor: 'Blue Bottle', amount_cents: 1450, business_purpose: 'coffee meeting', raw_text: '14.50 blue bottle coffee meeting' }), rule: MEALS },
  { id: 'meal-big-no-photo', input: inp({ vendor: "Morton's", amount_cents: 21000, raw_text: '210 mortons dinner' }), rule: MEALS },
  { id: 'lodging', input: inp({ vendor: 'Hilton', amount_cents: 24000, business_purpose: 'conference', raw_text: '240 hilton for the conference' }), rule: rule('travel_lodging', '162', true, 100, ['business_purpose'], { always_receipt: true }) },
  { id: 'gift-capped', input: inp({ vendor: 'Wine.com', amount_cents: 6000, attendees: 'Dana', business_relationship: 'client', raw_text: '60 wine gift for dana my client' }), rule: rule('business_gifts', '274b', true, 100, ['attendees', 'business_relationship'], { deduction_cap_cents: 2500 }) },
  { id: 'mileage', input: inp({ amount_cents: 2900, business_miles: 40, business_purpose: 'client site visit', raw_text: 'drove 40 miles to acme' }), rule: rule('vehicle_business', '280F', true, 100, ['business_miles', 'business_purpose']) },
  { id: 'personal', input: inp({ vendor: 'Target', amount_cents: 1200, raw_text: '12 target groceries' }), rule: rule('personal', '262', false, 0) },
  { id: 'owner-draw', input: inp({ amount_cents: 200000, raw_text: 'paid myself 2000' }), rule: rule('owner_draw', null as unknown as string, false, 0) },
  { id: 'loan-uncertain', input: inp({ amount_cents: 50000, raw_text: '500 loan payment' }), rule: rule('personal', '262', false, 0), uncertain: true },
  { id: 'contractor', input: inp({ amount_cents: 60000, raw_text: 'paid my designer 600 for the logo' }), rule: rule('contract_labor', '162', false, 100) },
  { id: 'uncertain-meal-50', input: inp({ vendor: 'Chipotle', amount_cents: 2350, attendees: 'Sam', business_purpose: 'project sync', raw_text: '23.50 chipotle w sam project sync' }), rule: MEALS, uncertain: true },
  { id: 'uncertain-category', input: inp({ vendor: 'Costco', amount_cents: 8800, raw_text: '88 costco' }), rule: rule('office_supplies', '162', false, 100), uncertain: true },
];

async function once(c: (typeof CASES)[number]): Promise<{ ok: boolean; text: string }> {
  const decision = evaluateSubstantiation(c.rule, {
    amount_cents: c.input.amount_cents ?? 0, has_photo: c.input.has_photo,
    captured_fields: { attendees: c.input.attendees, business_purpose: c.input.business_purpose, business_relationship: c.input.business_relationship, location_city: c.input.location_city, business_miles: c.input.business_miles },
  });
  try {
    return { ok: true, text: await composeResponse({ input: c.input, category: c.rule.category, rule: c.rule, decision, irc: null, user: USER, categoryUncertain: c.uncertain }) };
  } catch (e) {
    return { ok: false, text: e instanceof Error ? `${e.message} :: ${String(e.cause ?? '')}` : String(e) };
  }
}

async function main() {
let total = 0, failed = 0;
const reasons: Record<string, number> = {};
for (const c of CASES) {
  // Sequential within a case, cases one at a time: well under rate limits.
  for (let i = 0; i < RUNS; i++) {
    const r = await once(c);
    total++;
    if (!r.ok) { failed++; const k = r.text.split(' :: ')[0]; reasons[k] = (reasons[k] ?? 0) + 1; }
    console.log(`${r.ok ? '✓' : '✗'} ${c.id.padEnd(20)} ${r.text.replace(/\s+/g, ' ')}`);
  }
}
console.log(`\n${failed}/${total} rejected (${((100 * failed) / total).toFixed(0)}%)`, reasons);
}

main().catch((e) => { console.error(e); process.exit(1); });
