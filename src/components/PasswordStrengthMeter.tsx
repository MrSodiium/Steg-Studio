import React from 'react';
import { Shield, ShieldAlert, ShieldCheck, Check, Circle } from 'lucide-react';

export type PasswordStrengthTier = 'empty' | 'weak' | 'fair' | 'strong' | 'very_strong';

export interface PasswordStrengthAnalysis {
  tier: PasswordStrengthTier;
  label: string;
  score: number; // 0..100
  entropyBits: number;
  checks: {
    minLength: boolean;
    hasUpperAndLower: boolean;
    hasDigit: boolean;
    hasSymbol: boolean;
  };
  feedback: string;
  segmentsActive: 0 | 1 | 2 | 3 | 4;
}

const COMMON_WEAK_PASSWORDS = new Set([
  'password',
  'password123',
  '123456',
  '12345678',
  '123456789',
  'qwerty',
  'abc123',
  'letmein',
  'admin',
  'welcome',
  'secret',
  'passw0rd',
  'iloveyou',
]);

export function analyzePasswordStrength(password: string): PasswordStrengthAnalysis {
  if (!password) {
    return {
      tier: 'empty',
      label: 'Not set',
      score: 0,
      entropyBits: 0,
      checks: {
        minLength: false,
        hasUpperAndLower: false,
        hasDigit: false,
        hasSymbol: false,
      },
      feedback: 'Enter a passphrase with 12+ mixed characters for strong AES-256-GCM key derivation.',
      segmentsActive: 0,
    };
  }

  const hasLower = /[a-z]/.test(password);
  const hasUpper = /[A-Z]/.test(password);
  const hasDigit = /\d/.test(password);
  const hasSymbol = /[^a-zA-Z0-9]/.test(password);

  const checks = {
    minLength: password.length >= 12,
    hasUpperAndLower: hasLower && hasUpper,
    hasDigit,
    hasSymbol,
  };

  let poolSize = 0;
  if (hasLower) poolSize += 26;
  if (hasUpper) poolSize += 26;
  if (hasDigit) poolSize += 10;
  if (hasSymbol) poolSize += 32;
  if (poolSize === 0) poolSize = 26;

  // Penalize repeated characters and common sequences
  const uniqueChars = new Set(password).size;
  const diversityRatio = uniqueChars / password.length;
  const hasRepeats = /(.)\1{2,}/.test(password);
  const lower = password.toLowerCase();
  const hasSequential =
    /(?:0123|1234|2345|3456|4567|5678|6789|abcd|bcde|cdef|qwerty|asdf|zxcv)/.test(lower);
  const isCommon = COMMON_WEAK_PASSWORDS.has(lower);

  let rawEntropy = password.length * Math.log2(poolSize) * Math.max(0.45, Math.min(1, diversityRatio + 0.15));
  if (hasRepeats) rawEntropy *= 0.75;
  if (hasSequential) rawEntropy *= 0.7;
  if (isCommon) rawEntropy = Math.min(rawEntropy, 18);

  const entropyBits = Math.max(4, Math.round(rawEntropy));

  let score = Math.min(100, Math.round((entropyBits / 92) * 100));
  if (password.length < 6) score = Math.min(score, 20);
  else if (password.length < 8) score = Math.min(score, 34);
  if (isCommon) score = Math.min(score, 15);

  const missing: string[] = [];
  if (!checks.minLength) missing.push('12+ characters');
  if (!checks.hasUpperAndLower) missing.push('uppercase & lowercase');
  if (!checks.hasDigit) missing.push('numbers');
  if (!checks.hasSymbol) missing.push('symbols');

  let tier: PasswordStrengthTier;
  let label: string;
  let segmentsActive: 1 | 2 | 3 | 4;
  let feedback: string;

  if (score < 35) {
    tier = 'weak';
    label = 'Weak';
    segmentsActive = 1;
    feedback = isCommon
      ? 'Avoid common dictionary passwords; use a unique multi-word passphrase or mixed symbols.'
      : `Vulnerable to fast guessing. Add ${missing.slice(0, 2).join(' and ')}.`;
  } else if (score < 60) {
    tier = 'fair';
    label = 'Fair';
    segmentsActive = 2;
    feedback =
      missing.length > 0
        ? `Moderate protection. Strengthen by adding ${missing.slice(0, 2).join(' and ')}.`
        : 'Moderate length. Extending to 12+ characters increases PBKDF2 brute-force resistance.';
  } else if (score < 82) {
    tier = 'strong';
    label = 'Strong';
    segmentsActive = 3;
    feedback =
      missing.length > 0
        ? `Strong key material (~${entropyBits} bits). Adding ${missing[0]} pushes this to Very Strong.`
        : `Strong complexity (~${entropyBits} bits entropy) for AES-256-GCM key derivation.`;
  } else {
    tier = 'very_strong';
    label = 'Very Strong';
    segmentsActive = 4;
    feedback = `High-entropy passphrase (~${entropyBits} bits) with strong brute-force resistance.`;
  }

  return {
    tier,
    label,
    score,
    entropyBits,
    checks,
    feedback,
    segmentsActive,
  };
}

