import test from 'node:test';
import assert from 'node:assert/strict';
import { derivePlainLanguageGoalCards } from './chairsideShowUtils';

test('derivePlainLanguageGoalCards translates lip retraction, chin projection, and tooth crowding into jargon-free cards', () => {
  const cards = derivePlainLanguageGoalCards({
    studioMode: 'profile',
    profileUpperLipMm: -2.5,
    profileChinMm: 2.0,
    movedTeethCount: 4,
  });
  assert.equal(cards.length, 3);
  assert.match(cards[0].title, /Reduce lip fullness/i);
  assert.match(cards[1].title, /Improve chin balance/i);
  assert.match(cards[2].title, /Align crowded front teeth/i);
  for (const c of cards) {
    assert.doesNotMatch(`${c.title} ${c.subtitle}`, /\b(SNA|SNB|ANB|IMPA|FMA|FDI)\b/i);
  }
});

test('derivePlainLanguageGoalCards provides 3 encouraging fallback cards when deltas are zero', () => {
  const cards = derivePlainLanguageGoalCards({ studioMode: 'occlusal' });
  assert.equal(cards.length, 3);
});
