import type { LightSource } from '../scene/schema.js';
import type { CameraState } from '../camera/cameraEngine.js';
import { worldToScreen } from '../camera/cameraEngine.js';
import { BAYER_4X4, PixelBuffer, parseHexColor } from '../assets/pixelBuffer.js';

export interface LightingConfig {
  ambientColor: string;
  ambientIntensity: number;
  lights: LightSource[];
}

export function renderContactShadow(
  buf: PixelBuffer,
  screenX: number,
  screenY: number,
  radiusX: number,
  radiusY: number
): void {
  buf.fillEllipse(screenX, screenY, radiusX, radiusY, { r: 12, g: 10, b: 22, a: 115 });
}

/**
 * Pixel-quantized lighting pass using Bayer 4x4 dithering so HD pixel art
 * preserves sharp pixel edges without blurry radial gradients.
 */
export function applyPixelLighting(
  buf: PixelBuffer,
  lighting: LightingConfig,
  localTime: number,
  cam: CameraState
): void {
  const amb = parseHexColor(lighting.ambientColor);
  const ambI = lighting.ambientIntensity;

  const activePointLights = lighting.lights
    .filter((l) => l.kind === 'point' || l.kind === 'glow')
    .map((l) => {
      const flicker = l.flickerSpeed > 0
        ? 1 + Math.sin(localTime * l.flickerSpeed * Math.PI * 2) * l.flickerAmount
        : 1;
      const screen = worldToScreen(l.x ?? buf.width / 2, l.y ?? buf.height / 2, cam, buf.width, buf.height, 1.0);
      return {
        light: l,
        color: parseHexColor(l.color),
        sx: screen.x,
        sy: screen.y,
        radius: Math.max(8, l.radius * cam.zoom * flicker),
        intensity: l.intensity * flicker
      };
    });

  if (ambI >= 0.99 && activePointLights.length === 0) return;

  const data = buf.data;
  const w = buf.width;
  const h = buf.height;

  for (let y = 0; y < h; y++) {
    const by = (y & 3) * 4;
    for (let x = 0; x < w; x++) {
      let lr = (amb.r / 255) * ambI;
      let lg = (amb.g / 255) * ambI;
      let lb = (amb.b / 255) * ambI;

      const dither = (BAYER_4X4[by + (x & 3)] + 0.5) / 16;

      for (const pl of activePointLights) {
        const dx = x - pl.sx;
        const dy = y - pl.sy;
        const distSq = dx * dx + dy * dy;
        const rSq = pl.radius * pl.radius;
        if (distSq < rSq) {
          const rawFalloff = 1 - Math.sqrt(distSq) / pl.radius;
          // Quantize into 5 pixel-art light bands with Bayer dithering
          const bands = 5;
          const scaled = rawFalloff * bands;
          const band = Math.floor(scaled) + (scaled - Math.floor(scaled) > dither ? 1 : 0);
          const q = (band / bands) * pl.intensity;
          lr += (pl.color.r / 255) * q;
          lg += (pl.color.g / 255) * q;
          lb += (pl.color.b / 255) * q;
        }
      }

      const idx = (y * w + x) * 4;
      data[idx] = Math.min(255, Math.round(data[idx] * lr));
      data[idx + 1] = Math.min(255, Math.round(data[idx + 1] * lg));
      data[idx + 2] = Math.min(255, Math.round(data[idx + 2] * lb));
    }
  }
}
