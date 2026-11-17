import React, { useState, useEffect, useRef } from 'react';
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
  Trash2
} from 'lucide-react';
import { SAMPLE_PRESETS, renderPresetToDataUrl } from '../utils/presets';
import { encodeMessageInImage, calculateCapacity } from '../utils/steganography';
import { EncodeResult } from '../types';
import { ImageComparator } from './ImageComparator';
import { FilePreview } from './FilePreview';
import { addHistoryEntry } from '../utils/historyLog';

interface BatchItem {
  id: string;
  name: string;
  dataUrl: string;
  width: number;
  height: number;
  sizeBytes: number;
  format: string;
  status: 'ready' | 'encoding' | 'done' | 'error';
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
  } | null>(null);

  // Message & Encryption State
  const [message, setMessage] = useState<string>('');
  const [usePassword, setUsePassword] = useState<boolean>(true);
  const [password, setPassword] = useState<string>('');
  const [confirmPassword, setConfirmPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [bitsPerChannel, setBitsPerChannel] = useState<1 | 2>(1);

  // Mode: Single vs Batch
  const [batchMode, setBatchMode] = useState<boolean>(false);
  const [batchItems, setBatchItems] = useState<BatchItem[]>([]);

  // Status & Output State
  const [isEncoding, setIsEncoding] = useState<boolean>(false);
  const [encodeProgress, setEncodeProgress] = useState<number>(0);
  const [encodeStage, setEncodeStage] = useState<string>('Preparing carrier...');
  const [currentFileProgress, setCurrentFileProgress] = useState<number>(0);
  const [currentFileName, setCurrentFileName] = useState<string>('');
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
    img.onload = () => {
      setImageSrc(dataUrl);
      setImageMeta({
        name: `${preset.name} (Built-in Preset)`,
        width: img.naturalWidth || 900,
        height: img.naturalHeight || 600,
        sizeBytes: Math.round(dataUrl.length * 0.75),
        format: 'PNG Preset',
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
        img.onload = () => {
          resolve({
            id: `${file.name}_${file.size}_${Math.random().toString(36).slice(2, 8)}`,
            name: file.name,
            dataUrl,
            width: img.naturalWidth,
            height: img.naturalHeight,
            sizeBytes: file.size,
            format: file.type ? file.type.split('/').pop()?.toUpperCase() || 'IMAGE' : file.name.split('.').pop()?.toUpperCase() || 'IMAGE',
            status: 'ready',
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
      img.onload = () => {
        setImageSrc(dataUrl);
        setImageMeta({
          name: file.name,
          width: img.naturalWidth,
          height: img.naturalHeight,
          sizeBytes: file.size,
          format: file.type || file.name.split('.').pop()?.toUpperCase() || 'IMAGE',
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
      presetItems.push({
        id: `preset_${preset.id}_${Math.random().toString(36).slice(2, 7)}`,
        name: `${preset.name}.png`,
        dataUrl,
        width: 900,
        height: 600,
        sizeBytes: Math.round(dataUrl.length * 0.75),
        format: 'PNG',
        status: 'ready',
      });
    }
    setBatchItems((prev) => [...prev, ...presetItems]);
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

  // Capacity calculation
  const capacityInfo = imageMeta
    ? calculateCapacity(imageMeta.width, imageMeta.height, bitsPerChannel, usePassword)
    : { totalCapacityBytes: 0, maxPayloadBytes: 0, headerOverheadBytes: 0 };

  const messageBytes = new TextEncoder().encode(message).length;
  // If encrypted, add ~16 bytes for AES-GCM tag
  const estimatedTotalPayloadBytes = messageBytes + (usePassword ? 16 : 0);
  const capacityUsedPercent = capacityInfo.maxPayloadBytes > 0
    ? Math.min(100, (estimatedTotalPayloadBytes / capacityInfo.maxPayloadBytes) * 100)
    : 0;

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

  // Run Encoding (Single or Batch)
  const handleEncode = async () => {
    if (!message.trim()) {
      setEncodeError('Please enter a secret message to hide in the image.');
      return;
    }
    if (usePassword) {
      if (!password.trim()) {
        setEncodeError('Please enter a password to protect your secret message.');
        return;
      }
      if (confirmPassword && password !== confirmPassword) {
        setEncodeError('Passwords do not match. Please verify your password.');
        return;
      }
    }

    if (batchMode) {
      if (batchItems.length === 0) {
        setEncodeError('Please drag and drop or select at least one image for batch encoding.');
        return;
      }

      setEncodeError(null);
      setEncodeProgress(0);
      setCurrentFileProgress(0);
      setCurrentFileName(batchItems[0]?.name || '');
      setEncodeStage(`Starting batch encoding (${batchItems.length} images)...`);
      setIsEncoding(true);

      const snapshot = [...batchItems];
      setBatchItems((prev) =>
        prev.map((item) => ({ ...item, status: 'ready', result: undefined, error: undefined }))
      );

      for (let i = 0; i < snapshot.length; i++) {
        const item = snapshot[i];
        setCurrentFileProgress(0);
        setCurrentFileName(item.name);
        setBatchItems((prev) =>
          prev.map((entry) => (entry.id === item.id ? { ...entry, status: 'encoding' } : entry))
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
            message,
            {
              bitsPerChannel,
              usePassword,
              password: usePassword ? password : undefined,
            },
            (progress, stage) => {
              const overall = Math.round(((i + progress / 100) / snapshot.length) * 100);
              setCurrentFileProgress(progress);
              setEncodeProgress(overall);
              setEncodeStage(`Image ${i + 1}/${snapshot.length} (${item.name}): ${stage}`);
            }
          );

          setCurrentFileProgress(0);
          setBatchItems((prev) =>
            prev.map((entry) =>
              entry.id === item.id ? { ...entry, status: 'done', result } : entry
            )
          );
          addHistoryEntry({
            operation: 'encode',
            mediaType: 'image',
            fileName: item.name,
            method: `${bitsPerChannel}-bit RGB LSB (Batch)`,
            isEncrypted: result.isEncrypted,
            payloadBytes: result.usedBytes,
            carrierSizeBytes: item.sizeBytes,
            details: `${result.width}×${result.height}px · PSNR ${result.psnr >= 99 ? '>90' : result.psnr} dB`,
          });
        } catch (err: unknown) {
          const errMsg = err instanceof Error ? err.message : String(err);
          setCurrentFileProgress(0);
          setBatchItems((prev) =>
            prev.map((entry) =>
              entry.id === item.id ? { ...entry, status: 'error', error: errMsg } : entry
            )
          );
        }
      }

      setCurrentFileProgress(0);
      setCurrentFileName('');
      setEncodeProgress(100);
      setEncodeStage('Batch encoding complete');
      setIsEncoding(false);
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
        message,
        {
          bitsPerChannel,
          usePassword,
          password: usePassword ? password : undefined,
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
        method: `${bitsPerChannel}-bit RGB LSB`,
        isEncrypted: result.isEncrypted,
        payloadBytes: result.usedBytes,
        carrierSizeBytes: imageMeta?.sizeBytes,
        details: `${result.width}×${result.height}px · PSNR ${result.psnr >= 99 ? '>90' : result.psnr} dB`,
      });
      setIsEncoding(false);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setEncodeError(msg);
      setIsEncoding(false);
    }
  };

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
      {/* LSB Encoding Loading Overlay with Progress Bar */}
      {isEncoding && (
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
                    03. LSB Bit Modulation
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

                {/* Carrier Capacity Gauge */}
                {imageMeta && (
                  <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-300 flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
                        Steganography Capacity:
                      </span>
                      <span className="font-mono text-emerald-400 font-bold">
                        {(capacityInfo.maxPayloadBytes / 1024).toFixed(1)} KB ({capacityInfo.maxPayloadBytes.toLocaleString()} bytes)
                      </span>
                    </div>

                    {/* Progress bar */}
                    <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className={`h-full transition-all duration-300 ${
                          capacityUsedPercent > 90
                            ? 'bg-rose-500'
                            : capacityUsedPercent > 60
                            ? 'bg-amber-500'
                            : 'bg-emerald-500'
                        }`}
                        style={{ width: `${Math.max(2, capacityUsedPercent)}%` }}
                      />
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-slate-400">
                      <span>
                        Used: <strong className="text-slate-200">{estimatedTotalPayloadBytes} bytes</strong> ({capacityUsedPercent.toFixed(1)}%)
                      </span>
                      <span>
                        Free: <strong className="text-slate-200">{Math.max(0, capacityInfo.maxPayloadBytes - estimatedTotalPayloadBytes).toLocaleString()} bytes</strong>
                      </span>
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
                  <button
                    type="button"
                    onClick={handleLoadAllPresetsToBatch}
                    className="text-emerald-400 hover:text-emerald-300 font-semibold underline cursor-pointer"
                  >
                    + Add 3 Demo Preset Images
                  </button>

                  {batchItems.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setBatchItems([])}
                      className="text-slate-400 hover:text-rose-400 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Clear Queue ({batchItems.length})</span>
                    </button>
                  )}
                </div>

                {/* Global Batch Progress Bar */}
                {batchTotalCount > 0 && (
                  <div
                    id="batch-global-progress"
                    className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-slate-200">
                        Global Batch Progress
                      </span>
                      <span className="font-mono font-bold tabular-nums text-emerald-400">
                        {batchGlobalPercent}%
                      </span>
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

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums text-slate-400">
                      <span>
                        {batchEncodingCount > 0
                          ? `Encrypting ${Math.min(batchProcessedCount + 1, batchTotalCount)} of ${batchTotalCount} files`
                          : batchProcessedCount === batchTotalCount
                          ? `${batchDoneCount} of ${batchTotalCount} files encrypted`
                          : batchProcessedCount > 0
                          ? `${batchProcessedCount} of ${batchTotalCount} processed`
                          : `${batchTotalCount} ${batchTotalCount === 1 ? 'file' : 'files'} queued`}
                      </span>
                      <div className="flex items-center gap-2">
                        <span className={batchDoneCount > 0 ? 'text-emerald-400' : 'text-slate-500'}>
                          {batchDoneCount} Done
                        </span>
                        {batchErrorCount > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-rose-400">{batchErrorCount} Failed</span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span>{batchReadyCount + batchEncodingCount} Left</span>
                      </div>
                    </div>
                  </div>
                )}

                {/* Queued Batch Images List */}
                {batchItems.length > 0 && (
                  <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                    {batchItems.map((item) => {
                      const cap = calculateCapacity(item.width, item.height, bitsPerChannel, usePassword);
                      const fitsPayload = estimatedTotalPayloadBytes <= cap.maxPayloadBytes;

                      return (
                        <div
                          key={item.id}
                          className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 flex items-center gap-3"
                        >
                          <img
                            src={item.dataUrl}
                            alt={item.name}
                            referrerPolicy="no-referrer"
                            className="w-12 h-12 rounded-lg object-cover border border-slate-800 shrink-0 bg-slate-900"
                          />
                          <div className="flex-1 min-w-0">
                            <div className="text-xs font-semibold text-slate-200 truncate" title={item.name}>
                              {item.name}
                            </div>
                            <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400 font-mono mt-0.5">
                              <span>{item.width}×{item.height}px</span>
                              <span>·</span>
                              <span>{(item.sizeBytes / 1024).toFixed(1)} KB</span>
                              <span>·</span>
                              <span className={fitsPayload ? 'text-emerald-400' : 'text-rose-400'}>
                                {fitsPayload
                                  ? `Max ${(cap.maxPayloadBytes / 1024).toFixed(1)} KB`
                                  : 'Insufficient capacity'}
                              </span>
                            </div>
                            {item.status === 'error' && item.error && (
                              <p className="text-[11px] text-rose-400 mt-0.5 truncate">{item.error}</p>
                            )}
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            {item.status === 'ready' && (
                              <span className="text-[11px] font-mono text-slate-500">Queued</span>
                            )}
                            {item.status === 'done' && (
                              <span className="text-[11px] font-semibold text-emerald-400">Encrypted</span>
                            )}
                            {item.status === 'error' && (
                              <span className="text-[11px] font-semibold text-rose-400">Failed</span>
                            )}
                            {item.status === 'encoding' && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-mono tabular-nums text-emerald-400">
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
                      );
                    })}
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
              <div className="flex items-center justify-between text-xs text-slate-500 px-1">
                <span>{message.length} characters • {messageBytes} bytes</span>
                {messageBytes > 0 && (
                  <span className="text-emerald-400">Ready to encode</span>
                )}
              </div>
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

            {/* Steganography Settings (Bit Depth) */}
            <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between text-xs">
              <div className="flex items-center gap-1.5 text-slate-400">
                <Sliders className="w-3.5 h-3.5 text-slate-500" />
                <span>LSB Bit Depth:</span>
              </div>
              <div className="flex items-center bg-slate-950 border border-slate-800 p-0.5 rounded-lg">
                <button
                  type="button"
                  onClick={() => setBitsPerChannel(1)}
                  className={`px-3 py-1 rounded text-xs font-medium transition-all ${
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
                  className={`px-3 py-1 rounded text-xs font-medium transition-all ${
                    bitsPerChannel === 2
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  2-bit (2× Capacity)
                </button>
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
                !message.trim() ||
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
                <span className="text-slate-400 text-[11px] block">Bit Modification:</span>
                <span className="font-mono text-emerald-400 font-bold">
                  {encodeResult.bitsPerChannel}-bit LSB (±1 value)
                </span>
              </div>
            </div>
          </div>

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
