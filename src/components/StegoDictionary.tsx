import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Search,
  X,
  ScanEye,
  ShieldAlert,
  Binary,
  ArrowRight,
  SlidersHorizontal,
} from 'lucide-react';

export type StegoDomain =
  | 'All'
  | 'Spatial'
  | 'Frequency'
  | 'Adaptive'
  | 'Audio'
  | 'Text & Container';

interface DetectionMethod {
  name: string;
  mechanism: string;
}

export interface StegoDictionaryEntry {
  id: string;
  term: string;
  shortCode: string;
  domain: Exclude<StegoDomain, 'All'>;
  carrierMedia: string;
  capacity: 'High' | 'Moderate' | 'Low';
  robustness: 'Fragile' | 'Semi-Robust' | 'Robust';
  summary: string;
  definition: string;
  formulaLabel: string;
  formula: string;
  detectionMethods: DetectionMethod[];
  countermeasures: string;
  relatedIds: string[];
}

const STEGO_DICTIONARY_ENTRIES: StegoDictionaryEntry[] = [
  {
    id: 'lsb-substitution',
    term: 'Least Significant Bit (LSB) Substitution',
    shortCode: 'LSB-R',
    domain: 'Spatial',
    carrierMedia: 'Lossless Images (PNG, BMP, TIFF) & Raw PCM',
    capacity: 'High',
    robustness: 'Fragile',
    summary:
      'Overwrites the lowest-order bit plane(s) of pixel channel intensities with payload bits.',
    definition:
      'A spatial-domain embedding technique in which the least significant bit (2⁰ weight) of selected pixel color channels or PCM audio samples is deterministically replaced with bits from an encrypted payload. Because altering the LSB shifts a 8-bit channel value by at most ±1 out of 255, perceptual distortion remains far below the human visual system contrast threshold (PSNR typically > 50 dB at 1 bpp).',
    formulaLabel: 'Bit-Plane Replacement',
    formula: "p'(x, y) = (p(x, y) & 0xFE) | b_i   // Δp ∈ {0, ±1}",
    detectionMethods: [
      {
        name: 'Chi-Square (χ²) Pairs-of-Values Attack',
        mechanism:
          'Sequential LSB replacement forces adjacent even/odd intensity pairs (2k, 2k+1) toward equal frequency. Measuring Pearson χ² divergence across cumulative pixel blocks reveals non-natural PoV equalization.',
      },
      {
        name: 'RS Steganalysis (Regular / Singular Groups)',
        mechanism:
          'Applies positive and negative flipping masks (F₁, F₋₁) to small pixel blocks and compares smoothness variation. Natural images exhibit asymmetry between R_M and R_{-M} that collapses proportionally to payload rate.',
      },
      {
        name: 'Sample Pairs Analysis (SPA)',
        mechanism:
          'Models finite-state transitions among adjacent pixel pairs (u, v) to estimate the exact embedding length p using quadratic trace equations with high sensitivity down to ~3% capacity.',
      },
      {
        name: 'Bit-Plane Visual Inspection',
        mechanism:
          'Extracting bit plane 0 isolates high-entropy encrypted blocks as flat white-noise bands against correlated natural object edges.',
      },
    ],
    countermeasures:
      'PRNG-keyed pixel scattering (seeded permutation) prevents sequential Chi-Square localization, while post-embedding Gaussian dithering masks sharp bit-plane transitions; lossless transport is mandatory.',
    relatedIds: ['lsb-matching', 'prng-scattering', 'adaptive-wow-uniward'],
  },
  {
    id: 'lsb-matching',
    term: 'LSB Matching (±1 Embedding)',
    shortCode: 'LSBM',
    domain: 'Spatial',
    carrierMedia: 'Lossless Grayscale & RGB Raster Images',
    capacity: 'High',
    robustness: 'Fragile',
    summary:
      'Increments or decrements pixel values by ±1 randomly when the parity bit does not match the payload bit.',
    definition:
      'An enhancement over direct LSB replacement designed to eliminate Pairs-of-Values (PoV) histogram symmetry. Whenever the carrier sample’s least significant bit disagrees with the secret bit, the encoder randomly adds or subtracts 1 (clamped at 0 and 255). Because 2k can transition to either 2k−1 or 2k+1, standard Chi-Square and RS attacks fail to detect embedding.',
    formulaLabel: 'Stochastic Parity Matching',
    formula:
      "p' = p + r_i,  r_i ∈ {-1, +1} if (p mod 2) ≠ b_i;  otherwise p' = p",
    detectionMethods: [
      {
        name: 'Histogram Characteristic Function (HCF-COM)',
        mechanism:
          'Computes the Center of Mass (COM) of the DFT of the pixel histogram. Adding ±1 acts as low-pass convolution with [0.5, 0, 0.5] on the PMF, measurably shrinking high-frequency histogram energy.',
      },
      {
        name: 'Adjacency & Markov Co-Occurrence Features',
        mechanism:
          'Evaluates second-order horizontal/vertical pixel difference histograms (SPAM / SRM). Independent ±1 perturbations flatten sharp difference peaks around zero.',
      },
    ],
    countermeasures:
      'LSB Matching Revisited (LSBMR) embeds pairs of pixels simultaneously so only one pixel changes per two bits, cutting the modification rate from 0.50 to 0.375 changes per pixel.',
    relatedIds: ['lsb-substitution', 'f5-matrix-encoding'],
  },
  {
    id: 'prng-scattering',
    term: 'Keyed PRNG Spatial Scattering',
    shortCode: 'PRNG-Perm',
    domain: 'Spatial',
    carrierMedia: 'Raster Images & Audio Sample Streams',
    capacity: 'High',
    robustness: 'Fragile',
    summary:
      'Permutes embedding coordinates across the entire carrier using a cryptographic seed.',
    definition:
      'Rather than writing secret bits contiguously starting from coordinate (0, 0), the encoder derives a deterministic pseudo-random permutation (such as Fisher-Yates or HMAC-DRBG indexing) over all available pixel or coefficient indices. Without the shared key or seed, an adversary cannot reconstruct bit ordering or isolate the active payload boundary.',
    formulaLabel: 'Permuted Index Mapping',
    formula: 'idx(k) = π_K(k),  π_K = FisherYates(0..N−1, Seed = H(Key || Salt))',
    detectionMethods: [
      {
        name: 'Global First-Order & Rich Model Classifiers',
        mechanism:
          'While localized Chi-Square scans lose spatial clustering signal, global statistical ensembles (Spatial Rich Models with 34,671 high-pass residual features) still register diffuse noise anomalies at high payloads.',
      },
      {
        name: 'Entropy Distribution Uniformity Checks',
        mechanism:
          'Compares global Shannon entropy of bit-plane 0 across whole-image partitions against calibrated clean cover baselines.',
      },
    ],
    countermeasures:
      'Keeping payload utilization below 10–15% of total carrier capacity paired with AES-GCM ciphertext whitening makes diffuse scattered changes statistically indistinguishable from sensor shot noise.',
    relatedIds: ['lsb-substitution', 'spread-spectrum'],
  },
  {
    id: 'dct-coefficient',
    term: 'DCT Coefficient Embedding (JSteg / OutGuess)',
    shortCode: 'DCT-LSB',
    domain: 'Frequency',
    carrierMedia: 'JPEG Compressed Images (8×8 YCbCr Blocks)',
    capacity: 'Moderate',
    robustness: 'Semi-Robust',
    summary:
      'Modifies quantized 8×8 Discrete Cosine Transform AC coefficients inside lossy JPEG bitstreams.',
    definition:
      'A frequency-domain method that embeds payload bits directly into the quantized nonzero Alternating Current (AC) DCT coefficients of JPEG luminance/chrominance blocks after quantization and before Huffman entropy coding. By operating inside the JPEG compression pipeline rather than spatial pixels, hidden data survives standard JPEG file storage without re-quantization loss.',
    formulaLabel: 'Quantized AC Modification',
    formula:
      "C'(u, v) = (C(u, v) & ~1) | b_i   for C(u, v) ∉ {0, 1}, (u, v) ≠ (0, 0)",
    detectionMethods: [
      {
        name: 'JPEG Calibration (Cropped Re-compression)',
        mechanism:
          'Decompresses the suspect JPEG, crops 4×4 border pixels to break 8×8 DCT grid alignment, and re-compresses at the same quantization table. Subtracting calibrated cover statistics exposes coefficient histogram smoothing.',
      },
      {
        name: 'Blockiness & Inter-Block Artifact Measurement',
        mechanism:
          'Measures L₁ discontinuity across 8×8 block boundaries; modifying quantized AC values alters boundary pixel continuity asymmetrically.',
      },
      {
        name: 'First-Digit Benford’s Law Divergence',
        mechanism:
          'Tests leading-digit distributions of quantized DCT coefficients against generalized Benford expectations for double-compression or coefficient parity manipulation.',
      },
    ],
    countermeasures:
      'OutGuess preserves global first-order DCT histogram counts by making compensating pairs of modifications in unused coefficients, though higher-order co-occurrence models still probe inter-block correlations.',
    relatedIds: ['f5-matrix-encoding', 'dwt-domain'],
  },
  {
    id: 'f5-matrix-encoding',
    term: 'F5 & Matrix Encoding (Syndrome Coding)',
    shortCode: 'F5 / STC',
    domain: 'Frequency',
    carrierMedia: 'JPEG DCT Blocks & Spatial Syndrome-Trellis Hosts',
    capacity: 'Moderate',
    robustness: 'Semi-Robust',
    summary:
      'Uses Hamming / Syndrome-Trellis error-correcting codes to embed k bits by flipping at most 1 coefficient.',
    definition:
      'Introduced by Andreas Westfeld, F5 avoids Pairs-of-Values artifacts by decrementing absolute DCT coefficient magnitudes toward zero (rather than flipping LSBs) and applying (1, n, k) Hamming matrix encoding. Modern successors use Syndrome-Trellis Codes (STCs) to approach the theoretical rate-distortion bound, minimizing total embedding distortion per hidden bit.',
    formulaLabel: 'Hamming Syndrome Extraction',
    formula:
      'm = ⊕_{j=1}^{n} (j · (|C_j| mod 2));  flip index s = m ⊕ msg (n = 2^k − 1)',
    detectionMethods: [
      {
        name: 'Fridrich JPEG Calibration χ² / Shrinkage Analysis',
        mechanism:
          'Because F5 decrements nonzero coefficients toward zero, coefficients equal to ±1 shrink to 0 ("shrinkage"), inflating the zero-coefficient spike relative to a 4-pixel-shifted calibrated estimate.',
      },
      {
        name: 'JPEG Rich Models (JRM / DCTR)',
        mechanism:
          'Projects decompressed spatial residuals onto 64 DCT basis patterns to capture sub-percent statistical perturbations left by syndrome coding.',
      },
    ],
    countermeasures:
      'Combining Syndrome-Trellis Codes (STCs) with content-adaptive distortion costs (such as J-UNIWARD) concentrates the minimal flips inside high-variance textured blocks.',
    relatedIds: ['dct-coefficient', 'adaptive-wow-uniward'],
  },
  {
    id: 'dwt-domain',
    term: 'Discrete Wavelet Transform (DWT) Embedding',
    shortCode: 'DWT-HF',
    domain: 'Frequency',
    carrierMedia: 'JPEG 2000, Medical Imagery & Scientific Covers',
    capacity: 'Moderate',
    robustness: 'Robust',
    summary:
      'Hides data inside high-frequency wavelet sub-bands (LH, HL, HH) while leaving the low-frequency LL approximation untouched.',
    definition:
      'Decomposes the carrier image into multi-resolution sub-bands using Haar or Daubechies wavelets: one low-frequency approximation band (LL) carrying primary visual structure and three directional detail bands (LH, HL, HH). Embedding within high-frequency detail coefficients preserves perceptual fidelity and resists mild spatial filtering, scaling, and cropping better than pure spatial LSB.',
    formulaLabel: 'Sub-Band Coefficient Modulation',
    formula:
      "W_{HH}'(i, j) = W_{HH}(i, j) + α · (2b_k − 1) · |W_{HH}(i, j)|",
    detectionMethods: [
      {
        name: 'Farid Higher-Order Wavelet Moments (HOWM)',
        mechanism:
          'Computes mean, variance, skewness, and kurtosis across multi-scale wavelet sub-bands and linear prediction errors between parent/child scales; unnatural cross-band decorrelation flags hidden payloads.',
      },
      {
        name: 'Sub-Band Histogram Tail Analysis',
        mechanism:
          'Natural detail coefficients closely follow a zero-mean Generalized Gaussian Distribution (GGD); additive embedding flattens the sharp peak at zero.',
      },
    ],
    countermeasures:
      'Modulating only textured detail coefficients selected via local variance thresholding preserves parent-child wavelet predictability.',
    relatedIds: ['dct-coefficient', 'spread-spectrum'],
  },
  {
    id: 'adaptive-wow-uniward',
    term: 'Content-Adaptive Distortion (WOW & S-UNIWARD)',
    shortCode: 'UNIWARD',
    domain: 'Adaptive',
    carrierMedia: 'Lossless & JPEG Images',
    capacity: 'Moderate',
    robustness: 'Fragile',
    summary:
      'Steers embedding modifications strictly toward noisy, chaotic textures while avoiding smooth gradients.',
    definition:
      'State-of-the-art steganography assigns a localized distortion cost ρ_i to every pixel or DCT coefficient using directional high-pass filter banks (Wavelet Obtained Weights / Universal Wavelet Relative Distortion). Smooth regions like clear sky or flat walls receive near-infinite cost, forcing Syndrome-Trellis Codes to concentrate bits solely inside complex foliage, hair, or sensor noise where statistical modeling is hardest.',
    formulaLabel: 'Directional Residual Cost Function',
    formula:
      'ρ_i(X, Y) = ∑_{k=1}^3 ∑_{u,v} |W_k^{(u,v)}(X) − W_k^{(u,v)}(Y)| / (σ + |W_k^{(u,v)}(X)|)',
    detectionMethods: [
      {
        name: 'Spatial / JPEG Rich Models (SRM) + Ensemble Classifier',
        mechanism:
          'Extracts tens of thousands of quantized noise-residual co-occurrences across 3×3 and 5×5 filter kernels, feeding them into Fisher Linear Discriminants (FLD) trained on cover vs. stego pairs.',
      },
      {
        name: 'Deep Steganalysis CNNs (SRNet / Xu-Net)',
        mechanism:
          'Convolutional architectures using high-pass preprocessing layers (KV / SRM kernels) and unpooled residual blocks learn subtle micro-texture correlations directly from pixels.',
      },
    ],
    countermeasures:
      'Enforcing strict payload-to-texture ratios (e.g., < 0.2 bpp on rich photographic covers) and avoiding smooth synthetic graphics dramatically lowers classifier AUC.',
    relatedIds: ['f5-matrix-encoding', 'lsb-matching'],
  },
  {
    id: 'spread-spectrum',
    term: 'Spread-Spectrum Steganography',
    shortCode: 'DSSS',
    domain: 'Frequency',
    carrierMedia: 'Images, Audio & Video Frames',
    capacity: 'Low',
    robustness: 'Robust',
    summary:
      'Modulates a narrowband secret signal across a wide frequency band using pseudo-noise chip sequences.',
    definition:
      'Inspired by military anti-jamming communications, Direct-Sequence Spread Spectrum multiplies each secret bit by a wideband bipolar pseudo-random chip sequence (+1/−1) at ultra-low amplitude and adds it across the host spectrum. Individual frequency components shift negligibly below the noise floor, allowing extraction via matched correlation even after lossy compression, analog playback, or additive noise.',
    formulaLabel: 'Wideband Chip Spreading',
    formula: 'S(t) = C(t) + γ · ∑_k b_k · p_k(t),   ⟨p_j, p_k⟩ ≈ 0 (j ≠ k)',
    detectionMethods: [
      {
        name: 'Power Spectral Density & Wiener Filtering',
        mechanism:
          'Estimates the underlying clean carrier via adaptive Wiener denoising and inspects residual broadband variance across frequencies where natural media rolls off smoothly.',
      },
      {
        name: 'Cross-Frame / Cross-Channel Correlation',
        mechanism:
          'When static spreading sequences are reused across frames or channels, cross-correlation peaks expose deterministic pseudo-noise energy.',
      },
    ],
    countermeasures:
      'Per-session ephemeral chip sequences combined with perceptual psychoacoustic or luminance masking keep the gain factor γ below detection thresholds.',
    relatedIds: ['dwt-domain', 'audio-echo-phase'],
  },
  {
    id: 'audio-echo-phase',
    term: 'Audio Echo Hiding & Phase Coding',
    shortCode: 'ECHO / Φ',
    domain: 'Audio',
    carrierMedia: 'WAV, FLAC & Lossless PCM Audio',
    capacity: 'Low',
    robustness: 'Robust',
    summary:
      'Encodes binary states via imperceptible sub-millisecond echo delays or controlled phase shifts in audio frames.',
    definition:
      'Exploits human auditory masking rather than raw LSBs. Phase Coding replaces the initial phase spectrum of the first audio segment with a reference phase representing payload data while preserving relative phase differences across subsequent segments. Echo Hiding injects a tiny, decaying replica delayed by either δ₀ (bit 0, e.g., 0.5 ms) or δ₁ (bit 1, e.g., 1.2 ms)—shorter than the ear’s temporal fusion threshold.',
    formulaLabel: 'Dual-Kernel Echo Impulse',
    formula:
      'y(t) = x(t) + α · x(t − δ_b),   δ_0 ≈ 0.5 ms, δ_1 ≈ 1.2 ms, α < 0.25',
    detectionMethods: [
      {
        name: 'Power Cepstrum Autocorrelation',
        mechanism:
          'Computes the inverse Fourier transform of the log power spectrum; single-kernel echoes create unmistakable sharp spikes at quefrency lags τ = δ₀ and τ = δ₁.',
      },
      {
        name: 'Phase Discontinuity & Group Delay Tracking',
        mechanism:
          'Inspects frame-boundary phase jumps and sudden flattening of phase variance across frequency bins where natural harmonics exhibit structured progression.',
      },
    ],
    countermeasures:
      'Bipolar or multi-kernel forward-backward echo spreading eliminates single-lag cepstral peaks, while gradual Hanning window smoothing prevents audible boundary clicks.',
    relatedIds: ['spread-spectrum', 'lsb-substitution'],
  },
  {
    id: 'zero-width-whitespace',
    term: 'Zero-Width Unicode & Whitespace Encoding',
    shortCode: 'ZWSP / SNOW',
    domain: 'Text & Container',
    carrierMedia: 'UTF-8 Plaintext, Markdown, HTML & Office Documents',
    capacity: 'Low',
    robustness: 'Fragile',
    summary:
      'Encodes binary bits using invisible Unicode codepoints (U+200B, U+200C, U+200D) or trailing spaces/tabs.',
    definition:
      'Linguistic-format steganography inserts non-printing Unicode characters—such as Zero-Width Space (U+200B), Zero-Width Non-Joiner (U+200C), Zero-Width Joiner (U+200D), and Word Joiner (U+2060)—between visible glyphs, or appends bit-encoded spaces and tabs at line ends (SNOW method). Rendered text appears visually identical in browsers and editors while carrying hidden byte streams.',
    formulaLabel: 'Codepoint Alphabet Mapping',
    formula:
      '00 → U+200B,  01 → U+200C,  10 → U+200D,  11 → U+FEFF (2 bits / glyph)',
    detectionMethods: [
      {
        name: 'UTF-8 Codepoint Histogram & Stripping',
        mechanism:
          'Scanning raw codepoints flags unexpected concentrations of format-control characters (Cf category) in prose where ligature or RTL script controls do not belong.',
      },
      {
        name: 'Byte-Length vs. Grapheme-Count Ratio',
        mechanism:
          'Because each zero-width character consumes 3 UTF-8 bytes without advancing visual column width, unusually high byte-to-visible-character ratios immediately betray hidden payloads.',
      },
    ],
    countermeasures:
      'Embedding within natural RTL/emoji contexts reduces syntactic suspicion, though plain-text canonicalization or messaging sanitization strips Cf characters.',
    relatedIds: ['eof-slack-container'],
  },
  {
    id: 'eof-slack-container',
    term: 'EOF Append & Container Metadata Injection',
    shortCode: 'EOF / CHUNK',
    domain: 'Text & Container',
    carrierMedia: 'PNG Chunks, JPEG APPn, PDF Streams & ZIP Archives',
    capacity: 'High',
    robustness: 'Semi-Robust',
    summary:
      'Appends encrypted payloads after the file End-of-Image marker or hides bytes inside custom metadata chunks.',
    definition:
      'Exploits structural parsing rules of multimedia formats. Decoders stop rendering at sentinel markers such as JPEG EOI (0xFFD9) or PNG IEND (49 45 4E 44), ignoring trailing appended bytes, ancillary lowercase PNG chunks (e.g., tEXt, zTXt), or unreferenced PDF object streams. This preserves 100% original pixel fidelity (PSNR = ∞) while supporting large arbitrary payloads.',
    formulaLabel: 'Container Boundary Append',
    formula:
      'FileBytes = [Valid Cover Header ... Pixel Data ... IEND/EOI] || CipherPayload',
    detectionMethods: [
      {
        name: 'Structural Marker & File-Size Reconciliation',
        mechanism:
          'Parsers verify whether the byte offset of EOI or IEND matches total file length; any trailing payload produces immediate structural mismatch alerts.',
      },
      {
        name: 'Chunk Entropy & Signature Carving (Binwalk / ExifTool)',
        mechanism:
          'Inspects non-standard ancillary chunks, EXIF fields, and post-EOF segments for magic headers or Shannon entropy spikes (~7.99 bits/byte).',
      },
    ],
    countermeasures:
      'Container injection offers zero resistance against forensic file carving or social-media re-encoding; cryptographic pixel-domain embedding is required when structural cleanliness matters.',
    relatedIds: ['lsb-substitution', 'zero-width-whitespace'],
  },
];

