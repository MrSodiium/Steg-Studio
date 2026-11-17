import React, { useEffect, useState } from 'react';
import {
  FileImage,
  Video as VideoIcon,
  FileText,
  FileCode,
  RefreshCw,
  X
} from 'lucide-react';

export type PreviewMediaKind = 'image' | 'video' | 'document' | 'auto';

export interface FilePreviewProps {
  /** Optional File object from an upload input or drag-and-drop */
  file?: File | null;
  /** Optional preview URL (DataURL or ObjectURL), useful when file is a preset or transferred image */
  src?: string | null;
  /** Media kind hint; 'auto' infers from file MIME/extension or defaults to 'image' when src is present */
  kind?: PreviewMediaKind;
  /** Override display file name */
  fileName?: string;
  /** Override file size in bytes */
  sizeBytes?: number;
  /** Override format label (e.g., 'PNG', 'MP4', 'PDF') */
  formatLabel?: string;
  /** Known image/video dimensions */
  width?: number;
  height?: number;
  /** Accent color theme matching the active studio */
  accent?: 'emerald' | 'violet' | 'amber' | 'cyan';
  /** Optional label shown above the preview card */
  heading?: string;
  /** Optional handler to replace the file */
  onReplace?: () => void;
  /** Optional handler to clear the selected file */
  onClear?: () => void;
  /** Compact mode hides the inline text snippet / video controls if needed */
  compact?: boolean;
}

function formatBytes(bytes?: number): string {
  if (bytes === undefined || Number.isNaN(bytes)) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '—';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return mins > 0 ? `${mins}:${secs.toString().padStart(2, '0')}` : `${seconds.toFixed(1)}s`;
}

function inferKind(file?: File | null, src?: string | null, hint: PreviewMediaKind = 'auto'): 'image' | 'video' | 'document' {
  if (hint !== 'auto') return hint;
  if (file) {
    const mime = file.type.toLowerCase();
    const name = file.name.toLowerCase();
    if (mime.startsWith('image/') || /\.(png|jpe?g|webp|bmp|gif|svg|avif|tiff?)$/.test(name)) {
      return 'image';
    }
    if (mime.startsWith('video/') || /\.(mp4|webm|avi|mov|mkv|m4v)$/.test(name)) {
      return 'video';
    }
    return 'document';
  }
  if (src) {
    if (src.startsWith('data:video/')) return 'video';
    return 'image';
  }
  return 'document';
}

const ACCENT_MAP = {
  emerald: {
    text: 'text-emerald-400',
    border: 'border-emerald-500/30',
    bg: 'bg-emerald-500/10',
  },
  violet: {
    text: 'text-violet-400',
    border: 'border-violet-500/30',
    bg: 'bg-violet-500/10',
  },
  amber: {
    text: 'text-amber-400',
    border: 'border-amber-500/30',
    bg: 'bg-amber-500/10',
  },
  cyan: {
    text: 'text-cyan-400',
    border: 'border-cyan-500/30',
    bg: 'bg-cyan-500/10',
  },
};

