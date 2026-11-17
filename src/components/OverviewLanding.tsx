import React, { useState } from 'react';
import {
  FileImage,
  Video,
  Music,
  FileText,
  ScanEye,
  ShieldCheck,
  MessageSquare,
  ArrowRight,
  Lock,
  Eye,
  KeyRound,
  Layers,
  Binary,
  History
} from 'lucide-react';
import { MediaType } from '../types';
import heroIllustration from '../assets/images/stego_architecture_hero_1794591721394.jpg';

interface OverviewLandingProps {
  onOpenStudio: (media: MediaType, imageSubTab?: 'encode' | 'decode') => void;
  onOpenTab: (tab: 'steganalysis' | 'history' | 'security' | 'feedback') => void;
}

type MechanismTab = 'image' | 'video' | 'audio' | 'document' | 'forensics';

const MECHANISM_DETAILS: Record<
  MechanismTab,
  {
    label: string;
    title: string;
    summary: string;
    pipeline: string[];
    formats: string;
    actionLabel: string;
    targetMedia?: MediaType;
    targetTab?: 'steganalysis';
  }
> = {
  image: {
    label: 'Images',
    title: 'Least Significant Bit (LSB) RGB Matrix Substitution',
    summary:
      'Every pixel stores Red, Green, Blue, and Alpha values (0–255). Steg Studio replaces only the lowest 1 or 2 bits of the RGB channels with your encrypted bitstream, altering pixel brightness by at most 1–3 levels out of 255—imperceptible to the human eye.',
    pipeline: [
      'A 32-bit length header and optional AES-256-GCM payload are serialized into raw bits.',
      'Bits are distributed across Red, Green, and Blue pixel channels while leaving Alpha untouched.',
      'Output is exported as lossless PNG so compression never destroys the embedded bits.',
    ],
    formats: 'PNG · WebP · JPEG · BMP',
    actionLabel: 'Open Image Studio',
    targetMedia: 'image',
  },
  video: {
    label: 'Video',
    title: 'Container Atom & Synchronized Stream Embedding',
    summary:
      'Video carriers append encrypted payload frames into structured container segments after standard media atoms. Players decode video and audio frames normally while Steg Studio reads the concealed stream.',
    pipeline: [
      'Payload bytes are encrypted locally with PBKDF2-derived keys and authenticated GCM tags.',
      'Data packets are bound to container trailer boundaries without altering visible video frames.',
      'Includes an in-browser Canvas video recorder for immediate testing without external clips.',
    ],
    formats: 'MP4 · WebM · AVI · MOV',
    actionLabel: 'Open Video Studio',
    targetMedia: 'video',
  },
  audio: {
    label: 'Audio',
    title: '16-Bit PCM Sample Waveform Modulation',
    summary:
      'Audio tracks are decoded into raw 16-bit signed PCM waveform samples via the Web Audio API. Changing the least significant bit of each audio sample shifts amplitude by 1 part in 65,536—inaudible to human hearing.',
    pipeline: [
      'Input audio is decoded into uncompressed linear PCM channels inside browser memory.',
      'Payload bits replace the lowest sample bit across sequential frames and re-pack into WAV.',
      'Built-in harmonic tone synthesizer lets you generate test audio carriers in one click.',
    ],
    formats: 'WAV · MP3 · OGG · FLAC',
    actionLabel: 'Open Audio Studio',
    targetMedia: 'audio',
  },
  document: {
    label: 'Documents',
    title: 'Zero-Width Unicode & Binary EOF Stream Injection',
    summary:
      'For plain text, Markdown, and source code, binary data is mapped onto invisible zero-width Unicode characters woven between visible words. For PDF and DOCX files, encrypted streams are embedded past standard End-of-File markers.',
    pipeline: [
      '0 bits map to Zero-Width Space (U+200B) and 1 bits map to Zero-Width Non-Joiner (U+200C).',
      'Copy-pasting the visible text preserves the invisible secret across email and messaging apps.',
      'Binary documents remain fully readable in standard PDF and office viewers.',
    ],
    formats: 'TXT · Markdown · Code · PDF · DOCX',
    actionLabel: 'Open Document Studio',
    targetMedia: 'document',
  },
  forensics: {
    label: 'Steganalysis',
    title: 'Statistical Anomaly Detection & Bit-Plane Forensics',
    summary:
      'Before trusting a received file, inspect it mathematically. The Steganalysis Hub runs Chi-square Pairs-of-Values tests, bit-plane Shannon entropy calculations, visual LSB noise maps, and invisible Unicode scanners.',
    pipeline: [
      'Chi-square (χ²) checks whether even/odd pixel intensity pairs are artificially equalized.',
      'Bit-plane 0 visualization renders least significant bits as black/white contrast to expose noise.',
      'Shannon entropy and trailer scanners flag hidden EOF streams or zero-width character ratios.',
    ],
    formats: 'All Images · Video · Audio · Documents',
    actionLabel: 'Open Steganalysis Hub',
    targetTab: 'steganalysis',
  },
};

