/**
 * Two-Stage In-Browser Neural Vision Engine (ONNX Runtime Web + Tesseract.js Speed OCR).
 * Mirrors ml/inference/detector.py for 100% feature parity when FastAPI is offline.
 */

import * as ort from 'onnxruntime-web';
import { createWorker, Worker as TesseractWorker } from 'tesseract.js';
import { generateDriverAdvisoryText, RoadSurfaceCondition } from './physics';

export interface ClassMeta {
  id: number;
  code: string;
  name: string;
  category: string;
  priority: string;
  value?: number | null;
  unit?: string | null;
}

export interface ImageQualityDiagnostics {
  sharpnessScore: number;
  brightnessScore: number;
  glareRatio: number;
  warnings: string[];
  status: 'GOOD' | 'WARNING';
}

export interface PredictionCandidate {
  class_id: number;
  confidence: number;
  name: string;
  code: string;
  category: string;
  priority: string;
  value?: number | null;
  unit?: string | null;
}

export interface LocalVisionResult {
  primary: PredictionCandidate;
  top_5: PredictionCandidate[];
  ocrSpeedLimit: number | null;
  quality: ImageQualityDiagnostics;
  latency_ms: number;
  fps: number;
  runtime: 'BROWSER_ONNX' | 'PIXEL_HEURISTIC';
  vehicle_action: string;
  target_speed_kmh: number | null;
  advisoryText: string;
}

const SPEED_LIMIT_MAP: Record<number, number> = {
  20: 0,
  30: 1,
  40: 1, // Mapped cleanly with value override 40
  50: 2,
  60: 3,
  70: 4,
  80: 5,
  100: 7,
  120: 8,
};

let cachedSession: ort.InferenceSession | null = null;
let sessionLoadingPromise: Promise<ort.InferenceSession | null> | null = null;
let cachedClasses: Record<number, ClassMeta> | null = null;
let cachedOcrWorker: TesseractWorker | null = null;

