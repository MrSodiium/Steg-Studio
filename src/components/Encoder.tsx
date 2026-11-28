import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Upload,
  Lock,
  Eye,
  EyeOff,
  Sparkles,
  Download,
  AlertCircle,
  CheckCircle2,
  FileImage,
  RefreshCw,
  Sliders,
  ArrowRight,
  Shield,
  KeyRound,
  FileText,
  Info,
  Layers,
  Trash2,
  Gauge,
  Clock,
  RotateCcw,
  Plus,
  QrCode,
  Waves
} from 'lucide-react';
import { SAMPLE_PRESETS, renderPresetToDataUrl } from '../utils/presets';
import { encodeMessageInImage, calculateCapacity, NOISE_SIGMA_MAP } from '../utils/steganography';
import { computeSha256Hex } from '../utils/crypto';
import {
  QrErrorCorrection,
  serializeStegoQrPayload,
} from '../utils/qrPayload';
import { EncodeResult, NoiseInjectionStrength } from '../types';
import { ImageComparator } from './ImageComparator';
import { FilePreview } from './FilePreview';
import { StegoQualityGauge, evaluateStegoQuality } from './StegoQualityGauge';
import { PasswordStrengthMeter } from './PasswordStrengthMeter';
import { addHistoryEntry } from '../utils/historyLog';
import { STUDIO_ACTION_EVENT, StudioActionType } from '../utils/shortcuts';

function formatCapacityBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes.toLocaleString()} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

interface BatchItem {
  id: string;
  name: string;
  dataUrl: string;
  width: number;
  height: number;
  sizeBytes: number;
  format: string;
  sha256?: string;
  status: 'ready' | 'encoding' | 'done' | 'error';
  progress: number;
  stage?: string;
  result?: EncodeResult;
  error?: string;
}

interface EncoderProps {
  onSendToDecoder?: (dataUrl: string, passwordHint?: string) => void;
}

const SAMPLE_MESSAGES = [
  {
    title: 'Coordinates & Meetup',
    text: 'Operation Nightfall rendezvous at 45.4215° N, 75.6972° W on Friday 21:00 UTC. Bring the secondary hardware security key.',
  },
  {
    title: 'Secret Recovery Phrase',
    text: 'abandon dignity crystal galaxy hazard inherit jewel kingdom lemon marble nature orange planet quantum radiant solar velvet wonder zenith',
  },
  {
    title: 'Confidential Memo',
    text: 'Projected Q4 R&D allocation confirmed. Prototype telemetry remains strictly confidential under NDA 2026-B. Do not distribute over unencrypted channels.',
  },
];

