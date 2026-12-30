import fs from 'node:fs';
import path from 'node:path';
import { PixelBuffer } from '../assets/pixelBuffer.js';

export interface FrameQualityMetrics {
  width: number;
  height: number;
  meanLuminance: number;
  contrastStdDev: number;
  nonBlackRatio: number;
  uniqueColorSample: number;
  edgeContrastScore: number;
}

/**
 * Computes automated image metrics on a rendered PixelBuffer.
 * Note: automated metrics catch blank/washed-out/corrupt frames,
 * while visual contact-sheet inspection validates artistic quality.
 */
export function computeFrameQualityMetrics(buf: PixelBuffer): FrameQualityMetrics {
  const w = buf.width;
  const h = buf.height;
  const data = buf.data;
  const step = Math.max(1, Math.floor(Math.min(w, h) / 180));

  let count = 0;
  let sumLum = 0;
  let sumLumSq = 0;
  let nonBlack = 0;
  let edgeSum = 0;
  const colorSet = new Set<number>();

  for (let y = 0; y < h; y += step) {
    for (let x = 0; x < w; x += step) {
      const idx = (y * w + x) * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      sumLum += lum;
      sumLumSq += lum * lum;
      if (lum > 10) nonBlack++;
      colorSet.add(((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3));

      if (x + step < w) {
        const rIdx = (y * w + (x + step)) * 4;
        const rLum = 0.2126 * data[rIdx] + 0.7152 * data[rIdx + 1] + 0.0722 * data[rIdx + 2];
        edgeSum += Math.abs(lum - rLum);
      }
      count++;
    }
  }

  const mean = sumLum / Math.max(1, count);
  const variance = Math.max(0, sumLumSq / Math.max(1, count) - mean * mean);

  return {
    width: w,
    height: h,
    meanLuminance: Number(mean.toFixed(2)),
    contrastStdDev: Number(Math.sqrt(variance).toFixed(2)),
    nonBlackRatio: Number((nonBlack / Math.max(1, count)).toFixed(4)),
    uniqueColorSample: colorSet.size,
    edgeContrastScore: Number((edgeSum / Math.max(1, count)).toFixed(2))
  };
}

/**
 * Generates a tiled visual inspection contact sheet PNG from representative frames.
 */
export function buildContactSheet(
  imagePaths: string[],
  outPngPath: string,
  opts?: { cols?: number; tileWidth?: number; tileHeight?: number; pad?: number }
): { width: number; height: number; tileCount: number } {
  const existing = imagePaths.filter((p) => fs.existsSync(p));
  if (existing.length === 0) {
    throw new Error('No existing images supplied to buildContactSheet');
  }
  const cols = opts?.cols ?? Math.min(5, existing.length);
  const rows = Math.ceil(existing.length / cols);
  const tileW = opts?.tileWidth ?? 270;
  const tileH = opts?.tileHeight ?? 480;
  const pad = opts?.pad ?? 12;

  const sheetW = cols * tileW + (cols + 1) * pad;
  const sheetH = rows * tileH + (rows + 1) * pad;
  const sheet = new PixelBuffer(sheetW, sheetH);
  sheet.clear({ r: 16, g: 19, b: 26, a: 255 });

  existing.forEach((imgPath, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const dx = pad + col * (tileW + pad);
    const dy = pad + row * (tileH + pad);
    const src = PixelBuffer.fromPngFile(imgPath).resizeNearest(tileW, tileH);
    sheet.blit(src, dx, dy);
    sheet.strokeRect(dx - 1, dy - 1, tileW + 2, tileH + 2, { r: 90, g: 105, b: 130, a: 255 });
  });

  fs.mkdirSync(path.dirname(outPngPath), { recursive: true });
  sheet.writePng(outPngPath);
  return { width: sheetW, height: sheetH, tileCount: existing.length };
}
