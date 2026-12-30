import { PixelBuffer, type RGBA } from './pixelBuffer.js';

/** Fast deterministic 2D hash returning [0, 1) */
export function hash2D(ix: number, iy: number, seed: number): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

/** Smooth 2D value noise in [0, 1] */
export function valueNoise2D(x: number, y: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);

  const a = hash2D(ix, iy, seed);
  const b = hash2D(ix + 1, iy, seed);
  const c = hash2D(ix, iy + 1, seed);
  const d = hash2D(ix + 1, iy + 1, seed);

  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

/** Fractal Brownian Motion (3 octaves) for organic clouds, foliage, camo, stone grain */
export function fbm2D(x: number, y: number, seed: number, octaves = 3): number {
  let val = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    val += valueNoise2D(x * freq, y * freq, seed + i * 97) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.03;
  }
  return val / norm;
}

export interface VoronoiSample {
  f1: number;       // distance to nearest cell center
  f2: number;       // distance to second nearest cell center
  edgeDist: number; // f2 - f1 (0 right on cell border)
  cellId: number;   // deterministic [0, 1) ID of the nearest cell
  dx: number;       // vector from cell center to sample x
  dy: number;       // vector from cell center to sample y
}

/**
 * Evaluates a jittered 2D Voronoi cellular grid.
 * Used for organic irregular cobblestone paving, bone trabeculae, adipose cells, and cracked bark.
 */
export function voronoi2D(x: number, y: number, seed: number, jitter = 0.82): VoronoiSample {
  const gx = Math.floor(x);
  const gy = Math.floor(y);

  let f1 = 999;
  let f2 = 999;
  let bestId = 0;
  let bestDx = 0;
  let bestDy = 0;

  for (let oy = -1; oy <= 1; oy++) {
    for (let ox = -1; ox <= 1; ox++) {
      const cx = gx + ox;
      const cy = gy + oy;
      const jx = (hash2D(cx, cy, seed) - 0.5) * jitter + 0.5;
      const jy = (hash2D(cx, cy, seed + 511) - 0.5) * jitter + 0.5;
      const px = cx + jx;
      const py = cy + jy;
      const dx = x - px;
      const dy = y - py;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist < f1) {
        f2 = f1;
        f1 = dist;
        bestId = hash2D(cx, cy, seed + 1337);
        bestDx = dx;
        bestDy = dy;
      } else if (dist < f2) {
        f2 = dist;
      }
    }
  }

  return {
    f1,
    f2,
    edgeDist: f2 - f1,
    cellId: bestId,
    dx: bestDx,
    dy: bestDy
  };
}

/** Draw a thick pixel capsule/tunnel between two points with distinct rim & inner fill */
export function drawPixelTunnel(
  buf: PixelBuffer,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  radiusStart: number,
  radiusEnd: number,
  innerColor: RGBA,
  rimColor: RGBA,
  seed = 1
): void {
  const dist = Math.max(1, Math.hypot(x1 - x0, y1 - y0));
  const steps = Math.ceil(dist * 1.5);
  // First pass: outer rim
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const wobble = (valueNoise2D(t * 9, seed * 0.37, seed) - 0.5) * 3.0;
    const px = Math.round(x0 + (x1 - x0) * t + wobble);
    const py = Math.round(y0 + (y1 - y0) * t);
    const r = Math.max(2, Math.round(radiusStart + (radiusEnd - radiusStart) * t));
    buf.fillCircle(px, py, r + 2, rimColor);
  }
  // Second pass: inner channel
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const wobble = (valueNoise2D(t * 9, seed * 0.37, seed) - 0.5) * 3.0;
    const px = Math.round(x0 + (x1 - x0) * t + wobble);
    const py = Math.round(y0 + (y1 - y0) * t);
    const r = Math.max(1, Math.round(radiusStart + (radiusEnd - radiusStart) * t));
    buf.fillCircle(px, py, r, innerColor);
  }
}

/** Draw a 3D pixel-shaded metallic or organic sphere with specular highlight + dark outline */
export function drawShadedSphere(
  buf: PixelBuffer,
  cx: number,
  cy: number,
  radius: number,
  base: RGBA,
  highlight: RGBA,
  shadow: RGBA,
  outline: RGBA
): void {
  const r = Math.max(2, Math.round(radius));
  const icx = Math.round(cx);
  const icy = Math.round(cy);
  const rOut = r + 1;
  for (let dy = -rOut; dy <= rOut; dy++) {
    for (let dx = -rOut; dx <= rOut; dx++) {
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d > rOut + 0.15) continue;
      if (d >= r - 0.25) {
        buf.setPixel(icx + dx, icy + dy, outline);
        continue;
      }
      // Directional light from top-left (-0.55, -0.65)
      const nx = dx / r;
      const ny = dy / r;
      const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
      const light = nx * -0.5 + ny * -0.6 + nz * 0.62;
      if (light > 0.72) {
        buf.setPixel(icx + dx, icy + dy, highlight);
      } else if (light > 0.2) {
        buf.setPixel(icx + dx, icy + dy, base);
      } else {
        buf.setPixel(icx + dx, icy + dy, shadow);
      }
    }
  }
}
