import { PixelBuffer, lerpColor, shadeColor, type RGBA } from '../assets/pixelBuffer.js';
import { fbm2D, hash2D, valueNoise2D } from '../assets/pixelArtPrimitives.js';
import type { Point2D } from '../graphics/geometry.js';
import { applySelectiveOutline } from '../graphics/volumeShading.js';
import { draw25DLayeredLobe } from '../graphics/pixelCraft.js';
import { sampleFluidPixel } from '../graphics/fluidSurface.js';

const LIGHT_DIR = { x: -0.62, y: -0.78 };

/**
 * ATOMIC PART 1: True Alpine Mountain Range with smooth diagonal 2D ridge-face lighting
 * (eliminates vertical barcode stripes by evaluating 2D heightfield slopes).
 */
export function drawAtomicMountainRange(
  buf: PixelBuffer,
  baseY: number,
  peakHeight: number,
  pal: { snowHi: RGBA; snowShadow: RGBA; rockLit: RGBA; rockShadow: RGBA; haze: RGBA },
  seed: number
): void {
  const w = buf.width;
  const ridgeY = new Int32Array(w);
  for (let x = 0; x < w; x++) {
    const n1 = fbm2D(x * 0.0075, 1.3, seed + 11, 4);
    const n2 = fbm2D(x * 0.018 + 3.2, 4.1, seed + 29, 3);
    const hVal = Math.pow(n1, 1.2) * 0.72 + n2 * 0.28;
    ridgeY[x] = Math.round(baseY - hVal * peakHeight);
  }

  for (let x = 0; x < w; x++) {
    const topY = ridgeY[x];
    const snowLine = topY + Math.round(peakHeight * (0.28 + fbm2D(x * 0.025, 0.8, seed + 41, 2) * 0.16));

    for (let y = Math.max(0, topY); y < Math.min(buf.height, baseY); y++) {
      const depthT = (y - topY) / Math.max(1, baseY - topY);
      // Smooth 2D diagonal alpine ridge field (sweeps diagonally down slopes!)
      const hC = fbm2D(x * 0.014, y * 0.014, seed + 67, 3);
      const hR = fbm2D((x + 4) * 0.014, (y - 2) * 0.014, seed + 67, 3);
      const slopeShade = (hR - hC) * 14;
      const isLitFace = slopeShade >= -0.04;

      let col: RGBA;
      if (y < snowLine) {
        col = isLitFace ? pal.snowHi : pal.snowShadow;
      } else {
        col = isLitFace ? pal.rockLit : pal.rockShadow;
      }
      // Atmospheric depth haze smoothly softens mountain base into the valley
      col = lerpColor(col, pal.haze, Math.min(0.72, Math.pow(depthT, 1.15) * 0.75));
      buf.setPixel(x, y, col);
    }
  }
}

/** ATOMIC PART 2: Volumetric Pixel Cumulus Cloud */
export function drawAtomicCloud(
  buf: PixelBuffer,
  cx: number,
  cy: number,
  scale: number,
  seed: number
): void {
  const shadow: RGBA = { r: 176, g: 204, b: 230, a: 245 };
  const mid: RGBA = { r: 232, g: 245, b: 255, a: 250 };
  const hi: RGBA = { r: 255, g: 255, b: 255, a: 255 };
  const puffs = [
    { ox: -28, oy: 4, r: 13 },
    { ox: -14, oy: -4, r: 17 },
    { ox: 4, oy: -9, r: 20 },
    { ox: 22, oy: -2, r: 15 },
    { ox: 34, oy: 5, r: 11 }
  ];
  for (const p of puffs) {
    buf.fillEllipse(Math.round(cx + p.ox * scale), Math.round(cy + (p.oy + 4) * scale), Math.round(p.r * scale), Math.round(p.r * 0.72 * scale), shadow);
  }
  for (const p of puffs) {
    const jitter = (hash2D(p.ox, 1, seed) - 0.5) * 3 * scale;
    buf.fillEllipse(Math.round(cx + p.ox * scale + jitter), Math.round(cy + p.oy * scale), Math.round(p.r * 0.94 * scale), Math.round(p.r * 0.78 * scale), mid);
  }
  for (const p of puffs) {
    buf.fillEllipse(Math.round(cx + (p.ox - 3) * scale), Math.round(cy + (p.oy - 4) * scale), Math.round(p.r * 0.62 * scale), Math.round(p.r * 0.45 * scale), hi);
  }
}

/**
 * ATOMIC PART 3: True 2.5D Layered Spruce/Pine Tree
 * Built from overlapping back-to-front drooping bough layers where EACH front bough
 * casts a crisp 2.5D dark separation shadow onto the bough behind it — sharp pixel art!
 */
