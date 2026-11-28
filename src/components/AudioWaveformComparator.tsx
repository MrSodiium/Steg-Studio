import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  Play,
  Pause,
  ShieldCheck,
  AlertTriangle,
  SlidersHorizontal,
} from 'lucide-react';
import { AudioWaveformData } from '../utils/audioWaveform';
import { getThemeCssVar, THEME_CHANGED_EVENT } from '../utils/theme';

export interface EncodedAudioTelemetry {
  snrDb: number;
  modifiedSamples: number;
  totalSamples: number;
  payloadSamples: number;
  diffBins: number[];
}

interface AudioWaveformComparatorProps {
  originalWaveform: AudioWaveformData | null;
  encodedWaveform: AudioWaveformData | null;
  originalAudioUrl: string | null;
  encodedAudioUrl: string | null;
  telemetry: EncodedAudioTelemetry | null;
  isLoadingOriginal?: boolean;
  isLoadingEncoded?: boolean;
}

type WaveformViewMode = 'split' | 'overlay' | 'diff';

function formatAudioTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00.00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  const hundredths = Math.floor((seconds % 1) * 100);
  return `${mins}:${String(secs).padStart(2, '0')}.${String(hundredths).padStart(2, '0')}`;
}

export const AudioWaveformComparator: React.FC<AudioWaveformComparatorProps> = ({
  originalWaveform,
  encodedWaveform,
  originalAudioUrl,
  encodedAudioUrl,
  telemetry,
  isLoadingOriginal = false,
  isLoadingEncoded = false,
}) => {
  const [viewMode, setViewMode] = useState<WaveformViewMode>('split');
  const [auditionSource, setAuditionSource] = useState<'original' | 'encoded'>('encoded');
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [playProgress, setPlayProgress] = useState<number>(0); // 0..1
  const [hoverBin, setHoverBin] = useState<number | null>(null);
  const [themeRevision, setThemeRevision] = useState<number>(0);

  useEffect(() => {
    const onThemeChange = () => setThemeRevision((r) => r + 1);
    window.addEventListener(THEME_CHANGED_EVENT, onThemeChange);
    return () => window.removeEventListener(THEME_CHANGED_EVENT, onThemeChange);
  }, []);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const animFrameRef = useRef<number | null>(null);

  const hasComparison = !!(originalWaveform && encodedWaveform && telemetry);

  // Sync active audio URL for A/B audition
  const activeAudioUrl =
    hasComparison && auditionSource === 'encoded' && encodedAudioUrl
      ? encodedAudioUrl
      : originalAudioUrl;

  useEffect(() => {
    setIsPlaying(false);
    setPlayProgress(0);
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
  }, [originalAudioUrl, encodedAudioUrl]);

  useEffect(() => {
    if (!hasComparison) {
      setAuditionSource('original');
    } else {
      setAuditionSource('encoded');
    }
  }, [hasComparison]);

  useEffect(() => {
    const tick = () => {
      const audio = audioRef.current;
      if (audio && !audio.paused && audio.duration > 0) {
        setPlayProgress(Math.min(1, audio.currentTime / audio.duration));
        animFrameRef.current = requestAnimationFrame(tick);
      }
    };

    if (isPlaying) {
      animFrameRef.current = requestAnimationFrame(tick);
    }
    return () => {
      if (animFrameRef.current !== null) {
        cancelAnimationFrame(animFrameRef.current);
      }
    };
  }, [isPlaying]);

  const handleTogglePlay = async () => {
    const audio = audioRef.current;
    if (!audio || !activeAudioUrl) return;
    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
    } else {
      try {
        await audio.play();
        setIsPlaying(true);
      } catch {
        setIsPlaying(false);
      }
    }
  };

  const handleSwitchAudition = (source: 'original' | 'encoded') => {
    if (source === auditionSource) return;
    const audio = audioRef.current;
    const prevTime = audio ? audio.currentTime : 0;
    const wasPlaying = isPlaying;
    if (audio) audio.pause();
    setIsPlaying(false);
    setAuditionSource(source);

    setTimeout(() => {
      const nextAudio = audioRef.current;
      if (!nextAudio) return;
      if (Number.isFinite(prevTime) && prevTime > 0) {
        try {
          nextAudio.currentTime = prevTime;
        } catch {
          // ignore seek error before metadata loads
        }
      }
      if (wasPlaying) {
        nextAudio
          .play()
          .then(() => setIsPlaying(true))
          .catch(() => setIsPlaying(false));
      }
    }, 40);
  };

  const handleCanvasSeek = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const audio = audioRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const frac = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    setPlayProgress(frac);
    if (audio && audio.duration > 0) {
      audio.currentTime = frac * audio.duration;
    }
  };

  const handleCanvasMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!originalWaveform) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const frac = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const bin = Math.min(
      originalWaveform.bucketCount - 1,
      Math.floor(frac * originalWaveform.bucketCount)
    );
    setHoverBin(bin);
  };

  // Draw waveform canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !originalWaveform) return;

    const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    const cssWidth = canvas.clientWidth || 640;
    const cssHeight = hasComparison && viewMode === 'split' ? 210 : 144;

    canvas.width = Math.round(cssWidth * dpr);
    canvas.height = Math.round(cssHeight * dpr);

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(dpr, dpr);

    // Background
    ctx.fillStyle = getThemeCssVar('--steg-bg-canvas', '#020617');
    ctx.fillRect(0, 0, cssWidth, cssHeight);

    const buckets = originalWaveform.bucketCount;
    const barW = cssWidth / buckets;

    // Embedded payload span highlight
    const payloadRatio =
      telemetry && telemetry.totalSamples > 0
        ? Math.min(1, telemetry.payloadSamples / telemetry.totalSamples)
        : 0;

    const drawWaveformBand = (
      data: AudioWaveformData,
      topY: number,
      bandH: number,
      peakColor: string,
      rmsColor: string,
      label: string
    ) => {
      const midY = topY + bandH / 2;
      const ampScale = bandH * 0.44;

      // Payload region tint
      if (hasComparison && payloadRatio > 0) {
        const payloadW = Math.max(3, payloadRatio * cssWidth);
        ctx.fillStyle = 'rgba(34, 211, 238, 0.08)';
        ctx.fillRect(0, topY, payloadW, bandH);
        ctx.strokeStyle = 'rgba(34, 211, 238, 0.45)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(payloadW, topY);
        ctx.lineTo(payloadW, topY + bandH);
        ctx.stroke();
      }

      // Centerline
      ctx.strokeStyle = 'rgba(51, 65, 85, 0.7)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, midY);
      ctx.lineTo(cssWidth, midY);
      ctx.stroke();

      // Peak + RMS bars
      for (let b = 0; b < buckets; b++) {
        const x = b * barW;
        const w = Math.max(1, barW - 0.8);
        const yMax = midY - Math.max(0.02, data.maxs[b]) * ampScale;
        const yMin = midY - Math.min(-0.02, data.mins[b]) * ampScale;

        ctx.fillStyle = peakColor;
        ctx.fillRect(x, yMax, w, Math.max(1.5, yMin - yMax));

        const rmsH = Math.max(1, data.rms[b] * ampScale);
        ctx.fillStyle = rmsColor;
        ctx.fillRect(x, midY - rmsH, w, rmsH * 2);
      }

      // Track label
      ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
      ctx.fillRect(8, topY + 6, 134, 18);
      ctx.fillStyle = '#cbd5e1';
      ctx.font = '600 10px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText(label, 14, topY + 18);
    };

    if (!hasComparison || viewMode === 'split') {
      if (hasComparison && encodedWaveform) {
        const bandH = cssHeight / 2 - 4;
        drawWaveformBand(
          originalWaveform,
          0,
          bandH,
          'rgba(52, 211, 153, 0.35)',
          'rgba(52, 211, 153, 0.85)',
          'BEFORE · ORIGINAL'
        );

        // Divider
        ctx.fillStyle = getThemeCssVar('--steg-grid-line', '#1e293b');
        ctx.fillRect(0, bandH, cssWidth, 8);

        drawWaveformBand(
          encodedWaveform,
          bandH + 8,
          bandH,
          'rgba(34, 211, 238, 0.35)',
          'rgba(34, 211, 238, 0.85)',
          'AFTER · STEGO WAV'
        );
      } else {
        drawWaveformBand(
          originalWaveform,
          0,
          cssHeight,
          'rgba(34, 211, 238, 0.3)',
          'rgba(34, 211, 238, 0.85)',
          'ORIGINAL CARRIER'
        );
      }
    } else if (viewMode === 'overlay' && encodedWaveform) {
      const midY = cssHeight / 2;
      const ampScale = cssHeight * 0.44;

      if (payloadRatio > 0) {
        const payloadW = Math.max(3, payloadRatio * cssWidth);
        ctx.fillStyle = 'rgba(34, 211, 238, 0.08)';
        ctx.fillRect(0, 0, payloadW, cssHeight);
      }

      ctx.strokeStyle = 'rgba(51, 65, 85, 0.7)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, midY);
      ctx.lineTo(cssWidth, midY);
      ctx.stroke();

      for (let b = 0; b < buckets; b++) {
        const x = b * barW;
        const w = Math.max(1, barW - 0.8);

        // Original (emerald)
        const oyMax = midY - originalWaveform.maxs[b] * ampScale;
        const oyMin = midY - originalWaveform.mins[b] * ampScale;
        ctx.fillStyle = 'rgba(52, 211, 153, 0.55)';
        ctx.fillRect(x, oyMax, w, Math.max(1.5, oyMin - oyMax));

        // Encoded (cyan)
        const eyMax = midY - encodedWaveform.maxs[b] * ampScale;
        const eyMin = midY - encodedWaveform.mins[b] * ampScale;
        ctx.fillStyle = 'rgba(34, 211, 238, 0.55)';
        ctx.fillRect(x, eyMax, w, Math.max(1.5, eyMin - eyMax));
      }

      ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
      ctx.fillRect(8, 6, 215, 18);
      ctx.fillStyle = '#34d399';
      ctx.font = '600 10px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText('GREEN: ORIGINAL', 14, 18);
      ctx.fillStyle = '#22d3ee';
      ctx.fillText('CYAN: STEGO', 124, 18);
    } else if (viewMode === 'diff' && telemetry) {
      // LSB Bit-Flip Density & Quiet-Floor Artifact Map
      const baselineY = cssHeight - 22;
      const plotH = cssHeight - 34;

      ctx.strokeStyle = 'rgba(51, 65, 85, 0.7)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, baselineY);
      ctx.lineTo(cssWidth, baselineY);
      ctx.stroke();

      for (let b = 0; b < buckets; b++) {
        const x = b * barW;
        const w = Math.max(1, barW - 0.8);
        const flipDensity = telemetry.diffBins[b] || 0; // 0..0.5 typical inside payload
        const normalized = Math.min(1, flipDensity * 1.8);
        const isQuietSpan = originalWaveform.rms[b] < 0.002;

        // Show subtle background acoustic RMS silhouette
        const rmsH = originalWaveform.rms[b] * plotH * 0.85;
        ctx.fillStyle = 'rgba(100, 116, 139, 0.28)';
        ctx.fillRect(x, baselineY - rmsH, w, rmsH);

        if (normalized > 0) {
          const diffH = Math.max(3, normalized * plotH);
          // Amber highlight if LSB bit-flips fall inside a near-silent span
          ctx.fillStyle = isQuietSpan ? 'rgba(251, 191, 36, 0.9)' : 'rgba(34, 211, 238, 0.9)';
          ctx.fillRect(x, baselineY - diffH, w, diffH);
        }
      }

      ctx.fillStyle = 'rgba(15, 23, 42, 0.86)';
      ctx.fillRect(8, 6, 250, 18);
      ctx.fillStyle = '#22d3ee';
      ctx.font = '600 10px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText('LSB FLIP DENSITY (±1 PCM SAMPLE)', 14, 18);

      ctx.fillStyle = getThemeCssVar('--steg-canvas-text', '#94a3b8');
      ctx.font = '500 10px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText('0.0s', 8, cssHeight - 6);
      ctx.fillText(
        `${originalWaveform.duration.toFixed(2)}s`,
        cssWidth - 42,
        cssHeight - 6
      );
    }

    // Hover crosshair
    if (hoverBin !== null && hoverBin >= 0 && hoverBin < buckets) {
      const hx = ((hoverBin + 0.5) / buckets) * cssWidth;
      ctx.strokeStyle = 'rgba(248, 250, 252, 0.45)';
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(hx, 0);
      ctx.lineTo(hx, cssHeight);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Playhead line
    if (playProgress > 0) {
      const px = playProgress * cssWidth;
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(px, 0);
      ctx.lineTo(px, cssHeight);
      ctx.stroke();
    }
  }, [originalWaveform, encodedWaveform, telemetry, hasComparison, viewMode, hoverBin, playProgress, themeRevision]);

  if (!originalWaveform && !isLoadingOriginal) {
    return null;
  }

  const durationSec = originalWaveform?.duration || 0;
  const payloadFraction =
    telemetry && telemetry.totalSamples > 0
      ? Math.min(1, telemetry.payloadSamples / telemetry.totalSamples)
      : 0;
  const payloadEndSec = durationSec * payloadFraction;

  // Check if any modified buckets fall in near-silent sections
  const silentModifiedBuckets =
    hasComparison && telemetry && originalWaveform
      ? telemetry.diffBins.filter((d, idx) => d > 0 && originalWaveform.rms[idx] < 0.002).length
      : 0;
  const hasQuietFloorCaution =
    hasComparison && telemetry && (telemetry.snrDb < 65 || silentModifiedBuckets > 12);

  const hoverTime =
    hoverBin !== null && originalWaveform
      ? ((hoverBin + 0.5) / originalWaveform.bucketCount) * originalWaveform.duration
      : null;

  return (
    <div
      id="audio-waveform-comparator"
      className="bg-slate-950/90 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4"
    >
      {/* Header & View Mode Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-0.5">
          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-200 flex items-center gap-2">
            <Activity className="w-4 h-4 text-cyan-400" />
            <span>
              {hasComparison
                ? 'Before & After Signal Waveform Comparator'
                : 'Carrier Audio Waveform Preview'}
            </span>
          </h4>
          {originalWaveform && (
            <p className="text-[11px] font-mono tabular-nums text-slate-400">
              {(originalWaveform.sampleRate / 1000).toFixed(1)} kHz ·{' '}
              {originalWaveform.channels === 1 ? 'Mono' : `${originalWaveform.channels}ch`} ·{' '}
              {originalWaveform.duration.toFixed(2)}s · Peak {originalWaveform.peakDb} dBFS
            </p>
          )}
        </div>

        {hasComparison && (
          <div
            role="group"
            aria-label="Waveform comparison mode"
            className="flex items-center p-0.5 bg-slate-900 border border-slate-800 rounded-xl shrink-0"
          >
            {(
              [
                { id: 'split', label: 'Before / After' },
                { id: 'overlay', label: 'Overlay' },
                { id: 'diff', label: 'LSB Artifact Map' },
              ] as const
            ).map((mode) => (
              <button
                key={mode.id}
                type="button"
                onClick={() => setViewMode(mode.id)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  viewMode === mode.id
                    ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {mode.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Interactive Waveform Canvas */}
      <div className="relative rounded-xl overflow-hidden border border-slate-800 bg-slate-950">
        {(isLoadingOriginal || isLoadingEncoded) && (
          <div className="py-12 text-center text-xs text-slate-400">
            Extracting PCM waveform envelope...
          </div>
        )}

        {!isLoadingOriginal && originalWaveform && (
          <canvas
            ref={canvasRef}
            onClick={handleCanvasSeek}
            onMouseMove={handleCanvasMouseMove}
            onMouseLeave={() => setHoverBin(null)}
            className="w-full block cursor-crosshair"
            style={{ height: hasComparison && viewMode === 'split' ? '210px' : '144px' }}
          />
        )}
      </div>

      {/* Playback A/B Audition + Hover Probe */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <audio
            ref={audioRef}
            src={activeAudioUrl || undefined}
            onEnded={() => {
              setIsPlaying(false);
              setPlayProgress(0);
            }}
            className="hidden"
          />
          <button
            id="waveform-play-btn"
            type="button"
            disabled={!activeAudioUrl}
            onClick={handleTogglePlay}
            className="px-3 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 disabled:opacity-40 text-slate-950 font-bold text-xs inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span>{isPlaying ? 'Pause' : 'Play'}</span>
          </button>

          {hasComparison && (
            <div className="flex items-center p-0.5 bg-slate-900 border border-slate-800 rounded-lg text-[11px]">
              <button
                type="button"
                onClick={() => handleSwitchAudition('original')}
                className={`px-2.5 py-1 rounded-md font-semibold transition-colors cursor-pointer ${
                  auditionSource === 'original'
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                A: Original
              </button>
              <button
                type="button"
                onClick={() => handleSwitchAudition('encoded')}
                className={`px-2.5 py-1 rounded-md font-semibold transition-colors cursor-pointer ${
                  auditionSource === 'encoded'
                    ? 'bg-cyan-500/20 text-cyan-300'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                B: Encoded Stego
              </button>
            </div>
          )}

          <span className="font-mono tabular-nums text-[11px] text-slate-400">
            {formatAudioTime(playProgress * durationSec)} / {formatAudioTime(durationSec)}
          </span>
        </div>

        {/* Hover Probe Readout */}
        <div className="font-mono tabular-nums text-[11px] text-slate-400">
          {hoverBin !== null && hoverTime !== null && originalWaveform ? (
            <span>
              t = {hoverTime.toFixed(2)}s · Orig RMS{' '}
              {(originalWaveform.rms[hoverBin] * 100).toFixed(1)}%
              {encodedWaveform && (
                <> · Stego RMS {(encodedWaveform.rms[hoverBin] * 100).toFixed(1)}%</>
              )}
              {telemetry && (
                <> · Bit-Flips {((telemetry.diffBins[hoverBin] || 0) * 100).toFixed(1)}%</>
              )}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 text-slate-500 font-sans">
              <SlidersHorizontal className="w-3 h-3" />
              <span>Click waveform to seek · Hover to inspect sample slices</span>
            </span>
          )}
        </div>
      </div>

      {/* Post-Encode Audible Artifact Telemetry */}
      {hasComparison && telemetry && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-2 border-t border-slate-800/80 text-xs font-mono tabular-nums">
          <div className="p-2.5 rounded-xl bg-slate-900/80 border border-slate-800">
            <span className="text-[11px] font-sans text-slate-500 block">Signal-to-Noise (SNR)</span>
            <span className="font-bold text-emerald-400">
              {telemetry.snrDb >= 99 ? '> 90.0 dB' : `${telemetry.snrDb} dB`}
            </span>
          </div>
          <div className="p-2.5 rounded-xl bg-slate-900/80 border border-slate-800">
            <span className="text-[11px] font-sans text-slate-500 block">PCM Samples Modified</span>
            <span className="font-bold text-cyan-400">
              {telemetry.modifiedSamples.toLocaleString()} (±1 LSB)
            </span>
          </div>
          <div className="p-2.5 rounded-xl bg-slate-900/80 border border-slate-800">
            <span className="text-[11px] font-sans text-slate-500 block">Embedded Span</span>
            <span className="font-bold text-slate-200">
              0.00s – {payloadEndSec.toFixed(2)}s ({(payloadFraction * 100).toFixed(1)}%)
            </span>
          </div>
          <div className="p-2.5 rounded-xl bg-slate-900/80 border border-slate-800">
            <span className="text-[11px] font-sans text-slate-500 block">Audible Artifact Risk</span>
            <span
              className={`font-sans font-bold inline-flex items-center gap-1 ${
                hasQuietFloorCaution ? 'text-amber-400' : 'text-emerald-400'
              }`}
            >
              {hasQuietFloorCaution ? (
                <>
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>Quiet-Span Floor</span>
                </>
              ) : (
                <>
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                  <span>Imperceptible</span>
                </>
              )}
            </span>
          </div>
        </div>
      )}
    </div>
  );
};
