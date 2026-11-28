import type { ChatTurn, ExportHistory, ServiceFlow } from '../types';

/**
 * localStorage persistence.
 *
 * The flow keys are intentionally identical to the original vanilla-JS app
 * so anyone with saved data in their browser keeps it after the migration.
 */
export const STORAGE_KEYS = {
  flowState: 'serviceFlowState',
  exportHistory: 'serviceExportHistory',
  aiChat: 'serviceAiChatHistory',
} as const;

/** Cap stored turns so localStorage cannot grow without bound. */
const MAX_CHAT_TURNS = 60;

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

export function loadChat(): ChatTurn[] {
  const turns = safeParse<ChatTurn[]>(localStorage.getItem(STORAGE_KEYS.aiChat));
  if (!Array.isArray(turns)) return [];
  return turns.filter(
    (turn) =>
      turn &&
      (turn.role === 'user' || turn.role === 'assistant') &&
      typeof turn.content === 'string',
  );
}

export function saveChat(turns: ChatTurn[]): void {
  try {
    localStorage.setItem(
      STORAGE_KEYS.aiChat,
      JSON.stringify(turns.slice(-MAX_CHAT_TURNS)),
    );
  } catch (error) {
    console.error('Failed to save chat history:', error);
  }
}