export const Encoder: React.FC<EncoderProps> = ({ onSendToDecoder }) => {
  // Input Image State
  const [imageSrc, setImageSrc] = useState<string | null>(null);
  const [imageMeta, setImageMeta] = useState<{
    name: string;
    width: number;
    height: number;
    sizeBytes: number;
    format: string;
    sha256?: string;
  } | null>(null);

  // Message & Encryption State
  const [message, setMessage] = useState<string>('');
  const [embedQrEnabled, setEmbedQrEnabled] = useState<boolean>(false);
  const [qrSyncWithMessage, setQrSyncWithMessage] = useState<boolean>(true);
  const [qrCustomText, setQrCustomText] = useState<string>('');
  const [qrErrorCorrection, setQrErrorCorrection] = useState<QrErrorCorrection>('M');
  const [usePassword, setUsePassword] = useState<boolean>(true);
  const [password, setPassword] = useState<string>('');
  const [confirmPassword, setConfirmPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [bitsPerChannel, setBitsPerChannel] = useState<1 | 2>(1);
  const [noiseInjection, setNoiseInjection] = useState<boolean>(false);
  const [noiseStrength, setNoiseStrength] = useState<NoiseInjectionStrength>('balanced');

  // Mode: Single vs Batch
  const [batchMode, setBatchMode] = useState<boolean>(false);
  const [batchItems, setBatchItems] = useState<BatchItem[]>([]);
  const [queueFilter, setQueueFilter] = useState<'all' | 'ready' | 'done' | 'error'>('all');

  // Status & Output State
  const [isEncoding, setIsEncoding] = useState<boolean>(false);
  const [encodeProgress, setEncodeProgress] = useState<number>(0);
  const [encodeStage, setEncodeStage] = useState<string>('Preparing carrier...');
  const [currentFileProgress, setCurrentFileProgress] = useState<number>(0);
  const [currentFileName, setCurrentFileName] = useState<string>('');
  const [currentFileStage, setCurrentFileStage] = useState<string>('');
  const [encodeError, setEncodeError] = useState<string | null>(null);
  const [encodeResult, setEncodeResult] = useState<EncodeResult | null>(null);
  const [isDragOver, setIsDragOver] = useState<boolean>(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const batchFileInputRef = useRef<HTMLInputElement>(null);

  // Derived cumulative batch progress metrics
  const batchTotalCount = batchItems.length;
  const batchDoneCount = batchItems.filter((item) => item.status === 'done').length;
  const batchErrorCount = batchItems.filter((item) => item.status === 'error').length;
  const batchEncodingCount = batchItems.filter((item) => item.status === 'encoding').length;
  const batchReadyCount = batchItems.filter((item) => item.status === 'ready').length;
  const batchProcessedCount = batchDoneCount + batchErrorCount;
  const batchGlobalPercent =
    batchTotalCount === 0
      ? 0
      : Math.min(
          100,
          Math.round(
            ((batchProcessedCount + (batchEncodingCount > 0 ? currentFileProgress / 100 : 0)) /
              batchTotalCount) *
              100
          )
        );
  const batchSuccessPercent =
    batchTotalCount > 0 ? (batchDoneCount / batchTotalCount) * 100 : 0;
  const batchErrorPercent =
    batchTotalCount > 0 ? (batchErrorCount / batchTotalCount) * 100 : 0;
  const batchActiveFractionPercent =
    batchTotalCount > 0 && batchEncodingCount > 0
      ? (currentFileProgress / 100 / batchTotalCount) * 100
      : 0;

  // Initialize with a default preset if none selected
  useEffect(() => {
    if (!imageSrc) {
      loadPreset(SAMPLE_PRESETS[0]);
    }
  }, []);

  const loadPreset = (preset: typeof SAMPLE_PRESETS[0]) => {
    const dataUrl = renderPresetToDataUrl(preset, 900, 600);
    const img = new Image();
    img.onload = async () => {
      const sha256 = await computeSha256Hex(dataUrl).catch(() => undefined);
      setImageSrc(dataUrl);
      setImageMeta({
        name: `${preset.name} (Built-in Preset)`,
        width: img.naturalWidth || 900,
        height: img.naturalHeight || 600,
        sizeBytes: Math.round(dataUrl.length * 0.75),
        format: 'PNG Preset',
        sha256,
      });
      setEncodeResult(null);
      setEncodeError(null);
    };
    img.src = dataUrl;
  };

  const readImageFile = (file: File): Promise<BatchItem> => {
    return new Promise((resolve, reject) => {
      if (!file.type.startsWith('image/') && !file.name.match(/\.(png|jpe?g|webp|bmp|gif|svg|avif|tiff?)$/i)) {
        reject(new Error(`Unsupported format for "${file.name}".`));
        return;
      }
      const reader = new FileReader();
      reader.onload = (e) => {
        const dataUrl = e.target?.result as string;
        const img = new Image();
        img.onload = async () => {
          const sha256 = await computeSha256Hex(file).catch(() => undefined);
          resolve({
            id: `${file.name}_${file.size}_${Math.random().toString(36).slice(2, 8)}`,
            name: file.name,
            dataUrl,
            width: img.naturalWidth,
            height: img.naturalHeight,
            sizeBytes: file.size,
            format: file.type ? file.type.split('/').pop()?.toUpperCase() || 'IMAGE' : file.name.split('.').pop()?.toUpperCase() || 'IMAGE',
            sha256,
            status: 'ready',
            progress: 0,
          });
        };
        img.onerror = () => reject(new Error(`Failed to read image "${file.name}".`));
        img.src = dataUrl;
      };
      reader.onerror = () => reject(new Error(`Failed to read file "${file.name}".`));
      reader.readAsDataURL(file);
    });
  };

  // Handle single file upload
  const handleFileUpload = (file: File) => {
    if (!file.type.startsWith('image/') && !file.name.match(/\.(png|jpe?g|webp|bmp|gif|svg|avif|tiff?)$/i)) {
      setEncodeError('Please select a valid image file (JPEG, PNG, WebP, BMP, GIF, SVG, AVIF).');
      return;
    }

    setEncodeError(null);
    setEncodeResult(null);

    const reader = new FileReader();
    reader.onload = (e) => {
      const dataUrl = e.target?.result as string;
      const img = new Image();
      img.onload = async () => {
        const sha256 = await computeSha256Hex(file).catch(() => undefined);
        setImageSrc(dataUrl);
        setImageMeta({
          name: file.name,
          width: img.naturalWidth,
          height: img.naturalHeight,
          sizeBytes: file.size,
          format: file.type || file.name.split('.').pop()?.toUpperCase() || 'IMAGE',
          sha256,
        });
      };
      img.onerror = () => {
        setEncodeError('Failed to read image data. The file might be corrupted.');
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  };

  // Handle multiple files for batch mode
  const handleBatchFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;

    setEncodeError(null);
    const loaded: BatchItem[] = [];
    const errors: string[] = [];

    for (const file of files) {
      try {
        const item = await readImageFile(file);
        loaded.push(item);
      } catch (err) {
        errors.push(err instanceof Error ? err.message : `Could not load ${file.name}`);
      }
    }

    if (loaded.length > 0) {
      setBatchItems((prev) => [...prev, ...loaded]);
    }
    if (errors.length > 0) {
      setEncodeError(errors[0]);
    }
  };

  const handleLoadAllPresetsToBatch = async () => {
    setEncodeError(null);
    const presetItems: BatchItem[] = [];
    for (const preset of SAMPLE_PRESETS) {
      const dataUrl = renderPresetToDataUrl(preset, 900, 600);
      const sha256 = await computeSha256Hex(dataUrl).catch(() => undefined);
      presetItems.push({
        id: `preset_${preset.id}_${Math.random().toString(36).slice(2, 7)}`,
        name: `${preset.name}.png`,
        dataUrl,
        width: 900,
        height: 600,
        sizeBytes: Math.round(dataUrl.length * 0.75),
        format: 'PNG',
        sha256,
        status: 'ready',
        progress: 0,
      });
    }
    setBatchItems((prev) => [...prev, ...presetItems]);
  };

  const handleAddCurrentImageToBatch = () => {
    if (!imageSrc || !imageMeta || isEncoding) return;
    setEncodeError(null);
    setBatchItems((prev) => [
      ...prev,
      {
        id: `carrier_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        name: imageMeta.name.endsWith('.png') ? imageMeta.name : `${imageMeta.name}.png`,
        dataUrl: imageSrc,
        width: imageMeta.width,
        height: imageMeta.height,
        sizeBytes: imageMeta.sizeBytes,
        format: imageMeta.format,
        sha256: imageMeta.sha256,
        status: 'ready',
        progress: 0,
      },
    ]);
  };

  const handleRequeueAll = () => {
    if (isEncoding || batchItems.length === 0) return;
    setQueueFilter('all');
    setBatchItems((prev) =>
      prev.map((item) => ({
        ...item,
        status: 'ready',
        progress: 0,
        stage: undefined,
        result: undefined,
        error: undefined,
      }))
    );
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOver(false);
    const files = e.dataTransfer.files;
    if (!files || files.length === 0) return;

    if (batchMode || files.length > 1) {
      if (!batchMode) setBatchMode(true);
      handleBatchFiles(files);
    } else {
      handleFileUpload(files[0]);
    }
  };

  // Real-time capacity calculations (before processing begins)
  const capacityInfo = imageMeta
    ? calculateCapacity(imageMeta.width, imageMeta.height, bitsPerChannel, usePassword)
    : { totalCapacityBytes: 0, maxPayloadBytes: 0, headerOverheadBytes: 0 };

  const altBitsPerChannel: 1 | 2 = bitsPerChannel === 1 ? 2 : 1;
  const altCapacityInfo = imageMeta
    ? calculateCapacity(imageMeta.width, imageMeta.height, altBitsPerChannel, usePassword)
    : { totalCapacityBytes: 0, maxPayloadBytes: 0, headerOverheadBytes: 0 };

  const effectiveQrSourceText = embedQrEnabled
    ? qrSyncWithMessage
      ? message
      : qrCustomText
    : '';

  const serializedQrResult = useMemo(() => {
    if (!embedQrEnabled || !effectiveQrSourceText.trim()) {
      return { payload: message, qr: null };
    }
    return serializeStegoQrPayload(message, effectiveQrSourceText, qrErrorCorrection);
  }, [embedQrEnabled, effectiveQrSourceText, message, qrErrorCorrection]);

  const effectivePayload = serializedQrResult.payload;
  const generatedQr = serializedQrResult.qr;

  const messageBytes = new TextEncoder().encode(effectivePayload).length;
  const rawTextBytes = new TextEncoder().encode(message).length;
  const qrPayloadOverheadBytes = Math.max(0, messageBytes - rawTextBytes);
  // calculateCapacity().maxPayloadBytes already subtracts header + salt/IV + AES-GCM tag
  const estimatedTotalPayloadBytes = messageBytes;
  const estimatedEmbeddedPacketBytes = messageBytes + capacityInfo.headerOverheadBytes;
  const remainingBytes = Math.max(0, capacityInfo.maxPayloadBytes - messageBytes);
  const overflowBytes = Math.max(0, messageBytes - capacityInfo.maxPayloadBytes);
  const exceedsSingleCapacity = !!imageMeta && messageBytes > capacityInfo.maxPayloadBytes;

  const capacityUsedPercent = capacityInfo.maxPayloadBytes > 0
    ? Math.min(100, (messageBytes / capacityInfo.maxPayloadBytes) * 100)
    : 0;
  const overheadSharePercent = capacityInfo.totalCapacityBytes > 0
    ? Math.min(100, (capacityInfo.headerOverheadBytes / capacityInfo.totalCapacityBytes) * 100)
    : 0;
  const payloadSharePercent = capacityInfo.totalCapacityBytes > 0
    ? Math.min(100 - overheadSharePercent, (messageBytes / capacityInfo.totalCapacityBytes) * 100)
    : 0;

  // Derived batch capacity summary (bottlenecked by smallest-capacity queued image)
  const batchCapacities = batchItems.map((item) => ({
    item,
    cap: calculateCapacity(item.width, item.height, bitsPerChannel, usePassword),
  }));
  const limitingBatchEntry =
    batchCapacities.length > 0
      ? batchCapacities.reduce((min, cur) =>
          cur.cap.maxPayloadBytes < min.cap.maxPayloadBytes ? cur : min
        )
      : null;
  const batchCompatibleCount = batchCapacities.filter(
    (entry) => messageBytes <= entry.cap.maxPayloadBytes
  ).length;
  const batchTotalAggregateBytes = batchCapacities.reduce(
    (sum, entry) => sum + entry.cap.maxPayloadBytes,
    0
  );
  const activeMaxBytes = batchMode
    ? limitingBatchEntry?.cap.maxPayloadBytes ?? 0
    : capacityInfo.maxPayloadBytes;

  const loadImageElement = (src: string): Promise<HTMLImageElement> =>
    new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Could not load carrier image.'));
      img.src = src;
    });

  const triggerResultDownload = (result: EncodeResult, sourceName?: string) => {
    const baseName = sourceName
      ? sourceName.replace(/\.[^/.]+$/, '').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 40)
      : 'image';
    const fileName = `stego_${baseName}_${Date.now()}.png`;

    if (result.stegoBlob) {
      const objectUrl = URL.createObjectURL(result.stegoBlob);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
      return;
    }

    const link = document.createElement('a');
    link.href = result.stegoDataUrl;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const hasPayloadContent =
    message.trim().length > 0 ||
    (embedQrEnabled && !qrSyncWithMessage && qrCustomText.trim().length > 0);

  const validateSharedEncryptionParams = (): boolean => {
    if (!hasPayloadContent) {
      setEncodeError('Please enter a secret message to hide in the image.');
      return false;
    }
    if (embedQrEnabled && !effectiveQrSourceText.trim()) {
      setEncodeError('Please enter text or a URL for the auto-generated QR code.');
      return false;
    }
    if (usePassword) {
      if (!password.trim()) {
        setEncodeError('Please enter a password to protect your secret message.');
        return false;
      }
      if (confirmPassword && password !== confirmPassword) {
        setEncodeError('Passwords do not match. Please verify your password.');
        return false;
      }
    }
    return true;
  };

  const runBatchQueue = async (mode: 'all' | 'failed') => {
    if (!validateSharedEncryptionParams()) return;

    const targetItems =
      mode === 'failed'
        ? batchItems.filter((item) => item.status === 'error')
        : batchItems;

    if (targetItems.length === 0) {
      setEncodeError(
        mode === 'failed'
          ? 'No failed queue items to retry.'
          : 'Please drag and drop or select at least one image for batch encoding.'
      );
      return;
    }

    const targetIds = new Set(targetItems.map((t) => t.id));

    setEncodeError(null);
    setEncodeProgress(0);
    setCurrentFileProgress(0);
    setCurrentFileName(targetItems[0]?.name || '');
    setCurrentFileStage('Initializing queue...');
    setEncodeStage(
      mode === 'failed'
        ? `Retrying ${targetItems.length} failed ${targetItems.length === 1 ? 'image' : 'images'}...`
        : `Starting batch encoding (${targetItems.length} images)...`
    );
    setIsEncoding(true);

    setBatchItems((prev) =>
      prev.map((item) =>
        targetIds.has(item.id)
          ? {
              ...item,
              status: 'ready',
              progress: 0,
              stage: 'Queued',
              result: undefined,
              error: undefined,
            }
          : item
      )
    );

    for (let i = 0; i < targetItems.length; i++) {
      const item = targetItems[i];
      setCurrentFileProgress(0);
      setCurrentFileName(item.name);
      setCurrentFileStage('Loading carrier...');
      setBatchItems((prev) =>
        prev.map((entry) =>
          entry.id === item.id
            ? { ...entry, status: 'encoding', progress: 4, stage: 'Loading carrier...' }
            : entry
        )
      );

      try {
        const itemCap = calculateCapacity(item.width, item.height, bitsPerChannel, usePassword);
        if (estimatedTotalPayloadBytes > itemCap.maxPayloadBytes) {
          throw new Error(
            `Payload (${estimatedTotalPayloadBytes.toLocaleString()} B) exceeds capacity (${itemCap.maxPayloadBytes.toLocaleString()} B).`
          );
        }

        const img = await loadImageElement(item.dataUrl);
        const result = await encodeMessageInImage(
          img,
          effectivePayload,
          {
            bitsPerChannel,
            usePassword,
            password: usePassword ? password : undefined,
            noiseInjection,
            noiseStrength,
            originalSha256: item.sha256,
          },
          (progress, stage) => {
            const overall = Math.round(((i + progress / 100) / targetItems.length) * 100);
            setCurrentFileProgress(progress);
            setCurrentFileStage(stage);
            setEncodeProgress(overall);
            setEncodeStage(`Image ${i + 1}/${targetItems.length} (${item.name}): ${stage}`);
            setBatchItems((prev) =>
              prev.map((entry) =>
                entry.id === item.id ? { ...entry, progress, stage } : entry
              )
            );
          }
        );

        setCurrentFileProgress(0);
        setCurrentFileStage('');
        setBatchItems((prev) =>
          prev.map((entry) =>
            entry.id === item.id
              ? { ...entry, status: 'done', progress: 100, stage: 'Completed', result }
              : entry
          )
        );
        addHistoryEntry({
          operation: 'encode',
          mediaType: 'image',
          fileName: item.name,
          method: `${bitsPerChannel}-bit RGB LSB (Batch${generatedQr ? ' + QR' : ''}${result.noiseInjectionApplied ? ' + Noise' : ''})`,
          isEncrypted: result.isEncrypted,
          payloadBytes: result.usedBytes,
          carrierSizeBytes: item.sizeBytes,
          details: `${result.width}×${result.height}px · PSNR ${result.psnr >= 99 ? '>90' : result.psnr} dB${generatedQr ? ` · QR ${generatedQr.size}×${generatedQr.size}` : ''}${result.noiseInjectionApplied && result.noiseSigma ? ` · Gaussian σ=${result.noiseSigma.toFixed(2)}` : ''}`,
          originalSha256: result.originalSha256,
          processedSha256: result.processedSha256,
          securityConfig: {
            cipher: result.isEncrypted ? 'AES-256-GCM' : 'None (Plaintext)',
            kdf: result.isEncrypted ? 'PBKDF2-HMAC-SHA256 (100,000 iterations)' : undefined,
            bitsPerChannel,
            embeddingMethod: `${bitsPerChannel}-bit RGB LSB (Batch)`,
            qrEmbedded: Boolean(generatedQr),
            noiseInjection: Boolean(result.noiseInjectionApplied),
            noiseStrength: result.noiseInjectionApplied ? noiseStrength : undefined,
            noiseSigma: result.noiseSigma,
            zeroKnowledgeStorage: true,
          },
          entropyMetrics: {
            lsbEntropyBits: result.lsbEntropyBits,
            pairEntropyBits: result.pairEntropyBits,
            psnrDb: result.psnr,
            mse: result.mse,
            stegoQualityScore: evaluateStegoQuality(result.psnr).score,
            capacityUtilizationPct: result.usedPercentage,
          },
        });
      } catch (err: unknown) {
        const errMsg = err instanceof Error ? err.message : String(err);
        setCurrentFileProgress(0);
        setCurrentFileStage('');
        setBatchItems((prev) =>
          prev.map((entry) =>
            entry.id === item.id
              ? { ...entry, status: 'error', progress: 0, stage: 'Failed', error: errMsg }
              : entry
          )
        );
      }
    }

    setCurrentFileProgress(0);
    setCurrentFileName('');
    setCurrentFileStage('');
    setEncodeProgress(100);
    setEncodeStage('Batch encoding complete');
    setIsEncoding(false);
  };

  // Run Encoding (Single or Batch)
  const handleEncode = async () => {
    if (!validateSharedEncryptionParams()) return;

    if (batchMode) {
      await runBatchQueue('all');
      return;
    }

    // Single Image Mode
    if (!imageSrc) {
      setEncodeError('Please upload or select an image first.');
      return;
    }
    if (estimatedTotalPayloadBytes > capacityInfo.maxPayloadBytes) {
      setEncodeError(
        `Message is too large (${estimatedTotalPayloadBytes.toLocaleString()} bytes). Maximum payload capacity for this image is ${capacityInfo.maxPayloadBytes.toLocaleString()} bytes.`
      );
      return;
    }

    setEncodeError(null);
    setEncodeProgress(4);
    setEncodeStage('Loading carrier image...');
    setIsEncoding(true);

    try {
      const img = await loadImageElement(imageSrc);
      const result = await encodeMessageInImage(
        img,
        effectivePayload,
        {
          bitsPerChannel,
          usePassword,
          password: usePassword ? password : undefined,
          noiseInjection,
          noiseStrength,
          originalSha256: imageMeta?.sha256,
        },
        (progress, stage) => {
          setEncodeProgress(progress);
          setEncodeStage(stage);
        }
      );
      setEncodeResult(result);
      addHistoryEntry({
        operation: 'encode',
        mediaType: 'image',
        fileName: imageMeta?.name || 'Carrier Image',
        method: `${bitsPerChannel}-bit RGB LSB${generatedQr ? ' + QR' : ''}${result.noiseInjectionApplied ? ' + Noise' : ''}`,
        isEncrypted: result.isEncrypted,
        payloadBytes: result.usedBytes,
        carrierSizeBytes: imageMeta?.sizeBytes,
        details: `${result.width}×${result.height}px · PSNR ${result.psnr >= 99 ? '>90' : result.psnr} dB${generatedQr ? ` · QR ${generatedQr.size}×${generatedQr.size}` : ''}${result.noiseInjectionApplied && result.noiseSigma ? ` · Gaussian σ=${result.noiseSigma.toFixed(2)}` : ''}`,
        originalSha256: result.originalSha256,
        processedSha256: result.processedSha256,
        securityConfig: {
          cipher: result.isEncrypted ? 'AES-256-GCM' : 'None (Plaintext)',
          kdf: result.isEncrypted ? 'PBKDF2-HMAC-SHA256 (100,000 iterations)' : undefined,
          bitsPerChannel,
          embeddingMethod: `${bitsPerChannel}-bit RGB LSB`,
          qrEmbedded: Boolean(generatedQr),
          noiseInjection: Boolean(result.noiseInjectionApplied),
          noiseStrength: result.noiseInjectionApplied ? noiseStrength : undefined,
          noiseSigma: result.noiseSigma,
          zeroKnowledgeStorage: true,
        },
        entropyMetrics: {
          lsbEntropyBits: result.lsbEntropyBits,
          pairEntropyBits: result.pairEntropyBits,
          psnrDb: result.psnr,
          mse: result.mse,
          stegoQualityScore: evaluateStegoQuality(result.psnr).score,
          capacityUtilizationPct: result.usedPercentage,
        },
      });
      setIsEncoding(false);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setEncodeError(msg);
      setIsEncoding(false);
    }
  };

  const encodeHandlerRef = useRef(handleEncode);
  encodeHandlerRef.current = handleEncode;

  useEffect(() => {
    const onStudioAction = (e: Event) => {
      const custom = e as CustomEvent<{ action?: StudioActionType }>;
      if (custom.detail?.action === 'encode') {
        encodeHandlerRef.current();
      }
    };
    const onCtrlEnter = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        encodeHandlerRef.current();
      }
    };
    window.addEventListener(STUDIO_ACTION_EVENT, onStudioAction);
    window.addEventListener('keydown', onCtrlEnter);
    return () => {
      window.removeEventListener(STUDIO_ACTION_EVENT, onStudioAction);
      window.removeEventListener('keydown', onCtrlEnter);
    };
  }, []);

  const handleDownload = () => {
    if (!encodeResult) return;
    triggerResultDownload(encodeResult, imageMeta?.name);
  };

  const handleBatchDownloadAll = () => {
    const completed = batchItems.filter((item) => item.status === 'done' && item.result);
    completed.forEach((item, index) => {
      setTimeout(() => {
        if (item.result) {
          triggerResultDownload(item.result, item.name);
        }
      }, index * 180);
    });
  };

  return (
    <div className="space-y-8 relative">
      {/* LSB Encoding Loading Overlay with Progress Bar (Single Image Mode only so Batch Queue stays visible) */}
      {isEncoding && !batchMode && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="encoding-overlay-title"
          aria-busy="true"
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 animate-fadeIn"
        >
          <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-2xl space-y-5">
            <div className="flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 flex items-center justify-center shrink-0">
                <RefreshCw className="w-5 h-5 animate-spin" />
              </div>
              <div className="min-w-0 flex-1">
                <h3 id="encoding-overlay-title" className="text-base font-bold text-white">
                  {batchMode ? 'Encrypting Batch Carriers' : 'Encoding Stego Carrier'}
                </h3>
                <p className="text-xs text-slate-400 truncate mt-0.5" aria-live="polite">
                  {encodeStage}
                </p>
              </div>
              <span className="text-sm font-mono font-bold tabular-nums text-emerald-400 shrink-0">
                {batchMode ? batchGlobalPercent : encodeProgress}%
              </span>
            </div>

            {batchMode ? (
              <div className="space-y-4">
                {/* Cumulative Global Batch Progress Bar */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-200">Global Batch Progress</span>
                    <span className="font-mono tabular-nums text-slate-400">
                      {batchProcessedCount} / {batchTotalCount} completed
                    </span>
                  </div>
                  <div
                    role="progressbar"
                    aria-valuenow={batchGlobalPercent}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label="Global batch encryption progress"
                    className="w-full h-3 bg-slate-950 border border-slate-800 rounded-full overflow-hidden flex"
                  >
                    {batchSuccessPercent > 0 && (
                      <div
                        className="h-full bg-emerald-500 transition-all duration-150 ease-out"
                        style={{ width: `${batchSuccessPercent}%` }}
                      />
                    )}
                    {batchErrorPercent > 0 && (
                      <div
                        className="h-full bg-rose-500 transition-all duration-150 ease-out"
                        style={{ width: `${batchErrorPercent}%` }}
                      />
                    )}
                    {batchActiveFractionPercent > 0 && (
                      <div
                        className="h-full bg-emerald-400/70 transition-all duration-150 ease-out"
                        style={{ width: `${batchActiveFractionPercent}%` }}
                      />
                    )}
                  </div>
                  <div className="flex items-center gap-2 text-[11px] font-mono tabular-nums text-slate-400">
                    <span className="text-emerald-400">{batchDoneCount} Encrypted</span>
                    <span aria-hidden="true">·</span>
                    <span className={batchErrorCount > 0 ? 'text-rose-400' : 'text-slate-500'}>
                      {batchErrorCount} Failed
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{batchReadyCount + batchEncodingCount} Remaining</span>
                  </div>
                </div>

                {/* Current File Progress Bar */}
                <div className="space-y-1.5 pt-3 border-t border-slate-800">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-400 truncate max-w-[260px]" title={currentFileName}>
                      Current file: <strong className="text-slate-200">{currentFileName || 'Preparing...'}</strong>
                    </span>
                    <span className="font-mono tabular-nums text-emerald-400 font-semibold">
                      {currentFileProgress}%
                    </span>
                  </div>
                  <div
                    role="progressbar"
                    aria-valuenow={currentFileProgress}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label="Current image encoding progress"
                    className="w-full h-1.5 bg-slate-950 border border-slate-800 rounded-full overflow-hidden"
                  >
                    <div
                      className="h-full bg-emerald-400 transition-all duration-150 ease-out rounded-full"
                      style={{ width: `${Math.max(3, currentFileProgress)}%` }}
                    />
                  </div>
                </div>
              </div>
            ) : (
              <>
                {/* Determinate Progress Bar (Single Image) */}
                <div className="space-y-2">
                  <div
                    role="progressbar"
                    aria-valuenow={encodeProgress}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label="LSB encoding progress"
                    className="w-full h-2.5 bg-slate-950 border border-slate-800 rounded-full overflow-hidden"
                  >
                    <div
                      className="h-full bg-emerald-500 transition-all duration-150 ease-out rounded-full"
                      style={{ width: `${Math.max(4, encodeProgress)}%` }}
                    />
                  </div>

                  <div className="flex items-center justify-between text-[11px] font-mono text-slate-500">
                    <span>{bitsPerChannel}-bit RGB LSB</span>
                    <span>{usePassword ? 'AES-256-GCM' : 'UTF-8 Payload'}</span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-800 text-[11px] text-slate-400">
                  <div className={encodeProgress >= 10 ? 'text-emerald-400 font-medium' : ''}>
                    01. Canvas Rasterization
                  </div>
                  <div className={encodeProgress >= 28 ? 'text-emerald-400 font-medium' : ''}>
                    02. {usePassword ? 'Key Derivation' : 'Payload Framing'}
                  </div>
                  <div className={encodeProgress >= 52 ? 'text-emerald-400 font-medium' : ''}>
                    03. LSB Bit Modulation{noiseInjection ? ' & Noise' : ''}
                  </div>
                  <div className={encodeProgress >= 90 ? 'text-emerald-400 font-medium' : ''}>
                    04. Lossless PNG Export
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}
      {/* Top Banner Notice */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 sm:p-5 shadow-lg flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="p-2 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 mt-0.5">
            <Shield className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-white flex items-center gap-2">
              Zero-Knowledge Security Architecture
              <span className="text-[11px] font-semibold text-emerald-400 px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/20">
                Guaranteed
              </span>
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              The password is <strong>never stored</strong> in the image file—not even as a hash. AES-256-GCM authenticated encryption ensures only someone with the exact password can decrypt and reveal your message.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs font-mono text-slate-400 bg-slate-950 px-3 py-1.5 rounded-lg border border-slate-800 self-stretch sm:self-auto justify-center">
          <KeyRound className="w-3.5 h-3.5 text-emerald-400" />
          <span>PBKDF2-100K + AES-256-GCM</span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left Column: Image Selection & Details */}
        <div className="lg:col-span-6 space-y-6">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-200 uppercase tracking-wider flex items-center gap-2">
                  {batchMode ? (
                    <Layers className="w-4 h-4 text-emerald-400" />
                  ) : (
                    <FileImage className="w-4 h-4 text-emerald-400" />
                  )}
                  1. {batchMode ? 'Select Carrier Images (Batch)' : 'Select Carrier Image'}
                </h3>
                <p className="text-xs text-slate-400">
                  {batchMode
                    ? 'Drop multiple images to encrypt the same secret across all of them'
                    : 'Accepts every format: PNG, JPEG, WebP, BMP, GIF, SVG'}
                </p>
              </div>

              {/* Single vs Batch Mode Switch */}
              <div className="flex items-center p-1 bg-slate-950 border border-slate-800 rounded-xl shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setBatchMode(false);
                    setEncodeError(null);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                    !batchMode
                      ? 'bg-emerald-500 text-slate-950 font-bold'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Single Image
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setBatchMode(true);
                    setEncodeError(null);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap cursor-pointer flex items-center gap-1.5 ${
                    batchMode
                      ? 'bg-emerald-500 text-slate-950 font-bold'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>Batch Mode{batchItems.length > 0 ? ` (${batchItems.length})` : ''}</span>
                </button>
              </div>
            </div>

            {!batchMode ? (
              <>
                {/* Single Image Drag & Drop Upload Zone */}
                <div
                  id="drop-zone"
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragOver(true);
                  }}
                  onDragLeave={() => setIsDragOver(false)}
                  onDrop={handleDrop}
                  onClick={() => fileInputRef.current?.click()}
                  className={`relative border-2 border-dashed rounded-xl p-5 text-center cursor-pointer transition-all ${
                    isDragOver
                      ? 'border-emerald-500 bg-emerald-500/10'
                      : 'border-slate-700/80 hover:border-slate-600 bg-slate-950/60'
                  }`}
                >
                  <input
                    id="file-input"
                    ref={fileInputRef}
                    type="file"
                    accept="image/*,.png,.jpg,.jpeg,.webp,.bmp,.gif,.svg,.avif,.tiff"
                    className="hidden"
                    onChange={(e) => {
                      if (e.target.files && e.target.files.length > 1) {
                        setBatchMode(true);
                        handleBatchFiles(e.target.files);
                      } else if (e.target.files && e.target.files[0]) {
                        handleFileUpload(e.target.files[0]);
                      }
                    }}
                  />

                  {imageSrc ? (
                    <FilePreview
                      src={imageSrc}
                      kind="image"
                      fileName={imageMeta?.name}
                      width={imageMeta?.width}
                      height={imageMeta?.height}
                      sizeBytes={imageMeta?.sizeBytes}
                      formatLabel={imageMeta?.format}
                      accent="emerald"
                      heading="Carrier Image Preview"
                      onReplace={() => fileInputRef.current?.click()}
                    />
                  ) : (
                    <div className="py-8 space-y-3">
                      <div className="w-12 h-12 rounded-full bg-slate-800/80 flex items-center justify-center mx-auto text-emerald-400 border border-slate-700">
                        <Upload className="w-6 h-6" />
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-slate-200">Drag & drop your image here or browse</p>
                        <p className="text-xs text-slate-500 mt-1">
                          Supports all formats: PNG, JPG, JPEG, WebP, BMP, GIF, SVG
                        </p>
                      </div>
                    </div>
                  )}
                </div>

                {/* Quick Sample Presets */}
                <div className="space-y-2 pt-2 border-t border-slate-800/80">
                  <span className="text-xs font-semibold text-slate-400">Or use instant demo images:</span>
                  <div className="grid grid-cols-3 gap-2">
                    {SAMPLE_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        id={`preset-${preset.id}`}
                        type="button"
                        onClick={() => loadPreset(preset)}
                        className="p-2 rounded-lg bg-slate-950 border border-slate-800 hover:border-emerald-500/50 hover:bg-slate-800/40 text-left transition-all group"
                      >
                        <div className="text-xs font-semibold text-slate-300 group-hover:text-emerald-400 truncate">
                          {preset.name}
                        </div>
                        <div className="text-[10px] text-slate-500 truncate">{preset.category}</div>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Real-Time Size & Capacity Estimator */}
                {imageMeta && (
                  <div
                    id="realtime-size-estimator"
                    className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-3.5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="space-y-0.5">
                        <span className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                          <Gauge className="w-4 h-4 text-emerald-400" />
                          <span>Real-Time Size Estimator</span>
                        </span>
                        <div className="text-[11px] font-mono tabular-nums text-slate-400">
                          {imageMeta.width.toLocaleString()}×{imageMeta.height.toLocaleString()} px ·{' '}
                          {bitsPerChannel}-bit RGB LSB ·{' '}
                          {usePassword ? 'AES-256-GCM' : 'Plaintext UTF-8'}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => setBitsPerChannel(altBitsPerChannel)}
                        className="text-[11px] font-mono tabular-nums text-emerald-400 hover:text-emerald-300 underline cursor-pointer whitespace-nowrap"
                      >
                        Switch to {altBitsPerChannel}-bit ({formatCapacityBytes(altCapacityInfo.maxPayloadBytes)})
                      </button>
                    </div>

                    {/* Hero Maximum Hideable Capacity */}
                    <div className="flex flex-wrap items-baseline justify-between gap-2 pt-1 border-t border-slate-800/80">
                      <div>
                        <span className="text-[11px] text-slate-400 block">
                          Maximum Hideable Secret Data
                        </span>
                        <div className="flex items-baseline gap-2 mt-0.5">
                          <span className="text-xl font-bold font-mono tabular-nums text-emerald-400">
                            {formatCapacityBytes(capacityInfo.maxPayloadBytes)}
                          </span>
                          <span className="text-xs font-mono tabular-nums text-slate-400">
                            ({capacityInfo.maxPayloadBytes.toLocaleString()} bytes)
                          </span>
                        </div>
                      </div>

                      <div className="text-right font-mono tabular-nums">
                        <span className="text-[11px] text-slate-400 block">Approx. Text Capacity</span>
                        <span className="text-xs font-semibold text-slate-200">
                          ~{capacityInfo.maxPayloadBytes.toLocaleString()} chars · ~
                          {Math.floor(capacityInfo.maxPayloadBytes / 6).toLocaleString()} words
                        </span>
                      </div>
                    </div>

                    {/* Segmented Allocation Bar (Header Overhead + Payload + Free) */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
                        <span className="text-slate-400">
                          Projected Packet: <strong className="text-slate-200">{estimatedEmbeddedPacketBytes.toLocaleString()} B</strong> / {capacityInfo.totalCapacityBytes.toLocaleString()} B
                        </span>
                        <span
                          className={`font-semibold ${
                            exceedsSingleCapacity
                              ? 'text-rose-400'
                              : capacityUsedPercent > 85
                              ? 'text-amber-400'
                              : 'text-emerald-400'
                          }`}
                        >
                          {exceedsSingleCapacity
                            ? `Over limit by ${overflowBytes.toLocaleString()} B`
                            : capacityUsedPercent > 85
                            ? `Near limit (${capacityUsedPercent.toFixed(1)}%)`
                            : `${capacityUsedPercent.toFixed(1)}% used · Fits cleanly`}
                        </span>
                      </div>

                      <div
                        role="progressbar"
                        aria-valuenow={Math.round(capacityUsedPercent)}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-label="Estimated carrier capacity usage"
                        className="w-full h-2.5 bg-slate-900 border border-slate-800 rounded-full overflow-hidden flex"
                      >
                        {overheadSharePercent > 0 && (
                          <div
                            title={`Header & crypto overhead: ${capacityInfo.headerOverheadBytes} bytes`}
                            className="h-full bg-cyan-500/80 transition-all duration-200"
                            style={{ width: `${Math.max(1, overheadSharePercent)}%` }}
                          />
                        )}
                        {payloadSharePercent > 0 && (
                          <div
                            title={`Message payload: ${messageBytes} bytes`}
                            className={`h-full transition-all duration-200 ${
                              exceedsSingleCapacity
                                ? 'bg-rose-500'
                                : capacityUsedPercent > 85
                                ? 'bg-amber-500'
                                : 'bg-emerald-500'
                            }`}
                            style={{ width: `${payloadSharePercent}%` }}
                          />
                        )}
                      </div>
                    </div>

                    {/* 3-Column Quantitative Breakdown */}
                    <div className="grid grid-cols-3 gap-2 pt-1 text-[11px] font-mono tabular-nums">
                      <div className="px-2.5 py-2 rounded-lg bg-slate-900/70 border border-slate-800/80">
                        <span className="text-slate-500 font-sans block">Raw Pixel Pool</span>
                        <span className="text-slate-200 font-semibold">
                          {capacityInfo.totalCapacityBytes.toLocaleString()} B
                        </span>
                      </div>
                      <div className="px-2.5 py-2 rounded-lg bg-slate-900/70 border border-slate-800/80">
                        <span className="text-slate-500 font-sans block">
                          {usePassword ? 'Header + Crypto' : 'STEG Header'}
                        </span>
                        <span className="text-cyan-400 font-semibold">
                          {capacityInfo.headerOverheadBytes} B
                        </span>
                      </div>
                      <div className="px-2.5 py-2 rounded-lg bg-slate-900/70 border border-slate-800/80">
                        <span className="text-slate-500 font-sans block">Free Message Space</span>
                        <span
                          className={`font-semibold ${
                            exceedsSingleCapacity ? 'text-rose-400' : 'text-emerald-400'
                          }`}
                        >
                          {exceedsSingleCapacity ? '0 B' : `${remainingBytes.toLocaleString()} B`}
                        </span>
                      </div>
                    </div>
                  </div>
                )}
              </>
            ) : (
              <>
                {/* Batch Drag & Drop Multi-Image Zone */}
                <div
                  id="batch-drop-zone"
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragOver(true);
                  }}
                  onDragLeave={() => setIsDragOver(false)}
                  onDrop={handleDrop}
                  onClick={() => batchFileInputRef.current?.click()}
                  className={`border-2 border-dashed rounded-xl p-6 text-center cursor-pointer transition-all ${
                    isDragOver
                      ? 'border-emerald-500 bg-emerald-500/10'
                      : 'border-slate-700/80 hover:border-emerald-500/50 bg-slate-950/60'
                  }`}
                >
                  <input
                    id="batch-file-input"
                    ref={batchFileInputRef}
                    type="file"
                    multiple
                    accept="image/*,.png,.jpg,.jpeg,.webp,.bmp,.gif,.svg,.avif,.tiff"
                    className="hidden"
                    onChange={(e) => {
                      if (e.target.files && e.target.files.length > 0) {
                        handleBatchFiles(e.target.files);
                        e.target.value = '';
                      }
                    }}
                  />
                  <div className="w-11 h-11 rounded-full bg-slate-800/80 flex items-center justify-center mx-auto text-emerald-400 border border-slate-700 mb-2.5">
                    <Layers className="w-5 h-5" />
                  </div>
                  <p className="text-sm font-semibold text-slate-200">
                    Drag & drop multiple images here or browse
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    Each carrier receives an independent salt & IV encryption header
                  </p>
                </div>

                {/* Batch Queue Toolbar */}
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      disabled={isEncoding}
                      onClick={handleLoadAllPresetsToBatch}
                      className="text-emerald-400 hover:text-emerald-300 disabled:opacity-40 disabled:cursor-not-allowed font-semibold underline cursor-pointer whitespace-nowrap"
                    >
                      + Add 3 Demo Preset Images
                    </button>
                    {imageSrc && imageMeta && (
                      <button
                        id="queue-current-image-btn"
                        type="button"
                        disabled={isEncoding}
                        onClick={handleAddCurrentImageToBatch}
                        className="text-cyan-400 hover:text-cyan-300 disabled:opacity-40 disabled:cursor-not-allowed font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Queue Current Image</span>
                      </button>
                    )}
                  </div>

                  {batchItems.length > 0 && (
                    <button
                      type="button"
                      disabled={isEncoding}
                      onClick={() => {
                        setBatchItems([]);
                        setQueueFilter('all');
                      }}
                      className="text-slate-400 hover:text-rose-400 disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Clear Queue ({batchItems.length})</span>
                    </button>
                  )}
                </div>

                {/* Single Shared Encryption Parameter Profile */}
                <div
                  id="batch-shared-params"
                  className="p-3 rounded-xl bg-slate-950/90 border border-slate-800 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-200 flex items-center gap-1.5">
                      <Sliders className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Shared Encryption Profile (Applied to Queue)</span>
                    </span>
                    <span className="text-[11px] font-mono text-slate-500">Unique Salt & IV / file</span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-[11px] font-mono tabular-nums">
                    <div className="px-2.5 py-1.5 rounded-lg bg-slate-900/70 border border-slate-800/80">
                      <span className="text-slate-500 font-sans block">Payload</span>
                      <span className={messageBytes > 0 ? 'text-slate-200 font-semibold' : 'text-amber-400 font-semibold'}>
                        {messageBytes > 0 ? `${messageBytes.toLocaleString()} B` : 'Not set'}
                      </span>
                    </div>
                    <div className="px-2.5 py-1.5 rounded-lg bg-slate-900/70 border border-slate-800/80">
                      <span className="text-slate-500 font-sans block">Protection</span>
                      <span className={usePassword ? 'text-emerald-400 font-semibold' : 'text-amber-400 font-semibold'}>
                        {usePassword ? 'AES-256-GCM' : 'Plaintext'}
                      </span>
                    </div>
                    <div className="px-2.5 py-1.5 rounded-lg bg-slate-900/70 border border-slate-800/80">
                      <span className="text-slate-500 font-sans block">Bit Depth / Camouflage</span>
                      <span className="text-slate-200 font-semibold">
                        {bitsPerChannel}-bit LSB{noiseInjection ? ` · σ=${NOISE_SIGMA_MAP[noiseStrength].toFixed(2)}` : ''}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Batch Real-Time Size Estimator */}
                {batchTotalCount > 0 && limitingBatchEntry && (
                  <div
                    id="batch-size-estimator"
                    className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-slate-200 flex items-center gap-1.5">
                        <Gauge className="w-4 h-4 text-emerald-400" />
                        <span>Batch Size Estimator ({bitsPerChannel}-bit · {usePassword ? 'Encrypted' : 'Plaintext'})</span>
                      </span>
                      <span
                        className={`font-mono tabular-nums font-semibold ${
                          batchCompatibleCount === batchTotalCount ? 'text-emerald-400' : 'text-amber-400'
                        }`}
                      >
                        {batchCompatibleCount}/{batchTotalCount} carriers fit message
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px] font-mono tabular-nums">
                      <div className="px-2.5 py-1.5 rounded-lg bg-slate-900/70 border border-slate-800/80">
                        <span className="text-slate-500 font-sans block">Uniform Limit (Min)</span>
                        <span className="text-emerald-400 font-semibold">
                          {formatCapacityBytes(limitingBatchEntry.cap.maxPayloadBytes)}
                        </span>
                      </div>
                      <div className="px-2.5 py-1.5 rounded-lg bg-slate-900/70 border border-slate-800/80">
                        <span className="text-slate-500 font-sans block">Limiting Image</span>
                        <span className="text-slate-200 font-semibold truncate block" title={limitingBatchEntry.item.name}>
                          {limitingBatchEntry.item.width}×{limitingBatchEntry.item.height}px
                        </span>
                      </div>
                      <div className="px-2.5 py-1.5 rounded-lg bg-slate-900/70 border border-slate-800/80 col-span-2 sm:col-span-1">
                        <span className="text-slate-500 font-sans block">Queue Total Pool</span>
                        <span className="text-slate-200 font-semibold">
                          {formatCapacityBytes(batchTotalAggregateBytes)}
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                {/* Queue Status Visualization & Global Batch Progress */}
                {batchTotalCount > 0 && (
                  <div
                    id="batch-global-progress"
                    className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-slate-200">
                        Queue Status & Global Progress
                      </span>
                      <div className="flex items-center gap-3">
                        {!isEncoding && batchErrorCount > 0 && (
                          <button
                            id="retry-failed-batch-btn"
                            type="button"
                            onClick={() => runBatchQueue('failed')}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-400 hover:text-rose-300 underline cursor-pointer whitespace-nowrap"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>Retry Failed ({batchErrorCount})</span>
                          </button>
                        )}
                        {!isEncoding && batchProcessedCount > 0 && (
                          <button
                            id="requeue-all-batch-btn"
                            type="button"
                            onClick={handleRequeueAll}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-400 hover:text-slate-200 underline cursor-pointer whitespace-nowrap"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>Re-queue All</span>
                          </button>
                        )}
                        <span className="font-mono font-bold tabular-nums text-emerald-400">
                          {batchGlobalPercent}%
                        </span>
                      </div>
                    </div>

                    <div
                      id="batch-global-progressbar"
                      role="progressbar"
                      aria-valuenow={batchGlobalPercent}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-label="Global batch encryption progress"
                      className="w-full h-2.5 bg-slate-900 border border-slate-800 rounded-full overflow-hidden flex"
                    >
                      {batchSuccessPercent > 0 && (
                        <div
                          className="h-full bg-emerald-500 transition-all duration-200 ease-out"
                          style={{ width: `${batchSuccessPercent}%` }}
                        />
                      )}
                      {batchErrorPercent > 0 && (
                        <div
                          className="h-full bg-rose-500 transition-all duration-200 ease-out"
                          style={{ width: `${batchErrorPercent}%` }}
                        />
                      )}
                      {batchActiveFractionPercent > 0 && (
                        <div
                          className="h-full bg-emerald-400/70 transition-all duration-150 ease-out"
                          style={{ width: `${batchActiveFractionPercent}%` }}
                        />
                      )}
                    </div>

                    {/* Queue State Breakdown & Filter Tabs */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                      <span className="text-[11px] font-mono tabular-nums text-slate-400">
                        {batchEncodingCount > 0
                          ? `Encrypting ${Math.min(batchProcessedCount + 1, batchTotalCount)} of ${batchTotalCount}`
                          : batchProcessedCount === batchTotalCount
                          ? `${batchDoneCount} of ${batchTotalCount} encrypted`
                          : batchProcessedCount > 0
                          ? `${batchProcessedCount} of ${batchTotalCount} processed`
                          : `${batchTotalCount} ${batchTotalCount === 1 ? 'file' : 'files'} queued`}
                      </span>

                      <div className="flex items-center p-0.5 rounded-lg bg-slate-900 border border-slate-800 text-[11px] font-mono tabular-nums">
                        <button
                          type="button"
                          onClick={() => setQueueFilter('all')}
                          className={`px-2 py-0.5 rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                            queueFilter === 'all'
                              ? 'bg-slate-800 text-slate-100 font-semibold'
                              : 'text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          All ({batchTotalCount})
                        </button>
                        <button
                          type="button"
                          onClick={() => setQueueFilter('ready')}
                          className={`px-2 py-0.5 rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                            queueFilter === 'ready'
                              ? 'bg-slate-800 text-slate-100 font-semibold'
                              : 'text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          Queued ({batchReadyCount + batchEncodingCount})
                        </button>
                        <button
                          type="button"
                          onClick={() => setQueueFilter('done')}
                          className={`px-2 py-0.5 rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                            queueFilter === 'done'
                              ? 'bg-emerald-500/20 text-emerald-300 font-semibold'
                              : batchDoneCount > 0
                              ? 'text-emerald-400 hover:text-emerald-300'
                              : 'text-slate-500 hover:text-slate-300'
                          }`}
                        >
                          Done ({batchDoneCount})
                        </button>
                        <button
                          type="button"
                          onClick={() => setQueueFilter('error')}
                          className={`px-2 py-0.5 rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                            queueFilter === 'error'
                              ? 'bg-rose-500/20 text-rose-300 font-semibold'
                              : batchErrorCount > 0
                              ? 'text-rose-400 hover:text-rose-300'
                              : 'text-slate-500 hover:text-slate-300'
                          }`}
                        >
                          Failed ({batchErrorCount})
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* Queued Batch Images List */}
                {batchItems.length > 0 && (
                  <div id="batch-queue-list" className="space-y-2 max-h-80 overflow-y-auto pr-1">
                    {batchItems
                      .map((item, idx) => ({ item, idx }))
                      .filter(({ item }) => {
                        if (queueFilter === 'all') return true;
                        if (queueFilter === 'ready') return item.status === 'ready' || item.status === 'encoding';
                        return item.status === queueFilter;
                      })
                      .map(({ item, idx }) => {
                        const cap = calculateCapacity(item.width, item.height, bitsPerChannel, usePassword);
                        const fitsPayload = estimatedTotalPayloadBytes <= cap.maxPayloadBytes;

                        return (
                          <div
                            key={item.id}
                            className={`p-2.5 rounded-xl bg-slate-950 border transition-colors ${
                              item.status === 'encoding'
                                ? 'border-emerald-500/50 bg-emerald-950/10'
                                : item.status === 'error'
                                ? 'border-rose-500/40'
                                : item.status === 'done'
                                ? 'border-emerald-800/50'
                                : 'border-slate-800'
                            }`}
                          >
                            <div className="flex items-center gap-3">
                              <span className="text-[11px] font-mono tabular-nums text-slate-500 w-6 text-right shrink-0">
                                #{String(idx + 1).padStart(2, '0')}
                              </span>
                              <img
                                src={item.result ? item.result.stegoDataUrl : item.dataUrl}
                                alt={item.name}
                                referrerPolicy="no-referrer"
                                className="w-11 h-11 rounded-lg object-cover border border-slate-800 shrink-0 bg-slate-900"
                              />
                              <div className="flex-1 min-w-0">
                                <div className="text-xs font-semibold text-slate-200 truncate" title={item.name}>
                                  {item.name}
                                </div>
                                <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-400 font-mono tabular-nums mt-0.5">
                                  <span>{item.width}×{item.height}px</span>
                                  <span aria-hidden="true">·</span>
                                  <span>{(item.sizeBytes / 1024).toFixed(1)} KB</span>
                                  <span aria-hidden="true">·</span>
                                  <span className={fitsPayload ? 'text-emerald-400' : 'text-rose-400'}>
                                    {fitsPayload
                                      ? `Max ${formatCapacityBytes(cap.maxPayloadBytes)}`
                                      : `Too small (max ${formatCapacityBytes(cap.maxPayloadBytes)})`}
                                  </span>
                                </div>
                                {item.status === 'error' && item.error && (
                                  <p className="text-[11px] text-rose-400 mt-0.5 truncate" title={item.error}>
                                    {item.error}
                                  </p>
                                )}
                              </div>

                              <div className="flex items-center gap-2 shrink-0">
                                {item.status === 'ready' && (
                                  <span
                                    className={`inline-flex items-center gap-1 text-[11px] font-mono ${
                                      fitsPayload ? 'text-slate-400' : 'text-amber-400'
                                    }`}
                                  >
                                    <Clock className="w-3.5 h-3.5" />
                                    <span>{fitsPayload ? 'Queued' : 'Will fail'}</span>
                                  </span>
                                )}
                                {item.status === 'done' && (
                                  <>
                                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-400">
                                      <CheckCircle2 className="w-3.5 h-3.5" />
                                      <span>Encrypted</span>
                                    </span>
                                    {item.result && (
                                      <button
                                        type="button"
                                        aria-label={`Download ${item.name}`}
                                        title="Download stego PNG"
                                        onClick={() => item.result && triggerResultDownload(item.result, item.name)}
                                        className="p-1 rounded-lg text-emerald-400 hover:text-emerald-300 hover:bg-slate-900 transition-colors cursor-pointer"
                                      >
                                        <Download className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                  </>
                                )}
                                {item.status === 'error' && (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-400">
                                    <AlertCircle className="w-3.5 h-3.5" />
                                    <span>Failed</span>
                                  </span>
                                )}
                                {item.status === 'encoding' && (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-mono tabular-nums text-emerald-400 font-semibold">
                                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                                    <span>{currentFileProgress}%</span>
                                  </span>
                                )}
                                <button
                                  type="button"
                                  aria-label={`Remove ${item.name}`}
                                  disabled={isEncoding}
                                  onClick={() =>
                                    setBatchItems((prev) => prev.filter((entry) => entry.id !== item.id))
                                  }
                                  className="p-1 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-slate-900 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>

                            {/* Real-Time Per-Item Progress Bar */}
                            <div className="mt-2.5 pl-9 space-y-1">
                              <div className="flex items-center justify-between text-[10px] font-mono tabular-nums">
                                <span
                                  className={`truncate ${
                                    item.status === 'encoding'
                                      ? 'text-emerald-400'
                                      : item.status === 'done'
                                      ? 'text-emerald-300'
                                      : item.status === 'error'
                                      ? 'text-rose-400'
                                      : 'text-slate-500'
                                  }`}
                                >
                                  {item.status === 'encoding'
                                    ? item.stage || currentFileStage || 'Encrypting...'
                                    : item.status === 'done'
                                    ? `Completed · PSNR ${item.result && item.result.psnr >= 99 ? '>90' : item.result?.psnr ?? '—'} dB`
                                    : item.status === 'error'
                                    ? 'Failed'
                                    : 'Waiting in queue'}
                                </span>
                                <span
                                  className={
                                    item.status === 'done' || item.status === 'encoding'
                                      ? 'text-emerald-400 font-semibold'
                                      : item.status === 'error'
                                      ? 'text-rose-400 font-semibold'
                                      : 'text-slate-500'
                                  }
                                >
                                  {item.status === 'done' ? '100%' : `${item.progress}%`}
                                </span>
                              </div>
                              <div
                                role="progressbar"
                                aria-valuenow={item.status === 'done' ? 100 : item.progress}
                                aria-valuemin={0}
                                aria-valuemax={100}
                                aria-label={`Encoding progress for ${item.name}`}
                                className="w-full h-1.5 bg-slate-900 border border-slate-800 rounded-full overflow-hidden"
                              >
                                <div
                                  className={`h-full transition-all duration-150 ease-out rounded-full ${
                                    item.status === 'error'
                                      ? 'bg-rose-500'
                                      : item.status === 'done'
                                      ? 'bg-emerald-500'
                                      : item.status === 'encoding'
                                      ? 'bg-emerald-400'
                                      : 'bg-slate-700'
                                  }`}
                                  style={{
                                    width: `${
                                      item.status === 'done'
                                        ? 100
                                        : item.status === 'error'
                                        ? 100
                                        : item.status === 'encoding'
                                        ? Math.max(4, item.progress)
                                        : 0
                                    }%`,
                                  }}
                                />
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    {batchItems.filter((item) => {
                      if (queueFilter === 'all') return true;
                      if (queueFilter === 'ready') return item.status === 'ready' || item.status === 'encoding';
                      return item.status === queueFilter;
                    }).length === 0 && (
                      <div className="py-6 text-center text-xs text-slate-500 border border-dashed border-slate-800 rounded-xl">
                        No queued images match the "{queueFilter}" filter.
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        </div>

        {/* Right Column: Secret Message & Password Encryption */}
        <div className="lg:col-span-6 space-y-6">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl space-y-5">
            <div>
              <h3 className="text-sm font-bold text-slate-200 uppercase tracking-wider flex items-center gap-2">
                <FileText className="w-4 h-4 text-emerald-400" />
                2. Enter Secret Message
              </h3>
              <p className="text-xs text-slate-400">The confidential text to hide inside the image pixels</p>
            </div>

            {/* Quick Sample Message Buttons */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] text-slate-500">Insert sample:</span>
              {SAMPLE_MESSAGES.map((s, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setMessage(s.text)}
                  className="px-2 py-0.5 rounded text-[11px] font-medium bg-slate-800 text-slate-300 hover:text-emerald-400 hover:bg-slate-700/60 border border-slate-700/50 transition-colors"
                >
                  {s.title}
                </button>
              ))}
            </div>

            {/* Message Textarea */}
            <div className="space-y-1">
              <textarea
                id="secret-message-input"
                rows={4}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Type or paste your secret message here..."
                className="w-full px-3.5 py-3 rounded-xl bg-slate-950 border border-slate-800 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 text-slate-100 placeholder-slate-600 text-sm font-mono resize-y transition-all"
              />
              <div id="message-size-status" className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400 px-1 font-mono tabular-nums">
                <span>
                  {message.length} chars · {messageBytes.toLocaleString()} B
                  {activeMaxBytes > 0 ? ` / ${activeMaxBytes.toLocaleString()} B max` : ''}
                </span>
                {messageBytes > 0 && (
                  activeMaxBytes > 0 && messageBytes > activeMaxBytes ? (
                    <span className="text-rose-400 font-semibold">
                      Exceeds limit by {(messageBytes - activeMaxBytes).toLocaleString()} B
                    </span>
                  ) : (
                    <span className={capacityUsedPercent > 85 ? 'text-amber-400' : 'text-emerald-400'}>
                      Fits in carrier{!batchMode && activeMaxBytes > 0 ? ` (${(activeMaxBytes - messageBytes).toLocaleString()} B free)` : ''}
                    </span>
                  )
                )}
              </div>
            </div>

            {/* Embed Auto-Generated QR Code Section */}
            <div className="pt-3 border-t border-slate-800/80 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 min-w-0">
                  <QrCode className={`w-4 h-4 shrink-0 ${embedQrEnabled ? 'text-cyan-400' : 'text-slate-500'}`} />
                  <div>
                    <span className="text-sm font-semibold text-slate-200 block">
                      Embed QR Code in Hidden Message
                    </span>
                    <span className="text-[11px] text-slate-400 block">
                      Auto-generates a scannable QR matrix packed into the stego payload
                    </span>
                  </div>
                </div>
                <button
                  id="embed-qr-toggle"
                  type="button"
                  role="switch"
                  aria-checked={embedQrEnabled}
                  aria-label="Embed auto-generated QR code in hidden message"
                  onClick={() => setEmbedQrEnabled((prev) => !prev)}
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 ${
                    embedQrEnabled ? 'bg-cyan-500' : 'bg-slate-800'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                      embedQrEnabled ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {embedQrEnabled && (
                <div
                  id="qr-generator-panel"
                  className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div
                      role="group"
                      aria-label="QR code text source"
                      className="flex items-center p-0.5 bg-slate-900 border border-slate-800 rounded-lg"
                    >
                      <button
                        id="qr-source-sync-btn"
                        type="button"
                        onClick={() => setQrSyncWithMessage(true)}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                          qrSyncWithMessage
                            ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        Sync Secret Message
                      </button>
                      <button
                        id="qr-source-custom-btn"
                        type="button"
                        onClick={() => setQrSyncWithMessage(false)}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                          !qrSyncWithMessage
                            ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        Custom QR Text / URL
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5 text-[11px]">
                      <span className="text-slate-400">ECC:</span>
                      <div className="flex items-center p-0.5 bg-slate-900 border border-slate-800 rounded-lg font-mono">
                        {(['L', 'M', 'Q', 'H'] as const).map((level) => (
                          <button
                            key={level}
                            type="button"
                            onClick={() => setQrErrorCorrection(level)}
                            className={`px-2 py-0.5 rounded text-[11px] font-semibold transition-colors cursor-pointer ${
                              qrErrorCorrection === level
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : 'text-slate-400 hover:text-slate-200'
                            }`}
                          >
                            {level}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {!qrSyncWithMessage && (
                    <div>
                      <input
                        id="qr-custom-text-input"
                        type="text"
                        value={qrCustomText}
                        onChange={(e) => setQrCustomText(e.target.value)}
                        placeholder="Enter URL, verification code, or text to auto-generate QR..."
                        className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 text-xs text-slate-100 placeholder-slate-500 font-mono"
                      />
                    </div>
                  )}

                  {generatedQr ? (
                    <div className="flex flex-col sm:flex-row items-center gap-4 pt-1">
                      <div className="p-2 bg-white rounded-xl border border-slate-700 shrink-0 shadow-md">
                        <img
                          id="auto-qr-preview"
                          src={generatedQr.dataUrl}
                          alt="Auto-generated QR code preview"
                          className="w-24 h-24 object-contain block"
                        />
                      </div>

                      <div className="flex-1 min-w-0 w-full space-y-2 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-semibold text-cyan-300">
                            Auto-Generated QR Ready
                          </span>
                          <span className="font-mono tabular-nums text-[11px] text-slate-400">
                            {generatedQr.size}×{generatedQr.size} · ECC-{generatedQr.ecc} · +{qrPayloadOverheadBytes} B
                          </span>
                        </div>

                        <p className="text-[11px] font-mono text-slate-400 truncate" title={generatedQr.text}>
                          Encodes: {generatedQr.text}
                        </p>

                        <button
                          type="button"
                          onClick={() => {
                            const link = document.createElement('a');
                            link.href = generatedQr.dataUrl;
                            link.download = `stego_qr_${Date.now()}.png`;
                            document.body.appendChild(link);
                            link.click();
                            document.body.removeChild(link);
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-[11px] font-semibold text-slate-200 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5 text-cyan-400" />
                          <span>Download QR PNG</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500 py-2 text-center border border-dashed border-slate-800 rounded-lg">
                      {qrSyncWithMessage
                        ? 'Type a secret message above to auto-generate its QR code.'
                        : 'Enter QR text or a URL above to auto-generate the QR code.'}
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* Password Protection Section */}
            <div className="pt-3 border-t border-slate-800/80 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Lock className={`w-4 h-4 ${usePassword ? 'text-emerald-400' : 'text-slate-500'}`} />
                  <span className="text-sm font-semibold text-slate-200">Password Protection (AES-256-GCM)</span>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    id="password-protection-toggle"
                    type="checkbox"
                    checked={usePassword}
                    onChange={(e) => setUsePassword(e.target.checked)}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-slate-800 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-500" />
                </label>
              </div>

              {usePassword ? (
                <div className="space-y-3 p-4 rounded-xl bg-slate-950 border border-slate-800">
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">
                      Encryption Password <span className="text-rose-400">*</span>
                    </label>
                    <div className="relative">
                      <input
                        id="password-input"
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Enter a strong password..."
                        className="w-full pl-3.5 pr-10 py-2.5 rounded-lg bg-slate-900 border border-slate-800 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 text-sm text-slate-100 placeholder-slate-600 font-mono"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                    <div className="mt-2.5">
                      <PasswordStrengthMeter password={password} context="encode" />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">
                      Confirm Password <span className="text-slate-500 font-normal">(prevents typos)</span>
                    </label>
                    <input
                      id="confirm-password-input"
                      type={showPassword ? 'text' : 'password'}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter password to confirm..."
                      className={`w-full px-3.5 py-2.5 rounded-lg bg-slate-900 border focus:ring-1 text-sm text-slate-100 placeholder-slate-600 font-mono ${
                        confirmPassword && confirmPassword !== password
                          ? 'border-rose-500 focus:border-rose-500 focus:ring-rose-500'
                          : 'border-slate-800 focus:border-emerald-500 focus:ring-emerald-500'
                      }`}
                    />
                    {confirmPassword && confirmPassword !== password && (
                      <p className="text-[11px] text-rose-400 mt-1">Passwords do not match.</p>
                    )}
                  </div>

                  {/* Security clarification */}
                  <div className="flex items-start gap-2 p-2.5 rounded-lg bg-emerald-950/30 border border-emerald-800/30 text-[11px] text-emerald-300/90 leading-relaxed">
                    <Info className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <span>
                      <strong>Reminder:</strong> The password will <em>not</em> be hidden or stored in the image. You must share this password securely with the recipient via an out-of-band channel.
                    </span>
                  </div>
                </div>
              ) : (
                <div className="p-3 rounded-lg bg-amber-950/20 border border-amber-800/30 text-xs text-amber-300/80 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>Unencrypted: Anyone with a steganography decoder will be able to read this message directly.</span>
                </div>
              )}
            </div>

            {/* Steganography Settings (Bit Depth & Noise Injection) */}
            <div className="pt-3 border-t border-slate-800/80 space-y-3.5">
              <div className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-1.5 text-slate-400">
                  <Sliders className="w-3.5 h-3.5 text-slate-500" />
                  <span>LSB Bit Depth:</span>
                </div>
                <div className="flex items-center bg-slate-950 border border-slate-800 p-0.5 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setBitsPerChannel(1)}
                    className={`px-3 py-1 rounded text-xs font-medium transition-all cursor-pointer ${
                      bitsPerChannel === 1
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    1-bit (Ultra Stealth)
                  </button>
                  <button
                    type="button"
                    onClick={() => setBitsPerChannel(2)}
                    className={`px-3 py-1 rounded text-xs font-medium transition-all cursor-pointer ${
                      bitsPerChannel === 2
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    2-bit (2× Capacity)
                  </button>
                </div>
              </div>

              {/* Post-Encoding Gaussian Noise Injection Toggle */}
              <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-2.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-start gap-2 min-w-0">
                    <Waves
                      className={`w-4 h-4 shrink-0 mt-0.5 ${
                        noiseInjection ? 'text-cyan-400' : 'text-slate-500'
                      }`}
                    />
                    <div>
                      <span className="text-xs font-semibold text-slate-200 block">
                        Noise Injection (Gaussian LSB Camouflage)
                      </span>
                      <span className="text-[11px] text-slate-400 block">
                        Adds subtle post-encoding Gaussian noise to obscure LSB patterns against χ² and spatial entropy analysis while keeping hidden bits 100% decodable.
                      </span>
                    </div>
                  </div>
                  <button
                    id="noise-injection-toggle"
                    type="button"
                    role="switch"
                    aria-checked={noiseInjection}
                    aria-label="Toggle post-encoding Gaussian noise injection"
                    onClick={() => setNoiseInjection((prev) => !prev)}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 ${
                      noiseInjection ? 'bg-cyan-500' : 'bg-slate-800'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                        noiseInjection ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                {noiseInjection && (
                  <div
                    id="noise-strength-controls"
                    className="pt-2.5 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-2 text-[11px]"
                  >
                    <span className="text-slate-400 font-medium">
                      Noise Standard Deviation (σ = {NOISE_SIGMA_MAP[noiseStrength].toFixed(2)}):
                    </span>
                    <div
                      role="group"
                      aria-label="Gaussian noise injection strength"
                      className="flex items-center p-0.5 bg-slate-900 border border-slate-800 rounded-lg font-mono"
                    >
                      {(
                        [
                          { id: 'subtle', label: 'Subtle (0.85)' },
                          { id: 'balanced', label: 'Balanced (1.35)' },
                          { id: 'camouflage', label: 'Strong (2.00)' },
                        ] as Array<{ id: NoiseInjectionStrength; label: string }>
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setNoiseStrength(opt.id)}
                          className={`px-2 py-1 rounded text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                            noiseStrength === opt.id
                              ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30'
                              : 'text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Error Message */}
            {encodeError && (
              <div className="p-3 rounded-xl bg-rose-950/40 border border-rose-800 text-rose-300 text-xs flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <span className="leading-relaxed">{encodeError}</span>
              </div>
            )}

            {/* Encode Action Button */}
            <button
              id="encode-button"
              type="button"
              disabled={
                isEncoding ||
                !hasPayloadContent ||
                (embedQrEnabled && !effectiveQrSourceText.trim()) ||
                (batchMode ? batchItems.length === 0 : !imageSrc)
              }
              onClick={handleEncode}
              className="w-full py-3.5 px-6 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 disabled:cursor-not-allowed text-slate-950 font-bold text-sm shadow-lg shadow-emerald-500/20 flex items-center justify-center gap-2 transition-all cursor-pointer"
            >
              {isEncoding ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>
                    {batchMode
                      ? `Encrypting Batch (${encodeProgress}%)...`
                      : 'Encrypting & Embedding Data...'}
                  </span>
                </>
              ) : (
                <>
                  <Lock className="w-4 h-4" />
                  <span>
                    {batchMode
                      ? `Encode & Hide Across ${batchItems.length} ${batchItems.length === 1 ? 'Image' : 'Images'}`
                      : 'Encode & Hide Message in Image'}
                  </span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Batch Results Section */}
      {batchMode && batchItems.some((item) => item.status === 'done' || item.status === 'error') && (
        <div className="space-y-4 pt-4 border-t border-slate-800">
          <div className="bg-emerald-950/20 border border-emerald-800/40 rounded-2xl p-5 sm:p-6 shadow-xl space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white">
                    Batch Stego Processing Complete
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    {batchItems.filter((i) => i.status === 'done').length} of {batchItems.length} images encrypted with unique salts and saved as lossless PNG.
                  </p>
                </div>
              </div>

              {batchItems.some((i) => i.status === 'done') && (
                <button
                  id="download-all-results-btn"
                  type="button"
                  onClick={handleBatchDownloadAll}
                  className="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs sm:text-sm shadow-md flex items-center gap-2 transition-all whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>Download All Results ({batchItems.filter((i) => i.status === 'done').length})</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {batchItems
                .filter((item) => item.status === 'done' || item.status === 'error')
                .map((item) => (
                  <div
                    key={item.id}
                    className="p-4 rounded-xl bg-slate-900/90 border border-slate-800 flex flex-col justify-between gap-3"
                  >
                    <div className="flex items-center gap-3">
                      <img
                        src={item.result ? item.result.stegoDataUrl : item.dataUrl}
                        alt={item.name}
                        referrerPolicy="no-referrer"
                        className="w-14 h-14 rounded-lg object-cover border border-slate-800 shrink-0 bg-slate-950"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-bold text-white truncate">{item.name}</div>
                        {item.status === 'done' && item.result ? (
                          <div className="text-[11px] font-mono text-slate-400 mt-0.5">
                            {item.result.width}×{item.result.height}px · {item.result.usedBytes} B · PSNR{' '}
                            {item.result.psnr >= 99 ? '>90 dB' : `${item.result.psnr} dB`}
                          </div>
                        ) : (
                          <div className="text-[11px] text-rose-400 mt-0.5">{item.error}</div>
                        )}
                      </div>
                    </div>

                    {item.status === 'done' && item.result && (
                      <>
                        <StegoQualityGauge
                          psnr={item.result.psnr}
                          mse={item.result.mse}
                          bitsPerChannel={item.result.bitsPerChannel}
                          compact
                        />
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => item.result && triggerResultDownload(item.result, item.name)}
                          className="flex-1 py-2 px-3 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Download Result</span>
                        </button>
                        {onSendToDecoder && (
                          <button
                            type="button"
                            onClick={() =>
                              item.result &&
                              onSendToDecoder(item.result.stegoDataUrl, usePassword ? password : '')
                            }
                            className="py-2 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-emerald-400 border border-emerald-500/30 font-semibold text-xs flex items-center gap-1 transition-colors whitespace-nowrap cursor-pointer"
                          >
                            <span>Test in Decoder</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        )}
                        </div>
                      </>
                    )}
                  </div>
                ))}
            </div>
          </div>
        </div>
      )}

      {/* Result Section (Single Image Mode) */}
      {!batchMode && encodeResult && (
        <div className="space-y-6 pt-4 border-t border-slate-800">
          <div className="bg-emerald-950/20 border border-emerald-800/40 rounded-2xl p-5 sm:p-6 shadow-xl space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white">Message Successfully Encrypted & Hidden!</h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Saved in <strong>Lossless PNG</strong> format to preserve pixel bits without compression degradation.
                  </p>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center gap-3">
                <button
                  id="download-result-btn"
                  type="button"
                  onClick={handleDownload}
                  className="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs sm:text-sm shadow-md flex items-center gap-2 transition-all whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>Download Result</span>
                </button>

                {onSendToDecoder && (
                  <button
                    id="send-to-decoder-btn"
                    type="button"
                    onClick={() => onSendToDecoder(encodeResult.stegoDataUrl, usePassword ? password : '')}
                    className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-emerald-400 border border-emerald-500/30 font-semibold text-xs sm:text-sm flex items-center gap-2 transition-all"
                  >
                    <span>Test in Decoder</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            {/* Quick Metrics Bar */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-emerald-900/30 text-xs">
              <div className="bg-slate-900/80 p-2.5 rounded-lg border border-slate-800">
                <span className="text-slate-400 text-[11px] block">Payload Embedded:</span>
                <span className="font-mono text-emerald-400 font-bold">{encodeResult.usedBytes} bytes</span>
              </div>
              <div className="bg-slate-900/80 p-2.5 rounded-lg border border-slate-800">
                <span className="text-slate-400 text-[11px] block">Security:</span>
                <span className="font-mono text-emerald-400 font-bold">
                  {encodeResult.isEncrypted ? 'AES-256-GCM (Password)' : 'Plaintext UTF-8'}
                </span>
              </div>
              <div className="bg-slate-900/80 p-2.5 rounded-lg border border-slate-800">
                <span className="text-slate-400 text-[11px] block">Visual PSNR:</span>
                <span className="font-mono text-emerald-400 font-bold">
                  {encodeResult.psnr >= 99 ? '> 90 dB' : `${encodeResult.psnr} dB`}
                </span>
              </div>
              <div className="bg-slate-900/80 p-2.5 rounded-lg border border-slate-800">
                <span className="text-slate-400 text-[11px] block">Bit Modification & Noise:</span>
                <span className="font-mono text-emerald-400 font-bold">
                  {encodeResult.bitsPerChannel}-bit LSB
                  {encodeResult.noiseInjectionApplied && encodeResult.noiseSigma
                    ? ` + Gaussian (σ=${encodeResult.noiseSigma.toFixed(2)})`
                    : ' (±1 value)'}
                </span>
              </div>
            </div>
          </div>

          {/* Stego-Quality Visual Gauge */}
          <StegoQualityGauge
            psnr={encodeResult.psnr}
            mse={encodeResult.mse}
            bitsPerChannel={encodeResult.bitsPerChannel}
            usedPercentage={encodeResult.usedPercentage}
          />

          {/* Interactive Image Comparator */}
          <div className="space-y-3">
            <h4 className="text-sm font-bold text-slate-200 uppercase tracking-wider flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-emerald-400" />
              Visual Inspection & Stego Quality Analysis
            </h4>
            <ImageComparator
              originalUrl={encodeResult.originalDataUrl}
              stegoUrl={encodeResult.stegoDataUrl}
              psnr={encodeResult.psnr}
              mse={encodeResult.mse}
              width={encodeResult.width}
              height={encodeResult.height}
            />
          </div>
        </div>
      )}
    </div>
  );
};
