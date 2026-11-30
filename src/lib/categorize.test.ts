// Closing-line + inline-citation compliance invariants (DEC-065b-i / DEC-067 / Jordan). The
// not-advice + CPA deferral is a LEGAL control, so it must be present on EVERY reply by
// construction — never model-dependent. The IRC citation+link is now woven INLINE into the body
// (ircCitation) rather than a detached trailing line; composeResponse re-inserts it as a backstop
// if the model drops it.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ircCitation, DISCLAIMER_LINE } from './categorize';
import { onboardingComplete } from './prompts';

const FORBIDDEN = ['audit-ready', 'audit-proof', 'guaranteed', 'you should', 'i recommend', 'i advise'];

test('DEC-111: onboarding completion ends with the not-advice + CPA line', () => {
  const out = onboardingComplete('https://tallywhy.com', 'Sam');
  assert.ok(out.endsWith(DISCLAIMER_LINE), out);
});

test('INVARIANT: the disclaimer carries no forbidden over-claim phrases', () => {
  for (const phrase of FORBIDDEN) {
    assert.ok(!DISCLAIMER_LINE.toLowerCase().includes(phrase), `forbidden "${phrase}"`);
  }
});

test('ircCitation: section → inline "§<n> (<link>)" with the tap-through URL', () => {
  const cite = ircCitation({ sectionId: '274', appUrl: 'https://tallywhy.com' });
  assert.equal(cite, '§274 (https://tallywhy.com/irc/274)');
});

test('ircCitation: no section → null (nothing to cite, no URL)', () => {
  assert.equal(ircCitation({ sectionId: null }), null);
});

test('ircCitation: appUrl falls back when not provided (valid link, no empty host)', () => {
  const cite = ircCitation({ sectionId: '274' });
  assert.ok(cite!.includes('/irc/274'), cite!);
  assert.ok(!cite!.includes('//irc/'), `empty base host produced a malformed link: ${cite}`);
});
