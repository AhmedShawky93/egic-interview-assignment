import { createWorker, OEM, PSM } from 'tesseract.js';
import { nationalIdApi } from '../../api/client';
import type { NationalIdResult } from '../../types/api';
import {
  extractFromOcrText,
  normalizeDigits,
  parseEgyptianNationalId,
} from './nationalIdParser';

const ALLOWED_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
const MAX_BYTES = 10 * 1024 * 1024;

export interface OcrProgressUpdate {
  statusKey: 'preprocessing' | 'readingId' | 'readingName' | 'parsing';
  progress: number;
}

export interface NationalIdAnalysisOutput {
  result: NationalIdResult;
  rawOcrText: string;
}

type CropMode = 'raw' | 'contrast' | 'adaptive-binary';

function getLocalOcrPaths() {
  const origin =
    typeof window !== 'undefined' && window.location?.origin ? window.location.origin : '';
  return {
    workerPath: `${origin}/tesseract/worker.min.js`,
    corePath: `${origin}/tesseract/tesseract-core-simd.wasm.js`,
    langPath: `${origin}/tessdata`,
  };
}

export function validateImageFile(file: File): string | null {
  if (!file) {
    return 'No image file selected.';
  }
  if (!ALLOWED_TYPES.has(file.type)) {
    return `Unsupported file type '${file.type || 'unknown'}'. Upload a JPEG, PNG, or WEBP image.`;
  }
  if (file.size === 0) {
    return 'The selected image file is empty.';
  }
  if (file.size > MAX_BYTES) {
    return 'Image file exceeds the 10 MB limit.';
  }
  return null;
}

async function loadNormalizedCanvas(file: File): Promise<HTMLCanvasElement> {
  const bitmapUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () =>
        reject(new Error('The selected file is corrupted or not a readable image.'));
      el.src = bitmapUrl;
    });

    const targetWidth = img.width < 1600 ? 1600 : img.width;
    const scale = targetWidth / img.width;
    const width = Math.round(img.width * scale);
    const height = Math.round(img.height * scale);

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas 2D context is unavailable.');
    }

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);
    return canvas;
  } finally {
    URL.revokeObjectURL(bitmapUrl);
  }
}

function cropRegion(
  sourceCanvas: HTMLCanvasElement,
  x0Pct: number,
  y0Pct: number,
  x1Pct: number,
  y1Pct: number,
  mode: CropMode
): HTMLCanvasElement {
  const sx = Math.max(0, Math.round(sourceCanvas.width * x0Pct));
  const sy = Math.max(0, Math.round(sourceCanvas.height * y0Pct));
  const sw = Math.max(10, Math.round(sourceCanvas.width * (x1Pct - x0Pct)));
  const sh = Math.max(10, Math.round(sourceCanvas.height * (y1Pct - y0Pct)));

  const upscale = sh < 120 ? Math.ceil(120 / sh) : 1;
  const dw = sw * upscale;
  const dh = sh * upscale;
  const pad = 24;

  const canvas = document.createElement('canvas');
  canvas.width = dw + pad * 2;
  canvas.height = dh + pad * 2;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context is unavailable.');
  }

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(sourceCanvas, sx, sy, sw, sh, pad, pad, dw, dh);

  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const data = imageData.data;
  const totalPixels = canvas.width * canvas.height;
  const gray = new Uint8Array(totalPixels);

  for (let i = 0; i < totalPixels; i++) {
    const p = i * 4;
    gray[i] = Math.round(0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2]);
  }

  if (mode === 'raw') {
    for (let i = 0; i < totalPixels; i++) {
      const p = i * 4;
      data[p] = gray[i];
      data[p + 1] = gray[i];
      data[p + 2] = gray[i];
    }
  } else if (mode === 'contrast') {
    let minLum = 255;
    let maxLum = 0;
    for (let i = 0; i < totalPixels; i++) {
      if (gray[i] < minLum) minLum = gray[i];
      if (gray[i] > maxLum) maxLum = gray[i];
    }
    const span = Math.max(1, maxLum - minLum);
    for (let i = 0; i < totalPixels; i++) {
      const stretched = Math.min(255, Math.max(0, Math.round(((gray[i] - minLum) / span) * 255)));
      const p = i * 4;
      data[p] = stretched;
      data[p + 1] = stretched;
      data[p + 2] = stretched;
    }
  } else {
    const w = canvas.width;
    const h = canvas.height;
    const integral = new Float64Array(totalPixels);
    for (let y = 0; y < h; y++) {
      let rowSum = 0;
      for (let x = 0; x < w; x++) {
        const idx = y * w + x;
        rowSum += gray[idx];
        integral[idx] = (y > 0 ? integral[(y - 1) * w + x] : 0) + rowSum;
      }
    }

    const windowSize = Math.max(25, Math.round(w / 16));
    const half = Math.floor(windowSize / 2);
    const thresholdFactor = 0.8;

    for (let y = 0; y < h; y++) {
      const y1 = Math.max(0, y - half);
      const y2 = Math.min(h - 1, y + half);
      for (let x = 0; x < w; x++) {
        const x1 = Math.max(0, x - half);
        const x2 = Math.min(w - 1, x + half);
        const count = (x2 - x1 + 1) * (y2 - y1 + 1);

        const sum =
          integral[y2 * w + x2] -
          (y1 > 0 ? integral[(y1 - 1) * w + x2] : 0) -
          (x1 > 0 ? integral[y2 * w + (x1 - 1)] : 0) +
          (y1 > 0 && x1 > 0 ? integral[(y1 - 1) * w + (x1 - 1)] : 0);

        const val = gray[y * w + x] * count < sum * thresholdFactor ? 0 : 255;
        const p = (y * w + x) * 4;
        data[p] = val;
        data[p + 1] = val;
        data[p + 2] = val;
      }
    }
  }

  ctx.putImageData(imageData, 0, 0);
  return canvas;
}

