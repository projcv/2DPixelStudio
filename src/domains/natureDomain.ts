import { sampleCubicBezier } from '../graphics/geometry.js';
import { SceneDepthQueue } from '../graphics/depthQueue.js';
import {
  drawAtomicCloud,
  drawAtomicGrassTuft,
  drawAtomicMountainRange,
  drawAtomicOakTree,
  drawAtomicPineTree,
  drawAtomicRiver,
  drawAtomicRock
} from '../parts/botanicalParts.js';
import { registerDomainRenderer, type DomainRenderContext } from './registry.js';
import { fbm2D, hash2D } from '../assets/pixelArtPrimitives.js';
import { lerpColor, shadeColor } from '../assets/pixelBuffer.js';

/**
 * Nature & Environment Domain — strictly depth-sorted via universal SceneDepthQueue.
 * Ground shadows & grass tufts are locked to the `ground_detail` band so they can
 * NEVER render on top of upright trees or rocks!
 */
function renderAlpineForest(ctx: DomainRenderContext): void {
  const { buf, localTime, seed } = ctx;
  const w = buf.width;
  const h = buf.height;
  const sc = w / 360;
  const horizonY = Math.round(h * 0.48);
  const queue = new SceneDepthQueue();

  // 1. Sky & Volumetric Clouds
  queue.add({
    band: 'sky',
    footY: 0,
    draw: (b) => {
      b.fillDitheredGradient(
        0, 0, w, horizonY,
        { r: 72, g: 152, b: 214, a: 255 },
        { r: 196, g: 235, b: 250, a: 255 },
        10
      );
      drawAtomicCloud(b, ((75 + Math.round(localTime * 6)) % (w + 120)) - 60, Math.round(68 * sc), 1.05 * sc, seed + 1);
      drawAtomicCloud(b, ((248 + Math.round(localTime * 4)) % (w + 120)) - 60, Math.round(108 * sc), 0.85 * sc, seed + 2);
    }
  });

  // 2. Smooth Diagonal-Shaded Alpine Mountain Ranges
  queue.add({
    band: 'far',
    footY: horizonY,
    draw: (b) => {
      drawAtomicMountainRange(b, horizonY, Math.round(158 * sc), {
        snowHi: { r: 236, g: 245, b: 252, a: 255 },
        snowShadow: { r: 168, g: 196, b: 222, a: 255 },
        rockLit: { r: 132, g: 160, b: 186, a: 255 },
        rockShadow: { r: 86, g: 112, b: 142, a: 255 },
        haze: { r: 172, g: 212, b: 232, a: 255 }
      }, seed + 10);

      drawAtomicMountainRange(b, horizonY + Math.round(14 * sc), Math.round(98 * sc), {
        snowHi: { r: 248, g: 252, b: 255, a: 255 },
        snowShadow: { r: 178, g: 204, b: 226, a: 255 },
        rockLit: { r: 108, g: 138, b: 122, a: 255 },
        rockShadow: { r: 64, g: 88, b: 84, a: 255 },
        haze: { r: 122, g: 168, b: 148, a: 255 }
      }, seed + 44);
    }
  });

  // 3. Textured Sunlit Alpine Meadow Terrain
  queue.add({
    band: 'terrain',
    footY: horizonY,
    draw: (b) => {
      for (let y = horizonY; y < h; y++) {
        const t = (y - horizonY) / Math.max(1, h - horizonY);
        const baseGrass = lerpColor({ r: 118, g: 178, b: 78, a: 255 }, { r: 68, g: 124, b: 54, a: 255 }, t);
        for (let x = 0; x < w; x++) {
          const patch = (fbm2D(x * 0.025, y * 0.035, seed + 88, 2) - 0.5) * 0.24;
          const blade = hash2D(x, y, seed + 99) > 0.86 ? 1.12 : 1.0;
          b.setPixel(x, y, shadeColor(baseGrass, (1 + patch) * blade));
        }
      }
    }
  });

  // 4. Domain-Warped Non-Repeating Mountain River
  const leftBank = sampleCubicBezier(
    { x: 164 * sc, y: horizonY },
    { x: 122 * sc, y: horizonY + 105 * sc },
    { x: 222 * sc, y: horizonY + 210 * sc },
    { x: 114 * sc, y: h },
    26
  );
  const rightBank = sampleCubicBezier(
    { x: 192 * sc, y: horizonY },
    { x: 172 * sc, y: horizonY + 105 * sc },
    { x: 288 * sc, y: horizonY + 210 * sc },
    { x: 244 * sc, y: h },
    26
  );
  queue.add({
    band: 'water',
    footY: horizonY,
    draw: (b) => drawAtomicRiver(b, leftBank, rightBank, localTime, seed + 123)
  });

  // 5. Ground Shadows & Grass/Wildflower Details (STRICTLY in ground_detail band BEFORE upright trees!)
  queue.add({
    band: 'ground_detail',
    footY: 0,
    draw: (b) => {
      // Cast shadows on ground
      b.fillEllipse(Math.round(74 * sc), Math.round(451 * sc), Math.round(52 * sc), Math.round(9 * sc), { r: 16, g: 30, b: 24, a: 110 });
      b.fillEllipse(Math.round(303 * sc), Math.round(458 * sc), Math.round(38 * sc), Math.round(7 * sc), { r: 16, g: 30, b: 24, a: 110 });
      b.fillEllipse(Math.round(322 * sc), Math.round(597 * sc), Math.round(30 * sc), Math.round(6 * sc), { r: 16, g: 30, b: 24, a: 110 });
      b.fillEllipse(Math.round(105 * sc), Math.round(502 * sc), Math.round(21 * sc), Math.round(5 * sc), { r: 16, g: 30, b: 24, a: 110 });
      b.fillEllipse(Math.round(271 * sc), Math.round(528 * sc), Math.round(24 * sc), Math.round(5 * sc), { r: 16, g: 30, b: 24, a: 110 });
      b.fillEllipse(Math.round(59 * sc), Math.round(584 * sc), Math.round(25 * sc), Math.round(5 * sc), { r: 16, g: 30, b: 24, a: 110 });

      for (let i = 0; i < 24; i++) {
        const gx = Math.round(hash2D(i, 1, seed + 501) * (w - 24) + 12);
        const gy = Math.round(horizonY + 24 * sc + hash2D(i, 2, seed + 501) * (h - horizonY - 40 * sc));
        if (gx > 125 * sc && gx < 240 * sc && gy > horizonY + 20 * sc) continue;
        drawAtomicGrassTuft(b, gx, gy, (0.85 + hash2D(i, 3, seed + 501) * 0.45) * sc, seed + i * 7, i % 3 === 0);
      }
    }
  });

  // 6. Upright Y-Sorted Objects (trees & boulders sorted naturally by ground footY!)
  const sway = Math.sin(localTime * 1.9) * 2.5 * sc;
  queue.add({ band: 'y_sorted', footY: horizonY + Math.round(16 * sc), draw: (b) => drawAtomicPineTree(b, Math.round(132 * sc), horizonY + Math.round(16 * sc), 0.42 * sc, seed + 201, sway * 0.4) });
  queue.add({ band: 'y_sorted', footY: horizonY + Math.round(18 * sc), draw: (b) => drawAtomicPineTree(b, Math.round(234 * sc), horizonY + Math.round(18 * sc), 0.46 * sc, seed + 202, sway * 0.4) });
  queue.add({ band: 'y_sorted', footY: Math.round(448 * sc), draw: (b) => drawAtomicOakTree(b, Math.round(68 * sc), Math.round(448 * sc), 1.02 * sc, seed + 301, sway, false) });
  queue.add({ band: 'y_sorted', footY: Math.round(456 * sc), draw: (b) => drawAtomicPineTree(b, Math.round(298 * sc), Math.round(456 * sc), 1.05 * sc, seed + 302, sway) });
  queue.add({ band: 'y_sorted', footY: Math.round(502 * sc), draw: (b) => drawAtomicRock(b, Math.round(102 * sc), Math.round(492 * sc), Math.round(38 * sc), Math.round(24 * sc), seed + 401) });
  queue.add({ band: 'y_sorted', footY: Math.round(528 * sc), draw: (b) => drawAtomicRock(b, Math.round(268 * sc), Math.round(516 * sc), Math.round(44 * sc), Math.round(28 * sc), seed + 402) });
  queue.add({ band: 'y_sorted', footY: Math.round(584 * sc), draw: (b) => drawAtomicRock(b, Math.round(56 * sc), Math.round(572 * sc), Math.round(46 * sc), Math.round(28 * sc), seed + 403) });
  queue.add({ band: 'y_sorted', footY: Math.round(595 * sc), draw: (b) => drawAtomicOakTree(b, Math.round(318 * sc), Math.round(595 * sc), 0.62 * sc, seed + 303, sway * 0.6, true) });

  queue.flush(buf);
}

registerDomainRenderer('nature', (ctx) => {
  renderAlpineForest(ctx);
});
