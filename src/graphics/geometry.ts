import { BAYER_4X4, PixelBuffer, lerpColor, shadeColor, type RGBA } from '../assets/pixelBuffer.js';
import { fbm2D, hash2D, valueNoise2D, voronoi2D } from '../assets/pixelArtPrimitives.js';
import type { MaterialDefinition } from '../materials/materialLibrary.js';
import type { StyleProfile } from '../styles/styleProfiles.js';

export interface Point2D {
  x: number;
  y: number;
}

export interface PointLight2D {
  x: number;
  y: number;
  radius: number;
  color: RGBA;
  intensity: number;
}

export interface ShadingContext {
  style: StyleProfile;
  seed: number;
  pointLights?: PointLight2D[];
}

/** Sample a cubic Bézier curve into pixel-dense vertices */
export function sampleCubicBezier(
  p0: Point2D,
  p1: Point2D,
  p2: Point2D,
  p3: Point2D,
  steps = 24
): Point2D[] {
  const pts: Point2D[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const u = 1 - t;
    const tt = t * t;
    const uu = u * u;
    const uuu = uu * u;
    const ttt = tt * t;
    pts.push({
      x: uuu * p0.x + 3 * uu * t * p1.x + 3 * u * tt * p2.x + ttt * p3.x,
      y: uuu * p0.y + 3 * uu * t * p1.y + 3 * u * tt * p2.y + ttt * p3.y
    });
  }
  return pts;
}

/** Sample a quadratic Bézier curve */
export function sampleQuadraticBezier(p0: Point2D, p1: Point2D, p2: Point2D, steps = 16): Point2D[] {
  const pts: Point2D[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const u = 1 - t;
    pts.push({
      x: u * u * p0.x + 2 * u * t * p1.x + t * t * p2.x,
      y: u * u * p0.y + 2 * u * t * p1.y + t * t * p2.y
    });
  }
  return pts;
}

/** Compute procedural micro-texture offset for a material at pixel (x, y) */
export function sampleMaterialTexture(
  mat: MaterialDefinition,
  x: number,
  y: number,
  seed: number,
  density = 1.0
): number {
  const sx = x * density;
  const sy = y * density;
  switch (mat.textureKind) {
    case 'grain':
      return (valueNoise2D(sx * 0.09, sy * 0.48, seed + 17) - 0.5) * 0.36;
    case 'fibrous':
      return Math.sin(sy * 0.65 + valueNoise2D(sx * 0.12, sy * 0.12, seed + 29) * 3.0) * 0.18;
    case 'cellular': {
      const v = voronoi2D(sx * 0.085, sy * 0.085, seed + 41, 0.82);
      return v.edgeDist < 0.16 ? -0.32 : (v.dx + v.dy < 0 ? 0.16 : -0.06);
    }
    case 'stone': {
      const v = voronoi2D(sx * 0.065, sy * 0.065, seed + 59, 0.85);
      const n = (fbm2D(sx * 0.15, sy * 0.15, seed + 71, 2) - 0.5) * 0.28;
      return (v.edgeDist < 0.12 ? -0.26 : 0.05) + n;
    }
    case 'metallic':
      return Math.sin((sx * 0.18 + sy * 0.12)) * 0.14 + (hash2D(x, y, seed + 83) - 0.5) * 0.06;
    case 'crystal':
      return Math.sin(sx * 0.22 + sy * 0.22) > 0.72 ? 0.32 : -0.04;
    case 'liquid':
      return Math.sin(sx * 0.2 + Math.cos(sy * 0.18) * 2.0) * 0.16;
    case 'foliage': {
      const cl = fbm2D(sx * 0.12, sy * 0.12, seed + 103, 3);
      return (cl - 0.5) * 0.55;
    }
    case 'fabric':
      return (((x + y) & 1) === 0 ? 0.06 : -0.06) + (valueNoise2D(sx * 0.2, sy * 0.2, seed + 113) - 0.5) * 0.12;
    case 'noise':
      return (hash2D(x, y, seed + 127) - 0.5) * 0.26;
    case 'emissive':
      return (fbm2D(sx * 0.18, sy * 0.18, seed + 139, 2) - 0.5) * 0.35;
    case 'smooth':
    default:
      return 0;
  }
}

