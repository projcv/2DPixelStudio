import fs from 'node:fs';
import { PNG } from 'pngjs';

export interface RGBA {
  r: number;
  g: number;
  b: number;
  a: number;
}

export const BAYER_4X4: readonly number[] = [
  0, 8, 2, 10,
  12, 4, 14, 6,
  3, 11, 1, 9,
  15, 7, 13, 5
];

export function parseHexColor(hex: string): RGBA {
  const clean = hex.startsWith('#') ? hex.slice(1) : hex;
  if (clean.length === 6) {
    return {
      r: parseInt(clean.slice(0, 2), 16),
      g: parseInt(clean.slice(2, 4), 16),
      b: parseInt(clean.slice(4, 6), 16),
      a: 255
    };
  }
  if (clean.length === 8) {
    return {
      r: parseInt(clean.slice(0, 2), 16),
      g: parseInt(clean.slice(2, 4), 16),
      b: parseInt(clean.slice(4, 6), 16),
      a: parseInt(clean.slice(6, 8), 16)
    };
  }
  return { r: 255, g: 0, b: 255, a: 255 };
}

export function shadeColor(c: RGBA, factor: number): RGBA {
  return {
    r: Math.max(0, Math.min(255, Math.round(c.r * factor))),
    g: Math.max(0, Math.min(255, Math.round(c.g * factor))),
    b: Math.max(0, Math.min(255, Math.round(c.b * factor))),
    a: c.a
  };
}

export function lerpColor(a: RGBA, b: RGBA, t: number): RGBA {
  const k = Math.max(0, Math.min(1, t));
  return {
    r: Math.round(a.r + (b.r - a.r) * k),
    g: Math.round(a.g + (b.g - a.g) * k),
    b: Math.round(a.b + (b.b - a.b) * k),
    a: Math.round(a.a + (b.a - a.a) * k)
  };
}

export class PixelBuffer {
  readonly width: number;
  readonly height: number;
  readonly data: Uint8ClampedArray;

  constructor(width: number, height: number, data?: Uint8ClampedArray) {
    this.width = Math.max(1, Math.floor(width));
    this.height = Math.max(1, Math.floor(height));
    this.data = data ?? new Uint8ClampedArray(this.width * this.height * 4);
  }

  clear(color: RGBA = { r: 0, g: 0, b: 0, a: 255 }): void {
    for (let i = 0; i < this.data.length; i += 4) {
      this.data[i] = color.r;
      this.data[i + 1] = color.g;
      this.data[i + 2] = color.b;
      this.data[i + 3] = color.a;
    }
  }

  setPixel(x: number, y: number, color: RGBA): void {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    if (ix < 0 || iy < 0 || ix >= this.width || iy >= this.height) return;
    if (color.a <= 0) return;
    const idx = (iy * this.width + ix) * 4;
    if (color.a >= 255) {
      this.data[idx] = color.r;
      this.data[idx + 1] = color.g;
      this.data[idx + 2] = color.b;
      this.data[idx + 3] = 255;
      return;
    }
    const alpha = color.a / 255;
    const inv = 1 - alpha;
    this.data[idx] = Math.round(color.r * alpha + this.data[idx] * inv);
    this.data[idx + 1] = Math.round(color.g * alpha + this.data[idx + 1] * inv);
    this.data[idx + 2] = Math.round(color.b * alpha + this.data[idx + 2] * inv);
    this.data[idx + 3] = Math.min(255, Math.round(color.a + this.data[idx + 3] * inv));
  }

  getPixel(x: number, y: number): RGBA {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    if (ix < 0 || iy < 0 || ix >= this.width || iy >= this.height) {
      return { r: 0, g: 0, b: 0, a: 0 };
    }
    const idx = (iy * this.width + ix) * 4;
    return {
      r: this.data[idx],
      g: this.data[idx + 1],
      b: this.data[idx + 2],
      a: this.data[idx + 3]
    };
  }

  fillRect(x: number, y: number, w: number, h: number, color: RGBA): void {
    const x0 = Math.max(0, Math.floor(x));
    const y0 = Math.max(0, Math.floor(y));
    const x1 = Math.min(this.width, Math.floor(x + w));
    const y1 = Math.min(this.height, Math.floor(y + h));
    for (let py = y0; py < y1; py++) {
      for (let px = x0; px < x1; px++) {
        this.setPixel(px, py, color);
      }
    }
  }

  fillDitheredGradient(x: number, y: number, w: number, h: number, top: RGBA, bottom: RGBA, bands = 6): void {
    const x0 = Math.max(0, Math.floor(x));
    const y0 = Math.max(0, Math.floor(y));
    const x1 = Math.min(this.width, Math.floor(x + w));
    const y1 = Math.min(this.height, Math.floor(y + h));
    const span = Math.max(1, h - 1);
    for (let py = y0; py < y1; py++) {
      const rawT = (py - y) / span;
      const scaled = rawT * (bands - 1);
      const bandIdx = Math.floor(scaled);
      const frac = scaled - bandIdx;
      const cA = lerpColor(top, bottom, bandIdx / Math.max(1, bands - 1));
      const cB = lerpColor(top, bottom, Math.min(bands - 1, bandIdx + 1) / Math.max(1, bands - 1));
      for (let px = x0; px < x1; px++) {
        const threshold = (BAYER_4X4[(py & 3) * 4 + (px & 3)] + 0.5) / 16;
        this.setPixel(px, py, frac > threshold ? cB : cA);
      }
    }
  }