export function drawAtomicPineTree(
  buf: PixelBuffer,
  tx: number,
  groundY: number,
  scale: number,
  seed: number,
  windSway = 0
): void {
  const totalH = Math.round(180 * scale);
  const trunkW = Math.max(4, Math.round(12 * scale));
  const trunkVisH = Math.round(totalH * 0.34);

  const barkDark: RGBA = { r: 54, g: 32, b: 24, a: 255 };
  const barkMid: RGBA = { r: 96, g: 60, b: 38, a: 255 };
  const barkHi: RGBA = { r: 138, g: 92, b: 56, a: 255 };
  const outline: RGBA = { r: 16, g: 24, b: 26, a: 255 };

  // 1. Bark-ridged trunk with root flare
  const trunkBuf = new PixelBuffer(buf.width, buf.height);
  for (let y = groundY - trunkVisH; y <= groundY; y++) {
    const t = (y - (groundY - trunkVisH)) / Math.max(1, trunkVisH);
    const flare = t > 0.72 ? Math.round((t - 0.72) * 32 * scale) : 0;
    const hw = Math.max(2, Math.round(trunkW / 2 + flare));
    for (let dx = -hw; dx <= hw; dx++) {
      const col = dx < -hw * 0.3 ? barkHi : dx > hw * 0.3 ? barkDark : barkMid;
      trunkBuf.setPixel(Math.round(tx + dx), y, col);
    }
  }
  trunkBuf.applyPixelOutline(outline);
  buf.blit(trunkBuf, 0, 0);

  // 2. Layered 2.5D drooping bough tiers (drawn bottom -> top so upper tiers cast crisp 2.5D shadow rims onto lower tiers!)
  const pinePal = {
    rimHi: { r: 148, g: 204, b: 102, a: 255 },
    hi: { r: 86, g: 152, b: 78, a: 255 },
    mid: { r: 44, g: 102, b: 68, a: 255 },
    shadow: { r: 24, g: 62, b: 56, a: 255 },
    darkOutline: { r: 14, g: 30, b: 34, a: 255 }
  };

  const tiers = 6;
  const foliageBaseY = groundY - Math.round(totalH * 0.24);
  const crownTopY = groundY - totalH;

  for (let tier = 0; tier < tiers; tier++) {
    const t = tier / (tiers - 1);
    const tierY = Math.round(foliageBaseY - t * (foliageBaseY - crownTopY - 14 * scale));
    const span = Math.round((44 * (1 - t * 0.74) + 8) * scale);
    const sway = windSway * (0.2 + t * 0.8);
    const lobeRx = Math.max(4, Math.round((18 - t * 7) * scale));
    const lobeRy = Math.max(4, Math.round((13 - t * 4) * scale));

    // Left & right drooping side boughs behind center bough
    draw25DLayeredLobe(buf, tx - span * 0.65 + sway, tierY + 4 * scale, lobeRx, lobeRy, pinePal, seed + tier * 11);
    draw25DLayeredLobe(buf, tx + span * 0.65 + sway, tierY + 4 * scale, lobeRx, lobeRy, pinePal, seed + tier * 11 + 3);
    // Center foreground bough overlapping both side boughs with crisp 2.5D shadow separation!
    draw25DLayeredLobe(buf, tx + sway, tierY, Math.round(lobeRx * 1.15), Math.round(lobeRy * 1.05), pinePal, seed + tier * 11 + 7);
  }

  // Crisp pointed spruce crown tip
  draw25DLayeredLobe(buf, tx + windSway, crownTopY + 4 * scale, Math.max(3, Math.round(7 * scale)), Math.max(5, Math.round(11 * scale)), pinePal, seed + 99);
}

/**
 * ATOMIC PART 4: True 2.5D Layered Broadleaf Oak / Autumn Maple Tree
 * 4 overlapping 2.5D foliage lobes where each foreground cluster casts a crisp
 * dark 2.5D shadow line onto the cluster behind it — unmistakable pixel depth!
 */
