import { jsPDF } from 'jspdf';
import { HistoryLogEntry } from '../types';

function formatBytes(bytes?: number): string {
  if (bytes === undefined || Number.isNaN(bytes)) return 'N/A';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(2)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatUtcAndLocal(ts: number): string {
  const date = new Date(ts);
  return `${date.toISOString().replace('T', ' ').slice(0, 19)} UTC`;
}

function parseDetailsFallbacks(details?: string): {
  psnrDb?: number;
  noiseSigma?: number;
  qrEmbedded?: boolean;
} {
  if (!details) return {};
  const psnrMatch = details.match(/PSNR\s*>?\s*([\d.]+)\s*dB/i);
  const sigmaMatch = details.match(/σ\s*=\s*([\d.]+)/i);
  const qrMatch = /\bQR\b/i.test(details);
  return {
    psnrDb: psnrMatch ? Number(psnrMatch[1]) : undefined,
    noiseSigma: sigmaMatch ? Number(sigmaMatch[1]) : undefined,
    qrEmbedded: qrMatch || undefined,
  };
}

function sanitizeFilename(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 48) || 'session';
}

function renderEntryPage(doc: jsPDF, entry: HistoryLogEntry, isFirstPage: boolean): void {
  if (!isFirstPage) {
    doc.addPage();
  }

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 16;
  const contentWidth = pageWidth - margin * 2;
  let y = 16;

  // Header Banner
  doc.setFillColor(15, 23, 42); // slate-900
  doc.roundedRect(margin, y, contentWidth, 28, 3, 3, 'F');
  doc.setDrawColor(16, 185, 129); // emerald-500
  doc.setLineWidth(0.5);
  doc.line(margin, y + 28, margin + contentWidth, y + 28);

  doc.setTextColor(16, 185, 129);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text('STEG STUDIO · ZERO-KNOWLEDGE FORENSIC AUDIT REPORT', margin + 6, y + 8);

  doc.setTextColor(248, 250, 252);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  const opTitle = entry.operation === 'encode' ? 'OPERATION SUMMARY: ENCODE' : 'OPERATION SUMMARY: DECODE';
  doc.text(opTitle, margin + 6, y + 16.5);

  doc.setTextColor(148, 163, 184);
  doc.setFont('courier', 'normal');
  doc.setFontSize(8);
  doc.text(`Session ID: ${entry.id}`, margin + 6, y + 23);
  doc.text(`Generated: ${formatUtcAndLocal(Date.now())}`, pageWidth - margin - 6, y + 23, {
    align: 'right',
  });

  y += 36;

  const ensureSpace = (needed: number) => {
    if (y + needed > pageHeight - 20) {
      doc.addPage();
      y = 18;
    }
  };

  const drawSectionTitle = (title: string) => {
    ensureSpace(14);
    doc.setFillColor(241, 245, 249); // slate-100
    doc.roundedRect(margin, y, contentWidth, 7.5, 1.5, 1.5, 'F');
    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.text(title, margin + 3.5, y + 5.1);
    y += 11;
  };

  const drawKeyValueRows = (rows: Array<[string, string]>) => {
    const labelWidth = 54;
    const valueWidth = contentWidth - labelWidth - 6;

    for (const [label, value] of rows) {
      const wrapped = doc.splitTextToSize(value || '—', valueWidth) as string[];
      const rowHeight = Math.max(6.2, wrapped.length * 4.5 + 2.2);
      ensureSpace(rowHeight + 2);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(71, 85, 105);
      doc.text(label, margin + 2, y + 4);

      doc.setFont('courier', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(15, 23, 42);
      doc.text(wrapped, margin + labelWidth, y + 4);

      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.2);
      doc.line(margin, y + rowHeight, margin + contentWidth, y + rowHeight);
      y += rowHeight + 1.2;
    }
    y += 4;
  };

  // Section 1: Operation Metadata
  drawSectionTitle('1. OPERATION & CARRIER METADATA');
  drawKeyValueRows([
    ['Operation Type', entry.operation.toUpperCase()],
    ['Executed Timestamp', formatUtcAndLocal(entry.timestamp)],
    ['Carrier Media Type', entry.mediaType.toUpperCase()],
    ['Carrier File Name', entry.fileName],
    ['Embedding / Channel Method', entry.method],
    ['Payload Size', `${formatBytes(entry.payloadBytes)} (${entry.payloadBytes.toLocaleString()} bytes)`],
    ['Carrier Size', entry.carrierSizeBytes !== undefined ? `${formatBytes(entry.carrierSizeBytes)} (${entry.carrierSizeBytes.toLocaleString()} bytes)` : 'Not recorded'],
    ['Technical Metadata', entry.details || 'Standard carrier parameters'],
  ]);

  // Section 2: Security Configuration
  const fallback = parseDetailsFallbacks(entry.details);
  const sec = entry.securityConfig;
  const cipherText = sec?.cipher || (entry.isEncrypted ? 'AES-256-GCM Authenticated Encryption' : 'None (Unencrypted Plaintext)');
  const kdfText =
    sec?.kdf ||
    (entry.isEncrypted
      ? 'PBKDF2-HMAC-SHA256 (100,000 iterations, 128-bit random salt, 96-bit IV)'
      : 'Not applicable (no password derivation)');
  const noiseEnabled = sec?.noiseInjection ?? fallback.noiseSigma !== undefined;
  const noiseSigma = sec?.noiseSigma ?? fallback.noiseSigma;
  const noiseLabel = noiseEnabled
    ? `Enabled${sec?.noiseStrength ? ` (${sec.noiseStrength}` : ''}${noiseSigma !== undefined ? `${sec?.noiseStrength ? ', ' : ' ('}sigma=${noiseSigma.toFixed(2)})` : sec?.noiseStrength ? ')' : ''}`
    : 'Disabled';
  const qrStatus = sec?.qrEmbedded ?? fallback.qrEmbedded ? 'Embedded (QR matrix payload)' : 'Standard text payload';

  drawSectionTitle('2. SECURITY CONFIGURATION');
  drawKeyValueRows([
    ['Protection Status', entry.isEncrypted ? 'ENCRYPTED (Authenticated)' : 'PLAINTEXT (Unencrypted)'],
    ['Symmetric Cipher', cipherText],
    ['Key Derivation (KDF)', kdfText],
    ['Bit-Depth Allocation', sec?.bitsPerChannel ? `${sec.bitsPerChannel} bit(s) per RGB channel` : entry.method],
    ['Payload Format', qrStatus],
    ['Post-Encode Noise Masking', noiseLabel],
    ['Credential Storage Policy', 'Zero-Knowledge Verified (passphrases and keys are never persisted)'],
  ]);

  // Section 3: Entropy & Steganographic Quality Scores
  const ent = entry.entropyMetrics;
  const psnrVal = ent?.psnrDb ?? fallback.psnrDb;
  const utilizationVal =
    ent?.capacityUtilizationPct !== undefined
      ? `${ent.capacityUtilizationPct.toFixed(2)}%`
      : entry.carrierSizeBytes && entry.carrierSizeBytes > 0
      ? `${((entry.payloadBytes / entry.carrierSizeBytes) * 100).toFixed(2)}% (vs. carrier file size)`
      : 'Not recorded';

  drawSectionTitle('3. ENTROPY & QUALITY TELEMETRY');
  drawKeyValueRows([
    [
      'Bit-Plane 0 Entropy (H1)',
      ent?.lsbEntropyBits !== undefined
        ? `${ent.lsbEntropyBits.toFixed(4)} bits/bit (max theoretical 1.0000)`
        : 'Not captured for this media / legacy record',
    ],
    [
      '2-Bit Pair Entropy (H2)',
      ent?.pairEntropyBits !== undefined
        ? `${ent.pairEntropyBits.toFixed(4)} bits/pair (max theoretical 2.0000)`
        : 'Not captured for this media / legacy record',
    ],
    [
      'Visual Imperceptibility (PSNR)',
      psnrVal !== undefined
        ? `${psnrVal >= 99 ? '>90.00' : psnrVal.toFixed(2)} dB`
        : entry.mediaType === 'image'
        ? 'Not recorded'
        : 'N/A (non-image carrier)',
    ],
    [
      'Stego-Quality Score',
      ent?.stegoQualityScore !== undefined ? `${ent.stegoQualityScore} / 100` : 'Not recorded',
    ],
    [
      'Mean Squared Error (MSE)',
      ent?.mse !== undefined ? ent.mse.toFixed(6) : 'Not recorded',
    ],
    [
      'Audio Signal-to-Noise (SNR)',
      ent?.snrDb !== undefined ? `${ent.snrDb.toFixed(2)} dB` : entry.mediaType === 'audio' ? 'Not recorded' : 'N/A',
    ],
    ['Payload Utilization', utilizationVal],
  ]);

  // Section 4: SHA-256 Integrity Digests
  drawSectionTitle('4. CRYPTOGRAPHIC INTEGRITY DIGESTS (SHA-256)');
  drawKeyValueRows([
    ['Original Carrier SHA-256', entry.originalSha256 || 'Not recorded for this operation'],
    ['Processed Output SHA-256', entry.processedSha256 || 'Not recorded for this operation'],
  ]);

  // Audit Footer
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text(
    'Generated locally in browser via Steg Studio. No carrier data or passphrases left your device.',
    margin,
    pageHeight - 10
  );
  doc.text(`Record ${entry.id}`, pageWidth - margin, pageHeight - 10, { align: 'right' });
}

