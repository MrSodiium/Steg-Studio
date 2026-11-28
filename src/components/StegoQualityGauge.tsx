import React from 'react';
import { Eye, ShieldCheck, AlertTriangle, Sparkles } from 'lucide-react';

export interface StegoQualityAssessment {
  score: number;
  label: string;
  summary: string;
  tone: 'emerald' | 'cyan' | 'amber' | 'rose';
}

/**
 * Maps PSNR (Peak Signal-to-Noise Ratio, in dB) to a calibrated 1-100
 * Stego-Quality score reflecting human-eye imperceptibility.
 */
export function evaluateStegoQuality(psnr: number): StegoQualityAssessment {
  let rawScore: number;
  if (psnr <= 20) {
    rawScore = 1;
  } else if (psnr <= 35) {
    rawScore = 1 + ((psnr - 20) / 15) * 34; // 1..35
  } else if (psnr <= 45) {
    rawScore = 35 + ((psnr - 35) / 10) * 30; // 35..65
  } else if (psnr <= 55) {
    rawScore = 65 + ((psnr - 45) / 10) * 20; // 65..85
  } else if (psnr <= 75) {
    rawScore = 85 + ((psnr - 55) / 20) * 14; // 85..99
  } else {
    rawScore = psnr >= 90 ? 100 : 99 + ((psnr - 75) / 15);
  }

  const score = Math.max(1, Math.min(100, Math.round(rawScore)));

  if (score >= 90) {
    return {
      score,
      label: 'Indistinguishable',
      summary:
        'Changes fall far below human contrast sensitivity. Visually indistinguishable from the original carrier.',
      tone: 'emerald',
    };
  }
  if (score >= 75) {
    return {
      score,
      label: 'Imperceptible',
      summary:
        'Sub-threshold LSB modulation keeps pixel variance invisible to the unaided human eye.',
      tone: 'emerald',
    };
  }
  if (score >= 55) {
    return {
      score,
      label: 'Virtually Imperceptible',
      summary:
        'Broadcast-grade fidelity (≥41 dB). Pixel deltas are undetectable in normal viewing and subtle even zoomed.',
      tone: 'cyan',
    };
  }
  if (score >= 35) {
    return {
      score,
      label: 'Low Perceptibility',
      summary:
        'Minor noise may be faintly discernible in smooth gradients when inspected closely at 100% zoom.',
      tone: 'amber',
    };
  }
  return {
    score,
    label: 'Perceptible',
    summary:
      'Elevated pixel error makes embedding noise potentially noticeable to the human eye.',
    tone: 'rose',
  };
}

interface StegoQualityGaugeProps {
  psnr: number;
  mse: number;
  bitsPerChannel?: 1 | 2;
  usedPercentage?: number;
  compact?: boolean;
}

const TONE_STYLES = {
  emerald: {
    text: 'text-emerald-400',
    border: 'border-emerald-500/30',
    bg: 'bg-emerald-500/10',
    bar: 'bg-emerald-500',
    dot: '#34d399',
  },
  cyan: {
    text: 'text-cyan-400',
    border: 'border-cyan-500/30',
    bg: 'bg-cyan-500/10',
    bar: 'bg-cyan-400',
    dot: '#22d3ee',
  },
  amber: {
    text: 'text-amber-400',
    border: 'border-amber-500/30',
    bg: 'bg-amber-500/10',
    bar: 'bg-amber-400',
    dot: '#fbbf24',
  },
  rose: {
    text: 'text-rose-400',
    border: 'border-rose-500/30',
    bg: 'bg-rose-500/10',
    bar: 'bg-rose-500',
    dot: '#f43f5e',
  },
} as const;

