/**
 * Pure domain helpers for multi-visit clinical history, treatment plan timelines,
 * and smooth Patient Mode Before/After reveal sweeps.
 */

export type VisitRecordKind = 'baseline' | 'visit' | 'plan';

export type VisitTimelineFilter = 'all' | 'visits' | 'plans';

export interface VisitMetadata {
  kind: VisitRecordKind;
  /** ISO calendar date YYYY-MM-DD */
  visitDate: string;
  visitNumber?: number;
  note?: string;
  savedAtIso?: string;
  syncedToCloud?: boolean;
}

export interface VisitTimelineSummary {
  id: string;
  name: string;
  kind: VisitRecordKind;
  visitDate: string;
  visitNumber?: number;
  note?: string;
  syncedToCloud?: boolean;
}

const MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

export function toIsoDateString(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatShortVisitDate(isoDate?: string): string {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}/.test(isoDate)) return '';
  const [yStr, mStr, dStr] = isoDate.slice(0, 10).split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  const d = Number(dStr);
  if (!Number.isFinite(y) || m < 1 || m > 12 || d < 1 || d > 31) return '';
  return `${MONTH_SHORT[m - 1]} ${d}, ${y}`;
}

/**
 * Classifies legacy saved scenarios cleanly into baseline, longitudinal clinical visits,
 * or treatment simulation plans so existing Firestore records upgrade automatically.
 */
export function inferVisitKindFromName(
  id: string,
  name: string
): VisitRecordKind {
  const lowerId = id.toLowerCase();
  const lowerName = name.trim().toLowerCase();
  if (
    lowerId === 'baseline' ||
    lowerName === 'day-1' ||
    lowerName.startsWith('day 1') ||
    lowerName.startsWith('t0') ||
    lowerName.includes('baseline')
  ) {
    return 'baseline';
  }
  if (
    lowerId.startsWith('visit_') ||
    /^(visit|follow[- ]?up|month|review|progress|debond|retention|t[1-9]\b)/i.test(
      lowerName
    )
  ) {
    return 'visit';
  }
  return 'plan';
}

/**
 * Suggests a clear, self-explanatory default title when capturing a new Visit or Treatment Plan.
 */
export function suggestNextEntryName(
  items: ReadonlyArray<Pick<VisitTimelineSummary, 'kind' | 'visitNumber'>>,
  kind: 'visit' | 'plan',
  now: Date = new Date()
): string {
  if (kind === 'visit') {
    const existingVisitCount = items.filter((i) => i.kind === 'visit').length;
    const maxNum = items.reduce(
      (acc, i) => (i.kind === 'visit' && i.visitNumber ? Math.max(acc, i.visitNumber) : acc),
      existingVisitCount + 1
    );
    const nextNum = Math.max(2, maxNum + 1);
    const monthLabel = `${MONTH_SHORT[now.getMonth()]} ${now.getFullYear()}`;
    return `Visit ${nextNum} · ${monthLabel}`;
  }

  const planCount = items.filter((i) => i.kind === 'plan').length;
  const letter = String.fromCharCode(65 + Math.min(25, planCount));
  return `Plan ${letter}`;
}

/**
 * Filters and orders timeline entries so T0 Baseline stays anchored at top,
 * followed by longitudinal visits and simulation plans without confusion.
 */
export function filterVisitTimeline<T extends VisitTimelineSummary>(
  items: ReadonlyArray<T>,
  filter: VisitTimelineFilter
): T[] {
  if (filter === 'visits') {
    return items.filter((i) => i.kind === 'baseline' || i.kind === 'visit');
  }
  if (filter === 'plans') {
    return items.filter((i) => i.kind === 'baseline' || i.kind === 'plan');
  }
  return [...items];
}

/**
 * Formats a concise, unmistakable label for the bottom HUD History button
 * (eliminating the cryptic standalone "Day-1" button).
 */
export function formatDockHistoryLabel(
  item: Pick<VisitTimelineSummary, 'name' | 'kind'> | null | undefined
): string {
  if (!item) return 'T0 · Baseline';
  if (item.kind === 'baseline') {
    return item.name === 'Day-1' ? 'T0 · Baseline' : item.name;
  }
  return item.name;
}

/**
 * Smooth cubic-eased ping-pong curtain position (10% -> 90% -> 10%)
 * for Patient Consultation Mode's Auto Reveal Sweep.
 */
export function computeSmoothRevealPercent(
  elapsedMs: number,
  cycleDurationMs = 4400
): number {
  const safeCycle = Math.max(800, cycleDurationMs);
  const phase = ((elapsedMs % safeCycle) + safeCycle) % safeCycle;
  const half = safeCycle / 2;
  const u = phase <= half ? phase / half : (safeCycle - phase) / half;
  const eased =
    u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
  return Math.round(10 + eased * 80);
}