/**
 * Palette-aware, material-responsive pixel shader with directional light,
 * specular reflection, rim lighting, Bayer 4x4 dithering, and point lights.
 */
export function shadeMaterialPixel(
  mat: MaterialDefinition,
  x: number,
  y: number,
  nx: number,
  ny: number,
  nz: number,
  ctx: ShadingContext
): RGBA {
  if (mat.emissive >= 0.9) {
    const tex = sampleMaterialTexture(mat, x, y, ctx.seed, ctx.style.textureDensity);
    const col = tex > 0.05 ? mat.highlight : tex < -0.08 ? mat.shadow : mat.base;
    return { ...col, a: Math.round(col.a * (1 - mat.transparency)) };
  }

  const ld = ctx.style.lightDir;
  let ndotl = nx * ld.x + ny * ld.y + nz * ld.z;

  // Point light contribution
  if (ctx.pointLights) {
    for (const pl of ctx.pointLights) {
      const dx = pl.x - x;
      const dy = pl.y - y;
      const dist = Math.hypot(dx, dy);
      if (dist < pl.radius) {
        const att = (1 - dist / pl.radius) * pl.intensity;
        ndotl += att * 0.65;
      }
    }
  }

  // Rim light near silhouette edges (low nz)
  const rim = Math.pow(Math.max(0, 1 - nz), 2.2) * ctx.style.rimStrength * (0.35 + mat.reflectivity * 0.65);

  // Specular highlight for glossy/metallic/glass materials
  const spec = Math.pow(Math.max(0, ndotl), Math.max(2, (1 - mat.roughness) * 14)) * mat.reflectivity;

  // Micro-texture modulation
  const tex = sampleMaterialTexture(mat, x, y, ctx.seed, ctx.style.textureDensity);

  // Final scalar lighting value in [-1, 1.5]
  const lightVal = (ndotl * ctx.style.shadingContrast) + tex + rim * 0.55 + spec * 0.8;

  // Controlled Bayer 4x4 dithering across palette bands
  const dither = ((BAYER_4X4[(y & 3) * 4 + (x & 3)] + 0.5) / 16 - 0.5) * 0.24 * ctx.style.ditherStrength;
  const v = lightVal + dither;

  let chosen: RGBA;
  if (spec > 0.55 && mat.reflectivity > 0.5) {
    chosen = lerpColor(mat.highlight, { r: 255, g: 255, b: 255, a: 255 }, 0.6);
  } else if (v > 0.58) {
    chosen = mat.highlight;
  } else if (v > 0.14) {
    chosen = mat.base;
  } else if (v > -0.24) {
    chosen = mat.shadow;
  } else {
    chosen = mat.deepShadow;
  }

  const alpha = Math.round(chosen.a * (1 - mat.transparency));
  return { r: chosen.r, g: chosen.g, b: chosen.b, a: Math.max(0, Math.min(255, alpha)) };
}

/**
 * Rasterizes a closed polygon with per-pixel surface normal approximation,
 * material shading, optional ambient occlusion near edges, and outline hierarchy.
 */