export const StegoQualityGauge: React.FC<StegoQualityGaugeProps> = ({
  psnr,
  mse,
  bitsPerChannel = 1,
  usedPercentage,
  compact = false,
}) => {
  const assessment = evaluateStegoQuality(psnr);
  const { score, label, summary, tone } = assessment;
  const styles = TONE_STYLES[tone];
  const psnrDisplay = psnr >= 99 ? '> 90 dB' : `${psnr.toFixed(2)} dB`;

  if (compact) {
    return (
      <div className="p-2.5 rounded-lg bg-slate-950/90 border border-slate-800/90 space-y-1.5">
        <div className="flex items-center justify-between gap-2 text-[11px]">
          <span className="text-slate-400 font-medium flex items-center gap-1.5">
            <Eye className={`w-3.5 h-3.5 ${styles.text}`} />
            <span>Stego-Quality</span>
          </span>
          <div className="flex items-center gap-1.5 font-mono tabular-nums">
            <span className={`font-bold ${styles.text}`}>{score}/100</span>
            <span className="text-slate-600" aria-hidden="true">·</span>
            <span className={`font-sans font-semibold ${styles.text}`}>{label}</span>
          </div>
        </div>
        <div
          role="meter"
          aria-valuenow={score}
          aria-valuemin={1}
          aria-valuemax={100}
          aria-label={`Stego-Quality score ${score} out of 100 (${label})`}
          className="w-full h-1.5 bg-slate-900 border border-slate-800 rounded-full overflow-hidden"
        >
          <div
            className={`h-full ${styles.bar} transition-all duration-500 rounded-full`}
            style={{ width: `${score}%` }}
          />
        </div>
      </div>
    );
  }

  // Semi-circular SVG arc geometry
  const cx = 120;
  const cy = 114;
  const radius = 84;
  const arcLength = Math.PI * radius;
  const dashOffset = arcLength * (1 - score / 100);
  const angleRad = Math.PI * (1 - score / 100);
  const knobX = cx + radius * Math.cos(angleRad);
  const knobY = cy - radius * Math.sin(angleRad);

  const ticks = [0, 25, 50, 75, 100];

  const StatusIcon =
    tone === 'emerald'
      ? ShieldCheck
      : tone === 'cyan'
      ? Sparkles
      : tone === 'amber'
      ? Eye
      : AlertTriangle;

  return (
    <section
      id="stego-quality-gauge"
      aria-labelledby="stego-quality-heading"
      className="bg-slate-900/95 border border-slate-800 rounded-2xl p-5 sm:p-6 shadow-xl"
    >
      <div className="flex flex-col lg:flex-row lg:items-center gap-6">
        {/* Left: Calibrated Semi-Circular Visual Gauge */}
        <div className="flex flex-col items-center justify-center shrink-0 lg:w-64 bg-slate-950/90 border border-slate-800/90 rounded-xl p-4">
          <div className="relative w-full max-w-[240px]">
            <svg
              viewBox="0 0 240 134"
              className="w-full h-auto overflow-visible"
              role="img"
              aria-label={`Stego-Quality gauge showing ${score} out of 100, ${label}, PSNR ${psnrDisplay}`}
            >
              <defs>
                <linearGradient id="stego-quality-arc-grad" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#f43f5e" />
                  <stop offset="38%" stopColor="#fbbf24" />
                  <stop offset="68%" stopColor="#22d3ee" />
                  <stop offset="100%" stopColor="#34d399" />
                </linearGradient>
              </defs>

              {/* Outer Tick Marks */}
              {ticks.map((tick) => {
                const tickAngle = Math.PI * (1 - tick / 100);
                const innerR = radius + 9;
                const outerR = radius + 14;
                const x1 = cx + innerR * Math.cos(tickAngle);
                const y1 = cy - innerR * Math.sin(tickAngle);
                const x2 = cx + outerR * Math.cos(tickAngle);
                const y2 = cy - outerR * Math.sin(tickAngle);
                const labelR = radius + 22;
                const lx = cx + labelR * Math.cos(tickAngle);
                const ly = cy - labelR * Math.sin(tickAngle);
                const displayTick = tick === 0 ? 1 : tick;

                return (
                  <g key={tick}>
                    <line
                      x1={x1}
                      y1={y1}
                      x2={x2}
                      y2={y2}
                      stroke="#475569"
                      strokeWidth={1.5}
                      strokeLinecap="round"
                    />
                    <text
                      x={lx}
                      y={ly + 3}
                      textAnchor="middle"
                      className="fill-slate-500 text-[9px] font-mono"
                    >
                      {displayTick}
                    </text>
                  </g>
                );
              })}

              {/* Background Track Arc */}
              <path
                d={`M ${cx - radius} ${cy} A ${radius} ${radius} 0 0 1 ${cx + radius} ${cy}`}
                fill="none"
                stroke="var(--steg-border-subtle)"
                strokeWidth="14"
                strokeLinecap="round"
              />

              {/* Active Score Arc */}
              <path
                d={`M ${cx - radius} ${cy} A ${radius} ${radius} 0 0 1 ${cx + radius} ${cy}`}
                fill="none"
                stroke="url(#stego-quality-arc-grad)"
                strokeWidth="14"
                strokeLinecap="round"
                strokeDasharray={arcLength}
                strokeDashoffset={dashOffset}
                className="transition-all duration-700 ease-out"
              />

              {/* Active Marker Indicator Dot */}
              <circle
                cx={knobX}
                cy={knobY}
                r="6.5"
                fill="var(--steg-bg-canvas)"
                stroke={styles.dot}
                strokeWidth="3"
                className="transition-all duration-700 ease-out"
              />

              {/* Center Readout */}
              <text
                x={cx}
                y={cy - 44}
                textAnchor="middle"
                className="fill-slate-400 text-[10px] font-semibold tracking-widest uppercase"
              >
                Stego-Quality
              </text>
              <text
                x={cx}
                y={cy - 10}
                textAnchor="middle"
                className="fill-white text-[34px] font-bold font-mono"
              >
                {score}
                <tspan className="fill-slate-500 text-[13px] font-normal"> /100</tspan>
              </text>
            </svg>
          </div>

          <div
            className={`mt-1 inline-flex items-center gap-1.5 px-3 py-1 rounded-lg border text-xs font-semibold ${styles.bg} ${styles.border} ${styles.text}`}
          >
            <StatusIcon className="w-3.5 h-3.5 shrink-0" />
            <span>{label}</span>
          </div>
        </div>

        {/* Right: Human-Eye Perceptibility Breakdown & Spectrum */}
        <div className="flex-1 min-w-0 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h4
                id="stego-quality-heading"
                className="text-sm font-bold text-white flex items-center gap-2"
              >
                <Eye className={`w-4 h-4 ${styles.text}`} />
                <span>Stego-Quality &amp; Human-Eye Perceptibility</span>
              </h4>
              <p className="text-xs text-slate-400 mt-1 leading-relaxed">{summary}</p>
            </div>
          </div>

          {/* Perceptibility Spectrum Scale */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-400">
              <span>Perceptible (&lt;35 dB)</span>
              <span className={styles.text}>
                Score {score}/100 · {psnrDisplay}
              </span>
              <span>Indistinguishable (≥62 dB)</span>
            </div>

            <div className="relative w-full h-2.5 rounded-full bg-slate-950 border border-slate-800 overflow-visible">
              <div
                className="w-full h-full rounded-full opacity-85"
                style={{
                  background:
                    'linear-gradient(90deg, #f43f5e 0%, #fbbf24 35%, #22d3ee 62%, #34d399 90%, #10b981 100%)',
                }}
              />
              {/* Threshold dividers at 35, 55, 75, 90 */}
              {[35, 55, 75, 90].map((mark) => (
                <div
                  key={mark}
                  aria-hidden="true"
                  className="absolute top-0 bottom-0 w-px bg-slate-950/70"
                  style={{ left: `${mark}%` }}
                />
              ))}
              {/* Score Needle Marker */}
              <div
                aria-hidden="true"
                className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3.5 h-3.5 rounded-full bg-slate-950 border-2 border-white shadow-md transition-all duration-700"
                style={{ left: `${score}%` }}
              />
            </div>

            <div className="grid grid-cols-4 text-[10px] font-mono text-slate-500 pt-0.5">
              <span>1–34 Visible</span>
              <span className="text-center">35–54 Faint</span>
              <span className="text-center">55–89 Imperceptible</span>
              <span className="text-right">90–100 Seamless</span>
            </div>
          </div>

          {/* Quantitative Metrics Strip */}
          <div className="grid grid-cols-3 gap-2.5 pt-1 text-xs font-mono tabular-nums">
            <div className="p-2.5 rounded-xl bg-slate-950/90 border border-slate-800">
              <span className="text-[11px] font-sans text-slate-500 block">Measured PSNR</span>
              <span className={`font-bold ${styles.text}`}>{psnrDisplay}</span>
            </div>
            <div className="p-2.5 rounded-xl bg-slate-950/90 border border-slate-800">
              <span className="text-[11px] font-sans text-slate-500 block">Pixel MSE</span>
              <span className="font-bold text-slate-200">{mse.toFixed(4)}</span>
            </div>
            <div className="p-2.5 rounded-xl bg-slate-950/90 border border-slate-800">
              <span className="text-[11px] font-sans text-slate-500 block">
                {typeof usedPercentage === 'number' ? 'LSB Channel Delta' : 'Bit Depth'}
              </span>
              <span className="font-bold text-slate-200">
                {bitsPerChannel === 2 ? '±3 max (2-bit)' : '±1 max (1-bit)'}
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
