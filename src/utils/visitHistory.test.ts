import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeSmoothRevealPercent,
  filterVisitTimeline,
  formatDockHistoryLabel,
  formatShortVisitDate,
  inferVisitKindFromName,
  suggestNextEntryName,
  VisitTimelineSummary,
} from './visitHistory';

test('inferVisitKindFromName classifies baseline, follow-up visits, and treatment plans accurately', () => {
  assert.equal(inferVisitKindFromName('baseline', 'Day-1'), 'baseline');
  assert.equal(inferVisitKindFromName('scen_1', 'T0 · Baseline'), 'baseline');
  assert.equal(inferVisitKindFromName('visit_123', 'Month 6 Alignment'), 'visit');
  assert.equal(inferVisitKindFromName('scen_2', 'Visit 2 · Review'), 'visit');
  assert.equal(inferVisitKindFromName('scen_3', 'Debond Final'), 'visit');
  assert.equal(inferVisitKindFromName('plan_non_ext', 'Opt A: Non-Ext'), 'plan');
});

test('suggestNextEntryName increments visit numbers and plan letters cleanly', () => {
  const items: VisitTimelineSummary[] = [
    { id: 'baseline', name: 'Baseline (T0)', kind: 'baseline', visitDate: '2026-01-10' },
    { id: 'plan_a', name: 'Plan A: Non-Ext', kind: 'plan', visitDate: '2026-01-10' },
    { id: 'plan_b', name: 'Plan B: U4 Ext', kind: 'plan', visitDate: '2026-01-10' },
  ];
  const fixedDate = new Date(2026, 11, 19); // Dec 19, 2026
  assert.equal(suggestNextEntryName(items, 'visit', fixedDate), 'Visit 2 · Dec 2026');
  assert.equal(suggestNextEntryName(items, 'plan', fixedDate), 'Plan C');

  const withVisit2: VisitTimelineSummary[] = [
    ...items,
    { id: 'v2', name: 'Visit 2 · Dec 2026', kind: 'visit', visitDate: '2026-12-19', visitNumber: 2 },
  ];
  assert.equal(suggestNextEntryName(withVisit2, 'visit', fixedDate), 'Visit 3 · Dec 2026');
});

test('filterVisitTimeline keeps Baseline anchored in both Visits and Plans views', () => {
  const items: VisitTimelineSummary[] = [
    { id: 'baseline', name: 'Baseline (T0)', kind: 'baseline', visitDate: '2026-01-10' },
    { id: 'v2', name: 'Visit 2', kind: 'visit', visitDate: '2026-03-10' },
    { id: 'p1', name: 'Plan A', kind: 'plan', visitDate: '2026-01-10' },
  ];
  assert.deepEqual(
    filterVisitTimeline(items, 'visits').map((i) => i.id),
    ['baseline', 'v2']
  );
  assert.deepEqual(
    filterVisitTimeline(items, 'plans').map((i) => i.id),
    ['baseline', 'p1']
  );
  assert.equal(filterVisitTimeline(items, 'all').length, 3);
});

test('formatDockHistoryLabel replaces cryptic Day-1 with clear T0 · Baseline and formats dates', () => {
  assert.equal(formatDockHistoryLabel({ name: 'Day-1', kind: 'baseline' }), 'T0 · Baseline');
  assert.equal(formatDockHistoryLabel({ name: 'Visit 2 · Mar 2026', kind: 'visit' }), 'Visit 2 · Mar 2026');
  assert.equal(formatShortVisitDate('2026-12-19'), 'Dec 19, 2026');
  assert.equal(formatShortVisitDate('invalid'), '');
});

test('computeSmoothRevealPercent glides smoothly between 10% and 90% in a seamless loop', () => {
  assert.equal(computeSmoothRevealPercent(0, 4000), 10);
  assert.equal(computeSmoothRevealPercent(1000, 4000), 50);
  assert.equal(computeSmoothRevealPercent(2000, 4000), 90);
  assert.equal(computeSmoothRevealPercent(3000, 4000), 50);
  assert.equal(computeSmoothRevealPercent(4000, 4000), 10);
});
