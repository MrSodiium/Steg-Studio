/**
 * Steg Studio Type Definitions
 * Multi-media steganography and steganalysis
 */

export type MediaType = 'image' | 'video' | 'audio' | 'document';

export type NoiseInjectionStrength = 'subtle' | 'balanced' | 'camouflage';

export interface StegoOptions {
  bitsPerChannel: 1 | 2; // 1 = ultra stealth (1 bit LSB), 2 = high capacity
  usePassword: boolean;
  password?: string;
  noiseInjection?: boolean;
  noiseStrength?: NoiseInjectionStrength;
  originalSha256?: string;
}

export interface StegoMetadata {
  isEncrypted: boolean;
  bitsPerChannel: 1 | 2;
  payloadLength: number;
  timestamp?: number;
}

export interface EncodeResult {
  stegoDataUrl: string;
  stegoBlob: Blob;
  width: number;
  height: number;
  totalPixels: number;
  capacityBytes: number;
  usedBytes: number;
  usedPercentage: number;
  psnr: number;
  mse: number;
  bitsPerChannel: 1 | 2;
  isEncrypted: boolean;
  originalDataUrl: string;
  noiseInjectionApplied?: boolean;
  noiseSigma?: number;
  originalSha256?: string;
  processedSha256?: string;
  lsbEntropyBits?: number;
  pairEntropyBits?: number;
}

export interface DecodeResult {
  message: string;
  isEncrypted: boolean;
  bitsPerChannel: 1 | 2;
  payloadLength: number;
  success: boolean;
  error?: string;
  lsbEntropyBits?: number;
  pairEntropyBits?: number;
}

export interface SamplePreset {
  id: string;
  name: string;
  category: string;
  description: string;
  draw: (ctx: CanvasRenderingContext2D, width: number, height: number) => void;
}

export interface AudioEncodeResult {
  audioBlob: Blob;
  audioUrl: string;
  sampleRate: number;
  channels: number;
  durationSeconds: number;
  capacityBytes: number;
  usedBytes: number;
  usedPercentage: number;
}

export interface VideoEncodeResult {
  videoBlob: Blob;
  videoUrl: string;
  durationSeconds: number;
  fileSize: number;
  width: number;
  height: number;
  capacityBytes: number;
}

export interface DocumentEncodeResult {
  documentText?: string;
  documentBlob?: Blob;
  documentUrl?: string;
  fileName: string;
  mimeType: string;
  method: 'zero_width' | 'eof_trailer';
  originalSize: number;
  stegoSize: number;
}

export interface SteganalysisMetric {
  name: string;
  value: string | number;
  description: string;
  status: 'normal' | 'suspicious' | 'anomalous';
}

export interface EntropyHeatmapHotspot {
  col: number;
  row: number;
  x: number;
  y: number;
  width: number;
  height: number;
  entropy: number;
}

export interface EntropyRegionStats {
  col: number;
  row: number;
  x: number;
  y: number;
  width: number;
  height: number;
  pixelCount: number;
  entropy: number;
  shannonH1: number;
  pairEntropyH2: number;
  lsbOnesRatio: number;
  lsbTransitionRate: number;
  chiSquare: number;
  meanRGB: [number, number, number];
  stdDevRGB: [number, number, number];
  pairCounts: [number, number, number, number];
}

export interface EntropyHeatmapData {
  cols: number;
  rows: number;
  blockWidth: number;
  blockHeight: number;
  imageWidth: number;
  imageHeight: number;
  /** Normalized LSB spatial entropy values [0..1] in row-major order */
  values: number[];
  /** Raw statistical metadata for every spatial grid region in row-major order */
  blocks: EntropyRegionStats[];
  minEntropy: number;
  meanEntropy: number;
  maxEntropy: number;
  /** Percentage of grid blocks with entropy >= 0.92 */
  highEntropyCoverage: number;
  hotspots: EntropyHeatmapHotspot[];
}

export interface SteganalysisReport {
  mediaType: MediaType;
  fileName: string;
  fileSize: number;
  overallRisk: 'clean' | 'low' | 'suspicious' | 'high_probability';
  riskScore: number; // 0 - 100
  summary: string;
  metrics: SteganalysisMetric[];
  findings: {
    title: string;
    detail: string;
    severity: 'info' | 'warning' | 'danger';
  }[];
  visualArtifactUrl?: string;
  entropyHeatmap?: EntropyHeatmapData;
}

export type FeedbackCategory = 'general' | 'bug' | 'feature' | 'cryptography';

export interface FeedbackItem {
  id: string;
  createdAt: number;
  category: FeedbackCategory;
  rating: number; // 1 - 5
  message: string;
  name?: string;
  email?: string;
  stegoContext?: {
    imageFormatTested?: string;
    passwordUsed?: 'yes' | 'no' | 'not_applicable';
    decodingResult?: 'success' | 'failed' | 'not_tested';
  };
  attachmentName?: string;
  attachmentDataUrl?: string;
}

export type HistoryOperation = 'encode' | 'decode';

export interface HistorySecurityConfig {
  cipher?: string;
  kdf?: string;
  bitsPerChannel?: 1 | 2;
  embeddingMethod: string;
  qrEmbedded?: boolean;
  noiseInjection?: boolean;
  noiseStrength?: NoiseInjectionStrength;
  noiseSigma?: number;
  zeroKnowledgeStorage: boolean;
}

export interface HistoryEntropyMetrics {
  lsbEntropyBits?: number;
  pairEntropyBits?: number;
  psnrDb?: number;
  mse?: number;
  stegoQualityScore?: number;
  snrDb?: number;
  capacityUtilizationPct?: number;
}

export interface HistoryLogEntry {
  id: string;
  timestamp: number;
  operation: HistoryOperation;
  mediaType: MediaType;
  fileName: string;
  method: string;
  isEncrypted: boolean;
  payloadBytes: number;
  carrierSizeBytes?: number;
  details?: string;
  originalSha256?: string;
  processedSha256?: string;
  securityConfig?: HistorySecurityConfig;
  entropyMetrics?: HistoryEntropyMetrics;
}

export type HistoryCleanupAction = 'archive' | 'delete';

export interface HistoryAutoCleanupSettings {
  enabled: boolean;
  action: HistoryCleanupAction;
  retentionDays: number;
  lastRunAt?: number;
  lastAffectedCount?: number;
}