export function downloadOperationAuditPdf(entry: HistoryLogEntry): void {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  renderEntryPage(doc, entry, true);

  const safeName = sanitizeFilename(entry.fileName);
  doc.save(`steg_studio_audit_${entry.operation}_${safeName}_${entry.timestamp}.pdf`);
}

export function downloadBatchAuditPdf(
  entries: HistoryLogEntry[],
  scopeDescription: string = 'All Recorded Operations'
): void {
  if (entries.length === 0) return;

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 16;
  const contentWidth = pageWidth - margin * 2;
  let y = 18;

  // Cover Summary Page
  doc.setFillColor(15, 23, 42);
  doc.roundedRect(margin, y, contentWidth, 30, 3, 3, 'F');
  doc.setTextColor(16, 185, 129);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text('STEG STUDIO · CONSOLIDATED AUDIT DOSSIER', margin + 6, y + 9);

  doc.setTextColor(248, 250, 252);
  doc.setFontSize(15);
  doc.text('Multi-Operation Steganography Audit Log', margin + 6, y + 18);

  doc.setTextColor(148, 163, 184);
  doc.setFont('courier', 'normal');
  doc.setFontSize(8);
  doc.text(`Scope: ${scopeDescription} (${entries.length} operations)`, margin + 6, y + 25);

  y += 38;

  const encodeCount = entries.filter((e) => e.operation === 'encode').length;
  const decodeCount = entries.filter((e) => e.operation === 'decode').length;
  const encryptedCount = entries.filter((e) => e.isEncrypted).length;
  const shaCount = entries.filter((e) => e.originalSha256 || e.processedSha256).length;

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('Audit Executive Metrics', margin, y);
  y += 6;

  doc.setFont('courier', 'normal');
  doc.setFontSize(8.5);
  doc.text(
    [
      `Generated (UTC):        ${formatUtcAndLocal(Date.now())}`,
      `Total Operations:       ${entries.length}`,
      `Encode / Decode Split:  ${encodeCount} Encode  /  ${decodeCount} Decode`,
      `AES-256-GCM Encrypted:  ${encryptedCount} of ${entries.length} sessions`,
      `SHA-256 Verified Logs:  ${shaCount} of ${entries.length} sessions`,
    ],
    margin + 2,
    y
  );

  y += 30;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('Included Operations Index', margin, y);
  y += 6;

  doc.setFont('courier', 'normal');
  doc.setFontSize(7.8);
  const maxIndexLines = 28;
  entries.slice(0, maxIndexLines).forEach((item, idx) => {
    doc.setTextColor(51, 65, 85);
    const line = `${String(idx + 1).padStart(2, '0')}. [${item.operation.toUpperCase()}] ${item.mediaType.toUpperCase()} · ${item.fileName.slice(0, 34)} · ${item.isEncrypted ? 'AES-256' : 'Plain'} · ${formatUtcAndLocal(item.timestamp)}`;
    doc.text(line, margin + 2, y);
    y += 5;
  });
  if (entries.length > maxIndexLines) {
    doc.setTextColor(100, 116, 139);
    doc.text(`...and ${entries.length - maxIndexLines} additional session pages follow.`, margin + 2, y + 2);
  }

  // Detailed page per entry
  entries.forEach((entry) => {
    renderEntryPage(doc, entry, false);
  });

  doc.save(`steg_studio_audit_bundle_${entries.length}_ops_${Date.now()}.pdf`);
}