interface PasswordStrengthMeterProps {
  password: string;
  context?: 'encode' | 'decode' | 'backup';
  compact?: boolean;
}

const TIER_UI: Record<
  PasswordStrengthTier,
  { text: string; bar: string; icon: React.ElementType }
> = {
  empty: { text: 'text-slate-400', bar: 'bg-slate-700', icon: Shield },
  weak: { text: 'text-rose-400', bar: 'bg-rose-500', icon: ShieldAlert },
  fair: { text: 'text-amber-400', bar: 'bg-amber-400', icon: Shield },
  strong: { text: 'text-cyan-400', bar: 'bg-cyan-400', icon: ShieldCheck },
  very_strong: { text: 'text-emerald-400', bar: 'bg-emerald-500', icon: ShieldCheck },
};

export const PasswordStrengthMeter: React.FC<PasswordStrengthMeterProps> = ({
  password,
  context = 'encode',
  compact = false,
}) => {
  const analysis = analyzePasswordStrength(password);
  const ui = TIER_UI[analysis.tier];
  const StatusIcon = ui.icon;

  return (
    <div
      className="p-2.5 rounded-lg bg-slate-900/75 border border-slate-800 space-y-2"
      aria-live="polite"
    >
      <div className="flex items-center justify-between gap-2 text-[11px]">
        <span className="text-slate-400 font-medium flex items-center gap-1.5">
          <StatusIcon className={`w-3.5 h-3.5 ${ui.text} shrink-0`} />
          <span>
            {context === 'decode'
              ? 'Entered Key Complexity'
              : context === 'backup'
              ? 'Backup Passphrase Strength'
              : 'Password Strength'}
          </span>
        </span>
        <div className="flex items-center gap-1.5 font-mono tabular-nums">
          <span className={`font-bold ${ui.text}`}>{analysis.label}</span>
          {password.length > 0 && (
            <>
              <span className="text-slate-600" aria-hidden="true">·</span>
              <span className="text-slate-400">~{analysis.entropyBits} bits</span>
            </>
          )}
        </div>
      </div>

      {/* 4-Segment Strength Bar */}
      <div
        role="meter"
        aria-valuenow={analysis.score}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`Password strength: ${analysis.label}`}
        className="grid grid-cols-4 gap-1.5"
      >
        {[1, 2, 3, 4].map((segment) => (
          <div
            key={segment}
            className={`h-1.5 rounded-full transition-colors duration-200 ${
              segment <= analysis.segmentsActive ? ui.bar : 'bg-slate-800'
            }`}
          />
        ))}
      </div>

      {!compact && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 pt-0.5 text-[10px] font-mono">
          {(
            [
              { ok: analysis.checks.minLength, text: '12+ chars' },
              { ok: analysis.checks.hasUpperAndLower, text: 'Upper & lower' },
              { ok: analysis.checks.hasDigit, text: 'Numbers' },
              { ok: analysis.checks.hasSymbol, text: 'Symbols' },
            ] as const
          ).map((item) => (
            <span
              key={item.text}
              className={`inline-flex items-center gap-1 ${
                item.ok ? 'text-emerald-400' : 'text-slate-500'
              }`}
            >
              {item.ok ? (
                <Check className="w-3 h-3 shrink-0" />
              ) : (
                <Circle className="w-2.5 h-2.5 shrink-0 opacity-60" />
              )}
              <span>{item.text}</span>
            </span>
          ))}
        </div>
      )}

      <p className="text-[11px] text-slate-400 leading-snug">{analysis.feedback}</p>
    </div>
  );
};
