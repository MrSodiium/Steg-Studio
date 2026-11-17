import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  ScanEye,
  FileImage,
  Video,
  Music,
  FileText,
  AlertTriangle,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Layers,
  Flame,
  Download,
  Grid3X3
} from 'lucide-react';
import { analyzeImage, analyzeAudio, analyzeVideo, analyzeDocument } from '../utils/steganalysis';
import { SteganalysisReport, EntropyHeatmapData } from '../types';

type HeatmapViewMode = 'overlay' | 'pure' | 'compare';

interface HoveredCellInfo {
  col: number;
  row: number;
  x: number;
  y: number;
  width: number;
  height: number;
  entropy: number;
}

const COLOR_STOPS: Array<{ t: number; rgb: [number, number, number] }> = [
  { t: 0.0, rgb: [15, 23, 42] },     // #0f172a deep slate
  { t: 0.45, rgb: [2, 132, 199] },   // #0284c7 cobalt
  { t: 0.72, rgb: [6, 182, 212] },   // #06b6d4 cyan
  { t: 0.88, rgb: [245, 158, 11] },  // #f59e0b amber
  { t: 0.97, rgb: [239, 68, 68] },   // #ef4444 crimson
];

function entropyToRgb(value: number): [number, number, number] {
  const v = Math.max(0, Math.min(1, value));
  for (let i = 0; i < COLOR_STOPS.length - 1; i++) {
    const curr = COLOR_STOPS[i];
    const next = COLOR_STOPS[i + 1];
    if (v <= next.t) {
      const span = Math.max(0.0001, next.t - curr.t);
      const local = Math.max(0, Math.min(1, (v - curr.t) / span));
      return [
        Math.round(curr.rgb[0] + (next.rgb[0] - curr.rgb[0]) * local),
        Math.round(curr.rgb[1] + (next.rgb[1] - curr.rgb[1]) * local),
        Math.round(curr.rgb[2] + (next.rgb[2] - curr.rgb[2]) * local),
      ];
    }
  }
  return COLOR_STOPS[COLOR_STOPS.length - 1].rgb;
}

function classifyBlockEntropy(entropy: number): { label: string; textClass: string } {
  if (entropy >= 0.92) return { label: 'High Entropy', textClass: 'text-rose-400' };
  if (entropy >= 0.78) return { label: 'Elevated', textClass: 'text-amber-400' };
  return { label: 'Natural', textClass: 'text-cyan-400' };
}

interface EntropyHeatmapPanelProps {
  heatmap: EntropyHeatmapData;
  sourceUrl: string | null;
  lsbArtifactUrl?: string;
  fileName: string;
}