export function drawAtomicOakTree(
  buf: PixelBuffer,
  tx: number,
  groundY: number,
  scale: number,
  seed: number,
  windSway = 0,
  autumn = false
): void {
  const trunkH = Math.round(105 * scale);
  const trunkW = Math.max(6, Math.round(18 * scale));
  const outline: RGBA = { r: 18, g: 22, b: 24, a: 255 };

  const barkDark: RGBA = { r: 54, g: 32, b: 24, a: 255 };
  const barkMid: RGBA = { r: 96, g: 60, b: 38, a: 255 };
  const barkHi: RGBA = { r: 138, g: 92, b: 56, a: 255 };

  const pal = autumn
    ? {
      rimHi: { r: 255, g: 232, b: 122, a: 255 },
      hi: { r: 246, g: 176, b: 64, a: 255 },
      mid: { r: 198, g: 98, b: 38, a: 255 },
      shadow: { r: 126, g: 46, b: 34, a: 255 },
      darkOutline: { r: 52, g: 20, b: 24, a: 255 }
    }
    : {
      rimHi: { r: 188, g: 232, b: 108, a: 255 },
      hi: { r: 122, g: 184, b: 72, a: 255 },
      mid: { r: 62, g: 124, b: 54, a: 255 },
      shadow: { r: 30, g: 72, b: 48, a: 255 },
      darkOutline: { r: 14, g: 34, b: 32, a: 255 }
    };

  const canopyCy = groundY - trunkH - Math.round(24 * scale);

  // Back-depth foliage lobe behind trunk branches
  draw25DLayeredLobe(buf, tx + 24 * scale + windSway, canopyCy + 4 * scale, 34 * scale, 26 * scale, pal, seed + 1);

  // Gnarled trunk + forked branches
  const trunkBuf = new PixelBuffer(buf.width, buf.height);
  for (let y = groundY - trunkH; y <= groundY; y++) {
    const t = (y - (groundY - trunkH)) / Math.max(1, trunkH);
    const curveX = Math.round(Math.sin(t * Math.PI * 0.85) * -5 * scale);
    const flare = t > 0.72 ? Math.round(Math.pow((t - 0.72) / 0.28, 1.5) * 14 * scale) : 0;
    const hw = Math.max(3, Math.round((trunkW * (0.4 + t * 0.2)) + flare));
    for (let dx = -hw; dx <= hw; dx++) {
      const col = dx < -hw * 0.3 ? barkHi : dx > hw * 0.3 ? barkDark : barkMid;
      trunkBuf.setPixel(Math.round(tx + curveX + dx), y, col);
    }
  }
  const drawLimb = (x0: number, y0: number, x1: number, y1: number, r0: number, r1: number) => {
    const steps = Math.max(6, Math.ceil(Math.hypot(x1 - x0, y1 - y0)));
    for (let i = 0; i <= steps; i++) {
      const k = i / steps;
      const x = Math.round(x0 + (x1 - x0) * k);
      const y = Math.round(y0 + (y1 - y0) * k);
      const r = Math.max(1, Math.round(r0 + (r1 - r0) * k));
      trunkBuf.fillCircle(x, y, r, barkMid);
    }
  };
  drawLimb(tx - 4 * scale, groundY - trunkH + 14 * scale, tx - 30 * scale + windSway, groundY - trunkH - 10 * scale, 5 * scale, 2 * scale);
  drawLimb(tx + 4 * scale, groundY - trunkH + 12 * scale, tx + 28 * scale + windSway, groundY - trunkH - 10 * scale, 5 * scale, 2 * scale);
  trunkBuf.applyPixelOutline(outline);
  buf.blit(trunkBuf, 0, 0);

  // Overlapping 2.5D foreground foliage lobes (each casting crisp 2.5D shadow separation!)
  draw25DLayeredLobe(buf, tx - 28 * scale + windSway, canopyCy + 6 * scale, 32 * scale, 24 * scale, pal, seed + 11);
  draw25DLayeredLobe(buf, tx + 16 * scale + windSway, canopyCy - 12 * scale, 32 * scale, 24 * scale, pal, seed + 23);
  draw25DLayeredLobe(buf, tx - 8 * scale + windSway, canopyCy - 18 * scale, 36 * scale, 26 * scale, pal, seed + 37);
}

/** ATOMIC PART 5: Faceted Mossy Granite Boulder (with selective outline) */
export function drawAtomicRock(
  buf: PixelBuffer,
  cx: number,
  cy: number,
  w: number,
  h: number,
  seed: number
): void {
  const temp = new PixelBuffer(buf.width, buf.height);
  const topCol: RGBA = { r: 168, g: 175, b: 180, a: 255 };
  const midCol: RGBA = { r: 114, g: 122, b: 134, a: 255 };
  const darkCol: RGBA = { r: 66, g: 74, b: 88, a: 255 };
  const mossHi: RGBA = { r: 112, g: 168, b: 74, a: 255 };
  const mossDark: RGBA = { r: 56, g: 102, b: 50, a: 255 };

  const rx = Math.round(w / 2);
  const ry = Math.round(h / 2);
  for (let dy = -ry; dy <= ry; dy++) {
    for (let dx = -rx; dx <= rx; dx++) {
      const nx = dx / Math.max(1, rx);
      const ny = dy / Math.max(1, ry);
      const edge = Math.abs(nx) * 0.85 + Math.abs(ny) * 0.9 + (valueNoise2D((dx + cx) * 0.12, (dy + cy) * 0.12, seed) - 0.5) * 0.3;
      if (edge > 1.02 || ny > 0.72) continue;
      let col: RGBA = ny < -0.15 && nx < 0.25 ? topCol : (nx > 0.2 || ny > 0.35 ? darkCol : midCol);
      if (ny < -0.32 && nx < 0.05 && hash2D(cx + dx, cy + dy, seed + 9) > 0.35) {
        col = ny < -0.5 ? mossHi : mossDark;
      }
      temp.setPixel(cx + dx, cy + dy, col);
    }
  }
  temp.drawLine(cx - Math.round(rx * 0.15), cy - Math.round(ry * 0.2), cx + Math.round(rx * 0.22), cy + Math.round(ry * 0.35), { r: 36, g: 42, b: 52, a: 255 });
  applySelectiveOutline(temp, { r: 88, g: 96, b: 106, a: 255 }, { r: 24, g: 30, b: 38, a: 255 }, LIGHT_DIR);
  buf.blit(temp, 0, 0);
}

