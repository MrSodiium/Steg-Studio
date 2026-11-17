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
  X
} from 'lucide-react';
import { HistoryLogEntry, HistoryOperation, MediaType } from '../types';
import {
  getHistoryLog,
  removeHistoryEntry,
  clearHistoryLog,
  HISTORY_UPDATED_EVENT
} from '../utils/historyLog';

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

export const HistoryLog: React.FC<HistoryLogProps> = ({ onOpenStudio }) => {
  const [entries, setEntries] = useState<HistoryLogEntry[]>(() => getHistoryLog());
  const [opFilter, setOpFilter] = useState<'all' | HistoryOperation>('all');
  const [mediaFilter, setMediaFilter] = useState<'all' | MediaType>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [confirmClear, setConfirmClear] = useState<boolean>(false);

  useEffect(() => {
    const sync = () => setEntries(getHistoryLog());
    window.addEventListener(HISTORY_UPDATED_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(HISTORY_UPDATED_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return entries.filter((entry) => {
      if (opFilter !== 'all' && entry.operation !== opFilter) return false;
      if (mediaFilter !== 'all' && entry.mediaType !== mediaFilter) return false;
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
  }, [entries, opFilter, mediaFilter, searchQuery]);

  const stats = useMemo(() => {
    const encoded = entries.filter((e) => e.operation === 'encode').length;
    const decoded = entries.filter((e) => e.operation === 'decode').length;
    const encrypted = entries.filter((e) => e.isEncrypted).length;
    return { total: entries.length, encoded, decoded, encrypted };
  }, [entries]);

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(entries, null, 2)], {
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
            Tracks metadata of completed encoding and decoding sessions locally in your browser.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {entries.length > 0 && (
            <>
              <button
                type="button"
                onClick={handleExportJson}
                className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-emerald-400" />
                <span>Export JSON</span>
              </button>

              {!confirmClear ? (
                <button
                  type="button"
                  onClick={() => setConfirmClear(true)}
                  className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-rose-950/40 border border-slate-800 hover:border-rose-800/60 text-xs font-semibold text-slate-300 hover:text-rose-400 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Clear History</span>
                </button>
              ) : (
                <div className="flex items-center gap-1.5 bg-rose-950/30 border border-rose-800/60 rounded-xl px-2.5 py-1">
                  <span className="text-[11px] text-rose-300 font-medium">Clear all?</span>
                  <button
                    type="button"
                    onClick={() => {
                      clearHistoryLog();
                      setEntries([]);
                      setConfirmClear(false);
                    }}
                    className="px-2 py-1 rounded-lg bg-rose-500 hover:bg-rose-400 text-slate-950 text-[11px] font-bold cursor-pointer"
                  >
                    Confirm
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClear(false)}
                    className="p-1 text-slate-400 hover:text-white cursor-pointer"
                    aria-label="Cancel clear history"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>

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

      {/* Filters & Search */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-slate-900/60 border border-slate-800 rounded-2xl p-3.5">
        <div className="flex flex-wrap items-center gap-2">
          {/* Operation Filter */}
          <div className="flex items-center p-1 bg-slate-950 border border-slate-800 rounded-xl">
            {(['all', 'encode', 'decode'] as const).map((op) => (
              <button
                key={op}
                type="button"
                onClick={() => setOpFilter(op)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold capitalize transition-colors cursor-pointer ${
                  opFilter === op
                    ? 'bg-emerald-500 text-slate-950 font-bold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {op === 'all' ? 'All Ops' : op}
              </button>
            ))}
          </div>

          {/* Media Filter */}
          <div className="flex items-center p-1 bg-slate-950 border border-slate-800 rounded-xl">
            {(['all', 'image', 'video', 'audio', 'document'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMediaFilter(m)}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold capitalize transition-colors cursor-pointer ${
                  mediaFilter === m
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {m === 'all' ? 'All Media' : m}
              </button>
            ))}
          </div>
        </div>

        {/* Search Input */}
        <div className="relative w-full lg:w-64">
          <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter by file or method..."
            className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-100 placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
          />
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
                : 'Try clearing your search query or switching filters.'}
            </p>
          </div>
          {entries.length === 0 && (
            <button
              type="button"
              onClick={() => onOpenStudio('image', 'encode')}
              className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <span>Open Image Studio</span>
              <ArrowRight className="w-3.5 h-3.5" />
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
                className="p-4 rounded-xl bg-slate-900/80 border border-slate-800 hover:border-slate-700 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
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
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-800/80">
                  <span className="text-[11px] font-mono tabular-nums text-slate-500">
                    {formatTimestamp(entry.timestamp)}
                  </span>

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
            );
          })}
        </div>
      )}
    </div>
  );
};
