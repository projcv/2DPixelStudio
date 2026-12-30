import { BAYER_4X4, lerpColor, type RGBA } from '../assets/pixelBuffer.js';
import { fbm2D } from '../assets/pixelArtPrimitives.js';

export interface FluidPalette {
  skyReflect: RGBA;
  shallow: RGBA;
  mid: RGBA;
  deep: RGBA;
  foam: RGBA;
  bankShadow: RGBA;
}

/**
 * Universal Domain-Warped Non-Repeating Fluid Surface Shader.
 * Uses two advected octaves of FBM domain warping + perspective depth scaling
 * so rivers, lakes, and oceans flow organically with ZERO periodic stripes.
 */
export function sampleFluidPixel(
  x: number,
  y: number,
  u: number,          // 0 (left bank) .. 1 (right bank)
  perspT: number,     // 0 (far horizon) .. 1 (near foreground)
  localTime: number,
  seed: number,
  pal: FluidPalette
): RGBA {
  const edgeDist = Math.min(u, 1 - u);
  if (edgeDist < 0.045) return pal.bankShadow;

  // Perspective-scaled fluid coordinates (ripples get smaller in the distance)
  const scale = 0.045 + (1 - perspT) * 0.06;
  const wx = x * scale;
  const wy = y * scale * 1.6 - localTime * (1.2 + perspT * 0.9);

  // Domain warp: warp sample coordinates with a slower secondary noise field
  const warpX = (fbm2D(wx * 0.7, wy * 0.55 + localTime * 0.35, seed + 17, 2) - 0.5) * 2.4;
  const warpY = (fbm2D(wx * 0.65 + 4.1, wy * 0.5 - localTime * 0.28, seed + 43, 2) - 0.5) * 2.2;

  const wave = fbm2D(wx + warpX, wy + warpY, seed + 89, 2);
  const glintField = fbm2D((wx + warpX * 0.6) * 2.0, (wy + warpY * 0.6) * 1.3, seed + 131, 2);

  // Crisp cel-shaded pixel water bands (zero muddy dither noise)
  const wVal = wave;

  // Natural shallow-to-deep channel gradient + sky reflection near horizon
  let base: RGBA;
  if (edgeDist < 0.14) {
    base = wVal > 0.62 ? pal.foam : pal.shallow;
  } else if (glintField > 0.74 && wave > 0.54) {
    base = pal.foam;
  } else if (wVal > 0.58) {
    base = pal.shallow;
  } else if (wVal > 0.41) {
    base = pal.mid;
  } else {
    base = pal.deep;
  }

  // Distance atmospheric sky reflection (horizon water reflects more sky!)
  const skyMix = Math.max(0, (1 - perspT) * 0.48);
  return lerpColor(base, pal.skyReflect, skyMix);
}
