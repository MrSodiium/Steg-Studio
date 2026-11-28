import React, { useEffect, useState, useMemo } from 'react';
import {
  History,
  Lock,
  Eye,
  FileImage,
  Video,
  Music,
  FileText,
  Trash2,
  Download,
  Search,
  ShieldCheck,
  ArrowRight,
  X,
  AlertTriangle,
  Calendar,
  RotateCcw,
  Archive,
  HardDrive,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  Upload,
  EyeOff,
  AlertCircle,
  Fingerprint,
  Copy,
  Check,
  FileDown
} from 'lucide-react';
import { computeSha256Hex } from '../utils/crypto';
import { downloadOperationAuditPdf, downloadBatchAuditPdf } from '../utils/auditPdf';
import {
  HistoryLogEntry,
  HistoryOperation,
  MediaType,
  HistoryAutoCleanupSettings,
  HistoryCleanupAction,
} from '../types';
import {
  getHistoryLog,
  getArchivedHistoryLog,
  getAutoCleanupSettings,
  saveAutoCleanupSettings,
  runHistoryAutoCleanup,
  getHistoryStorageMetrics,
  removeHistoryEntry,
  restoreArchivedEntry,
  clearArchivedHistoryLog,
  clearHistoryLog,
  exportEncryptedHistoryBundle,
  importEncryptedHistoryBundle,
  HISTORY_UPDATED_EVENT,
} from '../utils/historyLog';
import { PasswordStrengthMeter } from './PasswordStrengthMeter';

interface HistoryLogProps {
  onOpenStudio: (media: MediaType, subTab?: 'encode' | 'decode') => void;
}

