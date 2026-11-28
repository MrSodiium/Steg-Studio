import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Flame, Download, Grid3X3, Crosshair, Pin, PinOff } from 'lucide-react';
import { EntropyHeatmapData, EntropyRegionStats } from '../types';
import { getThemeCssVar, THEME_CHANGED_EVENT } from '../utils/theme';

type HeatmapViewMode = 'overlay' | 'pure' | 'compare';

interface HoverPointer {
  relX: number; // 0..1 within canvas
  relY: number; // 0..1 within canvas
}

const COLOR_STOPS: Array<{ t: number; rgb: [number, number, number] }> = [
  { t: 0.0, rgb: [15, 23, 42] },    // #0f172a deep slate
  { t: 0.45, rgb: [2, 132, 199] },  // #0284c7 cobalt
  { t: 0.72, rgb: [6, 182, 212] },  // #06b6d4 cyan
  { t: 0.88, rgb: [245, 158, 11] }, // #f59e0b amber
  { t: 0.97, rgb: [239, 68, 68] },  // #ef4444 crimson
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

function classifyChiSquare(chi: number): { label: string; textClass: string } {
  if (chi <= 0.35) return { label: 'LSB Flattened', textClass: 'text-rose-400' };
  if (chi <= 0.75) return { label: 'Moderately Flat', textClass: 'text-amber-400' };
  return { label: 'Natural Variance', textClass: 'text-emerald-400' };
}

interface EntropyHeatmapVisualizerProps {
  heatmap: EntropyHeatmapData;
  sourceUrl: string | null;
  lsbArtifactUrl?: string;
  fileName: string;
}

export const EntropyHeatmapVisualizer: React.FC<EntropyHeatmapVisualizerProps> = ({
  heatmap,
  sourceUrl,
  lsbArtifactUrl,
  fileName,
}) => {
  const [viewMode, setViewMode] = useState<HeatmapViewMode>('overlay');
  const [overlayOpacity, setOverlayOpacity] = useState<number>(65);
  const [highEntropyOnly, setHighEntropyOnly] = useState<boolean>(false);
  const [showGrid, setShowGrid] = useState<boolean>(true);
  const [hoveredCoord, setHoveredCoord] = useState<{ col: number; row: number } | null>(null);
  const [hoverPointer, setHoverPointer] = useState<HoverPointer | null>(null);
  const [pinnedCoord, setPinnedCoord] = useState<{ col: number; row: number } | null>(null);
  const [loadedSourceImg, setLoadedSourceImg] = useState<HTMLImageElement | null>(null);
  const [themeRevision, setThemeRevision] = useState<number>(0);

  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const onThemeChange = () => setThemeRevision((r) => r + 1);
    window.addEventListener(THEME_CHANGED_EVENT, onThemeChange);
    return () => window.removeEventListener(THEME_CHANGED_EVENT, onThemeChange);
  }, []);

  // Reset inspection selection when a new image heatmap arrives
  useEffect(() => {
    setHoveredCoord(null);
    setHoverPointer(null);
    setPinnedCoord(null);
  }, [heatmap]);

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

  const getBlockStats = useCallback(
    (coord: { col: number; row: number } | null): EntropyRegionStats | null => {
      if (!coord) return null;
      const idx = coord.row * heatmap.cols + coord.col;
      if (heatmap.blocks && heatmap.blocks[idx]) {
        return heatmap.blocks[idx];
      }
      // Defensive fallback if blocks array is absent
      const entropy = heatmap.values[idx] ?? 0;
      const x = Math.round(coord.col * heatmap.blockWidth);
      const y = Math.round(coord.row * heatmap.blockHeight);
      const w = Math.max(1, Math.round(heatmap.blockWidth));
      const h = Math.max(1, Math.round(heatmap.blockHeight));
      return {
        col: coord.col,
        row: coord.row,
        x,
        y,
        width: w,
        height: h,
        pixelCount: w * h,
        entropy,
        shannonH1: entropy,
        pairEntropyH2: entropy * 2,
        lsbOnesRatio: 0.5,
        lsbTransitionRate: 0.5,
        chiSquare: 0,
        meanRGB: [0, 0, 0],
        stdDevRGB: [0, 0, 0],
        pairCounts: [0, 0, 0, 0],
      };
    },
    [heatmap]
  );

  // Hovered cell takes preview precedence while cursor is on canvas unless pinned; if both exist, show hovered on hover and pinned when cursor leaves
  const activeCoord = hoveredCoord ?? pinnedCoord;
  const activeBlock = getBlockStats(activeCoord);
  const hoveredBlock = getBlockStats(hoveredCoord);
  const isShowingPinned = !hoveredCoord && !!pinnedCoord;

  // Render heatmap canvas whenever parameters or hover/pin state change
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
      ctx.fillStyle = getThemeCssVar('--steg-bg-canvas', '#020617');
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

    // Highlight pinned region reticle (amber-cyan dashed/solid frame)
    if (pinnedCoord) {
      const px = pinnedCoord.col * cellW;
      const py = pinnedCoord.row * cellH;
      ctx.save();
      ctx.strokeStyle = '#22d3ee';
      ctx.lineWidth = 2;
      ctx.strokeRect(px + 1, py + 1, Math.max(3, cellW - 2), Math.max(3, cellH - 2));
      ctx.restore();
    }

    // Highlight hovered region reticle (crisp white frame)
    if (hoveredCoord) {
      const hx = hoveredCoord.col * cellW;
      const hy = hoveredCoord.row * cellH;
      ctx.save();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.strokeRect(hx + 1, hy + 1, Math.max(3, cellW - 2), Math.max(3, cellH - 2));
      ctx.restore();
    }
  }, [heatmap, loadedSourceImg, viewMode, overlayOpacity, highEntropyOnly, showGrid, hoveredCoord, pinnedCoord, themeRevision]);

  const coordFromPointerEvent = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>): { col: number; row: number; relX: number; relY: number } | null => {
      const canvas = canvasRef.current;
      if (!canvas) return null;
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;

      const relX = Math.max(0, Math.min(0.9999, (e.clientX - rect.left) / rect.width));
      const relY = Math.max(0, Math.min(0.9999, (e.clientY - rect.top) / rect.height));
      return {
        col: Math.floor(relX * heatmap.cols),
        row: Math.floor(relY * heatmap.rows),
        relX,
        relY,
      };
    },
    [heatmap.cols, heatmap.rows]
  );

  const handleCanvasMouseMove = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      const hit = coordFromPointerEvent(e);
      if (!hit) return;
      setHoveredCoord({ col: hit.col, row: hit.row });
      setHoverPointer({ relX: hit.relX, relY: hit.relY });
    },
    [coordFromPointerEvent]
  );

  const handleCanvasClick = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      const hit = coordFromPointerEvent(e);
      if (!hit) return;
      setPinnedCoord((prev) =>
        prev && prev.col === hit.col && prev.row === hit.row ? null : { col: hit.col, row: hit.row }
      );
    },
    [coordFromPointerEvent]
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

  const activeEntropyClass = activeBlock ? classifyBlockEntropy(activeBlock.entropy) : null;
  const activeChiClass = activeBlock ? classifyChiSquare(activeBlock.chiSquare) : null;
  const activePairSum = activeBlock
    ? activeBlock.pairCounts[0] + activeBlock.pairCounts[1] + activeBlock.pairCounts[2] + activeBlock.pairCounts[3]
    : 0;

  return (
    <div id="spatial-entropy-heatmap" className="p-4 sm:p-5 rounded-xl bg-slate-950 border border-slate-800 space-y-4">
      {/* Header & View Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-white">
            <Flame className="w-4 h-4 text-amber-400 shrink-0" />
            <span>Interactive Entropy Heatmap</span>
            <span className="text-[11px] font-mono tabular-nums text-slate-400 font-normal">
              {heatmap.cols}×{heatmap.rows} grid · {Math.round(heatmap.blockWidth)}×{Math.round(heatmap.blockHeight)} px/block
            </span>
          </div>
          <p className="text-[11px] text-slate-400 mt-0.5">
            Hover any region to inspect raw pixel and LSB statistical metadata. Click a block to pin it.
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

      {/* Overlay Opacity Slider */}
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

      {/* Main Stage: Canvas + Live Floating Cursor Probe + Raw Pixel Statistical Metadata Inspector */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        <div
          className={`${
            viewMode === 'compare' && lsbArtifactUrl ? 'xl:col-span-12' : 'xl:col-span-7'
          } space-y-2`}
        >
          <div
            className={`grid gap-4 ${
              viewMode === 'compare' && lsbArtifactUrl ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1'
            }`}
          >
            <div className="relative rounded-lg border border-slate-800 bg-black overflow-hidden flex items-center justify-center">
              <div className="relative inline-block max-w-full">
                <canvas
                  id="entropy-heatmap-canvas"
                  ref={canvasRef}
                  onMouseMove={handleCanvasMouseMove}
                  onMouseLeave={() => {
                    setHoveredCoord(null);
                    setHoverPointer(null);
                  }}
                  onClick={handleCanvasClick}
                  className="max-h-80 w-auto max-w-full object-contain cursor-crosshair block"
                />

                {/* Lightweight Floating Crosshair Tooltip */}
                {hoveredBlock && hoverPointer && (
                  <div
                    id="heatmap-hover-tooltip"
                    role="status"
                    aria-live="polite"
                    className="pointer-events-none absolute z-20 px-2.5 py-2 rounded-lg bg-slate-950/95 border border-slate-700/90 shadow-xl text-[10px] font-mono tabular-nums text-slate-200 whitespace-nowrap space-y-0.5"
                    style={{
                      left: `${Math.min(72, Math.max(2, hoverPointer.relX * 100))}%`,
                      top: `${Math.min(70, Math.max(2, hoverPointer.relY * 100))}%`,
                      transform:
                        hoverPointer.relX > 0.6
                          ? 'translate(-104%, 8px)'
                          : 'translate(10px, 8px)',
                    }}
                  >
                    <div className="flex items-center justify-between gap-3 text-slate-400 border-b border-slate-800 pb-0.5">
                      <span>
                        Block [{hoveredBlock.col + 1}, {hoveredBlock.row + 1}]
                      </span>
                      <span>
                        ({hoveredBlock.x}, {hoveredBlock.y}) · {hoveredBlock.width}×{hoveredBlock.height}px
                      </span>
                    </div>
                    <div className="flex items-center gap-2.5 pt-0.5">
                      <span>
                        H: <strong className="text-white">{hoveredBlock.entropy.toFixed(4)}</strong>
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        p₁: <strong className="text-cyan-300">{(hoveredBlock.lsbOnesRatio * 100).toFixed(1)}%</strong>
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        χ²: <strong className="text-amber-300">{hoveredBlock.chiSquare.toFixed(2)}</strong>
                      </span>
                    </div>
                  </div>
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
                  <span>
                    {heatmap.imageWidth}×{heatmap.imageHeight} px
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Raw Pixel Statistical Metadata Inspector */}
        <div
          id="region-metadata-inspector"
          className={`${
            viewMode === 'compare' && lsbArtifactUrl ? 'xl:col-span-12' : 'xl:col-span-5'
          } rounded-xl bg-slate-900/70 border border-slate-800 p-4 space-y-3.5`}
        >
          <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
            <div className="flex items-center gap-2 min-w-0">
              <Crosshair className="w-4 h-4 text-cyan-400 shrink-0" />
              <div className="min-w-0">
                <span className="text-xs font-semibold text-white block truncate">
                  Region Pixel Metadata
                </span>
                <span className="text-[11px] font-mono tabular-nums text-slate-400 block truncate">
                  {activeBlock
                    ? `Block [${activeBlock.col + 1}, ${activeBlock.row + 1}] · ${activeBlock.pixelCount.toLocaleString()} px · ${(activeBlock.pixelCount * 3).toLocaleString()} channels`
                    : 'Hover or click heatmap cell'}
                </span>
              </div>
            </div>

            {pinnedCoord && (
              <button
                type="button"
                onClick={() => setPinnedCoord(null)}
                className="px-2 py-1 rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] font-semibold text-cyan-300 inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                title="Unpin locked region"
              >
                {isShowingPinned ? <Pin className="w-3 h-3" /> : <PinOff className="w-3 h-3" />}
                <span>Unpin</span>
              </button>
            )}
          </div>

          {activeBlock && activeEntropyClass && activeChiClass ? (
            <div className="space-y-3 font-mono tabular-nums text-xs">
              {/* Pixel Bounds & Verdict */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-300">
                <span>
                  Bounds: ({activeBlock.x}, {activeBlock.y}) → (
                  {Math.min(heatmap.imageWidth, activeBlock.x + activeBlock.width)},{' '}
                  {Math.min(heatmap.imageHeight, activeBlock.y + activeBlock.height)}) px
                </span>
                <span className={`font-sans font-semibold ${activeEntropyClass.textClass}`}>
                  {activeEntropyClass.label}
                </span>
              </div>

              {/* 4-Cell Quantitative Entropy & Statistical Telemetry Grid */}
              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <div className="p-2.5 rounded-lg bg-slate-950 border border-slate-800/90">
                  <span className="font-sans text-[10px] text-slate-400 block">
                    Combined LSB Entropy
                  </span>
                  <strong className="text-sm text-white">{activeBlock.entropy.toFixed(4)}</strong>
                  <span className="text-[10px] text-slate-500 ml-1">bits</span>
                </div>

                <div className="p-2.5 rounded-lg bg-slate-950 border border-slate-800/90">
                  <span className="font-sans text-[10px] text-slate-400 block">
                    Local χ² / df ({activeChiClass.label})
                  </span>
                  <strong className={`text-sm ${activeChiClass.textClass}`}>
                    {activeBlock.chiSquare.toFixed(3)}
                  </strong>
                </div>

                <div className="p-2.5 rounded-lg bg-slate-950 border border-slate-800/90">
                  <span className="font-sans text-[10px] text-slate-400 block">
                    1-Bit H₁ / 2-Bit Pair H₂
                  </span>
                  <strong className="text-slate-100">
                    {activeBlock.shannonH1.toFixed(3)} / {activeBlock.pairEntropyH2.toFixed(3)}
                  </strong>
                </div>

                <div className="p-2.5 rounded-lg bg-slate-950 border border-slate-800/90">
                  <span className="font-sans text-[10px] text-slate-400 block">
                    LSB Ones (p₁) / Flip Rate
                  </span>
                  <strong className="text-cyan-300">
                    {(activeBlock.lsbOnesRatio * 100).toFixed(1)}% /{' '}
                    {(activeBlock.lsbTransitionRate * 100).toFixed(1)}%
                  </strong>
                </div>
              </div>

              {/* Raw Channel Mean & Standard Deviation */}
              <div className="p-2.5 rounded-lg bg-slate-950 border border-slate-800/90 space-y-1 text-[11px]">
                <div className="flex items-center justify-between text-slate-400 font-sans text-[10px]">
                  <span>Raw Channel Intensity Stats (0–255)</span>
                  <span>Mean ± StdDev (σ)</span>
                </div>
                <div className="grid grid-cols-3 gap-2 pt-0.5">
                  <div>
                    <span className="text-rose-400">R:</span>{' '}
                    <span className="text-slate-200">{activeBlock.meanRGB[0].toFixed(1)}</span>
                    <span className="text-slate-500"> ±{activeBlock.stdDevRGB[0].toFixed(1)}</span>
                  </div>
                  <div>
                    <span className="text-emerald-400">G:</span>{' '}
                    <span className="text-slate-200">{activeBlock.meanRGB[1].toFixed(1)}</span>
                    <span className="text-slate-500"> ±{activeBlock.stdDevRGB[1].toFixed(1)}</span>
                  </div>
                  <div>
                    <span className="text-cyan-400">B:</span>{' '}
                    <span className="text-slate-200">{activeBlock.meanRGB[2].toFixed(1)}</span>
                    <span className="text-slate-500"> ±{activeBlock.stdDevRGB[2].toFixed(1)}</span>
                  </div>
                </div>
              </div>

              {/* 2-Bit LSB Pair Frequency Distribution */}
              <div className="p-2.5 rounded-lg bg-slate-950 border border-slate-800/90 space-y-2 text-[11px]">
                <div className="flex items-center justify-between text-slate-400 font-sans text-[10px]">
                  <span>2-Bit LSB Pair Distribution (Random ≈ 25% each)</span>
                  <span className="font-mono">{activePairSum.toLocaleString()} pairs</span>
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {(['00', '01', '10', '11'] as const).map((label, idx) => {
                    const count = activeBlock.pairCounts[idx];
                    const pct = activePairSum > 0 ? (count / activePairSum) * 100 : 0;
                    return (
                      <div key={label} className="space-y-1">
                        <div className="flex items-center justify-between text-[10px]">
                          <span className="text-slate-400">{label}</span>
                          <span className="text-slate-200 font-semibold">{pct.toFixed(1)}%</span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-slate-900 overflow-hidden">
                          <div
                            className="h-full bg-cyan-400 transition-all duration-150"
                            style={{ width: `${Math.min(100, pct * 2)}%` }}
                          />
                        </div>
                        <div className="text-[10px] text-slate-500 text-right">
                          {count.toLocaleString()}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : (
            <div className="py-10 px-4 text-center space-y-2 border border-dashed border-slate-800 rounded-lg">
              <Crosshair className="w-6 h-6 text-slate-600 mx-auto" />
              <p className="text-xs text-slate-400">
                Move your cursor over any region of the heatmap canvas to inspect raw pixel means, standard deviations, local χ² statistics, and bit-plane entropy.
              </p>
              <p className="text-[11px] text-slate-500">
                Tip: Click a cell or any hotspot below to lock the metadata readout.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Calibrated Color Legend & Global Summary Metrics */}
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
            Peak:{' '}
            <strong className={heatmap.maxEntropy >= 0.92 ? 'text-rose-400' : 'text-cyan-400'}>
              {heatmap.maxEntropy.toFixed(4)}
            </strong>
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

      {/* Clickable Peak High-Entropy Hotspots */}
      {heatmap.hotspots.length > 0 && (
        <div className="pt-2 border-t border-slate-800/80 space-y-1.5">
          <div className="text-[11px] font-semibold text-slate-300">
            Top High-Entropy Regions (≥ 0.92 bits · click to inspect)
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-[11px] font-mono tabular-nums">
            {heatmap.hotspots.slice(0, 3).map((spot, idx) => {
              const isPinnedSpot = pinnedCoord?.col === spot.col && pinnedCoord?.row === spot.row;
              return (
                <button
                  key={`${spot.col}-${spot.row}`}
                  type="button"
                  onClick={() =>
                    setPinnedCoord((prev) =>
                      prev && prev.col === spot.col && prev.row === spot.row
                        ? null
                        : { col: spot.col, row: spot.row }
                    )
                  }
                  className={`px-2.5 py-1.5 rounded-lg border flex items-center justify-between gap-2 text-left transition-colors cursor-pointer ${
                    isPinnedSpot
                      ? 'bg-cyan-500/10 border-cyan-500/50 text-white'
                      : 'bg-slate-900/70 border-slate-800 hover:border-slate-700 text-slate-300'
                  }`}
                >
                  <span className="truncate">
                    #{idx + 1} [{spot.col + 1},{spot.row + 1}] ({spot.x}, {spot.y}px)
                  </span>
                  <span className="text-rose-400 font-bold shrink-0">
                    {spot.entropy.toFixed(4)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