export function fillShadedPolygon(
  buf: PixelBuffer,
  points: Point2D[],
  mat: MaterialDefinition,
  ctx: ShadingContext,
  opts?: { outline?: boolean; outlineOverride?: RGBA }
): void {
  if (points.length < 3) return;
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const p of points) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  const ix0 = Math.max(0, Math.floor(minX));
  const ix1 = Math.min(buf.width - 1, Math.ceil(maxX));
  const iy0 = Math.max(0, Math.floor(minY));
  const iy1 = Math.min(buf.height - 1, Math.ceil(maxY));
  if (ix1 < ix0 || iy1 < iy0) return;

  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const rx = Math.max(1, (maxX - minX) / 2);
  const ry = Math.max(1, (maxY - minY) / 2);

  const localW = ix1 - ix0 + 3;
  const localH = iy1 - iy0 + 3;
  const mask = new PixelBuffer(localW, localH);

  for (let y = iy0; y <= iy1; y++) {
    const nodes: number[] = [];
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
      const pi = points[i];
      const pj = points[j];
      if ((pi.y < y + 0.5 && pj.y >= y + 0.5) || (pj.y < y + 0.5 && pi.y >= y + 0.5)) {
        nodes.push(pi.x + ((y + 0.5 - pi.y) / (pj.y - pi.y)) * (pj.x - pi.x));
      }
    }
    nodes.sort((a, b) => a - b);
    for (let k = 0; k < nodes.length - 1; k += 2) {
      const xStart = Math.max(ix0, Math.ceil(nodes[k]));
      const xEnd = Math.min(ix1, Math.floor(nodes[k + 1]));
      for (let x = xStart; x <= xEnd; x++) {
        const nx = Math.max(-0.95, Math.min(0.95, (x - cx) / rx));
        const ny = Math.max(-0.95, Math.min(0.95, (y - cy) / ry));
        const nz = Math.sqrt(Math.max(0.05, 1 - Math.min(0.95, nx * nx * 0.65 + ny * ny * 0.65)));
        const col = shadeMaterialPixel(mat, x, y, nx, ny, nz, ctx);
        mask.setPixel(x - ix0 + 1, y - iy0 + 1, col);
      }
    }
  }

  if (opts?.outline !== false && mat.outlineBehavior !== 'none') {
    const outCol = opts?.outlineOverride ?? (
      ctx.style.outlineMode === 'tinted' ? shadeColor(mat.deepShadow, 0.55) : mat.outline
    );
    mask.applyPixelOutline(outCol);
  }
  buf.blit(mask, ix0 - 1, iy0 - 1);
}

/** Rasterizes a thick organic shaded Bézier tube (branches, nerves, pipes, rivers, limbs) */
export function drawShadedBezierTube(
  buf: PixelBuffer,
  curve: Point2D[],
  radiusStart: number,
  radiusEnd: number,
  mat: MaterialDefinition,
  ctx: ShadingContext,
  outline = true
): void {
  if (curve.length < 2) return;
  // Dense pixel-step resampling eliminates circle beading along long curves
  const dense: Point2D[] = [];
  for (let i = 0; i < curve.length - 1; i++) {
    const a = curve[i];
    const b = curve[i + 1];
    const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y)));
    for (let s = 0; s < steps; s++) {
      const k = s / steps;
      dense.push({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k });
    }
  }
  dense.push(curve[curve.length - 1]);

  const temp = new PixelBuffer(buf.width, buf.height);
  for (let i = 0; i < dense.length; i++) {
    const t = i / Math.max(1, dense.length - 1);
    const r = Math.max(1, Math.round(radiusStart + (radiusEnd - radiusStart) * t));
    const cx = Math.round(dense[i].x);
    const cy = Math.round(dense[i].y);
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (dx * dx + dy * dy > r * r) continue;
        const px = cx + dx;
        const py = cy + dy;
        if (px < 0 || py < 0 || px >= buf.width || py >= buf.height) continue;
        const nx = dx / Math.max(1, r);
        const ny = dy / Math.max(1, r);
        const nz = Math.sqrt(Math.max(0.05, 1 - Math.min(0.95, nx * nx + ny * ny)));
        temp.setPixel(px, py, shadeMaterialPixel(mat, px, py, nx, ny, nz, ctx));
      }
    }
  }
  if (outline && mat.outlineBehavior !== 'none') {
    temp.applyPixelOutline(ctx.style.outlineMode === 'tinted' ? shadeColor(mat.deepShadow, 0.55) : mat.outline);
  }
  buf.blit(temp, 0, 0);
}

/** Draw a grounded perspective cast shadow beneath an object */
export function drawCastShadow(
  buf: PixelBuffer,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  lightDirX: number,
  opacity = 110
): void {
  const shiftX = Math.round(-lightDirX * rx * 0.45);
  buf.fillEllipse(cx + shiftX, cy, Math.max(2, Math.round(rx * 1.15)), Math.max(1, ry), { r: 10, g: 12, b: 20, a: opacity });
}