  strokeRect(x: number, y: number, w: number, h: number, color: RGBA): void {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const iw = Math.floor(w);
    const ih = Math.floor(h);
    for (let px = ix; px < ix + iw; px++) {
      this.setPixel(px, iy, color);
      this.setPixel(px, iy + ih - 1, color);
    }
    for (let py = iy; py < iy + ih; py++) {
      this.setPixel(ix, py, color);
      this.setPixel(ix + iw - 1, py, color);
    }
  }

  fillCircle(cx: number, cy: number, radius: number, color: RGBA): void {
    const r = Math.floor(radius);
    const r2 = r * r;
    const icx = Math.floor(cx);
    const icy = Math.floor(cy);
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (dx * dx + dy * dy <= r2) {
          this.setPixel(icx + dx, icy + dy, color);
        }
      }
    }
  }

  fillEllipse(cx: number, cy: number, rx: number, ry: number, color: RGBA): void {
    const irx = Math.max(1, Math.floor(rx));
    const iry = Math.max(1, Math.floor(ry));
    const icx = Math.floor(cx);
    const icy = Math.floor(cy);
    for (let dy = -iry; dy <= iry; dy++) {
      for (let dx = -irx; dx <= irx; dx++) {
        const nx = dx / irx;
        const ny = dy / iry;
        if (nx * nx + ny * ny <= 1.0) {
          this.setPixel(icx + dx, icy + dy, color);
        }
      }
    }
  }

  drawLine(x0: number, y0: number, x1: number, y1: number, color: RGBA): void {
    let ix0 = Math.floor(x0);
    let iy0 = Math.floor(y0);
    const ix1 = Math.floor(x1);
    const iy1 = Math.floor(y1);
    const dx = Math.abs(ix1 - ix0);
    const dy = Math.abs(iy1 - iy0);
    const sx = ix0 < ix1 ? 1 : -1;
    const sy = iy0 < iy1 ? 1 : -1;
    let err = dx - dy;
    while (true) {
      this.setPixel(ix0, iy0, color);
      if (ix0 === ix1 && iy0 === iy1) break;
      const e2 = err * 2;
      if (e2 > -dy) { err -= dy; ix0 += sx; }
      if (e2 < dx) { err += dx; iy0 += sy; }
    }
  }

  /** Nearest-neighbor blit with optional flipX, scale, and opacity */
  blit(
    src: PixelBuffer,
    dstX: number,
    dstY: number,
    opts?: { scale?: number; flipX?: boolean; opacity?: number }
  ): void {
    const scale = opts?.scale ?? 1;
    const flipX = opts?.flipX ?? false;
    const opacity = opts?.opacity ?? 1;
    const outW = Math.max(1, Math.round(src.width * scale));
    const outH = Math.max(1, Math.round(src.height * scale));
    const bx = Math.floor(dstX);
    const by = Math.floor(dstY);

    for (let oy = 0; oy < outH; oy++) {
      const py = by + oy;
      if (py < 0 || py >= this.height) continue;
      const sy = Math.min(src.height - 1, Math.floor(oy / scale));
      for (let ox = 0; ox < outW; ox++) {
        const px = bx + ox;
        if (px < 0 || px >= this.width) continue;
        const rawSx = Math.min(src.width - 1, Math.floor(ox / scale));
        const sx = flipX ? (src.width - 1 - rawSx) : rawSx;
        const sIdx = (sy * src.width + sx) * 4;
        const a = Math.round(src.data[sIdx + 3] * opacity);
        if (a <= 0) continue;
        this.setPixel(px, py, {
          r: src.data[sIdx],
          g: src.data[sIdx + 1],
          b: src.data[sIdx + 2],
          a
        });
      }
    }
  }

  /** Pure integer nearest-neighbor upscale (anti-blur protection) */
  upscaleNearest(factor: number): PixelBuffer {
    const k = Math.max(1, Math.floor(factor));
    if (k === 1) return new PixelBuffer(this.width, this.height, new Uint8ClampedArray(this.data));
    const outW = this.width * k;
    const outH = this.height * k;
    const out = new Uint8ClampedArray(outW * outH * 4);
    for (let y = 0; y < this.height; y++) {
      for (let x = 0; x < this.width; x++) {
        const si = (y * this.width + x) * 4;
        const r = this.data[si];
        const g = this.data[si + 1];
        const b = this.data[si + 2];
        const a = this.data[si + 3];
        for (let dy = 0; dy < k; dy++) {
          const oy = y * k + dy;
          for (let dx = 0; dx < k; dx++) {
            const di = (oy * outW + (x * k + dx)) * 4;
            out[di] = r;
            out[di + 1] = g;
            out[di + 2] = b;
            out[di + 3] = a;
          }
        }
      }
    }
    return new PixelBuffer(outW, outH, out);
  }

  /** Add crisp 1px pixel-art outline around opaque pixels */
  applyPixelOutline(outlineColor: RGBA): void {
    const copy = new Uint8ClampedArray(this.data);
    const isOpaque = (x: number, y: number): boolean => {
      if (x < 0 || y < 0 || x >= this.width || y >= this.height) return false;
      return copy[(y * this.width + x) * 4 + 3] > 128;
    };
    for (let y = 0; y < this.height; y++) {
      for (let x = 0; x < this.width; x++) {
        if (isOpaque(x, y)) continue;
        if (isOpaque(x - 1, y) || isOpaque(x + 1, y) || isOpaque(x, y - 1) || isOpaque(x, y + 1)) {
          this.setPixel(x, y, outlineColor);
        }
      }
    }
  }

  /** Remove solid background color (for AI-generated sprites) and enforce crisp alpha edges */
  removeBackground(keyColor: RGBA, tolerance = 28): void {
    for (let i = 0; i < this.data.length; i += 4) {
      const dr = this.data[i] - keyColor.r;
      const dg = this.data[i + 1] - keyColor.g;
      const db = this.data[i + 2] - keyColor.b;
      const dist = Math.sqrt(dr * dr + dg * dg + db * db);
      if (dist <= tolerance) {
        this.data[i + 3] = 0;
      } else if (this.data[i + 3] < 128) {
        this.data[i + 3] = 0;
      } else {
        this.data[i + 3] = 255;
      }
    }
  }

  /** Nearest-neighbor resize to exact target dimensions without smoothing */
  resizeNearest(targetW: number, targetH: number): PixelBuffer {
    const outW = Math.max(1, Math.floor(targetW));
    const outH = Math.max(1, Math.floor(targetH));
    if (outW === this.width && outH === this.height) return this;
    const out = new PixelBuffer(outW, outH);
    for (let y = 0; y < outH; y++) {
      const sy = Math.min(this.height - 1, Math.floor((y + 0.5) * this.height / outH));
      for (let x = 0; x < outW; x++) {
        const sx = Math.min(this.width - 1, Math.floor((x + 0.5) * this.width / outW));
        out.setPixel(x, y, this.getPixel(sx, sy));
      }
    }
    return out;
  }

  /** Nearest-neighbor downsample to align AI assets to a pixel grid without smoothing */
  snapToPixelGrid(gridSize: number): PixelBuffer {
    const g = Math.max(1, Math.floor(gridSize));
    if (g === 1) return this;
    const outW = Math.max(1, Math.floor(this.width / g));
    const outH = Math.max(1, Math.floor(this.height / g));
    const out = new PixelBuffer(outW, outH);
    const half = Math.floor(g / 2);
    for (let y = 0; y < outH; y++) {
      for (let x = 0; x < outW; x++) {
        out.setPixel(x, y, this.getPixel(x * g + half, y * g + half));
      }
    }
    return out;
  }

  /** Quantize pixels to a target palette for palette consistency */
  quantizeToPalette(palette: RGBA[]): void {
    if (palette.length === 0) return;
    for (let i = 0; i < this.data.length; i += 4) {
      if (this.data[i + 3] < 128) {
        this.data[i + 3] = 0;
        continue;
      }
      let best = palette[0];
      let bestDist = Infinity;
      for (const c of palette) {
        const dr = this.data[i] - c.r;
        const dg = this.data[i + 1] - c.g;
        const db = this.data[i + 2] - c.b;
        const d = dr * dr + dg * dg + db * db;
        if (d < bestDist) {
          bestDist = d;
          best = c;
        }
      }
      this.data[i] = best.r;
      this.data[i + 1] = best.g;
      this.data[i + 2] = best.b;
      this.data[i + 3] = 255;
    }
  }

  /** Slice a sprite sheet into individual frames */
  sliceSpriteSheet(frameWidth: number, frameHeight: number, cols: number, rows: number): PixelBuffer[] {
    const frames: PixelBuffer[] = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const frame = new PixelBuffer(frameWidth, frameHeight);
        for (let y = 0; y < frameHeight; y++) {
          for (let x = 0; x < frameWidth; x++) {
            frame.setPixel(x, y, this.getPixel(c * frameWidth + x, r * frameHeight + y));
          }
        }
        frames.push(frame);
      }
    }
    return frames;
  }

  toPngBuffer(): Buffer {
    const png = new PNG({ width: this.width, height: this.height });
    png.data = Buffer.from(this.data.buffer, this.data.byteOffset, this.data.byteLength);
    return PNG.sync.write(png);
  }

  writePng(filePath: string): void {
    fs.writeFileSync(filePath, this.toPngBuffer());
  }

  static fromPngFile(filePath: string): PixelBuffer {
    const raw = fs.readFileSync(filePath);
    const png = PNG.sync.read(raw);
    return new PixelBuffer(png.width, png.height, new Uint8ClampedArray(png.data));
  }
}