function findValidIdInOcrText(rawText: string): string | null {
  const normalized = normalizeDigits(rawText);
  const direct = extractFromOcrText(normalized).nationalId;
  if (direct && parseEgyptianNationalId(direct).isValid) {
    return direct;
  }

  for (const line of normalized.split(/\r?\n/)) {
    const compact = line.replace(/\D+/g, '');
    const match = compact.match(/[23]\d{13}/);
    if (match && parseEgyptianNationalId(match[0]).isValid) {
      return match[0];
    }
  }
  return null;
}

export async function analyzeNationalIdImage(
  file: File,
  onProgress?: (update: OcrProgressUpdate) => void
): Promise<NationalIdAnalysisOutput> {
  const validationError = validateImageFile(file);
  if (validationError) {
    throw new Error(validationError);
  }

  onProgress?.({ statusKey: 'preprocessing', progress: 0.1 });
  const sourceCanvas = await loadNormalizedCanvas(file);
  const { workerPath, corePath, langPath } = getLocalOcrPaths();

  const rawLogs: string[] = [];
  let detectedId: string | null = null;

  onProgress?.({ statusKey: 'readingId', progress: 0.25 });
  const idRoiCandidates: Array<{
    box: [number, number, number, number];
    mode: CropMode;
    psm: PSM;
  }> = [
    { box: [0.36, 0.72, 0.97, 0.94], mode: 'raw', psm: PSM.SINGLE_LINE },
    { box: [0.36, 0.72, 0.97, 0.94], mode: 'contrast', psm: PSM.SINGLE_LINE },
    { box: [0.36, 0.72, 0.97, 0.94], mode: 'adaptive-binary', psm: PSM.SINGLE_LINE },
    { box: [0.3, 0.65, 0.98, 0.94], mode: 'contrast', psm: PSM.SINGLE_LINE },
    { box: [0.3, 0.65, 0.98, 0.94], mode: 'adaptive-binary', psm: PSM.SINGLE_BLOCK },
    { box: [0.12, 0.55, 0.98, 0.97], mode: 'adaptive-binary', psm: PSM.SINGLE_BLOCK },
    { box: [0.02, 0.02, 0.98, 0.98], mode: 'adaptive-binary', psm: PSM.SPARSE_TEXT },
  ];

  const runDigitModel = async (
    model: 'ara_number' | 'ara_number_id',
    candidates: typeof idRoiCandidates
  ): Promise<string | null> => {
    const worker = await createWorker(model, OEM.TESSERACT_ONLY, {
      workerPath,
      workerBlobURL: false,
      corePath,
      langPath,
      gzip: false,
      cacheMethod: 'none',
      legacyCore: true,
      legacyLang: true,
    });

    try {
      for (const candidate of candidates) {
        const [x0, y0, x1, y1] = candidate.box;
        const crop = cropRegion(sourceCanvas, x0, y0, x1, y1, candidate.mode);
        await worker.setParameters({
          tessedit_pageseg_mode: candidate.psm,
          debug_file: '/dev/null',
        });
        const {
          data: { text },
        } = await worker.recognize(crop);
        rawLogs.push(`[${model}] ${text.trim()}`);
        const validId = findValidIdInOcrText(text);
        if (validId) {
          return validId;
        }
      }
      return null;
    } finally {
      await worker.terminate();
    }
  };

  detectedId = await runDigitModel('ara_number', idRoiCandidates);
  if (!detectedId) {
    onProgress?.({ statusKey: 'readingId', progress: 0.48 });
    detectedId = await runDigitModel('ara_number_id', idRoiCandidates.slice(0, 4));
  }

  onProgress?.({ statusKey: 'readingName', progress: 0.65 });
  let detectedName: string | null = null;
  const araWorker = await createWorker('ara', OEM.LSTM_ONLY, {
    workerPath,
    workerBlobURL: false,
    corePath,
    langPath,
    gzip: false,
    cacheMethod: 'none',
  });

  try {
    const nameCrop = cropRegion(sourceCanvas, 0.35, 0.2, 0.98, 0.5, 'raw');
    await araWorker.setParameters({
      tessedit_pageseg_mode: PSM.SINGLE_BLOCK,
      debug_file: '/dev/null',
    });
    const {
      data: { text: nameRoiText },
    } = await araWorker.recognize(nameCrop);
    rawLogs.push(`[ara-name-roi]\n${nameRoiText.trim()}`);
    detectedName = extractFromOcrText(nameRoiText).fullName;

    if (!detectedName) {
      const fullCrop = cropRegion(sourceCanvas, 0.02, 0.02, 0.98, 0.98, 'raw');
      await araWorker.setParameters({
        tessedit_pageseg_mode: PSM.AUTO,
        debug_file: '/dev/null',
      });
      const {
        data: { text: fullAraText },
      } = await araWorker.recognize(fullCrop);
      rawLogs.push(`[ara-full]\n${fullAraText.trim()}`);
      const parsedFull = extractFromOcrText(fullAraText);
      detectedName = parsedFull.fullName;
      if (!detectedId && parsedFull.nationalId) {
        detectedId = parsedFull.nationalId;
      }
    }
  } finally {
    await araWorker.terminate();
  }

  const combinedRawLog = rawLogs.join('\n\n');
  onProgress?.({ statusKey: 'parsing', progress: 0.92 });

  try {
    if (detectedId) {
      const backendResult = await nationalIdApi.parse({
        nationalId: detectedId,
        fullName: detectedName ?? undefined,
      });
      onProgress?.({ statusKey: 'parsing', progress: 1 });
      return {
        result: { ...backendResult, extractionSource: 'local-ocr' },
        rawOcrText: combinedRawLog,
      };
    }

    const fallbackBackend = await nationalIdApi.parse({
      rawOcrText: combinedRawLog,
      fullName: detectedName ?? undefined,
    });
    return {
      result: { ...fallbackBackend, extractionSource: 'local-ocr' },
      rawOcrText: combinedRawLog,
    };
  } catch {
    const localResult = detectedId
      ? parseEgyptianNationalId(detectedId, detectedName, 'local-ocr')
      : {
          isValid: false,
          errorMessage:
            'Could not locate a 14-digit Egyptian National ID in the extracted text. Please upload a clearer image or verify the ID digits manually.',
          normalizedNationalId: '',
          extractedName: detectedName,
          birthDate: null,
          age: null,
          governorateEnglish: null,
          governorateArabic: null,
          genderEnglish: null,
          genderArabic: null,
          birthCentury: null,
          breakdown: null,
          extractionSource: 'local-ocr',
        };

    return {
      result: localResult,
      rawOcrText: combinedRawLog,
    };
  }
}