const EntropyHeatmapPanel: React.FC<EntropyHeatmapPanelProps> = ({
  heatmap,
  sourceUrl,
  lsbArtifactUrl,
  fileName,
}) => {
  const [viewMode, setViewMode] = useState<HeatmapViewMode>('overlay');
  const [overlayOpacity, setOverlayOpacity] = useState<number>(65);
  const [highEntropyOnly, setHighEntropyOnly] = useState<boolean>(false);
  const [showGrid, setShowGrid] = useState<boolean>(true);
  const [hoveredCell, setHoveredCell] = useState<HoveredCellInfo | null>(null);
  const [loadedSourceImg, setLoadedSourceImg] = useState<HTMLImageElement | null>(null);

  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Load source image element for crisp canvas compositing
  useEffect(() => {
    if (!sourceUrl) {
      setLoadedSourceImg(null);
      return;
    }
    let cancelled = false;
    const img = new Image();
    img.onload = () => {
      if (!cancelled) setLoadedSourceImg(img);
    };
    img.onerror = () => {
      if (!cancelled) setLoadedSourceImg(null);
    };
    img.src = sourceUrl;
    return () => {
      cancelled = true;
    };
  }, [sourceUrl]);

  // Render heatmap canvas whenever parameters or hover state change
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const targetW = Math.min(860, Math.max(320, heatmap.imageWidth));
    const targetH = Math.max(
      180,
      Math.round(targetW * (heatmap.imageHeight / Math.max(1, heatmap.imageWidth)))
    );

    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    ctx.clearRect(0, 0, targetW, targetH);

    // Draw base background
    const shouldCompositeSource = viewMode !== 'pure' && loadedSourceImg;
    if (shouldCompositeSource && loadedSourceImg) {
      ctx.drawImage(loadedSourceImg, 0, 0, targetW, targetH);
    } else {
      ctx.fillStyle = '#020617';
      ctx.fillRect(0, 0, targetW, targetH);
    }

    const cellW = targetW / heatmap.cols;
    const cellH = targetH / heatmap.rows;
    const baseAlpha = viewMode === 'pure' ? 0.96 : overlayOpacity / 100;

    for (let row = 0; row < heatmap.rows; row++) {
      const y = row * cellH;
      for (let col = 0; col < heatmap.cols; col++) {
        const x = col * cellW;
        const val = heatmap.values[row * heatmap.cols + col] ?? 0;

        if (highEntropyOnly && val < 0.92) {
          if (viewMode === 'pure') {
            ctx.fillStyle = 'rgba(15, 23, 42, 0.35)';
            ctx.fillRect(x, y, Math.ceil(cellW), Math.ceil(cellH));
          }
          continue;
        }

        const [r, g, b] = entropyToRgb(val);
        // Scale alpha slightly by entropy intensity when filtering or overlaying
        const cellAlpha =
          viewMode === 'pure'
            ? baseAlpha
            : highEntropyOnly
            ? Math.min(0.92, baseAlpha + 0.15)
            : baseAlpha * (0.35 + 0.65 * Math.pow(val, 1.4));

        ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${cellAlpha.toFixed(3)})`;
        ctx.fillRect(x, y, Math.ceil(cellW), Math.ceil(cellH));
      }
    }

    if (showGrid) {
      ctx.strokeStyle =
        viewMode === 'pure' ? 'rgba(15, 23, 42, 0.55)' : 'rgba(226, 232, 240, 0.14)';
      ctx.lineWidth = 1;
      for (let col = 1; col < heatmap.cols; col++) {
        const gx = Math.round(col * cellW) + 0.5;
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, targetH);
        ctx.stroke();
      }
      for (let row = 1; row < heatmap.rows; row++) {
        const gy = Math.round(row * cellH) + 0.5;
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(targetW, gy);
        ctx.stroke();
      }
    }

    if (hoveredCell) {
      const hx = hoveredCell.col * cellW;
      const hy = hoveredCell.row * cellH;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.strokeRect(hx + 1, hy + 1, Math.max(2, cellW - 2), Math.max(2, cellH - 2));
    }
  }, [heatmap, loadedSourceImg, viewMode, overlayOpacity, highEntropyOnly, showGrid, hoveredCell]);

  const handleCanvasMouseMove = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const relX = Math.max(0, Math.min(0.9999, (e.clientX - rect.left) / rect.width));
      const relY = Math.max(0, Math.min(0.9999, (e.clientY - rect.top) / rect.height));
      const col = Math.floor(relX * heatmap.cols);
      const row = Math.floor(relY * heatmap.rows);
      const entropy = heatmap.values[row * heatmap.cols + col] ?? 0;

      setHoveredCell({
        col,
        row,
        x: Math.round(col * heatmap.blockWidth),
        y: Math.round(row * heatmap.blockHeight),
        width: Math.round(heatmap.blockWidth),
        height: Math.round(heatmap.blockHeight),
        entropy,
      });
    },
    [heatmap]
  );

  const handleExportHeatmap = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const baseName = fileName.replace(/\.[^/.]+$/, '').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 36);
    const link = document.createElement('a');
    link.href = canvas.toDataURL('image/png');
    link.download = `entropy_heatmap_${baseName || 'image'}_${Date.now()}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const hoveredClassification = hoveredCell ? classifyBlockEntropy(hoveredCell.entropy) : null;

  return (
    <div id="spatial-entropy-heatmap" className="p-4 sm:p-5 rounded-xl bg-slate-950 border border-slate-800 space-y-4">
      {/* Header & View Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-white">
            <Flame className="w-4 h-4 text-amber-400 shrink-0" />
            <span>Spatial LSB Entropy Heatmap</span>
            <span className="text-[11px] font-mono text-slate-400 font-normal">
              ({heatmap.cols}×{heatmap.rows} grid)
            </span>
          </div>
          <p className="text-[11px] text-slate-400 mt-0.5">
            Highlights regional 2-bit LSB randomness. Hot amber and crimson blocks (≥ 0.92 bits) isolate modified steganographic regions.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {/* Segmented View Mode */}
          <div
            role="tablist"
            aria-label="Heatmap display mode"
            className="flex items-center p-0.5 bg-slate-900 border border-slate-800 rounded-lg"
          >
            {(
              [
                { id: 'overlay', label: 'Overlay' },
                { id: 'pure', label: 'Thermal Map' },
                ...(lsbArtifactUrl ? [{ id: 'compare', label: 'Side-by-Side' }] : []),
              ] as Array<{ id: HeatmapViewMode; label: string }>
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={viewMode === tab.id}
                onClick={() => setViewMode(tab.id)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  viewMode === tab.id
                    ? 'bg-cyan-500 text-slate-950 font-bold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setHighEntropyOnly((prev) => !prev)}
            className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              highEntropyOnly
                ? 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700'
            }`}
          >
            High-Entropy Only (≥0.92)
          </button>

          <button
            type="button"
            onClick={() => setShowGrid((prev) => !prev)}
            title="Toggle block grid lines"
            className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              showGrid
                ? 'bg-slate-800 border-slate-700 text-slate-100'
                : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
            }`}
          >
            <Grid3X3 className="w-3.5 h-3.5" />
            <span>Grid</span>
          </button>

          <button
            type="button"
            onClick={handleExportHeatmap}
            className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-[11px] font-semibold text-cyan-400 inline-flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export PNG</span>
          </button>
        </div>
      </div>

      {/* Overlay Opacity Slider (when composited over source image) */}
      {viewMode !== 'pure' && (
        <div className="flex items-center gap-3 text-[11px] text-slate-400">
          <label htmlFor="heatmap-opacity-slider" className="font-medium whitespace-nowrap">
            Heatmap Opacity
          </label>
          <input
            id="heatmap-opacity-slider"
            type="range"
            min={20}
            max={100}
            step={5}
            value={overlayOpacity}
            onChange={(e) => setOverlayOpacity(Number(e.target.value))}
            className="w-36 sm:w-48 accent-cyan-400 cursor-pointer"
          />
          <span className="font-mono tabular-nums text-slate-200 w-9">{overlayOpacity}%</span>
        </div>
      )}

      {/* Visualization Canvas Stage */}
      <div
        className={`grid gap-4 ${
          viewMode === 'compare' && lsbArtifactUrl ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1'
        }`}
      >
        <div className="space-y-2">
          <div className="relative rounded-lg border border-slate-800 bg-black overflow-hidden flex items-center justify-center">
            <canvas
              ref={canvasRef}
              onMouseMove={handleCanvasMouseMove}
              onMouseLeave={() => setHoveredCell(null)}
              className="max-h-80 w-auto max-w-full object-contain cursor-crosshair block"
            />
          </div>

          {/* Live Crosshair Probe Telemetry Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-slate-900/80 border border-slate-800/80 text-[11px] font-mono tabular-nums">
            {hoveredCell && hoveredClassification ? (
              <>
                <span className="text-slate-300">
                  Block [{hoveredCell.col + 1}, {hoveredCell.row + 1}] · Region ({hoveredCell.x}–
                  {Math.min(heatmap.imageWidth, hoveredCell.x + hoveredCell.width)}, {hoveredCell.y}–
                  {Math.min(heatmap.imageHeight, hoveredCell.y + hoveredCell.height)} px)
                </span>
                <span className="flex items-center gap-2">
                  <span className="text-slate-400">Local Entropy:</span>
                  <strong className="text-white">{hoveredCell.entropy.toFixed(4)} bits</strong>
                  <span aria-hidden="true">·</span>
                  <span className={`font-semibold ${hoveredClassification.textClass}`}>
                    {hoveredClassification.label}
                  </span>
                </span>
              </>
            ) : (
              <>
                <span className="text-slate-400">
                  Move cursor across heatmap to probe regional block entropy
                </span>
                <span className="text-slate-400">
                  Block size: {Math.round(heatmap.blockWidth)}×{Math.round(heatmap.blockHeight)} px
                </span>
              </>
            )}
          </div>
        </div>

        {viewMode === 'compare' && lsbArtifactUrl && (
          <div className="space-y-2">
            <div className="rounded-lg border border-slate-800 bg-black overflow-hidden flex items-center justify-center">
              <img
                src={lsbArtifactUrl}
                alt="LSB Bit-Plane 0 Map"
                referrerPolicy="no-referrer"
                className="max-h-80 w-auto max-w-full object-contain"
              />
            </div>
            <div className="px-3 py-2 rounded-lg bg-slate-900/80 border border-slate-800/80 text-[11px] font-mono text-slate-400 flex items-center justify-between">
              <span>Bit-Plane 0 (Raw RGB LSBs)</span>
              <span>{heatmap.imageWidth}×{heatmap.imageHeight} px</span>
            </div>
          </div>
        )}
      </div>

      {/* Calibrated Color Legend & Summary Metrics */}
      <div className="space-y-2 pt-1">
        <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-400">
          <span>0.00 Natural</span>
          <span>0.50 Moderate</span>
          <span>0.85 Elevated</span>
          <span className="text-rose-400 font-semibold">0.95+ High Entropy</span>
        </div>
        <div
          aria-hidden="true"
          className="h-2.5 w-full rounded-full border border-slate-800"
          style={{
            background:
              'linear-gradient(90deg, #0f172a 0%, #0284c7 45%, #06b6d4 72%, #f59e0b 88%, #ef4444 97%)',
          }}
        />
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-mono tabular-nums text-slate-400 pt-1">
          <span>
            Min: <strong className="text-slate-200">{heatmap.minEntropy.toFixed(4)}</strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Mean: <strong className="text-slate-200">{heatmap.meanEntropy.toFixed(4)}</strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Peak: <strong className={heatmap.maxEntropy >= 0.92 ? 'text-rose-400' : 'text-cyan-400'}>{heatmap.maxEntropy.toFixed(4)}</strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            High-Entropy Coverage:{' '}
            <strong className={heatmap.highEntropyCoverage > 5 ? 'text-amber-400' : 'text-emerald-400'}>
              {heatmap.highEntropyCoverage.toFixed(1)}%
            </strong>
          </span>
        </div>
      </div>

      {/* Peak High-Entropy Hotspots */}
      {heatmap.hotspots.length > 0 && (
        <div className="pt-2 border-t border-slate-800/80 space-y-1.5">
          <div className="text-[11px] font-semibold text-slate-300">
            Top High-Entropy Regions (≥ 0.92 bits)
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-[11px] font-mono tabular-nums">
            {heatmap.hotspots.slice(0, 3).map((spot, idx) => (
              <div
                key={`${spot.col}-${spot.row}`}
                className="px-2.5 py-1.5 rounded-lg bg-slate-900/70 border border-slate-800 flex items-center justify-between gap-2"
              >
                <span className="text-slate-300 truncate">
                  #{idx + 1} ({spot.x}px, {spot.y}px)
                </span>
                <span className="text-rose-400 font-bold shrink-0">
                  {spot.entropy.toFixed(4)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export const SteganalysisHub: React.FC = () => {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [pastedText, setPastedText] = useState<string>('');
  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [report, setReport] = useState<SteganalysisReport | null>(null);
  const [error, setError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const runAnalysisOnFile = async (file: File) => {
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }
    const nextUrl = URL.createObjectURL(file);
    setSelectedFile(file);
    setPreviewUrl(nextUrl);
    setIsAnalyzing(true);
    setError(null);
    setReport(null);

    try {
      const type = file.type.toLowerCase();
      const name = file.name.toLowerCase();

      if (type.startsWith('image/') || name.endsWith('.png') || name.endsWith('.jpg') || name.endsWith('.jpeg') || name.endsWith('.webp') || name.endsWith('.bmp')) {
        const img = new Image();
        img.onload = async () => {
          try {
            const rep = await analyzeImage(img, file.name, file.size);
            setReport(rep);
            setIsAnalyzing(false);
          } catch (e: unknown) {
            setError(e instanceof Error ? e.message : 'Failed to analyze image');
            setIsAnalyzing(false);
          }
        };
        img.onerror = () => {
          setError('Failed to load image for forensic rendering');
          setIsAnalyzing(false);
        };
        img.src = nextUrl;
      } else if (type.startsWith('audio/') || name.endsWith('.wav') || name.endsWith('.mp3') || name.endsWith('.ogg')) {
        const rep = await analyzeAudio(file, file.name);
        setReport(rep);
        setIsAnalyzing(false);
      } else if (type.startsWith('video/') || name.endsWith('.mp4') || name.endsWith('.webm') || name.endsWith('.avi')) {
        const rep = await analyzeVideo(file, file.name);
        setReport(rep);
        setIsAnalyzing(false);
      } else {
        // Document / PDF / Text
        const rep = await analyzeDocument(file, file.name);
        setReport(rep);
        setIsAnalyzing(false);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Forensic analysis failed.');
      setIsAnalyzing(false);
    }
  };

  const runAnalysisOnText = async () => {
    if (!pastedText.trim()) return;
    setIsAnalyzing(true);
    setError(null);
    setReport(null);
    try {
      const rep = await analyzeDocument(pastedText);
      setReport(rep);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Text analysis failed.');
    } finally {
      setIsAnalyzing(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6 animate-fadeIn">
      {/* Header */}
      <div className="text-center space-y-2">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-cyan-500/10 border border-cyan-500/20 text-cyan-400 text-xs font-semibold">
          <ScanEye className="w-4 h-4" />
          <span>Steganalysis & Digital Forensics Suite</span>
        </div>
        <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
          Universal Multi-Media Steganalysis Hub
        </h2>
        <p className="text-xs sm:text-sm text-slate-400 max-w-xl mx-auto">
          Scan images, videos, audio tracks, and documents for statistical anomalies,
          spatial entropy hotspots, χ² flattening, invisible Unicode markers, and trailing streams.
        </p>
      </div>

      {/* Input Selector Card */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-300">
            Upload Carrier or Paste Text
          </span>

          <div className="flex items-center gap-1.5 text-xs text-slate-400">
            <span className="flex items-center gap-1"><FileImage className="w-3.5 h-3.5 text-emerald-400" /> Images</span>
            <span>•</span>
            <span className="flex items-center gap-1"><Video className="w-3.5 h-3.5 text-violet-400" /> Video</span>
            <span>•</span>
            <span className="flex items-center gap-1"><Music className="w-3.5 h-3.5 text-cyan-400" /> Audio</span>
            <span>•</span>
            <span className="flex items-center gap-1"><FileText className="w-3.5 h-3.5 text-amber-400" /> Documents</span>
          </div>
        </div>

        {/* Upload Zone */}
        <div
          onClick={() => fileInputRef.current?.click()}
          className="border-2 border-dashed border-slate-700 hover:border-cyan-500/60 rounded-xl p-8 text-center cursor-pointer bg-slate-950/60 transition-colors group"
        >
          <input
            ref={fileInputRef}
            type="file"
            className="hidden"
            onChange={(e) => {
              if (e.target.files?.[0]) runAnalysisOnFile(e.target.files[0]);
            }}
          />
          <ScanEye className="w-10 h-10 text-cyan-400 mx-auto mb-3 group-hover:scale-110 transition-transform" />
          <p className="text-sm font-semibold text-slate-200">
            {selectedFile ? selectedFile.name : 'Select or drop any media file to begin steganalysis'}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Supports PNG, JPEG, WebP, MP4, WebM, WAV, MP3, PDF, DOCX, and TXT files
          </p>
        </div>

        {/* Text Paste Option for Quick Zero-Width Document Check */}
        <div className="space-y-2 pt-2 border-t border-slate-800/80">
          <div className="flex items-center justify-between text-xs">
            <label className="font-semibold text-slate-300">Or Paste Text to Inspect for Invisible Characters</label>
            <button
              type="button"
              onClick={runAnalysisOnText}
              disabled={!pastedText.trim() || isAnalyzing}
              className="px-3 py-1 rounded-md bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 text-slate-950 font-bold text-xs transition-all cursor-pointer"
            >
              Analyze Text
            </button>
          </div>
          <textarea
            rows={2}
            value={pastedText}
            onChange={(e) => setPastedText(e.target.value)}
            placeholder="Paste text directly here to scan for zero-width Unicode steganography..."
            className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs text-slate-200 focus:border-cyan-500 focus:outline-none"
          />
        </div>

        {isAnalyzing && (
          <div className="p-8 text-center space-y-3 bg-slate-950 rounded-xl border border-slate-800">
            <RefreshCw className="w-6 h-6 animate-spin mx-auto text-cyan-400" />
            <p className="text-xs text-slate-300 font-medium">
              Computing spatial block entropy, bit-planes, sample pairs, and cryptographic anomalies...
            </p>
          </div>
        )}

        {error && (
          <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}
      </div>

      {/* Forensic Report Output */}
      {report && (
        <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-6 animate-fadeIn">
          {/* Top Verdict Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-xl bg-slate-950 border border-slate-800">
            <div className="space-y-1">
              <span className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold block">
                Target: {report.fileName} ({(report.fileSize / 1024).toFixed(1)} KB)
              </span>
              <h3 className="text-lg font-bold text-white flex items-center gap-2">
                <span>Verdict:</span>
                <span
                  className={`${
                    report.overallRisk === 'high_probability'
                      ? 'text-rose-400'
                      : report.overallRisk === 'suspicious'
                      ? 'text-amber-400'
                      : 'text-emerald-400'
                  }`}
                >
                  {report.overallRisk === 'high_probability'
                    ? 'High Steganography Likelihood'
                    : report.overallRisk === 'suspicious'
                    ? 'Suspicious Anomalies Detected'
                    : 'Clean Natural Media'}
                </span>
              </h3>
            </div>

            <div className="flex items-center gap-4">
              <div className="text-right">
                <span className="text-[11px] text-slate-500 block">Risk Score</span>
                <span className="text-2xl font-mono tabular-nums font-bold text-white">
                  {report.riskScore} / 100
                </span>
              </div>

              <div
                className={`w-12 h-12 rounded-xl flex items-center justify-center border ${
                  report.overallRisk === 'high_probability'
                    ? 'bg-rose-500/10 border-rose-500/30 text-rose-400'
                    : report.overallRisk === 'suspicious'
                    ? 'bg-amber-500/10 border-amber-500/30 text-amber-400'
                    : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                }`}
              >
                {report.overallRisk === 'high_probability' ? (
                  <AlertTriangle className="w-6 h-6" />
                ) : report.overallRisk === 'suspicious' ? (
                  <AlertCircle className="w-6 h-6" />
                ) : (
                  <CheckCircle2 className="w-6 h-6" />
                )}
              </div>
            </div>
          </div>

          <p className="text-xs text-slate-300 leading-relaxed bg-slate-950/60 p-3.5 rounded-xl border border-slate-800/80">
            {report.summary}
          </p>

          {/* Spatial Entropy Heatmap for Images */}
          {report.entropyHeatmap && (
            <EntropyHeatmapPanel
              heatmap={report.entropyHeatmap}
              sourceUrl={previewUrl}
              lsbArtifactUrl={report.visualArtifactUrl}
              fileName={report.fileName}
            />
          )}

          {/* Visual Bit-Plane Map for Images (also displayed independently below unless already in Side-by-Side) */}
          {report.visualArtifactUrl && (
            <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-200 flex items-center gap-1.5">
                  <Layers className="w-4 h-4 text-cyan-400" />
                  LSB Bit-Plane 0 Visualization
                </span>
                <span className="text-[11px] text-slate-400 font-mono">Least Significant Bit Map</span>
              </div>
              <p className="text-[11px] text-slate-400">
                Natural images show faint organic outlines; encrypted steganography creates uniform static white noise.
              </p>
              <div className="max-h-60 overflow-hidden rounded-lg border border-slate-800 bg-black flex items-center justify-center p-2">
                <img
                  src={report.visualArtifactUrl}
                  alt="LSB Plane Map"
                  referrerPolicy="no-referrer"
                  className="max-h-56 object-contain"
                />
              </div>
            </div>
          )}

          {/* Metric Cards Grid */}
          <div className="space-y-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-300">
              Forensic Quantitative Metrics
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {report.metrics.map((metric, i) => (
                <div key={i} className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 text-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400 font-medium">{metric.name}</span>
                    <span
                      className={`text-[10px] px-1.5 py-0.5 rounded font-mono ${
                        metric.status === 'anomalous'
                          ? 'bg-rose-500/10 text-rose-400 border border-rose-500/30'
                          : metric.status === 'suspicious'
                          ? 'bg-amber-500/10 text-amber-400 border border-amber-500/30'
                          : 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30'
                      }`}
                    >
                      {metric.status}
                    </span>
                  </div>
                  <div className="font-mono tabular-nums font-bold text-sm text-slate-100">{metric.value}</div>
                  <p className="text-[11px] text-slate-500">{metric.description}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Detailed Findings */}
          {report.findings.length > 0 && (
            <div className="space-y-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-300">
                Detailed Forensic Findings
              </span>
              <div className="space-y-2">
                {report.findings.map((finding, idx) => (
                  <div
                    key={idx}
                    className={`p-3.5 rounded-xl border text-xs ${
                      finding.severity === 'danger'
                        ? 'bg-rose-950/20 border-rose-800/60 text-rose-300'
                        : finding.severity === 'warning'
                        ? 'bg-amber-950/20 border-amber-800/60 text-amber-300'
                        : 'bg-slate-950 border-slate-800 text-slate-300'
                    }`}
                  >
                    <strong className="block font-semibold mb-0.5">{finding.title}</strong>
                    <p className="text-[11px] opacity-90 leading-relaxed">{finding.detail}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