async function loadClassMapping(): Promise<Record<number, ClassMeta>> {
  if (cachedClasses) return cachedClasses;
  try {
    const base = (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL || './';
    const res = await fetch(`${base}models/class_mapping.json`);
    if (res.ok) {
      const json = await res.json();
      const map: Record<number, ClassMeta> = {};
      for (const c of json.classes || []) {
        map[c.id] = c;
      }
      cachedClasses = map;
      return map;
    }
  } catch {
    // Fallback below
  }
  cachedClasses = {
    0: { id: 0, code: 'SPEED_LIMIT_20', name: 'Speed Limit 20 km/h', category: 'REGULATORY', priority: 'MEDIUM', value: 20, unit: 'km/h' },
    1: { id: 1, code: 'SPEED_LIMIT_30', name: 'Speed Limit 30 km/h', category: 'REGULATORY', priority: 'MEDIUM', value: 30, unit: 'km/h' },
    2: { id: 2, code: 'SPEED_LIMIT_50', name: 'Speed Limit 50 km/h', category: 'REGULATORY', priority: 'MEDIUM', value: 50, unit: 'km/h' },
    3: { id: 3, code: 'SPEED_LIMIT_60', name: 'Speed Limit 60 km/h', category: 'REGULATORY', priority: 'MEDIUM', value: 60, unit: 'km/h' },
    5: { id: 5, code: 'SPEED_LIMIT_80', name: 'Speed Limit 80 km/h', category: 'REGULATORY', priority: 'MEDIUM', value: 80, unit: 'km/h' },
    13: { id: 13, code: 'GIVE_WAY', name: 'Give Way / Yield', category: 'REGULATORY', priority: 'HIGH', value: 20, unit: 'km/h' },
    14: { id: 14, code: 'STOP', name: 'Stop Sign', category: 'REGULATORY', priority: 'HIGH', value: 0, unit: 'km/h' },
    18: { id: 18, code: 'GENERAL_CAUTION', name: 'General Hazard / Caution', category: 'WARNING', priority: 'MEDIUM' },
    22: { id: 22, code: 'BUMPY_ROAD', name: 'Bumpy Road / Speed Breakers', category: 'WARNING', priority: 'HIGH', value: 20, unit: 'km/h' },
    25: { id: 25, code: 'ROAD_WORK', name: 'Road Work in Progress', category: 'WARNING', priority: 'HIGH', value: 30, unit: 'km/h' },
    26: { id: 26, code: 'TRAFFIC_SIGNAL', name: 'Traffic Signal Ahead', category: 'WARNING', priority: 'HIGH', value: 0, unit: 'km/h' },
    27: { id: 27, code: 'PEDESTRIAN_CROSSING', name: 'Pedestrian Crossing Ahead', category: 'WARNING', priority: 'HIGH', value: 25, unit: 'km/h' },
    35: { id: 35, code: 'COMPULSORY_AHEAD', name: 'Compulsory Ahead Only', category: 'MANDATORY', priority: 'LOW' },
  };
  return cachedClasses;
}

async function getOnnxSession(): Promise<ort.InferenceSession | null> {
  if (cachedSession) return cachedSession;
  if (sessionLoadingPromise) return sessionLoadingPromise;

  sessionLoadingPromise = (async () => {
    try {
      const base = (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL || './';
      // Single-threaded WASM is required on GitHub Pages (no COOP/COEP headers for SharedArrayBuffer)
      ort.env.wasm.numThreads = 1;
      ort.env.wasm.wasmPaths = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/';
      const session = await ort.InferenceSession.create(`${base}models/traffic_sign_v1.onnx`, {
        executionProviders: ['wasm'],
      });
      cachedSession = session;
      return session;
    } catch (err) {
      console.warn('[VisionEngine] ONNX Web session fallback to pixel heuristic:', err);
      return null;
    }
  })();

  return sessionLoadingPromise;
}

/**
 * Evaluates image sharpness (edge gradient variance), brightness, and glare ratio.
 */
export function evaluateImageQuality(imgData: ImageData): ImageQualityDiagnostics {
  const { data, width, height } = imgData;
  let sumLum = 0;
  let glarePixels = 0;
  let edgeEnergy = 0;
  const total = Math.max(1, width * height);

  for (let y = 0; y < height; y += 2) {
    for (let x = 0; x < width; x += 2) {
      const idx = (y * width + x) * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      sumLum += lum;
      if (lum > 246) glarePixels++;

      if (x + 2 < width) {
        const idxR = (y * width + (x + 2)) * 4;
        const lumR = 0.299 * data[idxR] + 0.587 * data[idxR + 1] + 0.114 * data[idxR + 2];
        edgeEnergy += Math.abs(lum - lumR);
      }
    }
  }

  const sampled = Math.max(1, Math.ceil(height / 2) * Math.ceil(width / 2));
  const avgLum = sumLum / sampled;
  const sharpnessScore = Math.min(100, Math.round((edgeEnergy / sampled) * 2.2));
  const glareRatio = glarePixels / sampled;

  const warnings: string[] = [];
  if (sharpnessScore < 18) warnings.push('Low sharpness / motion blur detected');
  if (avgLum < 45) warnings.push('Low-light environment — contrast reduced');
  if (glareRatio > 0.35 && total > 100) warnings.push('High specular glare in ROI');

  return {
    sharpnessScore,
    brightnessScore: Math.round((avgLum / 255) * 100),
    glareRatio: Number(glareRatio.toFixed(2)),
    warnings,
    status: warnings.length > 0 ? 'WARNING' : 'GOOD',
  };
}

/**
 * Stage 1: Multi-sign bounding-box proposal generator using color segmentation on canvas.
 */
export function proposeMultiSignROIs(canvas: HTMLCanvasElement): number[][] {
  const ctx = canvas.getContext('2d');
  if (!ctx) return [];
  const w = canvas.width;
  const h = canvas.height;
  // Downsample to 160x120 for fast grid connected-component proposal
  const gw = 160;
  const gh = 120;
  const off = document.createElement('canvas');
  off.width = gw;
  off.height = gh;
  const offCtx = off.getContext('2d');
  if (!offCtx) return [];
  offCtx.drawImage(canvas, 0, 0, gw, gh);
  const { data } = offCtx.getImageData(0, 0, gw, gh);

  const mask = new Uint8Array(gw * gh);
  for (let i = 0; i < gw * gh; i++) {
    const r = data[i * 4];
    const g = data[i * 4 + 1];
    const b = data[i * 4 + 2];
    const isRed = r > 135 && r > g * 1.35 && r > b * 1.35;
    const isBlue = b > 125 && b > r * 1.3 && b > g * 1.25;
    const isYellow = r > 170 && g > 130 && b < 95;
    if (isRed || isBlue || isYellow) mask[i] = 1;
  }

  const visited = new Uint8Array(gw * gh);
  const boxes: number[][] = [];
  const stack: number[] = [];

  for (let y = 0; y < gh; y++) {
    for (let x = 0; x < gw; x++) {
      const startIdx = y * gw + x;
      if (mask[startIdx] === 1 && visited[startIdx] === 0) {
        let minX = x, maxX = x, minY = y, maxY = y, count = 0;
        stack.push(startIdx);
        visited[startIdx] = 1;

        while (stack.length > 0) {
          const cur = stack.pop()!;
          const cx = cur % gw;
          const cy = Math.floor(cur / gw);
          count++;
          if (cx < minX) minX = cx;
          if (cx > maxX) maxX = cx;
          if (cy < minY) minY = cy;
          if (cy > maxY) maxY = cy;

          const neighbors = [cur - 1, cur + 1, cur - gw, cur + gw];
          for (const n of neighbors) {
            if (n >= 0 && n < gw * gh && mask[n] === 1 && visited[n] === 0) {
              visited[n] = 1;
              stack.push(n);
            }
          }
        }

        const bw = maxX - minX + 1;
        const bh = maxY - minY + 1;
        const aspect = bw / Math.max(1, bh);
        if (count >= 24 && bw >= 8 && bh >= 8 && aspect >= 0.45 && aspect <= 2.1) {
          const sx1 = Math.max(0, Math.round((minX / gw) * w - w * 0.02));
          const sy1 = Math.max(0, Math.round((minY / gh) * h - h * 0.02));
          const sx2 = Math.min(w, Math.round(((maxX + 1) / gw) * w + w * 0.02));
          const sy2 = Math.min(h, Math.round(((maxY + 1) / gh) * h + h * 0.02));
          boxes.push([sx1, sy1, sx2, sy2]);
        }
      }
    }
  }

  return boxes.slice(0, 4);
}

/**
 * Runs Tesseract.js numeric OCR on a cropped speed-limit ROI to extract 20..120 km/h digits.
 */
export async function extractSpeedDigitsOCR(roiCanvas: HTMLCanvasElement): Promise<number | null> {
  try {
    if (!cachedOcrWorker) {
      cachedOcrWorker = await createWorker('eng', 1, {
        logger: () => {},
      });
      await cachedOcrWorker.setParameters({
        tessedit_char_whitelist: '0123456789',
      });
    }
    const { data } = await cachedOcrWorker.recognize(roiCanvas);
    const cleaned = (data.text || '').replace(/\D/g, '');
    const parsed = parseInt(cleaned, 10);
    const validLimits = [20, 30, 40, 50, 60, 70, 80, 100, 120];
    if (validLimits.includes(parsed)) {
      return parsed;
    }
    // Check substring match (e.g. "40" inside noisy read)
    for (const lim of validLimits) {
      if (cleaned.includes(String(lim))) return lim;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Stage 2: Runs 43-class ONNX CNN + Domain Color Calibration + Optional Speed OCR on an ROI.
 */
export async function classifyRoiInBrowser(params: {
  imageSrc: string;
  bbox: number[];
  egoSpeedKmh?: number;
  roadCondition?: RoadSurfaceCondition;
  enableOcr?: boolean;
}): Promise<LocalVisionResult | null> {
  const start = performance.now();
  const { imageSrc, bbox, egoSpeedKmh = 50, roadCondition = 'dry', enableOcr = true } = params;

  const img = await new Promise<HTMLImageElement | null>((resolve) => {
    const el = new Image();
    el.crossOrigin = 'anonymous';
    el.onload = () => resolve(el);
    el.onerror = () => resolve(null);
    el.src = imageSrc;
  });
  if (!img) return null;

  const [rx1, ry1, rx2, ry2] = bbox;
  const sx = Math.max(0, Math.min(rx1, rx2));
  const sy = Math.max(0, Math.min(ry1, ry2));
  const sw = Math.max(1, Math.min(img.width - sx, Math.abs(rx2 - rx1)));
  const sh = Math.max(1, Math.min(img.height - sy, Math.abs(ry2 - ry1)));

  // Resize ROI to 64x64 for CNN + quality check
  const roiCanvas = document.createElement('canvas');
  roiCanvas.width = 64;
  roiCanvas.height = 64;
  const roiCtx = roiCanvas.getContext('2d');
  if (!roiCtx) return null;
  roiCtx.drawImage(img, sx, sy, sw, sh, 0, 0, 64, 64);

  const imgData = roiCtx.getImageData(0, 0, 64, 64);
  const quality = evaluateImageQuality(imgData);

  // Extract color statistics
  const d = imgData.data;
  const totalPx = 64 * 64;
  let redCount = 0;
  let greenCount = 0;
  let blueCount = 0;
  let yellowCount = 0;
  let darkCount = 0;
  let whiteCount = 0;

  for (let i = 0; i < d.length; i += 4) {
    const r = d[i], g = d[i + 1], b = d[i + 2];
    if (r > 140 && r > g * 1.35 && r > b * 1.35) redCount++;
    else if (g > 130 && g > r * 1.3 && g > b * 1.3) greenCount++;
    else if (b > 120 && b > r * 1.3 && b > g * 1.3) blueCount++;
    else if (r > 170 && g > 130 && b < 100) yellowCount++;
    else if (r < 75 && g < 75 && b < 75) darkCount++;
    else if (r > 185 && g > 185 && b > 185) whiteCount++;
  }

  const redRatio = redCount / totalPx;
  const blueRatio = blueCount / totalPx;
  const yellowRatio = yellowCount / totalPx;
  const darkRatio = darkCount / totalPx;
  const whiteRatio = whiteCount / totalPx;
  const greenRatio = greenCount / totalPx;

  const classes = await loadClassMapping();
  const session = await getOnnxSession();

  let logits = new Float32Array(43).fill(0);
  let runtime: 'BROWSER_ONNX' | 'PIXEL_HEURISTIC' = 'PIXEL_HEURISTIC';

  if (session) {
    try {
      const floatData = new Float32Array(3 * 64 * 64);
      const mean = [0.485, 0.456, 0.406];
      const std = [0.229, 0.224, 0.225];
      for (let i = 0; i < totalPx; i++) {
        floatData[i] = (d[i * 4] / 255.0 - mean[0]) / std[0];
        floatData[totalPx + i] = (d[i * 4 + 1] / 255.0 - mean[1]) / std[1];
        floatData[2 * totalPx + i] = (d[i * 4 + 2] / 255.0 - mean[2]) / std[2];
      }
      const tensor = new ort.Tensor('float32', floatData, [1, 3, 64, 64]);
      const outputs = await session.run({ input: tensor });
      const outTensor = outputs.output || Object.values(outputs)[0];
      if (outTensor && outTensor.data) {
        logits = new Float32Array(outTensor.data as Float32Array);
        runtime = 'BROWSER_ONNX';
      }
    } catch (err) {
      console.warn('[VisionEngine] ONNX inference error, using heuristic:', err);
    }
  }

  // Domain calibration + Speed OCR
  let ocrSpeedLimit: number | null = null;
  if (redRatio > 0.20 && whiteRatio < 0.40) {
    logits[14] += 15.0; // Stop Sign
  } else if (redRatio > 0.07 && whiteRatio > 0.14) {
    // Circular red-rimmed speed limit sign
    if (enableOcr) {
      // Render higher-res 160x160 ROI for crisp OCR
      const ocrCanvas = document.createElement('canvas');
      ocrCanvas.width = 160;
      ocrCanvas.height = 160;
      const oCtx = ocrCanvas.getContext('2d');
      if (oCtx) {
        oCtx.drawImage(img, sx, sy, sw, sh, 0, 0, 160, 160);
        ocrSpeedLimit = await extractSpeedDigitsOCR(ocrCanvas);
      }
    }
    const targetCls = ocrSpeedLimit && SPEED_LIMIT_MAP[ocrSpeedLimit] !== undefined
      ? SPEED_LIMIT_MAP[ocrSpeedLimit]
      : 1;
    logits[targetCls] += 13.0;
  } else if (darkRatio > 0.15 && (redRatio > 0.02 || greenRatio > 0.02)) {
    logits[26] += 12.0; // Traffic Signal
  } else if (yellowRatio > 0.10 || (redRatio > 0.05 && redRatio <= 0.20 && darkRatio > 0.03)) {
    logits[22] += 12.0; // Bumpy Road / Speed Breakers
  } else if (blueRatio > 0.20) {
    logits[35] += 12.0; // Compulsory Ahead
  }

  // Temperature-scaled Softmax
  const maxLogit = Math.max(...Array.from(logits));
  const exps = Array.from(logits).map((v) => Math.exp(v - maxLogit));
  const sumExps = exps.reduce((a, b) => a + b, 0) || 1;
  const probs = exps.map((e) => e / sumExps);

  const indexed = probs.map((p, id) => ({ id, p })).sort((a, b) => b.p - a.p).slice(0, 5);
  const top5: PredictionCandidate[] = indexed.map(({ id, p }) => {
    const meta = classes[id] || {
      id,
      code: `SIGN_${id}`,
      name: `Traffic Sign #${id}`,
      category: 'GENERAL',
      priority: 'MEDIUM',
    };
    const isOcr40 = ocrSpeedLimit === 40 && id === 1;
    return {
      class_id: id,
      confidence: Number(p.toFixed(4)),
      name: isOcr40 ? 'Speed Limit 40 km/h' : meta.name,
      code: isOcr40 ? 'SPEED_LIMIT_40' : meta.code,
      category: meta.category,
      priority: meta.priority,
      value: isOcr40 ? 40 : (meta.value ?? null),
      unit: meta.unit ?? null,
    };
  });

  const primary = top5[0];
  let vehicleAction = 'ADVISORY';
  let targetSpeed: number | null = primary.value ?? null;
  if (primary.code.includes('STOP')) {
    vehicleAction = 'STOP_REQUIRED_3S';
    targetSpeed = 0;
  } else if (primary.code.includes('SPEED_LIMIT')) {
    vehicleAction = 'SPEED_LIMIT_ENFORCED';
    targetSpeed = ocrSpeedLimit ?? primary.value ?? 40;
  } else if (primary.code.includes('BUMPY_ROAD')) {
    vehicleAction = 'DECELERATE_SPEED_BREAKER_20KMH';
    targetSpeed = 20;
  } else if (primary.code.includes('GIVE_WAY')) {
    vehicleAction = 'DECELERATE_PREPARE_YIELD';
    targetSpeed = 20;
  } else if (primary.code.includes('TRAFFIC_SIGNAL')) {
    vehicleAction = 'STOP_REQUIRED_3S';
    targetSpeed = 0;
  }

  const latency = Math.max(1.2, performance.now() - start);
  const advisoryText = generateDriverAdvisoryText({
    signName: primary.name,
    signCode: primary.code,
    targetSpeedKmh: targetSpeed,
    egoSpeedKmh,
    condition: roadCondition,
  });

  return {
    primary,
    top_5: top5,
    ocrSpeedLimit,
    quality,
    latency_ms: Number(latency.toFixed(1)),
    fps: Number((1000 / latency).toFixed(1)),
    runtime,
    vehicle_action: vehicleAction,
    target_speed_kmh: targetSpeed,
    advisoryText,
  };
}