export const OverviewLanding: React.FC<OverviewLandingProps> = ({
  onOpenStudio,
  onOpenTab,
}) => {
  const [activeMechanism, setActiveMechanism] = useState<MechanismTab>('image');
  const [heroImgFailed, setHeroImgFailed] = useState<boolean>(false);

  const currentMech = MECHANISM_DETAILS[activeMechanism];

  return (
    <div className="space-y-16 sm:space-y-20 pb-8 animate-fadeIn">
      {/* 1. HERO SECTION */}
      <section className="space-y-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
          {/* Left Column: Proposition & Primary Actions */}
          <div className="lg:col-span-7 flex flex-col justify-center space-y-6">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400 font-medium">
              <span className="text-emerald-400 font-semibold">Zero-Knowledge Steganography</span>
              <span aria-hidden="true">·</span>
              <span>100% Client-Side WebCrypto</span>
              <span aria-hidden="true">·</span>
              <span>Plausible Deniability</span>
            </div>

            <h2
              className="font-bold tracking-tight text-white leading-[1.12] max-w-2xl"
              style={{
                fontSize: 'clamp(2.15rem, 3.8vw, 3.35rem)',
                textWrap: 'balance',
              }}
            >
              Hide encrypted secrets inside ordinary media—and inspect files for hidden payloads.
            </h2>

            <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-2xl">
              Steg Studio conceals sensitive text inside everyday images, videos, audio tracks, and
              documents without altering how they look, sound, or open. Every encryption key and
              carrier byte is processed strictly inside your browser using native Web APIs—nothing
              is ever uploaded, logged, or stored on a server.
            </p>

            {/* Primary & Secondary Actions */}
            <div className="flex flex-wrap items-center gap-4 pt-2">
              <button
                type="button"
                onClick={() => onOpenStudio('image', 'encode')}
                className="px-6 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm inline-flex items-center gap-2 transition-colors shadow-lg shadow-emerald-500/15 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
              >
                <Lock className="w-4 h-4" />
                <span>Hide a Secret in Image</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => onOpenTab('steganalysis')}
                className="px-5 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 text-slate-200 font-semibold text-sm inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
              >
                <ScanEye className="w-4 h-4 text-cyan-400" />
                <span>Inspect File in Steganalysis</span>
              </button>
            </div>
          </div>

          {/* Right Column: Hero Architectural Illustration */}
          <div className="lg:col-span-5">
            <button
              type="button"
              onClick={() => onOpenStudio('image', 'encode')}
              title="Click to add media in Image Studio"
              className="w-full text-left h-full min-h-[260px] lg:min-h-[360px] rounded-2xl border border-slate-800 hover:border-emerald-500/50 bg-slate-900/70 overflow-hidden relative flex items-center justify-center transition-colors cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
            >
              {!heroImgFailed ? (
                <img
                  src={heroIllustration}
                  alt="Multi-layered glass illustration depicting image pixels, audio waveforms, and document grids carrying encrypted binary threads"
                  referrerPolicy="no-referrer"
                  onError={() => setHeroImgFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="p-8 text-center space-y-3 bg-gradient-to-br from-slate-900 via-slate-950 to-slate-900 w-full h-full flex flex-col items-center justify-center">
                  <Layers className="w-10 h-10 text-emerald-400" />
                  <p className="text-sm font-semibold text-slate-200">
                    Multi-Layer Carrier Embedding
                  </p>
                  <p className="text-xs text-slate-400 max-w-xs">
                    Encrypted binary payloads woven invisibly into pixels, audio samples, video
                    streams, and Unicode text.
                  </p>
                </div>
              )}
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-slate-950/90 via-slate-950/35 to-transparent" />
              <div className="absolute bottom-3.5 left-4 right-4 flex items-center justify-between text-[11px] font-mono text-slate-300">
                <span>AES-256-GCM · PBKDF2-SHA256</span>
                <span className="text-emerald-400 group-hover:underline">Click to add media →</span>
              </div>
            </button>
          </div>
        </div>

        {/* 4-Column Quantitative Architecture Bar */}
        <div className="grid grid-cols-2 lg:grid-cols-4 border border-slate-800 rounded-2xl bg-slate-900/50 divide-y sm:divide-y-0 sm:divide-x divide-slate-800">
          <div className="p-5 space-y-1">
            <div className="text-lg sm:text-xl font-bold font-mono tabular-nums text-white">
              AES-256-GCM
            </div>
            <div className="text-xs text-slate-400">
              Authenticated cipher with 128-bit integrity tag
            </div>
          </div>
          <div className="p-5 space-y-1">
            <div className="text-lg sm:text-xl font-bold font-mono tabular-nums text-white">
              100,000
            </div>
            <div className="text-xs text-slate-400">
              PBKDF2 SHA-256 key derivation iterations per file
            </div>
          </div>
          <div className="p-5 space-y-1">
            <div className="text-lg sm:text-xl font-bold font-mono tabular-nums text-white">
              4 Studios
            </div>
            <div className="text-xs text-slate-400">
              Images, Video, Audio, and Document carriers
            </div>
          </div>
          <div className="p-5 space-y-1">
            <div className="text-lg sm:text-xl font-bold font-mono tabular-nums text-emerald-400">
              0 Bytes
            </div>
            <div className="text-xs text-slate-400">
              Transmitted to external servers or databases
            </div>
          </div>
        </div>
      </section>

      {/* 2. HOW IT WORKS (CRYPTOGRAPHIC & CARRIER PIPELINE) */}
      <section className="space-y-8 pt-4 border-t border-slate-800/80">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-2 max-w-2xl">
            <span className="text-xs font-semibold text-emerald-400">How Steg Studio Works</span>
            <h3 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
              Three stages from plaintext secret to deniable carrier
            </h3>
            <p className="text-sm text-slate-400 leading-relaxed">
              Standard encryption scrambles data into obvious unreadable files. Steg Studio pairs
              modern cryptography with carrier-specific bit modulation so the existence of the
              message itself stays hidden.
            </p>
          </div>

          <button
            type="button"
            onClick={() => onOpenTab('security')}
            className="text-xs font-semibold text-slate-300 hover:text-emerald-400 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>Read full security architecture</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* 3-Step Pipeline */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="p-6 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-3">
            <div className="flex items-center justify-between text-xs font-mono text-slate-500">
              <span className="text-emerald-400 font-semibold">01. Derive & Encrypt</span>
              <KeyRound className="w-4 h-4 text-slate-500" />
            </div>
            <h4 className="text-base font-bold text-white">Zero-Knowledge Key Derivation</h4>
            <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
              Your password is never written into the file. Instead, WebCrypto generates a random
              16-byte salt and runs 100,000 PBKDF2-SHA256 rounds to derive a unique 256-bit key,
              then encrypts your message with AES-256-GCM and a fresh 12-byte IV.
            </p>
          </div>

          <div className="p-6 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-3">
            <div className="flex items-center justify-between text-xs font-mono text-slate-500">
              <span className="text-emerald-400 font-semibold">02. Modulate Carrier</span>
              <Binary className="w-4 h-4 text-slate-500" />
            </div>
            <h4 className="text-base font-bold text-white">Sub-Perceptual Bit Embedding</h4>
            <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
              The encrypted payload is converted to a binary stream and woven into the lowest-impact
              locations of your chosen carrier—RGB least significant bits for images, 16-bit PCM
              samples for audio, container atoms for video, or invisible Unicode for documents.
            </p>
          </div>

          <div className="p-6 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-3">
            <div className="flex items-center justify-between text-xs font-mono text-slate-500">
              <span className="text-emerald-400 font-semibold">03. Plausible Deniability</span>
              <ShieldCheck className="w-4 h-4 text-slate-500" />
            </div>
            <h4 className="text-base font-bold text-white">Silent Verification on Extract</h4>
            <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
              When extracting, if the password is missing or wrong—or if a file contains no secret
              at all—Steg Studio outputs the exact same neutral message. An observer cannot tell
              whether a file holds an encrypted secret or is completely ordinary.
            </p>
          </div>
        </div>

        {/* Interactive Carrier Mechanism Explorer */}
        <div className="rounded-2xl bg-slate-900/70 border border-slate-800 p-6 sm:p-8 space-y-6">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-slate-800">
            <div>
              <h4 className="text-base font-bold text-white">
                How Each Carrier Medium Embeds & Verifies Data
              </h4>
              <p className="text-xs text-slate-400 mt-1">
                Select a medium below to inspect its embedding technique and launch that studio.
              </p>
            </div>

            {/* Segmented Interactive Control */}
            <div
              role="tablist"
              aria-label="Select carrier mechanism"
              className="flex flex-wrap items-center gap-1 p-1 bg-slate-950 border border-slate-800 rounded-xl"
            >
              {(Object.keys(MECHANISM_DETAILS) as MechanismTab[]).map((key) => {
                const isActive = activeMechanism === key;
                return (
                  <button
                    key={key}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setActiveMechanism(key)}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      isActive
                        ? 'bg-emerald-500 text-slate-950 font-bold'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {MECHANISM_DETAILS[key].label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-7 space-y-3">
              <div className="text-xs font-mono text-slate-400">{currentMech.formats}</div>
              <h5 className="text-lg sm:text-xl font-bold text-white">{currentMech.title}</h5>
              <p className="text-sm text-slate-300 leading-relaxed">{currentMech.summary}</p>
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => {
                    if (currentMech.targetMedia) {
                      onOpenStudio(currentMech.targetMedia);
                    } else if (currentMech.targetTab) {
                      onOpenTab(currentMech.targetTab);
                    }
                  }}
                  className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white text-xs font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>{currentMech.actionLabel}</span>
                  <ArrowRight className="w-3.5 h-3.5 text-emerald-400" />
                </button>
              </div>
            </div>

            <div className="lg:col-span-5 space-y-3 bg-slate-950/70 border border-slate-800/80 rounded-xl p-5">
              <div className="text-xs font-semibold text-slate-300">Processing Pipeline</div>
              <ol className="space-y-2.5 text-xs text-slate-400 leading-relaxed">
                {currentMech.pipeline.map((step, index) => (
                  <li key={index} className="flex items-start gap-2.5">
                    <span className="font-mono text-emerald-400 font-semibold tabular-nums shrink-0">
                      0{index + 1}.
                    </span>
                    <span>{step}</span>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </div>
      </section>

      {/* 3. DIRECTORY LINKING TO ALL STUDIOS & TOOLS */}
      <section className="space-y-6 pt-4 border-t border-slate-800/80">
        <div className="space-y-1.5">
          <span className="text-xs font-semibold text-emerald-400">Workspaces & Tools</span>
          <h3 className="text-2xl font-bold tracking-tight text-white">
            Choose a studio or forensic tool
          </h3>
          <p className="text-sm text-slate-400">
            Jump directly into any carrier studio to hide or extract secrets, or scan suspicious
            files.
          </p>
        </div>

        {/* Asymmetric Bento Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {/* Featured Card: Image Carrier Studio (Spans 2 columns on lg) */}
          <div className="lg:col-span-2 p-6 rounded-2xl bg-slate-900/70 border border-slate-800 flex flex-col justify-between gap-6">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
                <span className="font-mono text-emerald-400">PNG · WebP · JPEG · BMP</span>
                <span>1-bit / 2-bit RGB LSB</span>
              </div>
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400">
                  <FileImage className="w-5 h-5" />
                </div>
                <h4 className="text-lg font-bold text-white">Image Carrier Studio</h4>
              </div>
              <p className="text-sm text-slate-300 leading-relaxed max-w-2xl">
                Hide messages inside lossless PNG and WebP pixel arrays with adjustable bit density
                and real-time capacity calculation. Inspect pixel fidelity side by side using the
                interactive before-and-after visual comparison slider.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onOpenStudio('image', 'encode')}
                className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>Hide in Image</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenStudio('image', 'decode')}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 font-semibold text-xs inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5 text-emerald-400" />
                <span>Extract from Image</span>
              </button>
            </div>
          </div>

          {/* Steganalysis Hub */}
          <div className="p-6 rounded-2xl bg-slate-900/70 border border-slate-800 flex flex-col justify-between gap-6">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
                <span className="font-mono text-cyan-400">Forensics</span>
                <span>All Media Types</span>
              </div>
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-cyan-500/10 border border-cyan-500/20 text-cyan-400">
                  <ScanEye className="w-5 h-5" />
                </div>
                <h4 className="text-lg font-bold text-white">Universal Steganalysis</h4>
              </div>
              <p className="text-sm text-slate-300 leading-relaxed">
                Run Chi-square Pairs-of-Values tests, Shannon entropy scans, bit-plane 0 noise
                maps, and invisible Unicode inspections on any file.
              </p>
            </div>

            <button
              type="button"
              onClick={() => onOpenTab('steganalysis')}
              className="w-full px-4 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Open Steganalysis Hub</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Video Studio */}
          <div className="p-6 rounded-2xl bg-slate-900/70 border border-slate-800 flex flex-col justify-between gap-5">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
                <span className="font-mono text-violet-400">MP4 · WebM · AVI</span>
                <span>Stream Atoms</span>
              </div>
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-violet-500/10 border border-violet-500/20 text-violet-400">
                  <Video className="w-5 h-5" />
                </div>
                <h4 className="text-base font-bold text-white">Video Carrier Studio</h4>
              </div>
              <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
                Embed encrypted payloads into video container streams without corrupting playback, or
                generate a synthetic Canvas test clip locally.
              </p>
            </div>

            <button
              type="button"
              onClick={() => onOpenStudio('video')}
              className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 font-semibold text-xs inline-flex items-center justify-between transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Open Video Studio</span>
              <ArrowRight className="w-3.5 h-3.5 text-violet-400" />
            </button>
          </div>

          {/* Audio Studio */}
          <div className="p-6 rounded-2xl bg-slate-900/70 border border-slate-800 flex flex-col justify-between gap-5">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
                <span className="font-mono text-cyan-400">WAV · MP3 · OGG</span>
                <span>16-bit PCM</span>
              </div>
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-cyan-500/10 border border-cyan-500/20 text-cyan-400">
                  <Music className="w-5 h-5" />
                </div>
                <h4 className="text-base font-bold text-white">Audio Carrier Studio</h4>
              </div>
              <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
                Modulate uncompressed PCM waveform samples with inaudible bit shifts, complete with
                an acoustic chord generator for testing.
              </p>
            </div>

            <button
              type="button"
              onClick={() => onOpenStudio('audio')}
              className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 font-semibold text-xs inline-flex items-center justify-between transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Open Audio Studio</span>
              <ArrowRight className="w-3.5 h-3.5 text-cyan-400" />
            </button>
          </div>

          {/* Document Studio */}
          <div className="p-6 rounded-2xl bg-slate-900/70 border border-slate-800 flex flex-col justify-between gap-5">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
                <span className="font-mono text-amber-400">TXT · MD · PDF · DOCX</span>
                <span>Zero-Width Unicode</span>
              </div>
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-400">
                  <FileText className="w-5 h-5" />
                </div>
                <h4 className="text-base font-bold text-white">Document Carrier Studio</h4>
              </div>
              <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
                Encode secrets into copy-pasteable zero-width Unicode sequences inside text, or
                inject EOF streams into binary PDF and DOCX documents.
              </p>
            </div>

            <button
              type="button"
              onClick={() => onOpenStudio('document')}
              className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 font-semibold text-xs inline-flex items-center justify-between transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Open Document Studio</span>
              <ArrowRight className="w-3.5 h-3.5 text-amber-400" />
            </button>
          </div>
        </div>

        {/* Secondary Links Strip: History, Security & Feedback */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <button
            type="button"
            onClick={() => onOpenTab('history')}
            className="p-5 rounded-2xl bg-slate-900/50 hover:bg-slate-900 border border-slate-800 hover:border-slate-700 text-left flex items-center justify-between gap-4 transition-colors cursor-pointer group"
          >
            <div className="flex items-center gap-4 min-w-0">
              <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 shrink-0">
                <History className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-bold text-white group-hover:text-emerald-400 transition-colors">
                  Operation History Log
                </div>
                <div className="text-xs text-slate-400 mt-0.5">
                  Review metadata of local encode and decode sessions
                </div>
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-slate-500 group-hover:text-emerald-400 shrink-0 transition-colors" />
          </button>

          <button
            type="button"
            onClick={() => onOpenTab('security')}
            className="p-5 rounded-2xl bg-slate-900/50 hover:bg-slate-900 border border-slate-800 hover:border-slate-700 text-left flex items-center justify-between gap-4 transition-colors cursor-pointer group"
          >
            <div className="flex items-center gap-4 min-w-0">
              <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 shrink-0">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-bold text-white group-hover:text-emerald-400 transition-colors">
                  Security Architecture
                </div>
                <div className="text-xs text-slate-400 mt-0.5">
                  Learn how zero-knowledge encryption and lossless formats work
                </div>
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-slate-500 group-hover:text-emerald-400 shrink-0 transition-colors" />
          </button>

          <button
            type="button"
            onClick={() => onOpenTab('feedback')}
            className="p-5 rounded-2xl bg-slate-900/50 hover:bg-slate-900 border border-slate-800 hover:border-slate-700 text-left flex items-center justify-between gap-4 transition-colors cursor-pointer group"
          >
            <div className="flex items-center gap-4 min-w-0">
              <div className="p-2.5 rounded-xl bg-slate-800 border border-slate-700 text-slate-300 shrink-0">
                <MessageSquare className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-bold text-white group-hover:text-emerald-400 transition-colors">
                  Feedback & Requests
                </div>
                <div className="text-xs text-slate-400 mt-0.5">
                  Report carrier edge cases or share suggestions
                </div>
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-slate-500 group-hover:text-emerald-400 shrink-0 transition-colors" />
          </button>
        </div>
      </section>
    </div>
  );
};
