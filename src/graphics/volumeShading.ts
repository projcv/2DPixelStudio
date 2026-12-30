import { BAYER_4X4, PixelBuffer, lerpColor, type RGBA } from '../assets/pixelBuffer.js';
import { fbm2D } from '../assets/pixelArtPrimitives.js';

export interface HueShiftedRamp {
  /** Warm sunlit highlight (hue-shifted toward yellow/gold) */
  sunlit: RGBA;
  /** Primary midtone */
  mid: RGBA;
  /** Cool mid-shadow (hue-shifted toward blue/teal) */
  shadow: RGBA;
  /** Deep cool core shadow (hue-shifted toward indigo/violet) */
  deepShadow: RGBA;
}

/**
 * Applies UNIFIED 3D volume lighting & hue-shifted color temperature across an
 * already-assembled object silhouette buffer.
 * Eliminates the "disconnected pasted stickers" look by lighting the entire
 * object as one cohesive volumetric form with warm highlights and cool shadows.
 */
export function applyUnifiedVolumeShading(
  objBuf: PixelBuffer,
  bounds: { cx: number; cy: number; rx: number; ry: number },
  ramp: HueShiftedRamp,
  lightDir: { x: number; y: number },
  seed: number,
  textureFreq = 0.09
): void {
  const w = objBuf.width;
  const h = objBuf.height;
  const data = objBuf.data;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      if (data[idx + 3] < 128) continue;

      // Normalized position within the object's overall 3D volume
      const nx = (x - bounds.cx) / Math.max(1, bounds.rx);
      const ny = (y - bounds.cy) / Math.max(1, bounds.ry);
      const r2 = Math.min(0.95, nx * nx * 0.65 + ny * ny * 0.65);
      const nz = Math.sqrt(Math.max(0.05, 1 - r2));

      // Global directional lighting across the ENTIRE object
      const globalLight = nx * lightDir.x + ny * lightDir.y + nz * 0.54;
      // Clean clustered leaf-clump relief (quantized low-frequency clumps, ZERO noisy dither!)
      const micro = (fbm2D(x * textureFreq, y * textureFreq, seed, 2) - 0.5) * 0.28;
      // Preserve local bough/layer depth hints encoded in buffer
      const existingLum = (data[idx] * 0.3 + data[idx + 1] * 0.59 + data[idx + 2] * 0.11) / 255;
      const localHint = (existingLum - 0.5) * 0.45;

      const lum = globalLight + micro + localHint;

      let c: RGBA;
      if (lum > 0.52) c = ramp.sunlit;
      else if (lum > 0.10) c = ramp.mid;
      else if (lum > -0.26) c = ramp.shadow;
      else c = ramp.deepShadow;

      data[idx] = c.r;
      data[idx + 1] = c.g;
      data[idx + 2] = c.b;
      data[idx + 3] = 255;
    }
  }
}

/**
 * Selective colored pixel outline: sunlit edges get a softer tinted outline,
 * shadowed undersides get a deep cool contour — far more painterly and alive
 * than harsh uniform black borders everywhere.
 */
export function applySelectiveOutline(
  objBuf: PixelBuffer,
  litOutline: RGBA,
  darkOutline: RGBA,
  lightDir: { x: number; y: number }
): void {
  const w = objBuf.width;
  const h = objBuf.height;
  const copy = new Uint8ClampedArray(objBuf.data);
  const isOpaque = (x: number, y: number): boolean => {
    if (x < 0 || y < 0 || x >= w || y >= h) return false;
    return copy[(y * w + x) * 4 + 3] > 128;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (isOpaque(x, y)) continue;
      const l = isOpaque(x - 1, y);
      const r = isOpaque(x + 1, y);
      const u = isOpaque(x, y - 1);
      const d = isOpaque(x, y + 1);
      if (!l && !r && !u && !d) continue;

      // Estimate outward normal of this boundary pixel
      const outX = (r ? -1 : 0) + (l ? 1 : 0);
      const outY = (d ? -1 : 0) + (u ? 1 : 0);
      const facingLight = outX * lightDir.x + outY * lightDir.y;
      const col = facingLight > 0.15 ? litOutline : lerpColor(litOutline, darkOutline, facingLight < -0.15 ? 1 : 0.65);
      objBuf.setPixel(x, y, col);
    }
  }
}
