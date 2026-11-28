import type { ExportHistory, ServiceFlow } from '../types';

/**
 * localStorage persistence.
 *
 * The keys are intentionally identical to the original vanilla-JS app so
 * anyone with saved data in their browser keeps it after the migration.
 */
export const STORAGE_KEYS = {
  flowState: 'serviceFlowState',
  exportHistory: 'serviceExportHistory',
} as const;

function safeParse<T>(raw: string | null): T | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    console.error('Failed to parse saved data from localStorage.');
    return null;
  }
}

export function loadFlow(): ServiceFlow | null {
  return safeParse<ServiceFlow>(localStorage.getItem(STORAGE_KEYS.flowState));
}

export function saveFlow(flow: ServiceFlow): void {
  try {
    localStorage.setItem(STORAGE_KEYS.flowState, JSON.stringify(flow));
  } catch (error) {
    console.error('Failed to save flow:', error);
  }
}

export function loadHistory(): ExportHistory {
  return safeParse<ExportHistory>(localStorage.getItem(STORAGE_KEYS.exportHistory)) ?? {};
}

export function saveToHistory(flow: ServiceFlow): ExportHistory {
  const history = loadHistory();
  const title = flow.title || 'Untitled Service';
  history[title] = JSON.parse(JSON.stringify(flow));
  try {
    localStorage.setItem(STORAGE_KEYS.exportHistory, JSON.stringify(history));
  } catch (error) {
    console.error('Failed to save export history:', error);
  }
  return history;
}
