import {
  HistoryLogEntry,
  HistoryAutoCleanupSettings,
  HistoryCleanupAction,
} from '../types';
import { encryptWithPassword, decryptWithPassword } from './crypto';

const HISTORY_STORAGE_KEY = 'steg_studio_history_v1';
const HISTORY_ARCHIVE_KEY = 'steg_studio_history_archive_v1';
const HISTORY_CLEANUP_SETTINGS_KEY = 'steg_studio_history_cleanup_v1';
const MAX_HISTORY_ENTRIES = 100;
const MAX_ARCHIVE_ENTRIES = 250;
export const DEFAULT_RETENTION_DAYS = 30;
export const HISTORY_UPDATED_EVENT = 'steg-studio-history-updated';

const DEFAULT_CLEANUP_SETTINGS: HistoryAutoCleanupSettings = {
  enabled: false,
  action: 'archive',
  retentionDays: DEFAULT_RETENTION_DAYS,
};

function emitUpdate() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(HISTORY_UPDATED_EVENT));
  }
}

function readJsonArray(key: string): HistoryLogEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed;
  } catch {
    return [];
  }
}

function writeOrSecureRemove(key: string, entries: HistoryLogEntry[]): void {
  if (typeof window === 'undefined') return;
  try {
    if (entries.length === 0) {
      const existing = window.localStorage.getItem(key);
      if (existing) {
        window.localStorage.setItem(key, '\0'.repeat(Math.min(existing.length, 4096)));
      }
      window.localStorage.removeItem(key);
      return;
    }
    window.localStorage.setItem(key, JSON.stringify(entries));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

function secureWipeKey(key: string): void {
  if (typeof window === 'undefined') return;
  try {
    const existing = window.localStorage.getItem(key);
    if (existing) {
      window.localStorage.setItem(key, '\0'.repeat(Math.min(existing.length, 4096)));
    }
    window.localStorage.removeItem(key);
  } catch {
    // ignore storage errors
  }
}

export function getHistoryLog(): HistoryLogEntry[] {
  return readJsonArray(HISTORY_STORAGE_KEY);
}

export function getArchivedHistoryLog(): HistoryLogEntry[] {
  return readJsonArray(HISTORY_ARCHIVE_KEY);
}

export function getAutoCleanupSettings(): HistoryAutoCleanupSettings {
  if (typeof window === 'undefined') return { ...DEFAULT_CLEANUP_SETTINGS };
  try {
    const raw = window.localStorage.getItem(HISTORY_CLEANUP_SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_CLEANUP_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<HistoryAutoCleanupSettings>;
    return {
      enabled: Boolean(parsed.enabled),
      action: parsed.action === 'delete' ? 'delete' : 'archive',
      retentionDays:
        typeof parsed.retentionDays === 'number' && parsed.retentionDays > 0
          ? parsed.retentionDays
          : DEFAULT_RETENTION_DAYS,
      lastRunAt: typeof parsed.lastRunAt === 'number' ? parsed.lastRunAt : undefined,
      lastAffectedCount:
        typeof parsed.lastAffectedCount === 'number' ? parsed.lastAffectedCount : undefined,
    };
  } catch {
    return { ...DEFAULT_CLEANUP_SETTINGS };
  }
}

export function saveAutoCleanupSettings(
  next: Partial<HistoryAutoCleanupSettings>
): HistoryAutoCleanupSettings {
  const current = getAutoCleanupSettings();
  const merged: HistoryAutoCleanupSettings = {
    ...current,
    ...next,
    retentionDays:
      typeof next.retentionDays === 'number' && next.retentionDays > 0
        ? next.retentionDays
        : current.retentionDays || DEFAULT_RETENTION_DAYS,
  };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(HISTORY_CLEANUP_SETTINGS_KEY, JSON.stringify(merged));
    } catch {
      // ignore storage errors
    }
  }
  emitUpdate();
  return merged;
}

export interface HistoryCleanupResult {
  ran: boolean;
  affectedCount: number;
  action: HistoryCleanupAction;
  activeEntries: HistoryLogEntry[];
  archivedEntries: HistoryLogEntry[];
  settings: HistoryAutoCleanupSettings;
}

/**
 * Archives or deletes active sessions older than `retentionDays` (default 30 days)
 * ONLY when auto-cleanup is enabled by the user.
 */
export function runHistoryAutoCleanup(nowMs: number = Date.now()): HistoryCleanupResult {
  const settings = getAutoCleanupSettings();
  const currentActive = getHistoryLog();
  const currentArchive = getArchivedHistoryLog();

  if (!settings.enabled) {
    return {
      ran: false,
      affectedCount: 0,
      action: settings.action,
      activeEntries: currentActive,
      archivedEntries: currentArchive,
      settings,
    };
  }

  const cutoffMs = nowMs - settings.retentionDays * 24 * 60 * 60 * 1000;
  const kept: HistoryLogEntry[] = [];
  const expired: HistoryLogEntry[] = [];

  for (const item of currentActive) {
    if (item.timestamp < cutoffMs) {
      expired.push(item);
    } else {
      kept.push(item);
    }
  }

  let nextArchive = currentArchive;

  if (expired.length > 0) {
    if (settings.action === 'archive') {
      const seen = new Set(currentArchive.map((e) => e.id));
      const additions = expired.filter((e) => !seen.has(e.id));
      nextArchive = [...additions, ...currentArchive]
        .sort((a, b) => b.timestamp - a.timestamp)
        .slice(0, MAX_ARCHIVE_ENTRIES);
      writeOrSecureRemove(HISTORY_ARCHIVE_KEY, nextArchive);
    }
    writeOrSecureRemove(HISTORY_STORAGE_KEY, kept);
  }

  const updatedSettings = saveAutoCleanupSettings({
    lastRunAt: nowMs,
    lastAffectedCount: expired.length,
  });

  return {
    ran: true,
    affectedCount: expired.length,
    action: settings.action,
    activeEntries: expired.length > 0 ? kept : currentActive,
    archivedEntries: nextArchive,
    settings: updatedSettings,
  };
}

export function getHistoryStorageMetrics(nowMs: number = Date.now()): {
  activeBytes: number;
  archiveBytes: number;
  totalBytes: number;
  staleCount: number;
} {
  if (typeof window === 'undefined') {
    return { activeBytes: 0, archiveBytes: 0, totalBytes: 0, staleCount: 0 };
  }
  const activeRaw = window.localStorage.getItem(HISTORY_STORAGE_KEY) || '';
  const archiveRaw = window.localStorage.getItem(HISTORY_ARCHIVE_KEY) || '';
  const encoder = new TextEncoder();
  const activeBytes = activeRaw ? encoder.encode(activeRaw).length : 0;
  const archiveBytes = archiveRaw ? encoder.encode(archiveRaw).length : 0;
  const cutoffMs = nowMs - DEFAULT_RETENTION_DAYS * 24 * 60 * 60 * 1000;
  const staleCount = getHistoryLog().filter((item) => item.timestamp < cutoffMs).length;

  return {
    activeBytes,
    archiveBytes,
    totalBytes: activeBytes + archiveBytes,
    staleCount,
  };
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

  writeOrSecureRemove(HISTORY_STORAGE_KEY, updated);

  // Automatically apply 30-day retention cleanup if the user opted in
  const cleanup = runHistoryAutoCleanup();
  if (cleanup.ran) {
    return cleanup.activeEntries;
  }

  emitUpdate();
  return updated;
}

export function removeHistoryEntry(id: string): HistoryLogEntry[] {
  const current = getHistoryLog();
  const updated = current.filter((item) => item.id !== id);
  writeOrSecureRemove(HISTORY_STORAGE_KEY, updated);
  emitUpdate();
  return updated;
}

export function restoreArchivedEntry(id: string): {
  activeEntries: HistoryLogEntry[];
  archivedEntries: HistoryLogEntry[];
} {
  const currentArchive = getArchivedHistoryLog();
  const target = currentArchive.find((e) => e.id === id);
  if (!target) {
    return { activeEntries: getHistoryLog(), archivedEntries: currentArchive };
  }
  const nextArchive = currentArchive.filter((e) => e.id !== id);
  const currentActive = getHistoryLog();
  const nextActive = [target, ...currentActive.filter((e) => e.id !== id)]
    .sort((a, b) => b.timestamp - a.timestamp)
    .slice(0, MAX_HISTORY_ENTRIES);

  writeOrSecureRemove(HISTORY_ARCHIVE_KEY, nextArchive);
  writeOrSecureRemove(HISTORY_STORAGE_KEY, nextActive);
  emitUpdate();
  return { activeEntries: nextActive, archivedEntries: nextArchive };
}

export function clearArchivedHistoryLog(): void {
  secureWipeKey(HISTORY_ARCHIVE_KEY);
  emitUpdate();
}

export function clearHistoryLog(): void {
  secureWipeKey(HISTORY_STORAGE_KEY);
  secureWipeKey(HISTORY_ARCHIVE_KEY);
  emitUpdate();
}

export interface EncryptedHistoryBundle {
  format: 'steg-studio-history-encrypted-v1';
  cipher: 'AES-256-GCM';
  kdf: 'PBKDF2-SHA256-100000';
  exportedAt: number;
  entryCount: number;
  archivedCount: number;
  salt: string;
  iv: string;
  ciphertext: string;
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

function base64ToUint8(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function isValidHistoryEntry(item: unknown): item is HistoryLogEntry {
  if (!item || typeof item !== 'object') return false;
  const candidate = item as Record<string, unknown>;
  const validOp = candidate.operation === 'encode' || candidate.operation === 'decode';
  const validMedia =
    candidate.mediaType === 'image' ||
    candidate.mediaType === 'video' ||
    candidate.mediaType === 'audio' ||
    candidate.mediaType === 'document';
  return (
    typeof candidate.id === 'string' &&
    candidate.id.length > 0 &&
    typeof candidate.timestamp === 'number' &&
    Number.isFinite(candidate.timestamp) &&
    validOp &&
    validMedia &&
    typeof candidate.fileName === 'string' &&
    typeof candidate.method === 'string' &&
    typeof candidate.isEncrypted === 'boolean' &&
    typeof candidate.payloadBytes === 'number' &&
    (candidate.originalSha256 === undefined || typeof candidate.originalSha256 === 'string') &&
    (candidate.processedSha256 === undefined || typeof candidate.processedSha256 === 'string') &&
    (candidate.securityConfig === undefined ||
      (typeof candidate.securityConfig === 'object' && candidate.securityConfig !== null)) &&
    (candidate.entropyMetrics === undefined ||
      (typeof candidate.entropyMetrics === 'object' && candidate.entropyMetrics !== null))
  );
}

export async function exportEncryptedHistoryBundle(
  password: string,
  options?: { entries?: HistoryLogEntry[]; includeArchived?: boolean }
): Promise<EncryptedHistoryBundle> {
  if (!password || !password.trim()) {
    throw new Error('Please enter a passphrase to encrypt your exported history backup.');
  }

  const activeEntries = options?.entries ?? getHistoryLog();
  const archivedEntries = options?.includeArchived !== false ? getArchivedHistoryLog() : [];
  const exportedAt = Date.now();

  const payloadJson = JSON.stringify({
    version: 1,
    exportedAt,
    entries: activeEntries,
    archivedEntries,
  });

  const { salt, iv, ciphertext } = await encryptWithPassword(payloadJson, password);

  return {
    format: 'steg-studio-history-encrypted-v1',
    cipher: 'AES-256-GCM',
    kdf: 'PBKDF2-SHA256-100000',
    exportedAt,
    entryCount: activeEntries.length,
    archivedCount: archivedEntries.length,
    salt: uint8ToBase64(salt),
    iv: uint8ToBase64(iv),
    ciphertext: uint8ToBase64(ciphertext),
  };
}

export async function importEncryptedHistoryBundle(
  rawJsonText: string,
  password: string,
  mode: 'merge' | 'replace' = 'merge'
): Promise<{
  importedActive: number;
  importedArchived: number;
  skippedDuplicates: number;
  totalActive: number;
  totalArchived: number;
}> {
  if (!password || !password.trim()) {
    throw new Error('Please enter the backup passphrase to decrypt this file.');
  }

  let parsedBundle: Partial<EncryptedHistoryBundle>;
  try {
    parsedBundle = JSON.parse(rawJsonText) as Partial<EncryptedHistoryBundle>;
  } catch {
    throw new Error('Invalid JSON file. Please select a valid encrypted Steg Studio history backup.');
  }

  if (
    parsedBundle.format !== 'steg-studio-history-encrypted-v1' ||
    typeof parsedBundle.salt !== 'string' ||
    typeof parsedBundle.iv !== 'string' ||
    typeof parsedBundle.ciphertext !== 'string'
  ) {
    throw new Error('Unrecognized backup format. Expected an encrypted Steg Studio history JSON file.');
  }

  let saltBytes: Uint8Array;
  let ivBytes: Uint8Array;
  let ciphertextBytes: Uint8Array;
  try {
    saltBytes = base64ToUint8(parsedBundle.salt);
    ivBytes = base64ToUint8(parsedBundle.iv);
    ciphertextBytes = base64ToUint8(parsedBundle.ciphertext);
  } catch {
    throw new Error('Corrupted encrypted payload encoding in backup file.');
  }

  const decryptedJson = await decryptWithPassword(ciphertextBytes, password, saltBytes, ivBytes);

  let inner: { entries?: unknown; archivedEntries?: unknown };
  try {
    inner = JSON.parse(decryptedJson) as { entries?: unknown; archivedEntries?: unknown };
  } catch {
    throw new Error('Decrypted backup payload is not valid JSON.');
  }

  const incomingActive = Array.isArray(inner.entries)
    ? inner.entries.filter(isValidHistoryEntry)
    : [];
  const incomingArchived = Array.isArray(inner.archivedEntries)
    ? inner.archivedEntries.filter(isValidHistoryEntry)
    : [];

  let nextActive: HistoryLogEntry[];
  let nextArchive: HistoryLogEntry[];
  let importedActive = 0;
  let importedArchived = 0;
  let skippedDuplicates = 0;

  if (mode === 'replace') {
    nextActive = [...incomingActive]
      .sort((a, b) => b.timestamp - a.timestamp)
      .slice(0, MAX_HISTORY_ENTRIES);
    nextArchive = [...incomingArchived]
      .sort((a, b) => b.timestamp - a.timestamp)
      .slice(0, MAX_ARCHIVE_ENTRIES);
    importedActive = nextActive.length;
    importedArchived = nextArchive.length;
  } else {
    const existingActive = getHistoryLog();
    const existingArchive = getArchivedHistoryLog();
    const activeIds = new Set(existingActive.map((e) => e.id));
    const archiveIds = new Set(existingArchive.map((e) => e.id));

    const newActive: HistoryLogEntry[] = [];
    for (const item of incomingActive) {
      if (activeIds.has(item.id)) {
        skippedDuplicates++;
      } else {
        activeIds.add(item.id);
        newActive.push(item);
        importedActive++;
      }
    }

    const newArchive: HistoryLogEntry[] = [];
    for (const item of incomingArchived) {
      if (archiveIds.has(item.id) || activeIds.has(item.id)) {
        skippedDuplicates++;
      } else {
        archiveIds.add(item.id);
        newArchive.push(item);
        importedArchived++;
      }
    }

    nextActive = [...newActive, ...existingActive]
      .sort((a, b) => b.timestamp - a.timestamp)
      .slice(0, MAX_HISTORY_ENTRIES);
    nextArchive = [...newArchive, ...existingArchive]
      .sort((a, b) => b.timestamp - a.timestamp)
      .slice(0, MAX_ARCHIVE_ENTRIES);
  }

  writeOrSecureRemove(HISTORY_STORAGE_KEY, nextActive);
  writeOrSecureRemove(HISTORY_ARCHIVE_KEY, nextArchive);

  const cleanup = runHistoryAutoCleanup();
  if (cleanup.ran) {
    return {
      importedActive,
      importedArchived,
      skippedDuplicates,
      totalActive: cleanup.activeEntries.length,
      totalArchived: cleanup.archivedEntries.length,
    };
  }

  emitUpdate();
  return {
    importedActive,
    importedArchived,
    skippedDuplicates,
    totalActive: nextActive.length,
    totalArchived: nextArchive.length,
  };
}

