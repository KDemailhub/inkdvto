/**
 * Quota-efficient 5-minute cloud auto-save policy for inKD Chairside.
 *
 * Ensures automatic cloud saves only fire when:
 * 1. Auto-save is enabled by the clinician (default ON).
 * 2. A patient case is open in an authorized cloud session.
 * 3. No save is currently in flight.
 * 4. The workspace actually has unsaved edits (workspaceRevision > lastSavedRevision).
 * 5. At least AUTO_SAVE_INTERVAL_MS (5 minutes) have elapsed since the last save/attempt.
 */

export const AUTO_SAVE_INTERVAL_MS = 5 * 60 * 1000;

export interface AutoSaveCheckParams {
  autoSaveEnabled: boolean;
  hasActiveCase: boolean;
  isAuthorized: boolean;
  isSaving: boolean;
  workspaceRevision: number;
  lastSavedRevision: number;
  nowMs: number;
  lastSaveOrAttemptMs: number;
  intervalMs?: number;
}

export function shouldRunCloudAutoSave(params: AutoSaveCheckParams): boolean {
  const interval = params.intervalMs ?? AUTO_SAVE_INTERVAL_MS;
  if (!params.autoSaveEnabled) return false;
  if (!params.hasActiveCase || !params.isAuthorized) return false;
  if (params.isSaving) return false;
  if (params.workspaceRevision <= params.lastSavedRevision) return false;
  return params.nowMs - params.lastSaveOrAttemptMs >= interval;
}

export function formatShortClockTime(timestampMs: number | null | undefined): string | null {
  if (typeof timestampMs !== 'number' || !Number.isFinite(timestampMs) || timestampMs <= 0) {
    return null;
  }
  const d = new Date(timestampMs);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}