function formatBytes(bytes?: number): string {
  if (bytes === undefined || Number.isNaN(bytes)) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatTimestamp(ts: number): string {
  const date = new Date(ts);
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

const MEDIA_META: Record<
  MediaType,
  { label: string; icon: React.ElementType; color: string }
> = {
  image: { label: 'Image', icon: FileImage, color: 'text-emerald-400' },
  video: { label: 'Video', icon: Video, color: 'text-violet-400' },
  audio: { label: 'Audio', icon: Music, color: 'text-cyan-400' },
  document: { label: 'Document', icon: FileText, color: 'text-amber-400' },
};

type DatePreset = 'all' | 'today' | '7d' | '30d' | 'custom';
type EncryptionFilter = 'all' | 'encrypted' | 'plaintext';
type SortOrder = 'newest' | 'oldest' | 'largest';

export const HistoryLog: React.FC<HistoryLogProps> = ({ onOpenStudio }) => {
  const [entries, setEntries] = useState<HistoryLogEntry[]>(() => getHistoryLog());
  const [archivedEntries, setArchivedEntries] = useState<HistoryLogEntry[]>(() =>
    getArchivedHistoryLog()
  );
  const [cleanupSettings, setCleanupSettings] = useState<HistoryAutoCleanupSettings>(() =>
    getAutoCleanupSettings()
  );
  const [storageMetrics, setStorageMetrics] = useState(() => getHistoryStorageMetrics());
  const [cleanupFeedback, setCleanupFeedback] = useState<string | null>(null);
  const [showArchiveDrawer, setShowArchiveDrawer] = useState<boolean>(false);

  const [opFilter, setOpFilter] = useState<'all' | HistoryOperation>('all');
  const [mediaFilter, setMediaFilter] = useState<'all' | MediaType>('all');
  const [encryptionFilter, setEncryptionFilter] = useState<EncryptionFilter>('all');
  const [datePreset, setDatePreset] = useState<DatePreset>('all');
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');
  const [sortBy, setSortBy] = useState<SortOrder>('newest');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [confirmClear, setConfirmClear] = useState<boolean>(false);

  // Encrypted Backup Export/Import Modal State
  const [exportModalOpen, setExportModalOpen] = useState<boolean>(false);
  const [exportPassword, setExportPassword] = useState<string>('');
  const [exportConfirmPassword, setExportConfirmPassword] = useState<string>('');
  const [showExportPassword, setShowExportPassword] = useState<boolean>(false);
  const [exportIncludeArchived, setExportIncludeArchived] = useState<boolean>(true);
  const [exportError, setExportError] = useState<string | null>(null);
  const [isExportingEncrypted, setIsExportingEncrypted] = useState<boolean>(false);

  const [importModalOpen, setImportModalOpen] = useState<boolean>(false);
  const [importFileName, setImportFileName] = useState<string>('');
  const [importRawJson, setImportRawJson] = useState<string>('');
  const [importPreviewMeta, setImportPreviewMeta] = useState<{
    entryCount: number;
    archivedCount: number;
    exportedAt?: number;
  } | null>(null);
  const [importPassword, setImportPassword] = useState<string>('');
  const [showImportPassword, setShowImportPassword] = useState<boolean>(false);
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');
  const [importError, setImportError] = useState<string | null>(null);
  const [isImportingEncrypted, setIsImportingEncrypted] = useState<boolean>(false);
  const [backupFeedback, setBackupFeedback] = useState<string | null>(null);
  const importFileInputRef = React.useRef<HTMLInputElement>(null);

  // SHA-256 File Integrity Verification State
  const [verifyModalOpen, setVerifyModalOpen] = useState<boolean>(false);
  const [verifyTargetEntry, setVerifyTargetEntry] = useState<HistoryLogEntry | null>(null);
  const [verifyFileName, setVerifyFileName] = useState<string>('');
  const [verifyComputedHash, setVerifyComputedHash] = useState<string>('');
  const [verifyManualHash, setVerifyManualHash] = useState<string>('');
  const [isComputingVerifyHash, setIsComputingVerifyHash] = useState<boolean>(false);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [copiedHashKey, setCopiedHashKey] = useState<string | null>(null);
  const verifyFileInputRef = React.useRef<HTMLInputElement>(null);

  useEffect(() => {
    const sync = () => {
      setEntries(getHistoryLog());
      setArchivedEntries(getArchivedHistoryLog());
      setCleanupSettings(getAutoCleanupSettings());
      setStorageMetrics(getHistoryStorageMetrics());
    };

    // Run automatic 30-day cleanup on view mount ONLY if user has opted in
    const initialCleanup = runHistoryAutoCleanup();
    if (initialCleanup.ran && initialCleanup.affectedCount > 0) {
      setCleanupFeedback(
        `Auto-cleanup ${
          initialCleanup.action === 'archive' ? 'archived' : 'deleted'
        } ${initialCleanup.affectedCount} ${
          initialCleanup.affectedCount === 1 ? 'session' : 'sessions'
        } older than ${initialCleanup.settings.retentionDays} days.`
      );
    }
    sync();

    window.addEventListener(HISTORY_UPDATED_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(HISTORY_UPDATED_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  useEffect(() => {
    if (!confirmClear && !exportModalOpen && !importModalOpen && !verifyModalOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setConfirmClear(false);
        setExportModalOpen(false);
        setImportModalOpen(false);
        setVerifyModalOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [confirmClear, exportModalOpen, importModalOpen, verifyModalOpen]);

  const handleToggleAutoCleanup = () => {
    const nextEnabled = !cleanupSettings.enabled;
    const saved = saveAutoCleanupSettings({ enabled: nextEnabled });
    setCleanupSettings(saved);

    if (nextEnabled) {
      const result = runHistoryAutoCleanup();
      setEntries(result.activeEntries);
      setArchivedEntries(result.archivedEntries);
      setCleanupSettings(result.settings);
      setStorageMetrics(getHistoryStorageMetrics());
      if (result.affectedCount > 0) {
        setCleanupFeedback(
          `Auto-cleanup enabled: ${
            result.action === 'archive' ? 'archived' : 'deleted'
          } ${result.affectedCount} ${
            result.affectedCount === 1 ? 'session' : 'sessions'
          } older than ${result.settings.retentionDays} days.`
        );
      } else {
        setCleanupFeedback(
          `Auto-cleanup enabled (${
            result.action === 'archive' ? 'Archive' : 'Delete'
          } sessions >${result.settings.retentionDays} days).`
        );
      }
    } else {
      setCleanupFeedback('Auto-cleanup disabled. Existing sessions will be retained.');
    }
  };

  const handleChangeCleanupAction = (action: HistoryCleanupAction) => {
    const saved = saveAutoCleanupSettings({ action });
    setCleanupSettings(saved);
    if (saved.enabled) {
      const result = runHistoryAutoCleanup();
      setEntries(result.activeEntries);
      setArchivedEntries(result.archivedEntries);
      setCleanupSettings(result.settings);
      setStorageMetrics(getHistoryStorageMetrics());
    }
  };

  const handleManualCleanupNow = () => {
    if (!cleanupSettings.enabled) return;
    const result = runHistoryAutoCleanup();
    setEntries(result.activeEntries);
    setArchivedEntries(result.archivedEntries);
    setCleanupSettings(result.settings);
    setStorageMetrics(getHistoryStorageMetrics());
    setCleanupFeedback(
      result.affectedCount > 0
        ? `Cleaned up ${result.affectedCount} ${
            result.affectedCount === 1 ? 'session' : 'sessions'
          } older than ${result.settings.retentionDays} days.`
        : 'No sessions older than 30 days found.'
    );
  };

  const handleExportArchiveJson = () => {
    if (archivedEntries.length === 0) return;
    const blob = new Blob([JSON.stringify(archivedEntries, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `steg_studio_history_archive_${Date.now()}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const resetAllFilters = () => {
    setOpFilter('all');
    setMediaFilter('all');
    setEncryptionFilter('all');
    setDatePreset('all');
    setStartDate('');
    setEndDate('');
    setSortBy('newest');
    setSearchQuery('');
  };

  const hasActiveFilters =
    opFilter !== 'all' ||
    mediaFilter !== 'all' ||
    encryptionFilter !== 'all' ||
    datePreset !== 'all' ||
    startDate !== '' ||
    endDate !== '' ||
    sortBy !== 'newest' ||
    searchQuery.trim() !== '';

  const handleConfirmClearAll = () => {
    clearHistoryLog();
    setEntries([]);
    setArchivedEntries([]);
    setShowArchiveDrawer(false);
    setStorageMetrics(getHistoryStorageMetrics());
    resetAllFilters();
    setConfirmClear(false);
  };

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
    const thirtyDaysAgo = Date.now() - 30 * 24 * 60 * 60 * 1000;

    const customStartMs =
      datePreset === 'custom' && startDate
        ? new Date(`${startDate}T00:00:00`).getTime()
        : null;
    const customEndMs =
      datePreset === 'custom' && endDate
        ? new Date(`${endDate}T23:59:59.999`).getTime()
        : null;

    const matched = entries.filter((entry) => {
      if (opFilter !== 'all' && entry.operation !== opFilter) return false;
      if (mediaFilter !== 'all' && entry.mediaType !== mediaFilter) return false;
      if (encryptionFilter === 'encrypted' && !entry.isEncrypted) return false;
      if (encryptionFilter === 'plaintext' && entry.isEncrypted) return false;

      if (datePreset === 'today' && entry.timestamp < startOfToday) return false;
      if (datePreset === '7d' && entry.timestamp < sevenDaysAgo) return false;
      if (datePreset === '30d' && entry.timestamp < thirtyDaysAgo) return false;
      if (datePreset === 'custom') {
        if (customStartMs !== null && !Number.isNaN(customStartMs) && entry.timestamp < customStartMs) {
          return false;
        }
        if (customEndMs !== null && !Number.isNaN(customEndMs) && entry.timestamp > customEndMs) {
          return false;
        }
      }

      if (
        q &&
        !entry.fileName.toLowerCase().includes(q) &&
        !entry.method.toLowerCase().includes(q) &&
        !(entry.details || '').toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });

    const sorted = [...matched];
    if (sortBy === 'oldest') {
      sorted.sort((a, b) => a.timestamp - b.timestamp);
    } else if (sortBy === 'largest') {
      sorted.sort((a, b) => b.payloadBytes - a.payloadBytes);
    } else {
      sorted.sort((a, b) => b.timestamp - a.timestamp);
    }
    return sorted;
  }, [
    entries,
    opFilter,
    mediaFilter,
    encryptionFilter,
    datePreset,
    startDate,
    endDate,
    sortBy,
    searchQuery,
  ]);

  const stats = useMemo(() => {
    const encoded = entries.filter((e) => e.operation === 'encode').length;
    const decoded = entries.filter((e) => e.operation === 'decode').length;
    const encrypted = entries.filter((e) => e.isEncrypted).length;
    return { total: entries.length, encoded, decoded, encrypted };
  }, [entries]);

  const handleExportJson = () => {
    const payload = hasActiveFilters ? filteredEntries : entries;
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `steg_studio_history_${Date.now()}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleOpenExportEncrypted = () => {
    setExportPassword('');
    setExportConfirmPassword('');
    setShowExportPassword(false);
    setExportIncludeArchived(true);
    setExportError(null);
    setExportModalOpen(true);
  };

  const handleConfirmExportEncrypted = async () => {
    if (!exportPassword.trim()) {
      setExportError('Please enter a passphrase to encrypt your history backup.');
      return;
    }
    if (exportConfirmPassword && exportPassword !== exportConfirmPassword) {
      setExportError('Passphrases do not match. Please verify before exporting.');
      return;
    }

    setExportError(null);
    setIsExportingEncrypted(true);
    try {
      const targetEntries = hasActiveFilters ? filteredEntries : entries;
      const bundle = await exportEncryptedHistoryBundle(exportPassword, {
        entries: targetEntries,
        includeArchived: exportIncludeArchived,
      });

      const blob = new Blob([JSON.stringify(bundle, null, 2)], {
        type: 'application/json;charset=utf-8',
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `steg_studio_history_encrypted_${Date.now()}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(url), 1000);

      setExportModalOpen(false);
      setExportPassword('');
      setExportConfirmPassword('');
      setBackupFeedback(
        `Exported AES-256-GCM encrypted backup (${bundle.entryCount} active${
          bundle.archivedCount > 0 ? ` + ${bundle.archivedCount} archived` : ''
        } sessions).`
      );
    } catch (err: unknown) {
      setExportError(err instanceof Error ? err.message : 'Encrypted export failed.');
    } finally {
      setIsExportingEncrypted(false);
    }
  };

  const handleOpenImportEncrypted = () => {
    setImportFileName('');
    setImportRawJson('');
    setImportPreviewMeta(null);
    setImportPassword('');
    setShowImportPassword(false);
    setImportMode('merge');
    setImportError(null);
    setImportModalOpen(true);
  };

  const handleSelectImportFile = (file: File) => {
    setImportError(null);
    const reader = new FileReader();
    reader.onload = (e) => {
      const text = typeof e.target?.result === 'string' ? e.target.result : '';
      setImportFileName(file.name);
      setImportRawJson(text);
      try {
        const parsed = JSON.parse(text) as {
          format?: string;
          entryCount?: number;
          archivedCount?: number;
          exportedAt?: number;
        };
        if (parsed.format !== 'steg-studio-history-encrypted-v1') {
          setImportPreviewMeta(null);
          setImportError(
            'Selected file is not an encrypted Steg Studio history JSON backup.'
          );
        } else {
          setImportPreviewMeta({
            entryCount: typeof parsed.entryCount === 'number' ? parsed.entryCount : 0,
            archivedCount: typeof parsed.archivedCount === 'number' ? parsed.archivedCount : 0,
            exportedAt: typeof parsed.exportedAt === 'number' ? parsed.exportedAt : undefined,
          });
        }
      } catch {
        setImportPreviewMeta(null);
        setImportError('Invalid JSON file. Please choose an encrypted Steg Studio backup.');
      }
    };
    reader.onerror = () => {
      setImportError('Could not read the selected backup file.');
    };
    reader.readAsText(file);
  };

  const handleConfirmImportEncrypted = async () => {
    if (!importRawJson) {
      setImportError('Please select an encrypted history JSON file first.');
      return;
    }
    if (!importPassword.trim()) {
      setImportError('Please enter the backup decryption passphrase.');
      return;
    }

    setImportError(null);
    setIsImportingEncrypted(true);
    try {
      const summary = await importEncryptedHistoryBundle(importRawJson, importPassword, importMode);
      setEntries(getHistoryLog());
      setArchivedEntries(getArchivedHistoryLog());
      setStorageMetrics(getHistoryStorageMetrics());
      setImportModalOpen(false);
      setImportPassword('');
      setBackupFeedback(
        `Imported ${summary.importedActive} active${
          summary.importedArchived > 0 ? ` + ${summary.importedArchived} archived` : ''
        } sessions${
          summary.skippedDuplicates > 0 ? ` (${summary.skippedDuplicates} duplicates skipped)` : ''
        }.`
      );
    } catch (err: unknown) {
      setImportError(
        err instanceof Error ? err.message : 'Failed to decrypt and import backup file.'
      );
    } finally {
      setIsImportingEncrypted(false);
    }
  };

  const handleCopyHash = (hash: string, key: string) => {
    navigator.clipboard.writeText(hash);
    setCopiedHashKey(key);
    setTimeout(() => {
      setCopiedHashKey((prev) => (prev === key ? null : prev));
    }, 1800);
  };

  const handleOpenVerifyModal = (entry: HistoryLogEntry | null) => {
    setVerifyTargetEntry(entry);
    setVerifyFileName('');
    setVerifyComputedHash('');
    setVerifyManualHash('');
    setVerifyError(null);
    setVerifyModalOpen(true);
  };

  const handleSelectVerifyFile = async (file: File) => {
    setVerifyError(null);
    setVerifyFileName(file.name);
    setIsComputingVerifyHash(true);
    try {
      const digest = await computeSha256Hex(file);
      setVerifyComputedHash(digest);
      setVerifyManualHash(digest);
    } catch (err: unknown) {
      setVerifyError(err instanceof Error ? err.message : 'Failed to compute SHA-256 hash.');
      setVerifyComputedHash('');
    } finally {
      setIsComputingVerifyHash(false);
    }
  };

  const normalizedCandidateHash = (verifyManualHash || verifyComputedHash)
    .trim()
    .toLowerCase();

  const globalHashMatches = useMemo(() => {
    if (!normalizedCandidateHash || normalizedCandidateHash.length < 16) return [];
    const combined = [...entries, ...archivedEntries];
    const matches: Array<{
      entry: HistoryLogEntry;
      role: 'processed' | 'original';
    }> = [];
    for (const item of combined) {
      if (item.processedSha256 && item.processedSha256.toLowerCase() === normalizedCandidateHash) {
        matches.push({ entry: item, role: 'processed' });
      } else if (item.originalSha256 && item.originalSha256.toLowerCase() === normalizedCandidateHash) {
        matches.push({ entry: item, role: 'original' });
      }
    }
    return matches;
  }, [entries, archivedEntries, normalizedCandidateHash]);

  return (
    <div className="max-w-5xl mx-auto space-y-6 animate-fadeIn">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-800/80">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-400 mb-1">
            <History className="w-3.5 h-3.5" />
            <span>Browser Local Storage · Zero-Knowledge Metadata</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
            Operation History Log
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Tracks metadata and SHA-256 integrity digests of completed sessions locally in your browser.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            id="verify-sha256-global-btn"
            type="button"
            onClick={() => handleOpenVerifyModal(null)}
            className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 hover:border-emerald-600/60 text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Fingerprint className="w-3.5 h-3.5 text-emerald-400" />
            <span>Verify SHA-256</span>
          </button>

          <button
            id="import-encrypted-history-btn"
            type="button"
            onClick={handleOpenImportEncrypted}
            className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 hover:border-cyan-600/60 text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5 text-cyan-400" />
            <span>Import Encrypted</span>
          </button>

          {(entries.length > 0 || archivedEntries.length > 0) && (
            <>
              <button
                id="export-encrypted-history-btn"
                type="button"
                onClick={handleOpenExportEncrypted}
                className="px-3.5 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-xs font-semibold text-emerald-300 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5 text-emerald-400" />
                <span>Export Encrypted</span>
              </button>

              {entries.length > 0 && (
                <>
                  <button
                    id="export-batch-audit-pdf-btn"
                    type="button"
                    onClick={() =>
                      downloadBatchAuditPdf(
                        hasActiveFilters ? filteredEntries : entries,
                        hasActiveFilters ? 'Filtered Session Selection' : 'Full Active History Log'
                      )
                    }
                    className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 hover:border-cyan-500/50 text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <FileDown className="w-3.5 h-3.5 text-cyan-400" />
                    <span>
                      {hasActiveFilters
                        ? `Audit PDF (${filteredEntries.length})`
                        : 'Audit PDF'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={handleExportJson}
                    className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 text-emerald-400" />
                    <span>
                      {hasActiveFilters
                        ? `Export JSON (${filteredEntries.length})`
                        : 'Export JSON'}
                    </span>
                  </button>
                </>
              )}

              <button
                id="clear-all-history-btn"
                type="button"
                onClick={() => setConfirmClear(true)}
                className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-rose-950/50 border border-slate-800 hover:border-rose-700/70 text-xs font-semibold text-slate-300 hover:text-rose-400 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear All</span>
              </button>
            </>
          )}
        </div>
      </div>

      {backupFeedback && (
        <div className="flex items-center justify-between gap-2 px-4 py-2.5 rounded-xl bg-emerald-950/30 border border-emerald-500/30 text-xs text-emerald-300">
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{backupFeedback}</span>
          </span>
          <button
            type="button"
            aria-label="Dismiss backup notification"
            onClick={() => setBackupFeedback(null)}
            className="text-emerald-400/70 hover:text-emerald-200 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Secure Wipe Confirmation Modal */}
      {confirmClear && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="clear-history-modal-title"
          aria-describedby="clear-history-modal-desc"
          onClick={() => setConfirmClear(false)}
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 animate-fadeIn"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-2xl space-y-5"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-400 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h3 id="clear-history-modal-title" className="text-base font-bold text-white">
                    Wipe Local Operation History?
                  </h3>
                  <p id="clear-history-modal-desc" className="text-xs text-slate-400 mt-1 leading-relaxed">
                    This will overwrite and permanently delete all{' '}
                    <strong className="font-mono tabular-nums text-slate-200">{entries.length}</strong>{' '}
                    active {entries.length === 1 ? 'session record' : 'session records'}
                    {archivedEntries.length > 0 && (
                      <>
                        {' '}and{' '}
                        <strong className="font-mono tabular-nums text-slate-200">
                          {archivedEntries.length}
                        </strong>{' '}
                        archived {archivedEntries.length === 1 ? 'record' : 'records'}
                      </>
                    )}{' '}
                    from browser <code className="font-mono text-slate-300">localStorage</code>. This
                    action cannot be undone.
                  </p>
                </div>
              </div>

              <button
                type="button"
                aria-label="Close confirmation dialog"
                onClick={() => setConfirmClear(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Cancel
              </button>
              <button
                id="confirm-clear-all-btn"
                type="button"
                onClick={handleConfirmClearAll}
                className="px-4 py-2 rounded-xl bg-rose-500 hover:bg-rose-400 text-slate-950 text-xs font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Confirm & Wipe All</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Encrypted Backup Export Modal */}
      {exportModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="export-encrypted-modal-title"
          onClick={() => setExportModalOpen(false)}
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 animate-fadeIn"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 flex items-center justify-center shrink-0">
                  <Lock className="w-5 h-5" />
                </div>
                <div>
                  <h3 id="export-encrypted-modal-title" className="text-base font-bold text-white">
                    Export Encrypted History Backup
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">
                    Encrypts{' '}
                    <strong className="font-mono tabular-nums text-slate-200">
                      {hasActiveFilters ? filteredEntries.length : entries.length}
                    </strong>{' '}
                    active sessions with PBKDF2-100K + AES-256-GCM for cross-device portability.
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close encrypted export modal"
                onClick={() => setExportModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Backup Passphrase <span className="text-rose-400">*</span>
                </label>
                <div className="relative">
                  <input
                    id="export-backup-password-input"
                    type={showExportPassword ? 'text' : 'password'}
                    value={exportPassword}
                    onChange={(e) => setExportPassword(e.target.value)}
                    placeholder="Create a strong backup passphrase..."
                    className="w-full pl-3.5 pr-10 py-2 rounded-lg bg-slate-950 border border-slate-800 focus:border-emerald-500 focus:outline-none text-xs text-slate-100 font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => setShowExportPassword(!showExportPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200"
                  >
                    {showExportPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <div className="mt-2">
                  <PasswordStrengthMeter password={exportPassword} context="backup" compact />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Confirm Passphrase
                </label>
                <input
                  id="export-backup-confirm-input"
                  type={showExportPassword ? 'text' : 'password'}
                  value={exportConfirmPassword}
                  onChange={(e) => setExportConfirmPassword(e.target.value)}
                  placeholder="Re-enter passphrase..."
                  className="w-full px-3.5 py-2 rounded-lg bg-slate-950 border border-slate-800 focus:border-emerald-500 focus:outline-none text-xs text-slate-100 font-mono"
                />
              </div>

              {archivedEntries.length > 0 && (
                <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={exportIncludeArchived}
                    onChange={(e) => setExportIncludeArchived(e.target.checked)}
                    className="rounded border-slate-700 text-emerald-500 focus:ring-emerald-500"
                  />
                  <span>
                    Include archived sessions ({archivedEntries.length}) in encrypted backup
                  </span>
                </label>
              )}

              {exportError && (
                <div className="p-2.5 rounded-lg bg-rose-950/40 border border-rose-800 text-rose-300 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                  <span>{exportError}</span>
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setExportModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 cursor-pointer"
              >
                Cancel
              </button>
              <button
                id="confirm-export-encrypted-btn"
                type="button"
                disabled={isExportingEncrypted}
                onClick={handleConfirmExportEncrypted}
                className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{isExportingEncrypted ? 'Encrypting...' : 'Encrypt & Download JSON'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Encrypted Backup Import Modal */}
      {importModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="import-encrypted-modal-title"
          onClick={() => setImportModalOpen(false)}
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 animate-fadeIn"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-cyan-500/10 border border-cyan-500/30 text-cyan-400 flex items-center justify-center shrink-0">
                  <Upload className="w-5 h-5" />
                </div>
                <div>
                  <h3 id="import-encrypted-modal-title" className="text-base font-bold text-white">
                    Import Encrypted History Backup
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">
                    Restore your local history log from another browser or device using your AES-256-GCM encrypted JSON file.
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close encrypted import modal"
                onClick={() => setImportModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div
                onClick={() => importFileInputRef.current?.click()}
                className="border-2 border-dashed border-slate-700 hover:border-cyan-500/60 rounded-xl p-4 text-center cursor-pointer bg-slate-950/70 transition-colors"
              >
                <input
                  id="import-backup-file-input"
                  ref={importFileInputRef}
                  type="file"
                  accept="application/json,.json"
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files?.[0]) {
                      handleSelectImportFile(e.target.files[0]);
                      e.target.value = '';
                    }
                  }}
                />
                <Upload className="w-5 h-5 text-cyan-400 mx-auto mb-1.5" />
                <p className="text-xs font-semibold text-slate-200 truncate">
                  {importFileName || 'Click to select encrypted history .json file'}
                </p>
                {importPreviewMeta && (
                  <p className="text-[11px] font-mono tabular-nums text-cyan-400 mt-1">
                    {importPreviewMeta.entryCount} active
                    {importPreviewMeta.archivedCount > 0
                      ? ` + ${importPreviewMeta.archivedCount} archived`
                      : ''}{' '}
                    sessions
                    {importPreviewMeta.exportedAt
                      ? ` · ${formatTimestamp(importPreviewMeta.exportedAt)}`
                      : ''}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <span className="block text-xs font-semibold text-slate-300">Import Behavior</span>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => setImportMode('merge')}
                    className={`px-3 py-2 rounded-lg border font-semibold transition-colors cursor-pointer ${
                      importMode === 'merge'
                        ? 'bg-cyan-500/20 border-cyan-500/40 text-cyan-300'
                        : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Merge &amp; Deduplicate
                  </button>
                  <button
                    type="button"
                    onClick={() => setImportMode('replace')}
                    className={`px-3 py-2 rounded-lg border font-semibold transition-colors cursor-pointer ${
                      importMode === 'replace'
                        ? 'bg-amber-500/20 border-amber-500/40 text-amber-300'
                        : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Replace Local Log
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Backup Decryption Passphrase <span className="text-rose-400">*</span>
                </label>
                <div className="relative">
                  <input
                    id="import-backup-password-input"
                    type={showImportPassword ? 'text' : 'password'}
                    value={importPassword}
                    onChange={(e) => setImportPassword(e.target.value)}
                    placeholder="Enter the passphrase used during export..."
                    className="w-full pl-3.5 pr-10 py-2 rounded-lg bg-slate-950 border border-slate-800 focus:border-cyan-500 focus:outline-none text-xs text-slate-100 font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => setShowImportPassword(!showImportPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200"
                  >
                    {showImportPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {importError && (
                <div className="p-2.5 rounded-lg bg-rose-950/40 border border-rose-800 text-rose-300 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                  <span>{importError}</span>
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setImportModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 cursor-pointer"
              >
                Cancel
              </button>
              <button
                id="confirm-import-encrypted-btn"
                type="button"
                disabled={isImportingEncrypted || !importRawJson}
                onClick={handleConfirmImportEncrypted}
                className="px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 text-slate-950 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>{isImportingEncrypted ? 'Decrypting...' : 'Decrypt & Import'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SHA-256 Integrity Check Modal */}
      {verifyModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="verify-sha256-modal-title"
          onClick={() => setVerifyModalOpen(false)}
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 animate-fadeIn"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 flex items-center justify-center shrink-0">
                  <Fingerprint className="w-5 h-5" />
                </div>
                <div>
                  <h3 id="verify-sha256-modal-title" className="text-base font-bold text-white">
                    SHA-256 File Integrity Verification
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">
                    {verifyTargetEntry
                      ? `Verify stored image against recorded digests for "${verifyTargetEntry.fileName}".`
                      : 'Select any image file from storage to verify its SHA-256 digest against all recorded sessions.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close integrity verification modal"
                onClick={() => setVerifyModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {verifyTargetEntry && (
              <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-2 text-[11px] font-mono tabular-nums">
                {verifyTargetEntry.originalSha256 && (
                  <div className="space-y-0.5">
                    <span className="font-sans text-[10px] text-slate-400 block">
                      Recorded Original Image SHA-256
                    </span>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-200 break-all">
                        {verifyTargetEntry.originalSha256}
                      </span>
                      <button
                        type="button"
                        aria-label="Copy original SHA-256"
                        onClick={() =>
                          verifyTargetEntry.originalSha256 &&
                          handleCopyHash(verifyTargetEntry.originalSha256, 'modal-orig')
                        }
                        className="p-1 rounded text-slate-400 hover:text-emerald-400 shrink-0 cursor-pointer"
                      >
                        {copiedHashKey === 'modal-orig' ? (
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                )}

                {verifyTargetEntry.processedSha256 && (
                  <div className="space-y-0.5 pt-1.5 border-t border-slate-800/80">
                    <span className="font-sans text-[10px] text-slate-400 block">
                      Recorded Processed Stego Image SHA-256
                    </span>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-emerald-300 break-all">
                        {verifyTargetEntry.processedSha256}
                      </span>
                      <button
                        type="button"
                        aria-label="Copy processed SHA-256"
                        onClick={() =>
                          verifyTargetEntry.processedSha256 &&
                          handleCopyHash(verifyTargetEntry.processedSha256, 'modal-proc')
                        }
                        className="p-1 rounded text-slate-400 hover:text-emerald-400 shrink-0 cursor-pointer"
                      >
                        {copiedHashKey === 'modal-proc' ? (
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* File Selector / Drag Zone */}
            <div
              onClick={() => verifyFileInputRef.current?.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                if (e.dataTransfer.files?.[0]) {
                  handleSelectVerifyFile(e.dataTransfer.files[0]);
                }
              }}
              className="border-2 border-dashed border-slate-700 hover:border-emerald-500/60 rounded-xl p-4 text-center cursor-pointer bg-slate-950/70 transition-colors"
            >
              <input
                id="verify-sha256-file-input"
                ref={verifyFileInputRef}
                type="file"
                accept="image/*,.png,.jpg,.jpeg,.webp,.bmp,.gif,.svg"
                className="hidden"
                onChange={(e) => {
                  if (e.target.files?.[0]) {
                    handleSelectVerifyFile(e.target.files[0]);
                    e.target.value = '';
                  }
                }}
              />
              <Upload className="w-5 h-5 text-emerald-400 mx-auto mb-1.5" />
              <p className="text-xs font-semibold text-slate-200 truncate">
                {isComputingVerifyHash
                  ? 'Computing SHA-256 digest...'
                  : verifyFileName || 'Drop or click to select an image file to hash & verify'}
              </p>
              {verifyComputedHash && (
                <p className="text-[11px] font-mono text-slate-400 mt-1 break-all">
                  Computed: {verifyComputedHash}
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Or Paste SHA-256 Hex Digest to Compare
              </label>
              <input
                id="verify-sha256-manual-input"
                type="text"
                value={verifyManualHash}
                onChange={(e) => setVerifyManualHash(e.target.value)}
                placeholder="Paste 64-character SHA-256 hex digest..."
                className="w-full px-3.5 py-2 rounded-lg bg-slate-950 border border-slate-800 focus:border-emerald-500 focus:outline-none text-xs text-slate-100 font-mono"
              />
            </div>

            {verifyError && (
              <div className="p-2.5 rounded-lg bg-rose-950/40 border border-rose-800 text-rose-300 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                <span>{verifyError}</span>
              </div>
            )}

            {/* Verification Verdict */}
            {normalizedCandidateHash.length >= 16 && (
              <div id="verify-sha256-verdict">
                {verifyTargetEntry ? (
                  (() => {
                    const matchesProcessed =
                      !!verifyTargetEntry.processedSha256 &&
                      verifyTargetEntry.processedSha256.toLowerCase() === normalizedCandidateHash;
                    const matchesOriginal =
                      !!verifyTargetEntry.originalSha256 &&
                      verifyTargetEntry.originalSha256.toLowerCase() === normalizedCandidateHash;

                    if (matchesProcessed || matchesOriginal) {
                      return (
                        <div className="p-3 rounded-xl bg-emerald-950/30 border border-emerald-500/40 text-xs text-emerald-300 flex items-start gap-2.5">
                          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                          <div>
                            <strong className="block text-emerald-200">
                              Integrity Verified — File Unchanged
                            </strong>
                            <span className="text-[11px]">
                              Matches the recorded{' '}
                              {matchesProcessed
                                ? 'processed stego image'
                                : 'original carrier image'}{' '}
                              SHA-256 hash byte-for-byte.
                            </span>
                          </div>
                        </div>
                      );
                    }

                    return (
                      <div className="p-3 rounded-xl bg-rose-950/30 border border-rose-500/40 text-xs text-rose-300 flex items-start gap-2.5">
                        <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                        <div>
                          <strong className="block text-rose-200">
                            Integrity Mismatch Detected
                          </strong>
                          <span className="text-[11px]">
                            This SHA-256 digest does not match the recorded original or processed
                            image for this session. The file may have been recompressed, edited, or
                            corrupted in storage.
                          </span>
                        </div>
                      </div>
                    );
                  })()
                ) : globalHashMatches.length > 0 ? (
                  <div className="p-3 rounded-xl bg-emerald-950/30 border border-emerald-500/40 text-xs text-emerald-300 space-y-2">
                    <div className="flex items-center gap-2 font-semibold text-emerald-200">
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                      <span>
                        Verified Match Found ({globalHashMatches.length}{' '}
                        {globalHashMatches.length === 1 ? 'session' : 'sessions'})
                      </span>
                    </div>
                    <div className="space-y-1.5 max-h-36 overflow-y-auto">
                      {globalHashMatches.map(({ entry, role }) => (
                        <div
                          key={`${entry.id}-${role}`}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-950/80 border border-emerald-800/40 flex items-center justify-between gap-2 text-[11px]"
                        >
                          <span className="truncate text-slate-200 font-medium">
                            {entry.fileName} ({role === 'processed' ? 'Processed Stego' : 'Original Carrier'})
                          </span>
                          <span className="font-mono tabular-nums text-slate-400 shrink-0">
                            {formatTimestamp(entry.timestamp)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="p-3 rounded-xl bg-amber-950/30 border border-amber-500/40 text-xs text-amber-300 flex items-start gap-2.5">
                    <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    <div>
                      <strong className="block text-amber-200">
                        No Matching Hash in History Log
                      </strong>
                      <span className="text-[11px]">
                        No recorded session in your local history matches this SHA-256 digest.
                      </span>
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="flex items-center justify-end pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setVerifyModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Zero-Knowledge Notice */}
      <div className="p-4 rounded-2xl bg-slate-900/70 border border-slate-800 flex items-start gap-3 text-xs">
        <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
        <p className="text-slate-300 leading-relaxed">
          <strong className="text-white">Zero-Knowledge Auditability:</strong> Only operation
          metadata (carrier name, media format, byte length, encryption flag, and timestamp) is
          saved in <code className="font-mono text-emerald-400">localStorage</code>. Passwords,
          derived keys, and secret messages are never recorded.
        </p>
      </div>

      {/* Summary Bar */}
      <div className="grid grid-cols-2 sm:grid-cols-4 border border-slate-800 rounded-2xl bg-slate-900/60 divide-y sm:divide-y-0 sm:divide-x divide-slate-800">
        <div className="p-4">
          <span className="text-[11px] text-slate-400 block">Total Sessions</span>
          <span className="text-xl font-bold font-mono tabular-nums text-white">{stats.total}</span>
        </div>
        <div className="p-4">
          <span className="text-[11px] text-slate-400 block">Encoded Carriers</span>
          <span className="text-xl font-bold font-mono tabular-nums text-emerald-400">
            {stats.encoded}
          </span>
        </div>
        <div className="p-4">
          <span className="text-[11px] text-slate-400 block">Decoded Extracts</span>
          <span className="text-xl font-bold font-mono tabular-nums text-cyan-400">
            {stats.decoded}
          </span>
        </div>
        <div className="p-4">
          <span className="text-[11px] text-slate-400 block">AES-256-GCM Protected</span>
          <span className="text-xl font-bold font-mono tabular-nums text-white">
            {stats.encrypted}
          </span>
        </div>
      </div>

      {/* Opt-In 30-Day Auto-Cleanup & Browser Storage Optimization */}
      <section
        id="history-auto-cleanup-panel"
        aria-labelledby="auto-cleanup-heading"
        className="bg-slate-900/70 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-3.5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-xl bg-slate-950 border border-slate-800 text-emerald-400 shrink-0 mt-0.5">
              <HardDrive className="w-4 h-4" />
            </div>
            <div>
              <h3
                id="auto-cleanup-heading"
                className="text-sm font-bold text-white flex flex-wrap items-center gap-2"
              >
                <span>30-Day Auto-Cleanup</span>
                <span
                  className={`text-xs font-mono font-semibold ${
                    cleanupSettings.enabled ? 'text-emerald-400' : 'text-slate-400'
                  }`}
                >
                  · {cleanupSettings.enabled ? 'Enabled' : 'Disabled (Opt-In)'}
                </span>
              </h3>
              <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">
                Automatically {cleanupSettings.action === 'archive' ? 'archives' : 'deletes'}{' '}
                sessions older than <strong className="text-slate-200 font-mono">30 days</strong>{' '}
                when enabled to keep browser <code className="font-mono text-slate-300">localStorage</code>{' '}
                fast and compact.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 self-end sm:self-center shrink-0">
            <span className="text-xs font-medium text-slate-300">
              {cleanupSettings.enabled ? 'Active' : 'Off'}
            </span>
            <button
              id="auto-cleanup-toggle"
              type="button"
              role="switch"
              aria-checked={cleanupSettings.enabled}
              aria-label="Enable automatic 30-day history cleanup"
              onClick={handleToggleAutoCleanup}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                cleanupSettings.enabled ? 'bg-emerald-500' : 'bg-slate-800'
              }`}
            >
              <span
                aria-hidden="true"
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                  cleanupSettings.enabled ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>
        </div>

        {/* Cleanup Policy Controls & Storage Readout */}
        <div className="pt-3 border-t border-slate-800/80 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-slate-400 font-medium">Action for &gt;30-day sessions:</span>
            <div
              role="group"
              aria-label="Auto-cleanup action for sessions older than 30 days"
              className="flex items-center p-0.5 bg-slate-950 border border-slate-800 rounded-xl"
            >
              <button
                id="cleanup-action-archive"
                type="button"
                onClick={() => handleChangeCleanupAction('archive')}
                className={`px-3 py-1 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                  cleanupSettings.action === 'archive'
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Archive className="w-3.5 h-3.5" />
                <span>Archive</span>
              </button>
              <button
                id="cleanup-action-delete"
                type="button"
                onClick={() => handleChangeCleanupAction('delete')}
                className={`px-3 py-1 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                  cleanupSettings.action === 'delete'
                    ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 font-mono tabular-nums text-[11px] text-slate-400">
            <span>Active storage: {formatBytes(storageMetrics.activeBytes)}</span>
            <span aria-hidden="true">·</span>
            <span className={storageMetrics.staleCount > 0 ? 'text-amber-400' : 'text-slate-400'}>
              &gt;30d sessions: {storageMetrics.staleCount}
            </span>
            {archivedEntries.length > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-cyan-400">
                  Archived: {archivedEntries.length} ({formatBytes(storageMetrics.archiveBytes)})
                </span>
              </>
            )}

            {cleanupSettings.enabled && storageMetrics.staleCount > 0 && (
              <button
                id="run-auto-cleanup-now-btn"
                type="button"
                onClick={handleManualCleanupNow}
                className="px-2.5 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-sans font-bold text-[11px] transition-colors whitespace-nowrap cursor-pointer"
              >
                Clean Up Now ({storageMetrics.staleCount})
              </button>
            )}

            {archivedEntries.length > 0 && (
              <button
                id="toggle-archive-drawer-btn"
                type="button"
                onClick={() => setShowArchiveDrawer((prev) => !prev)}
                className="px-2.5 py-1 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-800 text-slate-200 font-sans font-semibold text-[11px] inline-flex items-center gap-1 transition-colors whitespace-nowrap cursor-pointer"
              >
                <span>{showArchiveDrawer ? 'Hide Archive' : `View Archive (${archivedEntries.length})`}</span>
                {showArchiveDrawer ? (
                  <ChevronUp className="w-3 h-3" />
                ) : (
                  <ChevronDown className="w-3 h-3" />
                )}
              </button>
            )}
          </div>
        </div>

        {cleanupFeedback && (
          <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-950/90 border border-slate-800 text-xs text-slate-300">
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span>{cleanupFeedback}</span>
            </span>
            <button
              type="button"
              aria-label="Dismiss cleanup notice"
              onClick={() => setCleanupFeedback(null)}
              className="text-slate-500 hover:text-slate-300 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Archived Sessions Drawer */}
        {showArchiveDrawer && archivedEntries.length > 0 && (
          <div
            id="history-archive-drawer"
            className="pt-3 border-t border-slate-800 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-slate-200 flex items-center gap-1.5">
                <Archive className="w-3.5 h-3.5 text-cyan-400" />
                <span>Archived Sessions (&gt;30 Days Old)</span>
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleExportArchiveJson}
                  className="px-2.5 py-1 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-800 text-[11px] font-semibold text-emerald-400 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3 h-3" />
                  <span>Export Archive JSON</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    clearArchivedHistoryLog();
                    setArchivedEntries([]);
                    setShowArchiveDrawer(false);
                    setStorageMetrics(getHistoryStorageMetrics());
                    setCleanupFeedback('Archived sessions purged from localStorage.');
                  }}
                  className="px-2.5 py-1 rounded-lg bg-slate-950 hover:bg-rose-950/40 border border-slate-800 hover:border-rose-700/60 text-[11px] font-semibold text-slate-400 hover:text-rose-400 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>Purge Archive</span>
                </button>
              </div>
            </div>

            <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
              {archivedEntries.map((item) => (
                <div
                  key={item.id}
                  className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800/90 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0 flex items-center gap-2">
                    <span
                      className={`font-mono uppercase text-[10px] font-bold ${
                        item.operation === 'encode' ? 'text-emerald-400' : 'text-cyan-400'
                      }`}
                    >
                      {item.operation}
                    </span>
                    <span className="text-slate-200 font-medium truncate max-w-[220px]" title={item.fileName}>
                      {item.fileName}
                    </span>
                    <span className="text-[11px] font-mono tabular-nums text-slate-500">
                      {formatTimestamp(item.timestamp)}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const res = restoreArchivedEntry(item.id);
                      setEntries(res.activeEntries);
                      setArchivedEntries(res.archivedEntries);
                      setStorageMetrics(getHistoryStorageMetrics());
                    }}
                    className="px-2 py-1 rounded-md bg-slate-900 hover:bg-slate-800 border border-slate-800 text-[11px] font-semibold text-slate-300 hover:text-white cursor-pointer whitespace-nowrap"
                  >
                    Restore
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Filters & Date Range Toolbar */}
      <div
        id="history-filter-toolbar"
        className="bg-slate-900/60 border border-slate-800 rounded-2xl p-4 space-y-3.5"
      >
        {/* Row 1: Operation, Media, Encryption, Search */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {/* Operation Type Filter */}
            <div
              role="group"
              aria-label="Filter by operation type"
              className="flex items-center p-1 bg-slate-950 border border-slate-800 rounded-xl"
            >
              {(['all', 'encode', 'decode'] as const).map((op) => (
                <button
                  key={op}
                  type="button"
                  onClick={() => setOpFilter(op)}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold capitalize transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    opFilter === op
                      ? 'bg-emerald-500 text-slate-950 font-bold'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {op === 'all' ? 'All Ops' : op}
                </button>
              ))}
            </div>

            {/* Media Type Filter */}
            <div
              role="group"
              aria-label="Filter by media type"
              className="flex items-center p-1 bg-slate-950 border border-slate-800 rounded-xl"
            >
              {(['all', 'image', 'video', 'audio', 'document'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMediaFilter(m)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold capitalize transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    mediaFilter === m
                      ? 'bg-slate-800 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {m === 'all' ? 'All Media' : m}
                </button>
              ))}
            </div>

            {/* Encryption Status Filter */}
            <div
              role="group"
              aria-label="Filter by encryption mode"
              className="flex items-center p-1 bg-slate-950 border border-slate-800 rounded-xl"
            >
              {(
                [
                  { id: 'all', label: 'All Security' },
                  { id: 'encrypted', label: 'Encrypted' },
                  { id: 'plaintext', label: 'Plaintext' },
                ] as const
              ).map((sec) => (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => setEncryptionFilter(sec.id)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    encryptionFilter === sec.id
                      ? 'bg-slate-800 text-emerald-400'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {sec.label}
                </button>
              ))}
            </div>
          </div>

          {/* Search Input */}
          <div className="relative w-full lg:w-64 shrink-0">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              id="history-search-input"
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search file, method, details..."
              className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-100 placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
            />
          </div>
        </div>

        {/* Row 2: Date Range Filter & Sort Order */}
        <div className="pt-3 border-t border-slate-800/80 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-xs font-semibold text-slate-400 inline-flex items-center gap-1.5 whitespace-nowrap">
              <Calendar className="w-3.5 h-3.5 text-emerald-400" />
              <span>Date Range</span>
            </span>

            <div
              role="group"
              aria-label="Filter by date range"
              className="flex flex-wrap items-center p-1 bg-slate-950 border border-slate-800 rounded-xl"
            >
              {(
                [
                  { id: 'all', label: 'Any Time' },
                  { id: 'today', label: 'Today' },
                  { id: '7d', label: 'Last 7 Days' },
                  { id: '30d', label: 'Last 30 Days' },
                  { id: 'custom', label: 'Custom' },
                ] as const
              ).map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => setDatePreset(preset.id)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    datePreset === preset.id
                      ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            {datePreset === 'custom' && (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <label className="inline-flex items-center gap-1.5 text-slate-400">
                  <span>From</span>
                  <input
                    id="history-date-from"
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800 text-xs font-mono tabular-nums text-slate-100 focus:border-emerald-500 focus:outline-none"
                  />
                </label>
                <label className="inline-flex items-center gap-1.5 text-slate-400">
                  <span>To</span>
                  <input
                    id="history-date-to"
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800 text-xs font-mono tabular-nums text-slate-100 focus:border-emerald-500 focus:outline-none"
                  />
                </label>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between lg:justify-end gap-3 text-xs">
            <span className="font-mono tabular-nums text-slate-400 whitespace-nowrap">
              Showing <strong className="text-slate-200">{filteredEntries.length}</strong> of{' '}
              {entries.length}
            </span>

            <select
              aria-label="Sort history entries"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOrder)}
              className="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-200 focus:border-emerald-500 focus:outline-none cursor-pointer"
            >
              <option value="newest">Newest First</option>
              <option value="oldest">Oldest First</option>
              <option value="largest">Largest Payload</option>
            </select>

            {hasActiveFilters && (
              <button
                id="reset-history-filters-btn"
                type="button"
                onClick={resetAllFilters}
                className="px-2.5 py-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-800 text-xs font-semibold text-emerald-400 inline-flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset Filters</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* History Entries List */}
      {filteredEntries.length === 0 ? (
        <div className="p-10 text-center bg-slate-900/50 border border-slate-800 rounded-2xl space-y-4">
          <History className="w-9 h-9 text-slate-600 mx-auto" />
          <div className="space-y-1">
            <h3 className="text-sm font-bold text-slate-200">
              {entries.length === 0
                ? 'No encoding or decoding sessions recorded yet'
                : 'No sessions match your current filters'}
            </h3>
            <p className="text-xs text-slate-400 max-w-md mx-auto">
              {entries.length === 0
                ? 'Complete an encode or extract operation in any carrier studio to see its metadata logged here.'
                : 'Try adjusting the operation type, date range, or search query.'}
            </p>
          </div>
          {entries.length === 0 ? (
            <button
              type="button"
              onClick={() => onOpenStudio('image', 'encode')}
              className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <span>Open Image Studio</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={resetAllFilters}
              className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 font-semibold text-xs inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5 text-emerald-400" />
              <span>Reset All Filters</span>
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredEntries.map((entry) => {
            const mediaInfo = MEDIA_META[entry.mediaType];
            const MediaIcon = mediaInfo.icon;

            return (
              <div
                key={entry.id}
                className="p-4 rounded-xl bg-slate-900/80 border border-slate-800 hover:border-slate-700 transition-colors space-y-3"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start sm:items-center gap-3.5 min-w-0">
                    <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 shrink-0">
                      <MediaIcon className={`w-4 h-4 ${mediaInfo.color}`} />
                    </div>

                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`text-xs font-bold uppercase tracking-wide inline-flex items-center gap-1 ${
                            entry.operation === 'encode' ? 'text-emerald-400' : 'text-cyan-400'
                          }`}
                        >
                          {entry.operation === 'encode' ? (
                            <Lock className="w-3 h-3" />
                          ) : (
                            <Eye className="w-3 h-3" />
                          )}
                          {entry.operation}
                        </span>
                        <span className="text-slate-600" aria-hidden="true">·</span>
                        <span className="text-xs font-semibold text-white truncate max-w-[260px]" title={entry.fileName}>
                          {entry.fileName}
                        </span>
                        <span className="text-slate-600" aria-hidden="true">·</span>
                        <span className="text-xs font-mono text-slate-400">{mediaInfo.label}</span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-slate-400 tabular-nums">
                        <span>{entry.method}</span>
                        <span aria-hidden="true">·</span>
                        <span className={entry.isEncrypted ? 'text-emerald-400' : 'text-amber-400'}>
                          {entry.isEncrypted ? 'AES-256-GCM' : 'Plaintext'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>Payload {formatBytes(entry.payloadBytes)}</span>
                        {entry.carrierSizeBytes !== undefined && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>Carrier {formatBytes(entry.carrierSizeBytes)}</span>
                          </>
                        )}
                        {entry.details && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-slate-300">{entry.details}</span>
                          </>
                        )}
                        {entry.entropyMetrics?.lsbEntropyBits !== undefined && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-cyan-300">
                              H1 {entry.entropyMetrics.lsbEntropyBits.toFixed(4)} b/bit
                            </span>
                          </>
                        )}
                        {entry.entropyMetrics?.stegoQualityScore !== undefined && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-emerald-300">
                              Quality {entry.entropyMetrics.stegoQualityScore}/100
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2.5 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-800/80">
                    <span className="text-[11px] font-mono tabular-nums text-slate-500">
                      {formatTimestamp(entry.timestamp)}
                    </span>

                    <button
                      id={`download-audit-pdf-${entry.id}`}
                      type="button"
                      onClick={() => downloadOperationAuditPdf(entry)}
                      className="px-2.5 py-1 rounded-lg bg-cyan-500/10 hover:bg-cyan-500/20 border border-cyan-500/30 text-[11px] font-semibold text-cyan-300 inline-flex items-center gap-1 transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <FileDown className="w-3 h-3" />
                      <span>Audit PDF</span>
                    </button>

                    {(entry.originalSha256 || entry.processedSha256) && (
                      <button
                        type="button"
                        onClick={() => handleOpenVerifyModal(entry)}
                        className="px-2.5 py-1 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 text-[11px] font-semibold text-emerald-300 inline-flex items-center gap-1 transition-colors whitespace-nowrap cursor-pointer"
                      >
                        <Fingerprint className="w-3 h-3" />
                        <span>Verify Integrity</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => onOpenStudio(entry.mediaType, entry.operation)}
                      className="px-2.5 py-1 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-800 text-[11px] font-semibold text-slate-300 hover:text-white transition-colors whitespace-nowrap cursor-pointer"
                    >
                      Open Studio
                    </button>

                    <button
                      type="button"
                      aria-label={`Delete history entry for ${entry.fileName}`}
                      onClick={() => setEntries(removeHistoryEntry(entry.id))}
                      className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-slate-950 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* SHA-256 Integrity Digest Strip */}
                {(entry.originalSha256 || entry.processedSha256) && (
                  <div className="pt-2.5 border-t border-slate-800/80 grid grid-cols-1 md:grid-cols-2 gap-2 text-[11px] font-mono tabular-nums">
                    {entry.originalSha256 && (
                      <div className="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800/90 flex items-center justify-between gap-2 min-w-0">
                        <div className="min-w-0 flex items-center gap-1.5">
                          <span className="font-sans text-[10px] text-slate-400 shrink-0">
                            Original SHA-256:
                          </span>
                          <span
                            className="text-slate-300 truncate"
                            title={entry.originalSha256}
                          >
                            {entry.originalSha256}
                          </span>
                        </div>
                        <button
                          type="button"
                          aria-label={`Copy original SHA-256 for ${entry.fileName}`}
                          onClick={() =>
                            entry.originalSha256 &&
                            handleCopyHash(entry.originalSha256, `${entry.id}:orig`)
                          }
                          className="p-1 rounded text-slate-400 hover:text-emerald-400 shrink-0 cursor-pointer"
                        >
                          {copiedHashKey === `${entry.id}:orig` ? (
                            <Check className="w-3 h-3 text-emerald-400" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                        </button>
                      </div>
                    )}

                    {entry.processedSha256 && (
                      <div className="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800/90 flex items-center justify-between gap-2 min-w-0">
                        <div className="min-w-0 flex items-center gap-1.5">
                          <span className="font-sans text-[10px] text-slate-400 shrink-0">
                            Processed SHA-256:
                          </span>
                          <span
                            className="text-emerald-300 truncate"
                            title={entry.processedSha256}
                          >
                            {entry.processedSha256}
                          </span>
                        </div>
                        <button
                          type="button"
                          aria-label={`Copy processed SHA-256 for ${entry.fileName}`}
                          onClick={() =>
                            entry.processedSha256 &&
                            handleCopyHash(entry.processedSha256, `${entry.id}:proc`)
                          }
                          className="p-1 rounded text-slate-400 hover:text-emerald-400 shrink-0 cursor-pointer"
                        >
                          {copiedHashKey === `${entry.id}:proc` ? (
                            <Check className="w-3 h-3 text-emerald-400" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