const DOMAIN_OPTIONS: { id: StegoDomain; label: string }[] = [
  { id: 'All', label: 'All Techniques' },
  { id: 'Spatial', label: 'Spatial Domain' },
  { id: 'Frequency', label: 'Frequency / Transform' },
  { id: 'Adaptive', label: 'Adaptive / Modern' },
  { id: 'Audio', label: 'Audio' },
  { id: 'Text & Container', label: 'Text & Container' },
];

export const StegoDictionary: React.FC = () => {
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedDomain, setSelectedDomain] = useState<StegoDomain>('All');
  const [robustnessFilter, setRobustnessFilter] = useState<
    'All' | 'Fragile' | 'Semi-Robust' | 'Robust'
  >('All');
  const [selectedEntryId, setSelectedEntryId] = useState<string>(
    STEGO_DICTIONARY_ENTRIES[0].id
  );

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return STEGO_DICTIONARY_ENTRIES.filter((entry) => {
      if (selectedDomain !== 'All' && entry.domain !== selectedDomain) {
        return false;
      }
      if (robustnessFilter !== 'All' && entry.robustness !== robustnessFilter) {
        return false;
      }
      if (!q) return true;

      const inDetection = entry.detectionMethods.some(
        (d) =>
          d.name.toLowerCase().includes(q) ||
          d.mechanism.toLowerCase().includes(q)
      );

      return (
        entry.term.toLowerCase().includes(q) ||
        entry.shortCode.toLowerCase().includes(q) ||
        entry.domain.toLowerCase().includes(q) ||
        entry.carrierMedia.toLowerCase().includes(q) ||
        entry.summary.toLowerCase().includes(q) ||
        entry.definition.toLowerCase().includes(q) ||
        inDetection
      );
    });
  }, [searchQuery, selectedDomain, robustnessFilter]);

  const activeEntry = useMemo(() => {
    const found = filteredEntries.find((e) => e.id === selectedEntryId);
    return found || filteredEntries[0] || null;
  }, [filteredEntries, selectedEntryId]);

  const handleSelectRelated = (id: string) => {
    const target = STEGO_DICTIONARY_ENTRIES.find((e) => e.id === id);
    if (!target) return;
    setSelectedDomain('All');
    setRobustnessFilter('All');
    setSearchQuery('');
    setSelectedEntryId(target.id);
  };

  const resetFilters = () => {
    setSearchQuery('');
    setSelectedDomain('All');
    setRobustnessFilter('All');
  };

  return (
    <section
      id="stego-dictionary"
      aria-labelledby="stego-dictionary-heading"
      className="bg-slate-900 border border-slate-800 rounded-2xl p-6 sm:p-8 space-y-6"
    >
      {/* Editorial Section Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-5 border-b border-slate-800">
        <div className="space-y-2 max-w-2xl">
          <div className="flex items-center gap-2 text-xs font-medium text-cyan-400">
            <BookOpen className="w-4 h-4 shrink-0" />
            <span>Steganography &amp; Forensics Lexicon</span>
            <span className="text-slate-600" aria-hidden="true">
              ·
            </span>
            <span className="text-slate-400 font-mono tabular-nums">
              {STEGO_DICTIONARY_ENTRIES.length} Reference Entries
            </span>
          </div>
          <h3
            id="stego-dictionary-heading"
            className="text-xl sm:text-2xl font-bold text-white tracking-tight text-balance"
          >
            Stego-Dictionary: Embedding Theory &amp; Detection Methods
          </h3>
          <p className="text-sm text-slate-300 leading-relaxed">
            Explore formal definitions, bit-level mathematical models, and the statistical
            steganalysis techniques used by forensic analysts to expose hidden payloads.
          </p>
        </div>

        {/* Search Input */}
        <div className="w-full lg:w-80 shrink-0">
          <label htmlFor="stego-dict-search" className="sr-only">
            Search steganography techniques or detection methods
          </label>
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="stego-dict-search"
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search technique, Chi-Square, DCT..."
              className="w-full pl-10 pr-9 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500/70 focus:border-cyan-500/60 transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear dictionary search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-white rounded-md cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Domain Filter Controls & Robustness Filter */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Filter dictionary by embedding domain"
          className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-950 border border-slate-800 rounded-xl"
        >
          {DOMAIN_OPTIONS.map((option) => {
            const isActive = selectedDomain === option.id;
            return (
              <button
                key={option.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setSelectedDomain(option.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
                  isActive
                    ? 'bg-slate-800 text-white border border-slate-700'
                    : 'text-slate-400 hover:text-slate-200 border border-transparent'
                }`}
              >
                {option.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <SlidersHorizontal className="w-3.5 h-3.5 text-slate-500" />
            <label htmlFor="stego-dict-robustness" className="whitespace-nowrap">
              Robustness:
            </label>
            <select
              id="stego-dict-robustness"
              value={robustnessFilter}
              onChange={(e) =>
                setRobustnessFilter(
                  e.target.value as 'All' | 'Fragile' | 'Semi-Robust' | 'Robust'
                )
              }
              className="bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500/70 cursor-pointer"
            >
              <option value="All">All Profiles</option>
              <option value="Fragile">Fragile (Lossless Only)</option>
              <option value="Semi-Robust">Semi-Robust</option>
              <option value="Robust">Robust (Compression-Tolerant)</option>
            </select>
          </div>

          <span className="text-xs font-mono tabular-nums text-slate-500 whitespace-nowrap">
            {filteredEntries.length} / {STEGO_DICTIONARY_ENTRIES.length}
          </span>
        </div>
      </div>

      {/* Asymmetric Two-Zone Reference Stage */}
      {filteredEntries.length === 0 ? (
        <div className="bg-slate-950 border border-slate-800 rounded-xl p-10 text-center space-y-3">
          <p className="text-sm font-medium text-slate-200">
            No steganography techniques match your current filter criteria.
          </p>
          <p className="text-xs text-slate-400">
            Try clearing your search term or switching back to All Techniques.
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-white border border-slate-700 transition-colors cursor-pointer"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Index Column */}
          <div
            role="listbox"
            aria-label="Steganography technique entries"
            className="lg:col-span-5 space-y-2 lg:max-h-[760px] lg:overflow-y-auto lg:pr-1"
          >
            {filteredEntries.map((entry, idx) => {
              const isSelected = activeEntry?.id === entry.id;
              return (
                <button
                  key={entry.id}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => setSelectedEntryId(entry.id)}
                  className={`w-full text-left p-4 rounded-xl border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
                    isSelected
                      ? 'bg-slate-950 border-cyan-500/60'
                      : 'bg-slate-950/60 border-slate-800/90 hover:border-slate-700 hover:bg-slate-950'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex items-center gap-2 text-xs text-slate-400">
                        <span className="font-mono tabular-nums text-slate-500">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className={isSelected ? 'text-cyan-400 font-medium' : 'text-slate-400'}>
                          {entry.domain}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{entry.robustness}</span>
                      </div>

                      <h4
                        className={`text-sm font-semibold leading-snug ${
                          isSelected ? 'text-white' : 'text-slate-200'
                        }`}
                      >
                        {entry.term}
                      </h4>

                      <p className="text-xs text-slate-400 leading-relaxed line-clamp-2">
                        {entry.summary}
                      </p>
                    </div>

                    <span className="text-[11px] font-mono tabular-nums text-slate-500 shrink-0 pt-0.5">
                      {entry.shortCode}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right Reference Dossier */}
          {activeEntry && (
            <article
              aria-live="polite"
              className="lg:col-span-7 bg-slate-950 border border-slate-800 rounded-xl p-6 sm:p-7 space-y-6"
            >
              {/* Term Header + Unboxed Typographic Metadata */}
              <div className="space-y-3 pb-5 border-b border-slate-800/90">
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-400">
                  <span className="font-medium text-cyan-400">{activeEntry.domain} Domain</span>
                  <span aria-hidden="true">·</span>
                  <span>{activeEntry.carrierMedia}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono">{activeEntry.capacity} Capacity</span>
                  <span aria-hidden="true">·</span>
                  <span>{activeEntry.robustness}</span>
                </div>

                <div className="flex items-baseline justify-between gap-4">
                  <h4 className="text-lg sm:text-xl font-bold text-white tracking-tight text-balance">
                    {activeEntry.term}
                  </h4>
                  <span className="text-xs font-mono text-slate-500 whitespace-nowrap shrink-0">
                    {activeEntry.shortCode}
                  </span>
                </div>
              </div>

              {/* Professional Definition */}
              <div className="space-y-2">
                <h5 className="text-xs font-semibold tracking-wide text-slate-400">
                  Professional Definition &amp; Theory
                </h5>
                <p className="text-sm text-slate-200 leading-relaxed max-w-[70ch]">
                  {activeEntry.definition}
                </p>
              </div>

              {/* Mathematical / Bit-Level Mechanism */}
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-400">
                  <Binary className="w-3.5 h-3.5 text-emerald-400" />
                  <span>{activeEntry.formulaLabel}</span>
                </div>
                <div className="bg-slate-900 border border-slate-800 rounded-lg px-4 py-3 font-mono text-xs text-emerald-300 overflow-x-auto whitespace-nowrap">
                  {activeEntry.formula}
                </div>
              </div>

              {/* Steganalysis & Detection Methods */}
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h5 className="text-xs font-semibold tracking-wide text-slate-400 flex items-center gap-2">
                    <ScanEye className="w-3.5 h-3.5 text-cyan-400" />
                    <span>Steganalysis &amp; Detection Methods</span>
                  </h5>
                  <span className="text-xs font-mono tabular-nums text-slate-500">
                    {activeEntry.detectionMethods.length}{' '}
                    {activeEntry.detectionMethods.length === 1 ? 'Method' : 'Methods'}
                  </span>
                </div>

                <div className="divide-y divide-slate-800/80 border border-slate-800 rounded-xl bg-slate-900/50">
                  {activeEntry.detectionMethods.map((method) => (
                    <div key={method.name} className="p-4 space-y-1.5">
                      <div className="text-sm font-semibold text-white">
                        {method.name}
                      </div>
                      <p className="text-xs text-slate-300 leading-relaxed">
                        {method.mechanism}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Countermeasures */}
              <div className="p-4 rounded-xl bg-slate-900/70 border border-slate-800 space-y-1.5">
                <div className="flex items-center gap-2 text-xs font-semibold text-amber-300">
                  <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                  <span>Operational Hardening &amp; Countermeasures</span>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  {activeEntry.countermeasures}
                </p>
              </div>

              {/* Cross-Reference Links */}
              {activeEntry.relatedIds.length > 0 && (
                <div className="pt-2 border-t border-slate-800/90 flex flex-wrap items-center gap-2">
                  <span className="text-xs text-slate-500 mr-1">Related Theory:</span>
                  {activeEntry.relatedIds.map((relId) => {
                    const rel = STEGO_DICTIONARY_ENTRIES.find((e) => e.id === relId);
                    if (!rel) return null;
                    return (
                      <button
                        key={rel.id}
                        type="button"
                        onClick={() => handleSelectRelated(rel.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 text-xs font-medium text-slate-300 hover:text-cyan-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <span>{rel.shortCode}</span>
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    );
                  })}
                </div>
              )}
            </article>
          )}
        </div>
      )}
    </section>
  );
};
