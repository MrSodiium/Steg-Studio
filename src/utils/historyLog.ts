import { HistoryLogEntry } from '../types';

const HISTORY_STORAGE_KEY = 'steg_studio_history_v1';
const MAX_HISTORY_ENTRIES = 100;
export const HISTORY_UPDATED_EVENT = 'steg-studio-history-updated';

function emitUpdate() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(HISTORY_UPDATED_EVENT));
  }
}

export function getHistoryLog(): HistoryLogEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed;
  } catch {
    return [];
  }
}

export function addHistoryEntry(
  entry: Omit<HistoryLogEntry, 'id' | 'timestamp'>
): HistoryLogEntry[] {
  const newEntry: HistoryLogEntry = {
    ...entry,
    id: `hist_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    timestamp: Date.now(),
  };

  const current = getHistoryLog();
  const updated = [newEntry, ...current].slice(0, MAX_HISTORY_ENTRIES);

  try {
    window.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(updated));
  } catch {
    // Ignore storage quota errors cleanly
  }

  emitUpdate();
  return updated;
}

export function removeHistoryEntry(id: string): HistoryLogEntry[] {
  const current = getHistoryLog();
  const updated = current.filter((item) => item.id !== id);
  try {
    window.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(updated));
  } catch {
    // ignore
  }
  emitUpdate();
  return updated;
}

export function clearHistoryLog(): void {
  try {
    window.localStorage.removeItem(HISTORY_STORAGE_KEY);
  } catch {
    // ignore
  }
  emitUpdate();
}