export const FilePreview: React.FC<FilePreviewProps> = ({
  file,
  src,
  kind = 'auto',
  fileName,
  sizeBytes,
  formatLabel,
  width,
  height,
  accent = 'emerald',
  heading,
  onReplace,
  onClear,
  compact = false,
}) => {
  const resolvedKind = inferKind(file, src, kind);
  const accentStyles = ACCENT_MAP[accent];

  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState<boolean>(false);
  const [mediaDims, setMediaDims] = useState<{ w?: number; h?: number }>({ w: width, h: height });
  const [videoDuration, setVideoDuration] = useState<number | null>(null);
  const [docSnippet, setDocSnippet] = useState<string | null>(null);

  // Sync explicit width/height props
  useEffect(() => {
    setMediaDims({ w: width, h: height });
  }, [width, height]);

  // Manage ObjectURL lifecycle for File objects when src is not supplied
  useEffect(() => {
    setImgFailed(false);
    setVideoDuration(null);
    setDocSnippet(null);

    if (src) {
      setObjectUrl(null);
      return;
    }

    if (file && (resolvedKind === 'image' || resolvedKind === 'video')) {
      const url = URL.createObjectURL(file);
      setObjectUrl(url);
      return () => {
        URL.revokeObjectURL(url);
      };
    }

    setObjectUrl(null);
  }, [file, src, resolvedKind]);

  // Read lightweight text snippet for plain-text documents
  useEffect(() => {
    if (resolvedKind !== 'document' || !file || compact) {
      setDocSnippet(null);
      return;
    }

    const name = file.name.toLowerCase();
    const mime = file.type.toLowerCase();
    const isReadableText =
      mime.startsWith('text/') ||
      /\.(txt|md|markdown|json|csv|xml|html?|js|ts|py|log)$/.test(name);

    if (!isReadableText) {
      setDocSnippet(null);
      return;
    }

    let cancelled = false;
    file
      .slice(0, 600)
      .text()
      .then((text) => {
        if (!cancelled) {
          setDocSnippet(text.trim() || '(Empty text file)');
        }
      })
      .catch(() => {
        if (!cancelled) setDocSnippet(null);
      });

    return () => {
      cancelled = true;
    };
  }, [file, resolvedKind, compact]);

  const activeUrl = src || objectUrl;
  if (!file && !activeUrl) return null;

  const displayName = fileName || file?.name || 'Carrier File';
  const displaySize = sizeBytes ?? file?.size;
  const extFromName = displayName.includes('.')
    ? displayName.split('.').pop()?.toUpperCase()
    : undefined;
  const displayFormat =
    formatLabel ||
    (file?.type ? file.type.split('/').pop()?.toUpperCase() : undefined) ||
    extFromName ||
    resolvedKind.toUpperCase();

  const effectiveWidth = mediaDims.w ?? width;
  const effectiveHeight = mediaDims.h ?? height;
  const modifiedDate = file?.lastModified
    ? new Date(file.lastModified).toLocaleDateString(undefined, {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      })
    : null;

  const handlePreviewActivate = (e: React.MouseEvent | React.KeyboardEvent) => {
    if (!onReplace) return;
    e.stopPropagation();
    onReplace();
  };

  return (
    <div
      data-testid="file-preview"
      role={onReplace ? 'button' : undefined}
      tabIndex={onReplace ? 0 : undefined}
      aria-label={onReplace ? `Click to add or replace ${resolvedKind} media` : undefined}
      onClick={handlePreviewActivate}
      onKeyDown={(e) => {
        if (onReplace && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          handlePreviewActivate(e);
        }
      }}
      className={`rounded-xl bg-slate-950/90 border border-slate-800 p-3.5 space-y-3 text-left transition-colors group ${
        onReplace
          ? 'cursor-pointer hover:border-slate-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/50'
          : ''
      }`}
    >
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className={`p-1.5 rounded-lg border ${accentStyles.bg} ${accentStyles.border} ${accentStyles.text} shrink-0`}>
            {resolvedKind === 'image' && <FileImage className="w-4 h-4" />}
            {resolvedKind === 'video' && <VideoIcon className="w-4 h-4" />}
            {resolvedKind === 'document' && (
              /\.(md|json|html?|xml|js|ts|py|csv)$/.test(displayName.toLowerCase()) ? (
                <FileCode className="w-4 h-4" />
              ) : (
                <FileText className="w-4 h-4" />
              )
            )}
          </div>
          <div className="min-w-0">
            {heading && (
              <div className="text-[11px] font-semibold text-slate-400 leading-none mb-0.5">
                {heading}
              </div>
            )}
            <div
              className="text-xs font-semibold text-slate-100 truncate"
              title={displayName}
            >
              {displayName}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {onReplace && (
            <span className="px-2.5 py-1 rounded-lg bg-slate-900 group-hover:bg-slate-800 border border-slate-700 text-[11px] font-semibold text-slate-300 group-hover:text-white inline-flex items-center gap-1 transition-colors whitespace-nowrap">
              <RefreshCw className="w-3 h-3" />
              <span>Add / Replace Media</span>
            </span>
          )}
          {onClear && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onClear();
              }}
              aria-label="Remove selected file"
              className="p-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-400 hover:text-rose-400 transition-colors cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Thumbnail / Media Preview */}
      {resolvedKind === 'image' && (
        <div className="relative rounded-lg border border-slate-800/90 bg-slate-900/60 overflow-hidden flex items-center justify-center max-h-52 min-h-[112px]">
          {activeUrl && !imgFailed ? (
            <img
              src={activeUrl}
              alt={`Thumbnail preview of ${displayName}`}
              referrerPolicy="no-referrer"
              onLoad={(e) => {
                const target = e.currentTarget;
                if (!effectiveWidth && target.naturalWidth) {
                  setMediaDims({ w: target.naturalWidth, h: target.naturalHeight });
                }
              }}
              onError={() => setImgFailed(true)}
              className="max-h-52 w-full object-contain select-none"
            />
          ) : (
            <div className="p-6 text-center space-y-1 text-slate-500">
              <FileImage className="w-7 h-7 mx-auto" />
              <span className="text-xs block">Image thumbnail unavailable</span>
            </div>
          )}
          {onReplace && (
            <div className="pointer-events-none absolute inset-x-0 bottom-0 py-1.5 px-3 bg-gradient-to-t from-slate-950/90 to-transparent text-[11px] text-slate-300 opacity-0 group-hover:opacity-100 transition-opacity text-center">
              Click preview to select or replace image
            </div>
          )}
        </div>
      )}

      {resolvedKind === 'video' && activeUrl && (
        <div className="rounded-lg border border-slate-800/90 bg-black overflow-hidden">
          <video
            src={activeUrl}
            controls={!compact}
            muted
            playsInline
            preload="metadata"
            onClick={(e) => e.stopPropagation()}
            onLoadedMetadata={(e) => {
              const v = e.currentTarget;
              if (v.videoWidth && v.videoHeight) {
                setMediaDims({ w: v.videoWidth, h: v.videoHeight });
              }
              if (Number.isFinite(v.duration)) {
                setVideoDuration(v.duration);
              }
            }}
            className="w-full max-h-48 bg-black"
          />
        </div>
      )}

      {resolvedKind === 'document' && (
        <div className="rounded-lg border border-slate-800/90 bg-slate-900/50 p-3 flex items-start gap-3 group-hover:border-slate-700 transition-colors">
          <div className={`w-11 h-12 rounded-lg border ${accentStyles.bg} ${accentStyles.border} flex flex-col items-center justify-center shrink-0`}>
            <FileText className={`w-4 h-4 ${accentStyles.text}`} />
            <span className={`text-[9px] font-mono font-bold mt-0.5 uppercase ${accentStyles.text}`}>
              {displayFormat.slice(0, 4)}
            </span>
          </div>
          <div className="min-w-0 flex-1 space-y-1">
            <div className="text-[11px] font-semibold text-slate-300">
              {docSnippet ? 'Document Text Excerpt' : 'Binary Document Carrier'}
            </div>
            {docSnippet ? (
              <p className="text-[11px] font-mono text-slate-400 line-clamp-3 whitespace-pre-wrap break-words">
                {docSnippet}
              </p>
            ) : (
              <p className="text-[11px] text-slate-500 leading-snug">
                Container file ready for EOF trailer steganography without altering rendered pages.
              </p>
            )}
          </div>
        </div>
      )}

      {/* Metadata Summary Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-1 text-[11px]">
        <div className="px-2.5 py-1.5 rounded-lg bg-slate-900/70 border border-slate-800/80">
          <span className="text-slate-500 block">Format</span>
          <span className="font-mono font-semibold text-slate-200 uppercase">{displayFormat}</span>
        </div>

        <div className="px-2.5 py-1.5 rounded-lg bg-slate-900/70 border border-slate-800/80">
          <span className="text-slate-500 block">File Size</span>
          <span className="font-mono font-semibold tabular-nums text-slate-200">
            {formatBytes(displaySize)}
          </span>
        </div>

        {resolvedKind === 'image' && (
          <div className="px-2.5 py-1.5 rounded-lg bg-slate-900/70 border border-slate-800/80 col-span-2 sm:col-span-1">
            <span className="text-slate-500 block">Resolution</span>
            <span className={`font-mono font-semibold tabular-nums ${accentStyles.text}`}>
              {effectiveWidth && effectiveHeight ? `${effectiveWidth} × ${effectiveHeight} px` : '—'}
            </span>
          </div>
        )}

        {resolvedKind === 'video' && (
          <div className="px-2.5 py-1.5 rounded-lg bg-slate-900/70 border border-slate-800/80 col-span-2 sm:col-span-1">
            <span className="text-slate-500 block">Stream Info</span>
            <span className={`font-mono font-semibold tabular-nums ${accentStyles.text}`}>
              {effectiveWidth && effectiveHeight
                ? `${effectiveWidth}×${effectiveHeight}${videoDuration ? ` · ${formatDuration(videoDuration)}` : ''}`
                : videoDuration
                ? formatDuration(videoDuration)
                : 'Ready'}
            </span>
          </div>
        )}

        {resolvedKind === 'document' && (
          <div className="px-2.5 py-1.5 rounded-lg bg-slate-900/70 border border-slate-800/80 col-span-2 sm:col-span-1">
            <span className="text-slate-500 block">{modifiedDate ? 'Modified' : 'Carrier Type'}</span>
            <span className={`font-mono font-semibold tabular-nums ${accentStyles.text}`}>
              {modifiedDate || 'Document'}
            </span>
          </div>
        )}
      </div>
    </div>
  );
};
