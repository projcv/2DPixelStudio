import type { EnvironmentLayer } from '../scene/schema.js';
import type { CameraState } from '../camera/cameraEngine.js';
import type { ProcessedAsset } from '../assets/pipeline.js';
import { DeterministicRNG } from '../scene/rng.js';
import { PixelBuffer, parseHexColor, shadeColor, lerpColor } from '../assets/pixelBuffer.js';
import { drawPixelTunnel, fbm2D, hash2D, valueNoise2D, voronoi2D } from '../assets/pixelArtPrimitives.js';
import { renderPainExplainerModule } from './painExplainerRenderer.js';
import { renderDomainScene } from '../domains/index.js';
import { getStyleProfile } from '../styles/styleProfiles.js';

export function renderEnvironmentLayer(
  buf: PixelBuffer,
  layer: EnvironmentLayer,
  timeOfDay: 'day' | 'sunset' | 'night' | 'macro',
  localTime: number,
  seed: number,
  cam: CameraState,
  assets: Map<string, ProcessedAsset>,
  styleProfileId?: string
): void {
  const w = buf.width;
  const h = buf.height;
  const offsetX = Math.round((cam.x - w / 2) * layer.parallax + layer.scrollSpeed.x * localTime);
  const offsetY = Math.round((cam.y - h / 2) * layer.parallax + layer.scrollSpeed.y * localTime);
  const rng = DeterministicRNG.fromString(layer.id, seed);

  if (layer.kind === 'image' && layer.assetId) {
    const asset = assets.get(layer.assetId);
    if (asset?.buffer) {
      buf.blit(asset.buffer, -offsetX, -offsetY, { scale: cam.zoom, opacity: layer.opacity });
      return;
    }
  }

  switch (layer.kind) {
    case 'sky': {
      const defaults = timeOfDay === 'night'
        ? ['#090d1f', '#1c264a']
        : timeOfDay === 'sunset'
          ? ['#2d1542', '#eb7a54']
          : timeOfDay === 'macro'
            ? ['#0c1017', '#161c26']
            : ['#6ec3e8', '#c8eefc'];
      const top = parseHexColor(layer.palette?.[0] ?? defaults[0]);
      const bot = parseHexColor(layer.palette?.[1] ?? defaults[1]);
      const skyH = Math.round(h * 0.56);
      buf.fillDitheredGradient(0, 0, w, skyH, top, bot, 10);

      if (timeOfDay === 'night') {
        const mx = w - 62 - Math.round(offsetX * 0.05);
        const my = 58;
        buf.fillCircle(mx, my, 18, { r: 62, g: 82, b: 130, a: 70 });
        buf.fillCircle(mx, my, 13, { r: 248, g: 244, b: 212, a: 255 });
        buf.fillCircle(mx + 5, my - 3, 11, top);
        for (let i = 0; i < 80; i++) {
          const sx = rng.int(2, w - 3);
          const sy = rng.int(8, Math.round(h * 0.44));
          const tw = Math.sin(localTime * 3.2 + i * 1.9);
          const col = tw > 0.55 ? { r: 255, g: 255, b: 255, a: 255 } : { r: 165, g: 185, b: 235, a: 220 };
          buf.setPixel(sx, sy, col);
          if (tw > 0.88 && i % 5 === 0) {
            buf.setPixel(sx - 1, sy, { r: 190, g: 210, b: 255, a: 150 });
            buf.setPixel(sx + 1, sy, { r: 190, g: 210, b: 255, a: 150 });
          }
        }
      } else if (timeOfDay !== 'macro') {
        // Multi-puff shaded pixel clouds
        for (let i = 0; i < 5; i++) {
          const cx = ((rng.int(0, w) - Math.round(localTime * (3 + i * 1.4)) - Math.round(offsetX * 0.2)) % (w + 110) + (w + 110)) % (w + 110) - 55;
          const cy = rng.int(22, Math.round(h * 0.22));
          const cw = rng.int(44, 78);
          buf.fillEllipse(cx + Math.round(cw * 0.5), cy + 5, Math.round(cw * 0.52), 7, { r: 194, g: 222, b: 242, a: 240 });
          buf.fillEllipse(cx + Math.round(cw * 0.5), cy + 2, Math.round(cw * 0.48), 7, { r: 244, g: 250, b: 255, a: 250 });
          buf.fillEllipse(cx + Math.round(cw * 0.36), cy - 3, Math.round(cw * 0.25), 8, { r: 255, g: 255, b: 255, a: 255 });
          buf.fillEllipse(cx + Math.round(cw * 0.64), cy - 1, Math.round(cw * 0.2), 6, { r: 255, g: 255, b: 255, a: 255 });
        }
      }
      break;
    }

    case 'mountains': {
      const farCol = parseHexColor(layer.palette?.[0] ?? (timeOfDay === 'night' ? '#17213b' : '#8cb8a2'));
      const midCol = shadeColor(farCol, 0.84);
      const hiCol = shadeColor(farCol, 1.12);
      const baseY = Math.round(h * 0.38) - Math.round(offsetY * 0.3);
      for (let x = 0; x < w; x++) {
        const wx = x + offsetX;
        const n1 = fbm2D(wx * 0.008, 1.2, seed + 11, 3);
        const topFar = baseY - Math.round((n1 - 0.35) * 75);
        buf.fillRect(x, topFar, 1, Math.max(0, h - topFar), farCol);
        buf.fillRect(x, topFar, 1, 2, hiCol);

        const n2 = fbm2D(wx * 0.012 + 4.5, 2.7, seed + 29, 3);
        const topMid = baseY + 18 - Math.round((n2 - 0.35) * 58);
        buf.fillRect(x, topMid, 1, Math.max(0, h - topMid), midCol);
      }
      break;
    }

    case 'trees': {
      // Multi-species distinct pixel-art trees: Broadleaf Oak, Tall Pine/Cypress, Autumn/Blossom tree & Flowering Shrubs
      const horizonY = Math.round(h * 0.54) - Math.round(offsetY * 0.55);

      // Soft sunlit distant tree line behind individual hero trees
      for (let x = 0; x < w; x++) {
        const wx = x + Math.round(offsetX * 0.65);
        const ridge = Math.round(fbm2D(wx * 0.025, 0.4, seed + 53, 3) * 38);
        const topY = horizonY - 22 - ridge;
        buf.fillRect(x, topY, 1, Math.max(0, horizonY - topY), { r: 62, g: 108, b: 68, a: 255 });
      }

      // Helper: Draw a distinct Broadleaf Oak tree with gnarled bark trunk, branches & multi-lobed sunlit foliage
      const drawOak = (tx: number, groundY: number, scale: number, leafPal: [number, number, number][]) => {
        const trunkW = Math.max(6, Math.round(12 * scale));
        const trunkH = Math.max(22, Math.round(48 * scale));
        const barkDark = { r: 64, g: 42, b: 30, a: 255 };
        const barkMid = { r: 98, g: 66, b: 46, a: 255 };
        const barkHi = { r: 128, g: 88, b: 60, a: 255 };
        // Roots & trunk
        buf.fillRect(tx - Math.floor(trunkW / 2), groundY - trunkH, trunkW, trunkH, barkMid);
        buf.fillRect(tx - Math.floor(trunkW / 2), groundY - trunkH, 3, trunkH, barkHi);
        buf.fillRect(tx + Math.floor(trunkW / 2) - 3, groundY - trunkH, 3, trunkH, barkDark);
        buf.fillRect(tx - Math.floor(trunkW * 0.8), groundY - 5, Math.round(trunkW * 1.6), 5, barkDark);
        // Forked upper branches
        buf.drawLine(tx - 1, groundY - trunkH + 6, tx - Math.round(18 * scale), groundY - trunkH - Math.round(14 * scale), barkDark);
        buf.drawLine(tx + 1, groundY - trunkH + 6, tx + Math.round(18 * scale), groundY - trunkH - Math.round(12 * scale), barkDark);
        // Multi-lobed organic canopy clusters (shadow -> mid -> highlight)
        const clusters = [
          { ox: -22, oy: -12, r: 22 },
          { ox: 20, oy: -10, r: 21 },
          { ox: -10, oy: -28, r: 24 },
          { ox: 12, oy: -26, r: 22 },
          { ox: 0, oy: -38, r: 20 }
        ];
        const [cSh, cMid, cHi] = leafPal.map(([r, g, b]) => ({ r, g, b, a: 255 }));
        for (const cl of clusters) {
          const cx = tx + Math.round(cl.ox * scale);
          const cy = groundY - trunkH + Math.round(cl.oy * scale);
          const cr = Math.round(cl.r * scale);
          buf.fillCircle(cx, cy + 3, cr, cSh);
        }
        for (const cl of clusters) {
          const cx = tx + Math.round(cl.ox * scale);
          const cy = groundY - trunkH + Math.round(cl.oy * scale);
          const cr = Math.round(cl.r * scale * 0.88);
          buf.fillCircle(cx - 1, cy - 1, cr, cMid);
        }
        for (const cl of clusters) {
          const cx = tx + Math.round(cl.ox * scale);
          const cy = groundY - trunkH + Math.round(cl.oy * scale);
          const cr = Math.round(cl.r * scale * 0.52);
          buf.fillCircle(cx - 4, cy - 6, cr, cHi);
        }
      };

      // Helper: Draw a distinct Tall Pine / Conifer with tiered evergreen needles & reddish trunk
      const drawPine = (tx: number, groundY: number, scale: number) => {
        const hTot = Math.round(92 * scale);
        const trunkW = Math.max(4, Math.round(7 * scale));
        buf.fillRect(tx - Math.floor(trunkW / 2), groundY - Math.round(hTot * 0.35), trunkW, Math.round(hTot * 0.35), { r: 92, g: 54, b: 38, a: 255 });
        const tiers = 5;
        for (let t = 0; t < tiers; t++) {
          const ty = groundY - Math.round(hTot * (0.24 + t * 0.16));
          const tierW = Math.round((28 - t * 4.5) * scale);
          const tierH = Math.round(22 * scale);
          for (let dy = 0; dy < tierH; dy++) {
            const half = Math.max(1, Math.round((dy / tierH) * tierW));
            const rowCol = dy < tierH * 0.35
              ? { r: 58, g: 122, b: 84, a: 255 }
              : dy < tierH * 0.75
                ? { r: 34, g: 84, b: 60, a: 255 }
                : { r: 22, g: 54, b: 42, a: 255 };
            buf.fillRect(tx - half, ty - tierH + dy, half * 2, 1, rowCol);
            // Sunlit left needle edge
            buf.fillRect(tx - half, ty - tierH + dy, Math.max(2, Math.round(half * 0.35)), 1, { r: 84, g: 152, b: 96, a: 255 });
          }
        }
      };

      // Helper: Draw a flowering shrub with distinct blossoms
      const drawBush = (bx: number, groundY: number, r: number, flowerCol: [number, number, number]) => {
        buf.fillEllipse(bx, groundY - Math.round(r * 0.4), r + 4, Math.round(r * 0.65), { r: 28, g: 68, b: 34, a: 255 });
        buf.fillEllipse(bx - 2, groundY - Math.round(r * 0.55), r, Math.round(r * 0.55), { r: 56, g: 118, b: 52, a: 255 });
        buf.fillEllipse(bx - 5, groundY - Math.round(r * 0.7), Math.round(r * 0.65), Math.round(r * 0.35), { r: 96, g: 162, b: 68, a: 255 });
        const fc = { r: flowerCol[0], g: flowerCol[1], b: flowerCol[2], a: 255 };
        for (let k = 0; k < 7; k++) {
          const fx = bx + rng.int(-r + 4, r - 4);
          const fy = groundY - rng.int(4, Math.max(6, Math.round(r * 0.85)));
          buf.fillRect(fx, fy, 3, 3, fc);
          buf.setPixel(fx + 1, fy + 1, { r: 255, g: 245, b: 140, a: 255 });
        }
      };

      // Place varied species across the landscape so NO two trees look identical
      const pxShift = Math.round(offsetX * 0.85);
      drawPine(42 - pxShift, horizonY + 4, 1.05);
      drawOak(118 - pxShift, horizonY + 6, 0.95, [[32, 74, 38], [62, 126, 52], [126, 188, 76]]);
      drawPine(208 - pxShift, horizonY + 2, 0.88);
      drawOak(298 - pxShift, horizonY + 6, 1.08, [[74, 48, 32], [168, 92, 42], [235, 168, 62]]); // Golden-autumn maple accent
      drawBush(68 - pxShift, horizonY + 12, 16, [248, 108, 132]);
      drawBush(248 - pxShift, horizonY + 12, 18, [252, 238, 120]);

      // Rich meadow grass verge with pixel grass blades & daisies
      const meadowH = 24;
      for (let y = horizonY; y < Math.min(h, horizonY + meadowH); y++) {
        const t = (y - horizonY) / meadowH;
        const gCol = lerpColor({ r: 92, g: 158, b: 68, a: 255 }, { r: 48, g: 98, b: 44, a: 255 }, t);
        for (let x = 0; x < w; x++) {
          const n = hash2D(x + offsetX, y, seed + 211);
          buf.setPixel(x, y, n > 0.8 ? shadeColor(gCol, 1.18) : n < 0.16 ? shadeColor(gCol, 0.82) : gCol);
        }
      }
      for (let i = 0; i < 36; i++) {
        const fx = rng.int(4, w - 5);
        const fy = horizonY + rng.int(4, meadowH - 4);
        buf.fillRect(fx, fy, 2, 2, rng.next() > 0.4 ? { r: 255, g: 255, b: 255, a: 255 } : { r: 255, g: 224, b: 96, a: 255 });
      }
      break;
    }

    case 'cityscape': {
      const bDark = parseHexColor(layer.palette?.[0] ?? '#101529');
      const bMid = parseHexColor(layer.palette?.[1] ?? '#1d2645');
      const bRim = shadeColor(bMid, 1.32);
      const winWarm = { r: 255, g: 214, b: 108, a: 255 };
      const winCyan = { r: 105, g: 218, b: 252, a: 240 };
      const baseY = Math.round(h * 0.56) - Math.round(offsetY * 0.45);

      // Far skyline silhouette
      for (let i = -1; i < 14; i++) {
        const bx = i * 30 - ((Math.round(offsetX * 0.5) % 30) + 30) % 30;
        const bw = rng.int(22, 34);
        const bh = rng.int(85, 165);
        buf.fillRect(bx, baseY - bh, bw, bh + 30, { r: 14, g: 20, b: 38, a: 255 });
      }
      // Near detailed buildings
      for (let i = -1; i < 12; i++) {
        const bx = i * 36 - ((offsetX % 36) + 36) % 36;
        const bw = rng.int(26, 36);
        const bh = rng.int(65, 140);
        buf.fillRect(bx, baseY - bh, bw, bh + 36, bDark);
        buf.fillRect(bx + 2, baseY - bh + 2, bw - 5, bh + 32, bMid);
        buf.fillRect(bx + 2, baseY - bh + 2, 1, bh + 32, bRim);
        // Rooftop AC & antenna
        buf.fillRect(bx + 5, baseY - bh - 4, 8, 4, bDark);
        if (rng.next() > 0.5) {
          buf.fillRect(bx + Math.floor(bw * 0.65), baseY - bh - 14, 1, 14, bRim);
          buf.fillRect(bx + Math.floor(bw * 0.65), baseY - bh - 15, 2, 2, { r: 255, g: 68, b: 78, a: 255 });
        }
        // Neon accent strip
        if (rng.next() > 0.65) {
          buf.fillRect(bx + 3, baseY - bh + 12, bw - 7, 2, rng.next() > 0.5 ? winCyan : { r: 255, g: 95, b: 145, a: 255 });
        }
        for (let wy = baseY - bh + 18; wy < baseY - 8; wy += 9) {
          for (let wx = bx + 5; wx < bx + bw - 6; wx += 7) {
            const roll = rng.next();
            if (roll > 0.44) {
              const col = roll > 0.84 ? winCyan : winWarm;
              buf.fillRect(wx, wy, 4, 5, col);
              buf.fillRect(wx, wy, 4, 1, shadeColor(col, 1.18));
            }
          }
        }
      }
      break;
    }

    case 'cobblestone': {
      // Perspective-foreshortened Voronoi irregular cobblestone paving (inspired by @rawpixeln!)
      const mortar = parseHexColor(layer.palette?.[0] ?? '#191d21');
      const stoneBase = parseHexColor(layer.palette?.[1] ?? '#3b434b');
      const stoneAlt = parseHexColor(layer.palette?.[2] ?? '#4c5660');
      const moss = { r: 62, g: 118, b: 56, a: 255 };
      const startY = Math.round(h * 0.56) - offsetY;

      // Detailed weathered stone curb
      buf.fillRect(0, startY - 10, w, 2, { r: 175, g: 182, b: 188, a: 255 });
      buf.fillRect(0, startY - 8, w, 5, { r: 125, g: 133, b: 140, a: 255 });
      buf.fillRect(0, startY - 3, w, 3, { r: 52, g: 58, b: 64, a: 255 });
      for (let x = 22; x < w; x += 38) {
        buf.fillRect(x - (offsetX % 38), startY - 10, 1, 10, { r: 42, g: 48, b: 54, a: 255 });
      }

      const spanY = Math.max(1, h - startY);
      for (let y = Math.max(0, startY); y < h; y++) {
        const relY = (y - startY) / spanY;
        // Perspective compression near horizon, larger stones near bottom
        const perspScale = 0.055 - relY * 0.022;
        const vy = Math.pow(relY + 0.12, 0.72) * 14.0;
        for (let x = 0; x < w; x++) {
          const vx = (x + offsetX) * perspScale;
          const v = voronoi2D(vx, vy, seed + 307, 0.85);
          if (v.edgeDist < 0.11) {
            const mossN = fbm2D(vx * 1.4, vy * 1.4, seed + 409, 2);
            buf.setPixel(x, y, mossN > 0.63 ? moss : mortar);
          } else {
            const base = v.cellId > 0.5 ? stoneBase : stoneAlt;
            const grain = (valueNoise2D(vx * 5, vy * 5, seed + 521) - 0.5) * 0.18;
            // Bevel highlight on top-left face of each irregular stone
            const bevel = v.edgeDist < 0.22 && (v.dx + v.dy < 0) ? 1.24 : (v.edgeDist < 0.20 && (v.dx + v.dy > 0) ? 0.76 : 1.0);
            const depthShade = 0.86 + relY * 0.18;
            buf.setPixel(x, y, shadeColor(base, (1 + grain) * bevel * depthShade));
          }
        }
      }
      break;
    }

    case 'cross_section': {
      // HD @rawpixeln-grade 6-layer anatomical/material cross-section with organic Voronoi cells & bone trabeculae
      const cKeratin = parseHexColor(layer.palette?.[0] ?? '#e0a972');
      const cEpi = parseHexColor(layer.palette?.[1] ?? '#c95c78');
      const cMusc = parseHexColor(layer.palette?.[2] ?? '#9c323c');
      const cBone = parseHexColor(layer.palette?.[3] ?? '#efe4c2');

      const ySurface = Math.round(h * 0.19) - offsetY;
      const yMembrane = ySurface + 54;
      const yFat = yMembrane + 66;
      const yMuscle = yFat + 42;
      const yBone = yMuscle + 185;

      // 0. Dark backdrop above tissue surface
      buf.fillRect(0, 0, w, Math.max(0, ySurface), { r: 10, g: 14, b: 20, a: 255 });

      // 1. Epidermis with organic cellular Voronoi rosettes + bumpy keratin crust
      for (let y = Math.max(0, ySurface); y < Math.min(h, yMembrane + 8); y++) {
        for (let x = 0; x < w; x++) {
          const wave = Math.sin(x * 0.09) * 4 + Math.cos(x * 0.21) * 2;
          const memY = yMembrane + wave;
          if (y > memY + 3) continue;
          if (y >= memY - 1 && y <= memY + 3) {
            buf.setPixel(x, y, y < memY + 1 ? { r: 250, g: 235, b: 238, a: 255 } : { r: 175, g: 105, b: 125, a: 255 });
            continue;
          }
          if (y < ySurface + 9 + Math.round(Math.sin(x * 0.15))) {
            const kShade = y < ySurface + 3 ? 1.18 : (y > ySurface + 7 ? 0.78 : 1.0);
            buf.setPixel(x, y, shadeColor(cKeratin, kShade));
            continue;
          }
          const v = voronoi2D(x * 0.085, (y - ySurface) * 0.095, seed + 613, 0.78);
          if (v.edgeDist < 0.14) {
            buf.setPixel(x, y, shadeColor(cEpi, 0.74));
          } else if (v.f1 < 0.24) {
            buf.setPixel(x, y, shadeColor(cEpi, 0.62)); // cell nucleus
          } else {
            buf.setPixel(x, y, shadeColor(cEpi, v.dx + v.dy < 0 ? 1.24 : 1.06));
          }
        }
      }

      // 2. Reticular dermis with organic wavy woven collagen fibers
      for (let y = Math.max(0, yMembrane + 3); y < Math.min(h, yFat); y++) {
        for (let x = 0; x < w; x++) {
          const wave = Math.sin(x * 0.09) * 4 + Math.cos(x * 0.21) * 2;
          if (y <= yMembrane + wave + 3) continue;
          const diag1 = Math.sin((x * 0.24 + y * 0.24) + fbm2D(x * 0.04, y * 0.04, seed + 701, 2) * 3.2);
          const diag2 = Math.sin((x * 0.24 - y * 0.24) + 1.5);
          const fiber = Math.max(diag1, diag2);
          if (fiber > 0.62) buf.setPixel(x, y, shadeColor(cEpi, 1.28));
          else if (fiber > 0.1) buf.setPixel(x, y, shadeColor(cEpi, 0.94));
          else buf.setPixel(x, y, shadeColor(cEpi, 0.72));
        }
      }

      // 3. Subcutaneous Voronoi golden adipose / fat globules
      for (let y = Math.max(0, yFat); y < Math.min(h, yMuscle); y++) {
        for (let x = 0; x < w; x++) {
          const v = voronoi2D(x * 0.068, (y - yFat) * 0.075, seed + 809, 0.85);
          if (v.edgeDist < 0.13) {
            buf.setPixel(x, y, { r: 152, g: 72, b: 64, a: 255 });
          } else {
            const hi = v.f1 < 0.35 && v.dx < 0 && v.dy < 0;
            buf.setPixel(x, y, hi ? { r: 255, g: 238, b: 158, a: 255 } : { r: 242, g: 198, b: 96, a: 255 });
          }
        }
      }

      // 4. Deep 3D-shaded striated muscle bundles with fascia grooves & teal nuclei
      for (let y = Math.max(0, yMuscle); y < Math.min(h, yBone); y++) {
        const bundleH = 14;
        const localY = (y - yMuscle) % bundleH;
        const bundleIdx = Math.floor((y - yMuscle) / bundleH);
        // Cylindrical shading across each horizontal muscle fiber bundle
        const cyl = Math.sin((localY / bundleH) * Math.PI);
        const shade = localY === 0 || localY === bundleH - 1 ? 0.56 : (0.78 + cyl * 0.48);
        for (let x = 0; x < w; x++) {
          const striation = ((x + bundleIdx * 5) % 9) === 0 ? 0.90 : 1.0;
          buf.setPixel(x, y, shadeColor(cMusc, shade * striation));
        }
        // Elongated nuclei along fiber borders
        if (localY >= 4 && localY <= 7) {
          for (let nx = (bundleIdx * 23) % 34; nx < w - 10; nx += 38) {
            buf.fillRect(nx, y, 7, 1, localY === 5 ? { r: 185, g: 248, b: 222, a: 255 } : { r: 78, g: 175, b: 148, a: 245 });
          }
        }
      }

      // 5. Cortical bone plate + organic Voronoi trabecular bone marrow lattice (signature @rawpixeln look!)
      buf.fillRect(0, yBone, w, 18, cBone);
      buf.fillRect(0, yBone, w, 3, shadeColor(cBone, 1.14));
      buf.fillRect(0, yBone + 15, w, 3, shadeColor(cBone, 0.76));
      for (let x = 8; x < w; x += 26) {
        buf.fillRect(x, yBone + 7, 12, 2, { r: 130, g: 62, b: 56, a: 220 });
      }
      for (let y = Math.max(0, yBone + 18); y < h; y++) {
        for (let x = 0; x < w; x++) {
          const v = voronoi2D(x * 0.042, (y - yBone) * 0.048, seed + 919, 0.88);
          if (v.edgeDist < 0.17) {
            // Crisp ivory bone trabeculae struts
            buf.setPixel(x, y, v.edgeDist < 0.08 ? cBone : shadeColor(cBone, 0.82));
          } else if (v.edgeDist < 0.29) {
            // Deep crimson bone marrow rim
            buf.setPixel(x, y, { r: 122, g: 34, b: 36, a: 255 });
          } else {
            // Bright golden marrow core
            buf.setPixel(x, y, v.dx + v.dy < 0 ? { r: 248, g: 212, b: 92, a: 255 } : { r: 224, g: 172, b: 58, a: 255 });
          }
        }
      }

      // 6. Dynamic organic multi-branch impact tunnels & cavity funnel
      const cavityDepth = Number(layer.params.cavityDepth ?? 0);
      if (cavityDepth > 0) {
        const progress = Math.min(1, localTime / 1.35);
        const cx = Math.round(w / 2);
        const branches = [
          { dx: -102, dy: cavityDepth * 0.84, r0: 14, r1: 6 },
          { dx: -54, dy: cavityDepth * 0.94, r0: 16, r1: 6 },
          { dx: 0, dy: cavityDepth * 1.05, r0: 20, r1: 7 },
          { dx: 54, dy: cavityDepth * 0.94, r0: 16, r1: 6 },
          { dx: 102, dy: cavityDepth * 0.84, r0: 14, r1: 6 }
        ];
        for (let b = 0; b < branches.length; b++) {
          const br = branches[b];
          drawPixelTunnel(
            buf,
            cx,
            ySurface + 4,
            cx + br.dx * progress,
            ySurface + 4 + br.dy * progress,
            br.r0,
            br.r1,
            { r: 58, g: 12, b: 18, a: 245 },
            { r: 132, g: 26, b: 34, a: 255 },
            seed + b * 41
          );
        }
        // Cracked bone impact fracture when deep tunnel hits bone plate
        if (progress > 0.85) {
          buf.drawLine(cx - 3, yBone, cx - 14, yBone + 16, { r: 26, g: 10, b: 14, a: 255 });
          buf.drawLine(cx + 2, yBone, cx + 12, yBone + 18, { r: 26, g: 10, b: 14, a: 255 });
          buf.drawLine(cx, yBone + 2, cx - 2, yBone + 24, { r: 26, g: 10, b: 14, a: 255 });
        }
        // Organic golden fibrin healing web appearing in second half of scene
        if (localTime > 1.75) {
          const webAlpha = Math.min(235, Math.round(((localTime - 1.75) / 1.1) * 235));
          const webCol = { r: 248, g: 228, b: 148, a: webAlpha };
          for (let i = 0; i < 28; i++) {
            const wy = ySurface + 18 + Math.round((i / 28) * 145);
            const span = Math.max(12, Math.round(46 - i * 0.8));
            const sx = cx - span + rng.int(-6, 6);
            const ex = cx + span + rng.int(-6, 6);
            buf.drawLine(sx, wy, ex, wy + rng.int(-10, 10), webCol);
          }
        }
      }
      break;
    }

    case 'glass_pane': {
      // High-impact architectural / tempered glass pane with real-time spiderweb cracks & explosive shard shatter!
      const paneX = Number(layer.params.paneX ?? 42) - offsetX;
      const paneY = Number(layer.params.paneY ?? 110) - offsetY;
      const paneW = Number(layer.params.paneW ?? (w - 84));
      const paneH = Number(layer.params.paneH ?? 340);
      const impactX = Number(layer.params.impactX ?? (paneX + paneW / 2));
      const impactY = Number(layer.params.impactY ?? (paneY + paneH / 2));
      const crackStart = Number(layer.params.crackStartTime ?? 0.7);
      const shatterTime = Number(layer.params.shatterTime ?? 1.45);
      const slowMo = Number(layer.params.slowMoFactor ?? 1.0);

      const frameOuter = { r: 34, g: 40, b: 52, a: 255 };
      const frameInner = { r: 78, g: 90, b: 108, a: 255 };
      const glassTint = { r: 145, g: 218, b: 245, a: 125 };
      const glassEdge = { r: 215, g: 248, b: 255, a: 220 };
      const crackWhite = { r: 245, g: 252, b: 255, a: 255 };
      const crackDark = { r: 42, g: 82, b: 108, a: 235 };

      // Metallic window frame
      buf.fillRect(paneX - 10, paneY - 10, paneW + 20, 10, frameOuter);
      buf.fillRect(paneX - 10, paneY + paneH, paneW + 20, 10, frameOuter);
      buf.fillRect(paneX - 10, paneY, 10, paneH, frameOuter);
      buf.fillRect(paneX + paneW, paneY, 10, paneH, frameOuter);
      buf.strokeRect(paneX - 2, paneY - 2, paneW + 4, paneH + 4, frameInner);

      const isShattered = localTime >= shatterTime;

      if (!isShattered) {
        // Intact or cracking glass pane with diagonal reflective sheen
        buf.fillRect(paneX, paneY, paneW, paneH, glassTint);
        for (let y = paneY; y < paneY + paneH; y++) {
          for (let x = paneX; x < paneX + paneW; x++) {
            const diag = (x - paneX) + (y - paneY) * 0.7;
            if ((diag > 55 && diag < 92) || (diag > 120 && diag < 134)) {
              buf.setPixel(x, y, { r: 235, g: 252, b: 255, a: 78 });
            }
          }
        }
        buf.strokeRect(paneX, paneY, paneW, paneH, glassEdge);

        // Propagating spiderweb cracks between crackStart and shatterTime ("KENG! KENG!")
        if (localTime >= crackStart) {
          const crackDur = Math.max(0.05, shatterTime - crackStart);
          const prog = Math.min(1, (localTime - crackStart) / crackDur);
          const maxReach = Math.hypot(paneW, paneH) * 0.65 * prog;

          // Crushed opaque white impact crater at bullet hit point
          buf.fillCircle(impactX, impactY, 9, { r: 255, g: 255, b: 255, a: 245 });
          buf.fillCircle(impactX, impactY, 4, { r: 22, g: 34, b: 48, a: 255 });

          // 16 jagged radial fracture arms + secondary branches
          const arms = 16;
          for (let a = 0; a < arms; a++) {
            const baseAng = (a / arms) * Math.PI * 2 + (hash2D(a, 1, seed) - 0.5) * 0.25;
            const armLen = maxReach * (0.65 + hash2D(a, 2, seed) * 0.55);
            let cx = impactX;
            let cy = impactY;
            const segs = 7;
            for (let s = 1; s <= segs; s++) {
              const stepDist = armLen / segs;
              const ang = baseAng + (hash2D(a, s + 10, seed) - 0.5) * 0.42;
              const nx = Math.max(paneX + 1, Math.min(paneX + paneW - 2, Math.round(cx + Math.cos(ang) * stepDist)));
              const ny = Math.max(paneY + 1, Math.min(paneY + paneH - 2, Math.round(cy + Math.sin(ang) * stepDist)));
              buf.drawLine(cx + 1, cy + 1, nx + 1, ny + 1, crackDark);
              buf.drawLine(cx, cy, nx, ny, crackWhite);
              // Sub-fork crack
              if (s >= 2 && s <= 5 && hash2D(a, s + 40, seed) > 0.42) {
                const forkAng = ang + (s % 2 === 0 ? 0.55 : -0.55);
                const fx = Math.max(paneX + 1, Math.min(paneX + paneW - 2, Math.round(nx + Math.cos(forkAng) * stepDist * 0.8)));
                const fy = Math.max(paneY + 1, Math.min(paneY + paneH - 2, Math.round(ny + Math.sin(forkAng) * stepDist * 0.8)));
                buf.drawLine(nx, ny, fx, fy, crackWhite);
              }
              cx = nx;
              cy = ny;
            }
          }

          // Concentric shock stress rings
          const rings = [24, 52, 86, 128];
          for (const rr of rings) {
            if (rr > maxReach * 0.88) continue;
            const ringSteps = 22;
            for (let i = 0; i < ringSteps; i++) {
              const a0 = (i / ringSteps) * Math.PI * 2;
              const a1 = ((i + 1) / ringSteps) * Math.PI * 2;
              const r0 = rr + (hash2D(i, rr, seed) - 0.5) * 6;
              const r1 = rr + (hash2D(i + 1, rr, seed) - 0.5) * 6;
              const x0 = Math.max(paneX + 1, Math.min(paneX + paneW - 2, Math.round(impactX + Math.cos(a0) * r0)));
              const y0 = Math.max(paneY + 1, Math.min(paneY + paneH - 2, Math.round(impactY + Math.sin(a0) * r0)));
              const x1 = Math.max(paneX + 1, Math.min(paneX + paneW - 2, Math.round(impactX + Math.cos(a1) * r1)));
              const y1 = Math.max(paneY + 1, Math.min(paneY + paneH - 2, Math.round(impactY + Math.sin(a1) * r1)));
              buf.drawLine(x0, y0, x1, y1, crackWhite);
            }
          }
        }
      } else {
        // SHATTERED ("CHOANG!!"): jagged leftover glass teeth along frame + 72 tumbling flying glass shards!
        const dt = (localTime - shatterTime) * slowMo;
        // Leftover jagged edge teeth stuck in frame
        for (let i = 0; i < 12; i++) {
          const ty = paneY + Math.round((i / 12) * paneH);
          const toothW = 8 + Math.round(hash2D(i, 91, seed) * 14);
          buf.fillRect(paneX, ty, toothW, 10, { r: 175, g: 232, b: 252, a: 185 });
          buf.drawLine(paneX + toothW, ty, paneX, ty + 10, crackWhite);
          buf.fillRect(paneX + paneW - toothW, ty, toothW, 10, { r: 175, g: 232, b: 252, a: 185 });
        }

        // Initial white shock flash right at shatter instant
        if (dt < 0.10) {
          const a = Math.round((1 - dt / 0.10) * 190);
          buf.fillCircle(impactX, impactY, Math.round(50 + dt * 450), { r: 245, g: 252, b: 255, a });
        }

        // 72 individual tumbling polygonal glass shards flying outward under blast + gravity
        const shardCount = 72;
        for (let i = 0; i < shardCount; i++) {
          const ox = paneX + 12 + hash2D(i, 1, seed + 88) * (paneW - 24);
          const oy = paneY + 12 + hash2D(i, 2, seed + 88) * (paneH - 24);
          const dx = ox - impactX;
          const dy = oy - impactY;
          const dist = Math.max(10, Math.hypot(dx, dy));
          const blastSpeed = 140 + hash2D(i, 3, seed + 88) * 240;
          const vx = (dx / dist) * blastSpeed + (hash2D(i, 4, seed + 88) - 0.5) * 90;
          const vy = (dy / dist) * blastSpeed - 55 - hash2D(i, 5, seed + 88) * 90;
          const gravity = 460;

          const sx = Math.round(ox + vx * dt);
          const sy = Math.round(oy + vy * dt + 0.5 * gravity * dt * dt);
          if (sx < -20 || sx > w + 20 || sy < -20 || sy > h + 20) continue;

          const sz = 4 + Math.round(hash2D(i, 6, seed + 88) * 9);
          const spin = dt * (8 + hash2D(i, 7, seed + 88) * 14) + i;
          const glint = Math.abs(Math.sin(spin)) > 0.72;
          const col = glint
            ? { r: 255, g: 255, b: 255, a: 245 }
            : { r: 168, g: 228, b: 252, a: 205 };

          // Draw rotating triangular/diamond pixel glass shard with crisp edge
          const ang = spin;
          const x1 = sx + Math.round(Math.cos(ang) * sz);
          const y1 = sy + Math.round(Math.sin(ang) * sz);
          const x2 = sx + Math.round(Math.cos(ang + 2.1) * sz * 0.75);
          const y2 = sy + Math.round(Math.sin(ang + 2.1) * sz * 0.75);
          const x3 = sx + Math.round(Math.cos(ang + 4.2) * sz * 0.85);
          const y3 = sy + Math.round(Math.sin(ang + 4.2) * sz * 0.85);

          buf.fillRect(Math.min(x1, x2, x3), Math.min(y1, y2, y3), Math.max(2, Math.round(sz * 0.7)), Math.max(2, Math.round(sz * 0.7)), col);
          buf.drawLine(x1, y1, x2, y2, crackWhite);
          buf.drawLine(x2, y2, x3, y3, crackDark);
          buf.drawLine(x3, y3, x1, y1, crackWhite);
        }
      }
      break;
    }

    case 'explainer_module': {
      const modName = String(layer.params.module ?? 'foot_lego');
      renderPainExplainerModule(buf, modName, localTime, seed, layer.params);
      break;
    }

    case 'domain_scene': {
      const domain = String(layer.params.domain ?? 'nature');
      const subject = String(layer.params.subject ?? 'default');
      const style = getStyleProfile(typeof layer.params.styleProfile === 'string' ? layer.params.styleProfile : styleProfileId);
      renderDomainScene({
        buf,
        domain,
        subject,
        localTime,
        seed,
        style,
        cam,
        params: layer.params
      });
      break;
    }

    case 'interior': {
      const wall = parseHexColor(layer.palette?.[0] ?? '#283046');
      const floor = parseHexColor(layer.palette?.[1] ?? '#4c382a');
      const splitY = Math.round(h * 0.62) - offsetY;
      buf.fillRect(0, 0, w, splitY, wall);
      buf.fillRect(0, splitY, w, h - splitY, floor);
      buf.fillRect(0, splitY - 6, w, 6, shadeColor(floor, 0.72));
      for (let x = 0; x < w; x += 36) {
        buf.fillRect(x - (offsetX % 36), 0, 2, splitY - 6, shadeColor(wall, 0.84));
      }
      break;
    }

    case 'ground':
    default: {
      const grass = parseHexColor(layer.palette?.[0] ?? '#4d9245');
      const soil = parseHexColor(layer.palette?.[1] ?? '#5c4033');
      const groundY = Math.round(h * 0.62) - offsetY;
      buf.fillRect(0, groundY, w, 16, grass);
      buf.fillRect(0, groundY, w, 4, shadeColor(grass, 1.24));
      buf.fillRect(0, groundY + 16, w, h - groundY - 16, soil);
      for (let i = 0; i < 45; i++) {
        buf.fillRect(rng.int(0, w - 6), rng.int(groundY + 20, h - 6), rng.int(4, 10), 4, shadeColor(soil, 0.8));
      }
      break;
    }
  }
}