/** ATOMIC PART 6: Ground Grass Blade Tuft + Optional Wildflower (submitted to ground_detail band!) */
export function drawAtomicGrassTuft(
  buf: PixelBuffer,
  x: number,
  y: number,
  scale: number,
  seed: number,
  withFlower = false
): void {
  const dark: RGBA = { r: 42, g: 88, b: 44, a: 255 };
  const mid: RGBA = { r: 78, g: 142, b: 58, a: 255 };
  const hi: RGBA = { r: 138, g: 196, b: 82, a: 255 };
  const blades = [
    { dx: -5, h: 7, lean: -3 },
    { dx: -2, h: 10, lean: -1 },
    { dx: 1, h: 9, lean: 2 },
    { dx: 4, h: 6, lean: 4 }
  ];
  for (const b of blades) {
    const bh = Math.round(b.h * scale);
    for (let i = 0; i < bh; i++) {
      const t = i / Math.max(1, bh);
      const px = Math.round(x + b.dx * scale + b.lean * scale * t * t);
      const py = Math.round(y - i);
      buf.setPixel(px, py, t > 0.65 ? hi : t > 0.25 ? mid : dark);
    }
  }
  if (withFlower) {
    const fx = Math.round(x + (hash2D(x, y, seed) > 0.5 ? 2 : -2));
    const fy = Math.round(y - 9 * scale);
    const petal: RGBA = hash2D(x, y, seed + 13) > 0.5 ? { r: 255, g: 248, b: 235, a: 255 } : { r: 255, g: 215, b: 88, a: 255 };
    buf.fillRect(fx - 1, fy - 1, 3, 3, petal);
    buf.setPixel(fx, fy, { r: 242, g: 162, b: 42, a: 255 });
  }
}

/**
 * ATOMIC PART 7: Organic Non-Repeating Mountain River powered by universal `sampleFluidPixel()`
 */
export function drawAtomicRiver(
  buf: PixelBuffer,
  leftBank: Point2D[],
  rightBank: Point2D[],
  localTime: number,
  seed: number
): void {
  const bankEarth: RGBA = { r: 102, g: 76, b: 54, a: 255 };
  const fluidPal = {
    skyReflect: { r: 178, g: 224, b: 246, a: 255 },
    shallow: { r: 78, g: 166, b: 194, a: 255 },
    mid: { r: 44, g: 118, b: 164, a: 255 },
    deep: { r: 26, g: 76, b: 124, a: 255 },
    foam: { r: 224, g: 248, b: 255, a: 255 },
    bankShadow: { r: 26, g: 52, b: 68, a: 255 }
  };

  const minY = Math.max(0, Math.floor(Math.min(leftBank[0].y, rightBank[0].y)));
  const maxY = Math.min(buf.height - 1, Math.ceil(Math.max(leftBank[leftBank.length - 1].y, rightBank[rightBank.length - 1].y)));
  const spanY = Math.max(1, maxY - minY);

  const sampleXAtY = (pts: Point2D[], y: number): number => {
    for (let i = 0; i < pts.length - 1; i++) {
      if ((y >= pts[i].y && y <= pts[i + 1].y) || i === pts.length - 2) {
        const span = Math.max(0.001, pts[i + 1].y - pts[i].y);
        const k = Math.max(0, Math.min(1, (y - pts[i].y) / span));
        return pts[i].x + (pts[i + 1].x - pts[i].x) * k;
      }
    }
    return pts[0].x;
  };

  for (let y = minY; y <= maxY; y++) {
    const perspT = (y - minY) / spanY;
    const lx = Math.round(sampleXAtY(leftBank, y));
    const rx = Math.round(sampleXAtY(rightBank, y));
    const width = Math.max(4, rx - lx);
    buf.fillRect(lx - 3, y, 3, 1, bankEarth);
    buf.fillRect(rx, y, 3, 1, bankEarth);

    for (let x = lx; x < rx; x++) {
      const u = (x - lx) / width;
      buf.setPixel(x, y, sampleFluidPixel(x, y, u, perspT, localTime, seed, fluidPal));
    }
  }
}
