import QRCode from 'qrcode';

export type QrErrorCorrection = 'L' | 'M' | 'Q' | 'H';

export interface GeneratedQrData {
  text: string;
  ecc: QrErrorCorrection;
  size: number;
  modules: Uint8Array;
  dataUrl: string;
}

export interface ParsedStegoQrPayload {
  message: string;
  qrText: string;
  ecc: QrErrorCorrection;
  size: number;
  modules: Uint8Array;
  qrDataUrl: string;
}

const STEG_QR_PREFIX = 'STEGQR1:';

function packModulesToBase64(modules: Uint8Array): string {
  const byteCount = Math.ceil(modules.length / 8);
  const bytes = new Uint8Array(byteCount);
  for (let i = 0; i < modules.length; i++) {
    if (modules[i]) {
      bytes[i >> 3] |= 1 << (7 - (i & 7));
    }
  }
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function unpackBase64ToModules(base64: string, moduleCount: number): Uint8Array {
  const binary = atob(base64);
  const modules = new Uint8Array(moduleCount);
  for (let i = 0; i < moduleCount; i++) {
    const byteIdx = i >> 3;
    if (byteIdx < binary.length) {
      const byteVal = binary.charCodeAt(byteIdx);
      modules[i] = (byteVal >> (7 - (i & 7))) & 1;
    }
  }
  return modules;
}

export function renderQrMatrixToDataUrl(
  size: number,
  modules: Uint8Array,
  modulePixels: number = 8,
  quietZoneModules: number = 3
): string {
  if (typeof document === 'undefined') return '';
  const totalModules = size + quietZoneModules * 2;
  const canvasSize = totalModules * modulePixels;
  const canvas = document.createElement('canvas');
  canvas.width = canvasSize;
  canvas.height = canvasSize;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // White quiet-zone background for reliable optical scanning
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvasSize, canvasSize);

  ctx.fillStyle = '#020617';
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (modules[r * size + c]) {
        ctx.fillRect(
          (c + quietZoneModules) * modulePixels,
          (r + quietZoneModules) * modulePixels,
          modulePixels,
          modulePixels
        );
      }
    }
  }

  return canvas.toDataURL('image/png');
}

export function generateQrCodeFromText(
  text: string,
  ecc: QrErrorCorrection = 'M'
): GeneratedQrData | null {
  const trimmed = text;
  if (!trimmed || trimmed.length === 0) return null;

  try {
    const qr = QRCode.create(trimmed, { errorCorrectionLevel: ecc });
    const size = qr.modules.size;
    const modules = new Uint8Array(qr.modules.data);
    const dataUrl = renderQrMatrixToDataUrl(size, modules, 8, 3);
    return {
      text: trimmed,
      ecc,
      size,
      modules,
      dataUrl,
    };
  } catch {
    return null;
  }
}

export function serializeStegoQrPayload(
  secretMessage: string,
  qrText: string,
  ecc: QrErrorCorrection = 'M'
): { payload: string; qr: GeneratedQrData | null } {
  const qr = generateQrCodeFromText(qrText, ecc);
  if (!qr) {
    return { payload: secretMessage, qr: null };
  }

  const envelope = {
    v: 1,
    ecc: qr.ecc,
    s: qr.size,
    b: packModulesToBase64(qr.modules),
    q: qr.text,
    m: secretMessage,
  };

  return {
    payload: `${STEG_QR_PREFIX}${JSON.stringify(envelope)}`,
    qr,
  };
}

export function parseStegoQrPayload(rawMessage: string): ParsedStegoQrPayload | null {
  if (!rawMessage || !rawMessage.startsWith(STEG_QR_PREFIX)) return null;

  try {
    const parsed = JSON.parse(rawMessage.slice(STEG_QR_PREFIX.length)) as {
      v?: number;
      ecc?: QrErrorCorrection;
      s?: number;
      b?: string;
      q?: string;
      m?: string;
    };

    if (
      parsed.v !== 1 ||
      typeof parsed.s !== 'number' ||
      parsed.s < 21 ||
      parsed.s > 177 ||
      typeof parsed.b !== 'string' ||
      typeof parsed.q !== 'string'
    ) {
      return null;
    }

    const ecc: QrErrorCorrection =
      parsed.ecc === 'L' || parsed.ecc === 'M' || parsed.ecc === 'Q' || parsed.ecc === 'H'
        ? parsed.ecc
        : 'M';

    const modules = unpackBase64ToModules(parsed.b, parsed.s * parsed.s);
    const qrDataUrl = renderQrMatrixToDataUrl(parsed.s, modules, 8, 3);

    return {
      message: typeof parsed.m === 'string' ? parsed.m : '',
      qrText: parsed.q,
      ecc,
      size: parsed.s,
      modules,
      qrDataUrl,
    };
  } catch {
    return null;
  }
}
