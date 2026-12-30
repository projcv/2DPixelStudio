import { PixelBuffer, shadeColor, lerpColor, type RGBA } from '../assets/pixelBuffer.js';
import { hash2D, voronoi2D, valueNoise2D } from '../assets/pixelArtPrimitives.js';
import { drawPixelText } from './pixelFont.js';

const DARK_BG: RGBA = { r: 17, g: 21, b: 27, a: 255 };
const GRID_LINE: RGBA = { r: 28, g: 35, b: 44, a: 255 };
const OUTLINE: RGBA = { r: 18, g: 14, b: 22, a: 255 };

function drawGraphPaper(buf: PixelBuffer): void {
  buf.clear(DARK_BG);
  for (let x = 0; x < buf.width; x += 15) {
    buf.fillRect(x, 0, 1, buf.height, GRID_LINE);
  }
  for (let y = 0; y < buf.height; y += 15) {
    buf.fillRect(0, y, buf.width, 1, GRID_LINE);
  }
}

function drawWoodFloorAndLegos(buf: PixelBuffer, floorY: number, seed: number): void {
  const w = buf.width;
  const h = buf.height;
  // Wood planks with grain & joints
  const plankH = 14;
  for (let y = floorY; y < h; y++) {
    const row = Math.floor((y - floorY) / plankH);
    const localY = (y - floorY) % plankH;
    const baseWood = row % 2 === 0 ? { r: 148, g: 98, b: 54, a: 255 } : { r: 132, g: 84, b: 46, a: 255 };
    for (let x = 0; x < w; x++) {
      if (localY === 0) {
        buf.setPixel(x, y, { r: 58, g: 36, b: 22, a: 255 });
      } else if (localY === 1) {
        buf.setPixel(x, y, shadeColor(baseWood, 1.18));
      } else {
        const grain = (valueNoise2D(x * 0.08, y * 0.45, seed + row * 17) - 0.5) * 0.16;
        const seam = ((x + row * 47) % 72) === 0;
        buf.setPixel(x, y, seam ? { r: 62, g: 38, b: 22, a: 255 } : shadeColor(baseWood, 1 + grain));
      }
    }
  }

  // Helper: Draw a crisp 3D pixel LEGO brick with 4 studs
  const drawLego = (x: number, y: number, bw: number, bh: number, col: RGBA) => {
    const hi = shadeColor(col, 1.28);
    const dark = shadeColor(col, 0.68);
    // Contact shadow
    buf.fillRect(x + 2, y + bh, bw, 2, { r: 42, g: 24, b: 14, a: 160 });
    // 4 top studs
    const studCount = 4;
    const step = Math.floor((bw - 4) / studCount);
    for (let i = 0; i < studCount; i++) {
      const sx = x + 3 + i * step;
      buf.fillRect(sx, y - 4, Math.max(3, step - 2), 4, col);
      buf.fillRect(sx, y - 4, Math.max(3, step - 2), 1, hi);
      buf.strokeRect(sx - 1, y - 5, Math.max(5, step), 5, OUTLINE);
    }
    // Brick body
    buf.fillRect(x, y, bw, bh, col);
    buf.fillRect(x + 1, y + 1, bw - 2, 2, hi);
    buf.fillRect(x + 1, y + bh - 2, bw - 2, 2, dark);
    buf.strokeRect(x, y, bw, bh, OUTLINE);
  };

  drawLego(6, floorY - 12, 26, 12, { r: 58, g: 130, b: 220, a: 255 });   // Blue
  drawLego(64, floorY - 14, 30, 14, { r: 225, g: 58, b: 62, a: 255 });   // Red (target!)
  drawLego(38, floorY + 8, 22, 11, { r: 238, g: 196, b: 56, a: 255 });   // Yellow
  drawLego(132, floorY + 18, 26, 12, { r: 78, g: 185, b: 82, a: 255 });  // Green
}

function drawDetailedFoot(buf: PixelBuffer, offsetY: number, bruiseAmount: number): void {
  const skin: RGBA = { r: 242, g: 188, b: 158, a: 255 };
  const skinHi: RGBA = { r: 255, g: 214, b: 188, a: 255 };
  const skinMid: RGBA = { r: 214, g: 152, b: 124, a: 255 };
  const skinDark: RGBA = { r: 175, g: 112, b: 92, a: 255 };
  const cuff: RGBA = { r: 76, g: 116, b: 132, a: 255 };
  const cuffDark: RGBA = { r: 48, g: 78, b: 92, a: 255 };

  const footBuf = new PixelBuffer(buf.width, buf.height);
  const fy = Math.round(offsetY);

  // Denim pant cuff at top-right
  footBuf.fillRect(124, Math.max(0, -10 + fy), 56, 36, cuff);
  footBuf.fillRect(124, Math.max(0, 20 + fy), 56, 6, cuffDark);
  footBuf.fillRect(124, Math.max(0, -10 + fy), 4, 36, shadeColor(cuff, 1.2));

  // Lower leg descending slightly angled to the left
  for (let y = 24 + fy; y < 130 + fy; y++) {
    const t = (y - (24 + fy)) / 106;
    const xL = Math.round(132 - t * 18);
    const xR = Math.round(176 - t * 14);
    const w = xR - xL;
    footBuf.fillRect(xL, y, w, 1, skin);
    footBuf.fillRect(xL, y, 6, 1, skinHi);
    footBuf.fillRect(xR - 9, y, 9, 1, skinMid);
    footBuf.fillRect(xR - 3, y, 3, 1, skinDark);
  }

  // Heel bulb (right) & foot arch + sole + toes (left)
  footBuf.fillEllipse(145, 146 + fy, 20, 22, skin);
  footBuf.fillEllipse(149, 152 + fy, 16, 16, skinMid);
  // Midfoot bridge
  for (let x = 52; x <= 145; x++) {
    const t = (x - 52) / 93;
    const topY = Math.round(126 + fy - t * 18 + Math.sin(t * Math.PI) * 6);
    const botY = Math.round(150 + fy + (t > 0.65 ? (t - 0.65) * 32 : -Math.sin(t * Math.PI) * 4));
    for (let y = topY; y <= botY; y++) {
      const ny = (y - topY) / Math.max(1, botY - topY);
      const col = ny < 0.22 ? skinHi : ny > 0.78 ? skinDark : ny > 0.58 ? skinMid : skin;
      footBuf.setPixel(x, y, col);
    }
  }
  // Big toe & toenail (left tip)
  footBuf.fillEllipse(54, 139 + fy, 11, 9, skin);
  footBuf.fillEllipse(53, 136 + fy, 8, 5, skinHi);
  footBuf.fillRect(46, 133 + fy, 6, 3, { r: 255, g: 238, b: 232, a: 255 }); // toenail

  // Ankle bone highlight & subtle blue vein
  footBuf.fillCircle(142, 128 + fy, 5, skinHi);
  for (let i = 0; i < 42; i++) {
    const vx = 76 + i;
    const vy = Math.round(142 + fy - i * 0.22 + Math.sin(i * 0.25) * 2);
    footBuf.setPixel(vx, vy, { r: 162, g: 168, b: 196, a: 195 });
  }

  // Bruised red impact glow on sole when stepped on LEGO
  if (bruiseAmount > 0.01) {
    const alpha = Math.round(Math.min(1, bruiseAmount) * 210);
    footBuf.fillEllipse(78, 148 + fy, 18, 6, { r: 225, g: 52, b: 58, a: alpha });
    footBuf.fillEllipse(78, 149 + fy, 11, 4, { r: 245, g: 88, b: 82, a: alpha });
  }

  footBuf.applyPixelOutline(OUTLINE);
  buf.blit(footBuf, 0, 0);
}

function drawRubbingHand(buf: PixelBuffer, x: number, y: number): void {
  const skin: RGBA = { r: 222, g: 162, b: 132, a: 255 };
  const skinHi: RGBA = { r: 242, g: 192, b: 162, a: 255 };
  const skinDark: RGBA = { r: 168, g: 108, b: 84, a: 255 };
  const hBuf = new PixelBuffer(buf.width, buf.height);

  // Palm + 3 layered fingers pointing left
  for (let f = 0; f < 3; f++) {
    const fy = Math.round(y + f * 10);
    const fx = Math.round(x - 42 + f * 5);
    hBuf.fillEllipse(fx + 28, fy, 30, 6, skin);
    hBuf.fillRect(fx + 6, fy - 4, 42, 3, skinHi);
    hBuf.fillRect(fx + 6, fy + 3, 42, 2, skinDark);
  }
  // Thumb angled up-left
  hBuf.fillEllipse(Math.round(x + 12), Math.round(y - 12), 18, 6, skin);
  hBuf.fillRect(Math.round(x + 2), Math.round(y - 15), 20, 3, skinHi);
  // Wrist extending right
  hBuf.fillRect(Math.round(x + 24), Math.round(y - 6), 70, 32, skin);
  hBuf.fillRect(Math.round(x + 24), Math.round(y - 6), 70, 6, skinHi);
  hBuf.fillRect(Math.round(x + 24), Math.round(y + 18), 70, 8, skinDark);

  hBuf.applyPixelOutline(OUTLINE);
  buf.blit(hBuf, 0, 0);
}

function drawSparklePlus(buf: PixelBuffer, cx: number, cy: number, size: number, col: RGBA): void {
  buf.fillRect(cx - size, cy, size * 2 + 1, 1, col);
  buf.fillRect(cx, cy - size, 1, size * 2 + 1, col);
}

function drawGlowingOrb(buf: PixelBuffer, cx: number, cy: number, radius: number, coreCol: RGBA, glowCol: RGBA): void {
  buf.fillCircle(cx, cy, radius + 4, { ...glowCol, a: 75 });
  buf.fillCircle(cx, cy, radius + 2, { ...glowCol, a: 155 });
  buf.fillCircle(cx, cy, radius, coreCol);
  buf.fillCircle(cx - 1, cy - 1, Math.max(1, Math.floor(radius * 0.5)), { r: 255, g: 255, b: 255, a: 255 });
}

function drawPolyline(buf: PixelBuffer, pts: Array<[number, number]>, col: RGBA, thickness = 2): void {
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[i + 1];
    for (let dy = 0; dy < thickness; dy++) {
      for (let dx = 0; dx < thickness; dx++) {
        buf.drawLine(x0 + dx, y0 + dy, x1 + dx, y1 + dy, col);
      }
    }
  }
}

function samplePolyline(pts: Array<[number, number]>, t: number): [number, number] {
  const k = Math.max(0, Math.min(1, t));
  const segs = pts.length - 1;
  const scaled = k * segs;
  const idx = Math.min(segs - 1, Math.floor(scaled));
  const frac = scaled - idx;
  const [x0, y0] = pts[idx];
  const [x1, y1] = pts[idx + 1];
  return [Math.round(x0 + (x1 - x0) * frac), Math.round(y0 + (y1 - y0) * frac)];
}

/**
 * Renders one of the 7 signature scientific pixel-art explainer scenes
 * reverse-engineered from `Explaining_Pain_reception_with_pixels.mp4` on 180x320.
 */
export function renderPainExplainerModule(
  buf: PixelBuffer,
  moduleName: string,
  localTime: number,
  seed: number,
  params: Record<string, unknown>
): void {
  const w = buf.width;
  const h = buf.height;

  switch (moduleName) {
    case 'foot_lego': {
      const mode = String(params.mode ?? 'step'); // 'step' | 'rub' | 'heal'
      drawGraphPaper(buf);
      const floorY = 240;
      drawWoodFloorAndLegos(buf, floorY, seed);

      if (mode === 'step') {
        // Hover -> stomp onto red LEGO at t=0.55 -> recoil upward with red bruise
        let footY = 0;
        let bruise = 0;
        if (localTime < 0.55) {
          const t = localTime / 0.55;
          footY = Math.round(t * t * 72);
        } else if (localTime < 0.85) {
          const t = (localTime - 0.55) / 0.30;
          footY = Math.round(72 - t * 30);
          bruise = 1.0;
        } else {
          footY = 42 + Math.round(Math.sin((localTime - 0.85) * 6) * 2);
          bruise = 1.0;
        }
        drawDetailedFoot(buf, footY, bruise);
      } else if (mode === 'rub') {
        const footY = 22 + Math.round(Math.sin(localTime * 5) * 2);
        drawDetailedFoot(buf, footY, Math.max(0.25, 1 - localTime * 0.22));
        const handX = 112 + Math.round(Math.sin(localTime * 11) * 10);
        const handY = 186 + Math.round(Math.cos(localTime * 11) * 3);
        drawRubbingHand(buf, handX, handY);
        // Sparkling soothing white "+" pixels
        const spCol = { r: 255, g: 255, b: 255, a: 245 };
        for (let i = 0; i < 4; i++) {
          const phase = (localTime * 3 + i * 0.7) % 1;
          const sx = 64 + i * 16 + Math.round(Math.sin(localTime * 4 + i) * 4);
          const sy = 176 - Math.round(phase * 14);
          drawSparklePlus(buf, sx, sy, phase > 0.5 ? 2 : 3, spCol);
        }
      } else {
        // Heal & loop back cleanly to hovering position
        const t = Math.min(1, localTime / 2.2);
        const footY = Math.round(22 * (1 - t));
        const bruise = Math.max(0, 0.5 * (1 - t * 1.4));
        drawDetailedFoot(buf, footY, bruise);
        if (localTime < 1.8) {
          drawSparklePlus(buf, 78, 152 + footY, 3, { r: 255, g: 240, b: 245, a: 240 });
        }
      }
      break;
    }

    case 'skin_nociceptors': {
      // Top: Golden Voronoi FAT | Mid: Pink striated dermis + yellow NERVE & glowing orange PAIN SENSORS | Bottom: Cream epidermis pressed by 2 Red LEGO studs
      const yFatEnd = 104;
      const yDermEnd = 182;
      const yEpiEnd = 216;
      const press = Math.min(1, localTime * 1.5);
      const pressShift = Math.round(press * 4);

      // 1. Voronoi Golden Fat Lobules
      for (let y = 0; y < yFatEnd; y++) {
        for (let x = 0; x < w; x++) {
          const v = voronoi2D(x * 0.062, y * 0.068, seed + 12, 0.85);
          if (v.edgeDist < 0.14) {
            buf.setPixel(x, y, { r: 92, g: 58, b: 32, a: 255 });
          } else {
            const hi = v.dx + v.dy < 0;
            buf.setPixel(x, y, hi ? { r: 214, g: 162, b: 68, a: 255 } : { r: 174, g: 122, b: 48, a: 255 });
          }
        }
      }

      // 2. Pink striated dermis
      for (let y = yFatEnd; y < yDermEnd; y++) {
        const wave = Math.sin(y * 0.35) * 0.15;
        for (let x = 0; x < w; x++) {
          const band = Math.sin((y + Math.sin(x * 0.07) * 4) * 0.55);
          const col = band > 0.3 ? { r: 204, g: 98, b: 124, a: 255 } : band > -0.3 ? { r: 168, g: 68, b: 96, a: 255 } : { r: 132, g: 48, b: 74, a: 255 };
          buf.setPixel(x, y, shadeColor(col, 1 + wave));
        }
      }

      // 3. Cream dithered epidermis
      for (let y = yDermEnd; y < yEpiEnd; y++) {
        const t = (y - yDermEnd) / (yEpiEnd - yDermEnd);
        const col = lerpColor({ r: 218, g: 158, b: 132, a: 255 }, { r: 245, g: 222, b: 202, a: 255 }, t);
        for (let x = 0; x < w; x++) {
          const n = hash2D(x, y, seed + 55) > 0.72 ? 0.92 : 1.0;
          buf.setPixel(x, y, shadeColor(col, n));
        }
      }

      // 4. Horizontal yellow NERVE trunk + 6 branching nociceptors with pulsing orange bulbs
      const nerveCol: RGBA = { r: 250, g: 230, b: 120, a: 255 };
      const pulse = 0.65 + 0.35 * Math.sin(localTime * 10);
      const bulbCol: RGBA = { r: 255, g: Math.round(145 + pulse * 85), b: 48, a: 255 };
      for (let x = 0; x < w; x++) {
        const ny = 122 + Math.round(Math.sin(x * 0.05) * 3);
        buf.fillRect(x, ny, 1, 3, nerveCol);
        buf.setPixel(x, ny + 3, OUTLINE);
      }
      for (let i = 0; i < 6; i++) {
        const bx = 18 + i * 29;
        const startY = 124;
        const endY = 184;
        buf.drawLine(bx, startY, bx - 4, endY - 12, nerveCol);
        buf.drawLine(bx - 4, endY - 12, bx - 10, endY + 4, nerveCol);
        buf.drawLine(bx - 4, endY - 12, bx + 6, endY + 2, nerveCol);
        buf.fillCircle(bx - 10, endY + 4, 3, bulbCol);
        buf.fillCircle(bx + 6, endY + 2, 3, bulbCol);
        buf.fillCircle(bx - 2, endY - 2, 2, { r: 255, g: 235, b: 140, a: 255 });
      }

      // 5. Two huge Red LEGO studs pressing up from bottom
      const brickY = 248 - pressShift;
      const redBrick: RGBA = { r: 215, g: 58, b: 62, a: 255 };
      const redHi: RGBA = { r: 245, g: 108, b: 105, a: 255 };
      const redDark: RGBA = { r: 145, g: 32, b: 38, a: 255 };

      buf.fillRect(0, yEpiEnd, w, brickY - yEpiEnd, { r: 42, g: 20, b: 24, a: 255 });
      // Two cylindrical studs
      for (const sx of [32, 108]) {
        buf.fillRect(sx, yEpiEnd, 40, brickY - yEpiEnd, redBrick);
        buf.fillRect(sx + 3, yEpiEnd, 8, brickY - yEpiEnd, redHi);
        buf.fillRect(sx + 32, yEpiEnd, 8, brickY - yEpiEnd, redDark);
        buf.strokeRect(sx, yEpiEnd, 40, brickY - yEpiEnd, OUTLINE);
      }
      // Brick main body
      buf.fillRect(0, brickY, w, h - brickY, redBrick);
      buf.fillRect(0, brickY, w, 4, redHi);
      buf.drawLine(18, h, 88, brickY + 4, redHi);
      buf.drawLine(108, h, 174, brickY + 4, redHi);
      buf.fillRect(0, brickY, w, 1, OUTLINE);
      break;
    }

    case 'ion_channel': {
      // U-shaped yellow nerve ending with teal phospholipid bilayer beads, swinging purple ion gates, rushing blue Na+ ions, and SIGNAL! lightning wave
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const wave = Math.sin(y * 0.28 + Math.sin(x * 0.06) * 2.5);
          buf.setPixel(x, y, wave > 0.2 ? { r: 168, g: 64, b: 92, a: 255 } : { r: 122, g: 42, b: 68, a: 255 });
        }
      }

      const cx = Math.floor(w / 2);
      const tubeR = 46;
      const uCenterY = 205;

      // Yellow nerve interior (vertical shaft + semicircular bottom)
      buf.fillRect(cx - tubeR, 0, tubeR * 2, uCenterY, { r: 235, g: 192, b: 84, a: 255 });
      buf.fillRect(cx - tubeR + 8, 0, 14, uCenterY, { r: 250, g: 215, b: 112, a: 255 });
      buf.fillCircle(cx, uCenterY, tubeR, { r: 235, g: 192, b: 84, a: 255 });

      // Beaded teal phospholipid bilayer along U-shape
      const drawBead = (bx: number, by: number) => {
        buf.fillCircle(bx, by, 3, { r: 42, g: 132, b: 158, a: 255 });
        buf.fillCircle(bx, by, 2, { r: 125, g: 222, b: 235, a: 255 });
        buf.setPixel(bx - 1, by - 1, { r: 240, g: 252, b: 255, a: 255 });
      };
      for (let y = 4; y <= uCenterY; y += 6) {
        drawBead(cx - tubeR - 4, y);
        drawBead(cx - tubeR + 2, y);
        drawBead(cx + tubeR - 2, y);
        drawBead(cx + tubeR + 4, y);
      }
      for (let a = 0; a <= 24; a++) {
        const ang = (a / 24) * Math.PI;
        drawBead(cx + Math.round(Math.cos(ang) * (tubeR + 4)), uCenterY + Math.round(Math.sin(ang) * (tubeR + 4)));
        drawBead(cx + Math.round(Math.cos(ang) * (tubeR - 2)), uCenterY + Math.round(Math.sin(ang) * (tubeR - 2)));
      }

      // Purple gated ion channels (open smoothly after t=0.65)
      const openFactor = Math.max(0, Math.min(1, (localTime - 0.65) / 0.45));
      const gateCol: RGBA = { r: 162, g: 98, b: 196, a: 255 };
      const gateHi: RGBA = { r: 212, g: 156, b: 240, a: 255 };
      const drawGate = (gx: number, gy: number) => {
        const gap = Math.round(openFactor * 7);
        buf.fillRect(gx - 7, gy - 5 - gap, 14, 5, gateCol);
        buf.fillRect(gx - 6, gy - 4 - gap, 12, 2, gateHi);
        buf.strokeRect(gx - 7, gy - 5 - gap, 14, 5, OUTLINE);
        buf.fillRect(gx - 7, gy + 1 + gap, 14, 5, gateCol);
        buf.fillRect(gx - 6, gy + 2 + gap, 12, 2, gateHi);
        buf.strokeRect(gx - 7, gy + 1 + gap, 14, 5, OUTLINE);
      };
      drawGate(cx - tubeR, 125);
      drawGate(cx + tubeR, 125);
      drawGate(cx - 32, uCenterY + 34);
      drawGate(cx + 32, uCenterY + 34);

      // Pressure chevrons pushing up from below
      for (let i = 0; i < 3; i++) {
        const cy = 298 - i * 11 - Math.round(((localTime * 22) % 10));
        const c = { r: 255, g: 175, b: 118, a: 235 };
        buf.drawLine(cx - 16, cy + 7, cx, cy, c);
        buf.drawLine(cx, cy, cx + 16, cy + 7, c);
      }

      // Glowing blue Na+ Sodium ions rushing IN through the open gates!
      const drawIon = (ix: number, iy: number) => {
        buf.fillCircle(ix, iy, 4, OUTLINE);
        buf.fillCircle(ix, iy, 3, { r: 68, g: 156, b: 245, a: 255 });
        buf.setPixel(ix - 1, iy - 1, { r: 190, g: 235, b: 255, a: 255 });
        drawSparklePlus(buf, ix, iy, 1, { r: 255, g: 255, b: 255, a: 255 });
      };
      const rush = Math.max(0, Math.min(1, (localTime - 0.85) / 1.4));
      for (let i = 0; i < 28; i++) {
        const side = i % 2 === 0 ? -1 : 1;
        const startX = cx + side * (62 + (i % 5) * 7);
        const startY = 120 + (i % 7) * 24;
        const targetX = cx + Math.round((hash2D(i, 1, seed) - 0.5) * 62);
        const targetY = 185 + Math.round(hash2D(i, 2, seed) * 52) - Math.round(rush * 40);
        const ix = Math.round(startX + (targetX - startX) * rush);
        const iy = Math.round(startY + (targetY - startY) * rush);
        drawIon(ix, iy);
      }

      // Jagged yellow-white SIGNAL! electric wave climbing up the tube once ions enter
      if (localTime > 1.35) {
        const waveY = Math.round(185 - Math.min(1, (localTime - 1.35) / 1.2) * 95);
        for (let i = 0; i < 8; i++) {
          const x0 = cx - 36 + i * 9;
          const x1 = x0 + 9;
          const y0 = waveY + (i % 2 === 0 ? -8 : 8);
          const y1 = waveY + (i % 2 === 0 ? 8 : -8);
          buf.drawLine(x0, y0 + 1, x1, y1 + 1, { r: 190, g: 68, b: 36, a: 255 });
          buf.drawLine(x0, y0, x1, y1, { r: 255, g: 245, b: 145, a: 255 });
        }
      }
      break;
    }

    case 'body_nerve_race': {
      drawGraphPaper(buf);
      const cx = Math.floor(w / 2);
      const skin: RGBA = { r: 232, g: 174, b: 144, a: 255 };
      const shirt: RGBA = { r: 44, g: 122, b: 132, a: 255 };
      const shorts: RGBA = { r: 72, g: 92, b: 124, a: 255 };

      // Standing full-body silhouette
      // Legs
      buf.fillRect(cx - 22, 195, 16, 86, skin);
      buf.fillRect(cx + 6, 195, 16, 86, skin);
      // Red LEGO under right foot
      buf.fillRect(cx + 2, 280, 26, 9, { r: 222, g: 58, b: 62, a: 255 });
      buf.strokeRect(cx + 2, 280, 26, 9, OUTLINE);
      // Shorts
      buf.fillRect(cx - 25, 154, 50, 52, shorts);
      buf.strokeRect(cx - 25, 154, 50, 52, OUTLINE);
      // Torso & translucent ribs
      buf.fillRect(cx - 28, 86, 56, 70, shirt);
      for (let r = 0; r < 5; r++) {
        buf.fillRect(cx - 18, 96 + r * 9, 14, 3, { r: 145, g: 215, b: 218, a: 185 });
        buf.fillRect(cx + 4, 96 + r * 9, 14, 3, { r: 145, g: 215, b: 218, a: 185 });
      }
      // Arms
      buf.fillRect(cx - 42, 92, 14, 72, skin);
      buf.fillRect(cx + 28, 92, 14, 72, skin);
      // Head + exposed folded pink brain
      buf.fillRect(cx - 18, 36, 36, 44, skin);
      buf.fillEllipse(cx, 44, 15, 10, { r: 228, g: 132, b: 158, a: 255 });
      buf.fillRect(cx - 9, 60, 4, 4, { r: 255, g: 255, b: 255, a: 255 });
      buf.fillRect(cx - 8, 61, 2, 2, OUTLINE);
      buf.fillRect(cx + 5, 60, 4, 4, { r: 255, g: 255, b: 255, a: 255 });
      buf.fillRect(cx + 6, 61, 2, 2, OUTLINE);
      buf.fillRect(cx - 5, 71, 10, 2, OUTLINE);

      // Yellow central nervous highway from right foot up to spine & brain
      const nervePath: Array<[number, number]> = [[cx + 14, 278], [cx + 14, 200], [cx, 154], [cx, 54]];
      drawPolyline(buf, nervePath, { r: 245, g: 222, b: 112, a: 255 }, 2);
      drawPolyline(buf, [[cx - 14, 275], [cx - 14, 200], [cx, 154]], { r: 220, g: 195, b: 95, a: 220 }, 1);

      // Fast yellow orb (20 m/s) vs Slow red orb (1 m/s)
      const fastT = Math.min(1, localTime / 1.6);
      const slowT = Math.min(0.45, localTime / 4.2);
      const [fx, fy] = samplePolyline(nervePath, fastT);
      const [sx, sy] = samplePolyline(nervePath, slowT);
      drawGlowingOrb(buf, fx, fy, 5, { r: 255, g: 238, b: 105, a: 255 }, { r: 255, g: 215, b: 60, a: 255 });
      drawGlowingOrb(buf, sx, sy, 4, { r: 245, g: 72, b: 62, a: 255 }, { r: 225, g: 42, b: 48, a: 255 });

      // Side speed comparison stats (left)
      drawPixelText(buf, 'FAST', 8, 198, { r: 255, g: 224, b: 96, a: 255 }, 2, OUTLINE);
      drawPixelText(buf, '20 M/S', 8, 216, { r: 245, g: 245, b: 250, a: 255 }, 1, OUTLINE);
      drawPixelText(buf, 'STINGS', 8, 226, { r: 255, g: 215, b: 105, a: 255 }, 1, OUTLINE);

      drawPixelText(buf, 'SLOW', 8, 248, { r: 245, g: 92, b: 78, a: 255 }, 2, OUTLINE);
      drawPixelText(buf, '1 M/S', 8, 266, { r: 245, g: 245, b: 250, a: 255 }, 1, OUTLINE);
      drawPixelText(buf, 'ACHES', 8, 276, { r: 245, g: 105, b: 92, a: 255 }, 1, OUTLINE);
      break;
    }

    case 'spinal_reflex':
    case 'spinal_gate': {
      const isGate = moduleName === 'spinal_gate';
      // 1. Voronoi ivory/crimson bone marrow backdrop
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const v = voronoi2D(x * 0.055, y * 0.055, seed + 88, 0.88);
          buf.setPixel(x, y, v.edgeDist < 0.22 ? { r: 238, g: 226, b: 188, a: 255 } : { r: 138, g: 48, b: 56, a: 255 });
        }
      }

      // 2. Oval vertebral spinal canal + butterfly-shaped gray matter
      const cx = isGate ? 128 : 102;
      const cy = 118;
      buf.fillEllipse(cx, cy, 72, 54, { r: 62, g: 42, b: 56, a: 255 });
      buf.fillEllipse(cx, cy, 64, 46, { r: 244, g: 232, b: 215, a: 255 });
      // Butterfly wings (lavender gray matter)
      const grayMat: RGBA = { r: 188, g: 132, b: 162, a: 255 };
      const grayDark: RGBA = { r: 148, g: 94, b: 126, a: 255 };
      buf.fillEllipse(cx - 22, cy - 12, 16, 22, grayMat);
      buf.fillEllipse(cx + 22, cy - 12, 16, 22, grayMat);
      buf.fillEllipse(cx - 20, cy + 16, 14, 18, grayMat);
      buf.fillEllipse(cx + 20, cy + 16, 14, 18, grayMat);
      buf.fillRect(cx - 22, cy - 6, 44, 14, grayMat);
      buf.fillCircle(cx, cy + 1, 3, grayDark);

      // 3. Sensory yellow PAIN nerve entering top-left
      const painPath: Array<[number, number]> = [[12, 235], [16, 130], [32, 86], [cx - 26, cy - 22]];
      drawPolyline(buf, painPath, { r: 245, g: 220, b: 105, a: 255 }, 3);

      // Orange star interneuron at dorsal horn
      buf.fillCircle(cx - 24, cy - 20, 6, { r: 255, g: 142, b: 52, a: 255 });
      drawSparklePlus(buf, cx - 24, cy - 20, 8, { r: 255, g: 210, b: 96, a: 255 });

      if (!isGate) {
        // Green motor nerve from ventral horn down to contracting red striated muscle!
        const motorPath: Array<[number, number]> = [[cx - 22, cy + 18], [58, 162], [30, 212], [58, 272]];
        drawPolyline(buf, motorPath, { r: 96, g: 218, b: 112, a: 255 }, 3);
        buf.fillCircle(cx - 22, cy + 18, 5, { r: 112, g: 235, b: 128, a: 255 });

        // Striated red leg muscle at bottom (bulges when reflex signal arrives!)
        const flex = localTime > 1.2 ? Math.sin(Math.min(1, (localTime - 1.2) * 3) * Math.PI) * 8 : 0;
        const mCy = 276;
        const mRy = Math.round(22 + flex);
        buf.fillEllipse(95, mCy, 84, mRy, { r: 192, g: 58, b: 68, a: 255 });
        for (let y = mCy - mRy + 3; y < mCy + mRy - 3; y += 5) {
          buf.drawLine(24, y, 168, y, { r: 132, g: 34, b: 44, a: 220 });
        }
        buf.fillEllipse(14, mCy, 14, 10, { r: 235, g: 228, b: 225, a: 255 }); // tendon

        // Animated signal orbs: yellow sensory -> green motor + orange TO THE BRAIN
        const p1 = Math.min(1, localTime / 0.85);
        const [px, py] = samplePolyline(painPath, p1);
        drawGlowingOrb(buf, px, py, 4, { r: 255, g: 238, b: 112, a: 255 }, { r: 255, g: 200, b: 60, a: 255 });

        if (localTime > 0.85) {
          const p2 = Math.min(1, (localTime - 0.85) / 0.8);
          const [mx, my] = samplePolyline(motorPath, p2);
          drawGlowingOrb(buf, mx, my, 4, { r: 130, g: 255, b: 145, a: 255 }, { r: 65, g: 215, b: 85, a: 255 });
          // Relay chevron arrow TO THE BRAIN
          const ax = cx + 36;
          for (let i = 0; i < 3; i++) {
            const ay = cy + 8 - i * 8 - Math.round((localTime * 16) % 8);
            buf.drawLine(ax - 6, ay + 4, ax, ay, { r: 255, g: 165, b: 68, a: 255 });
            buf.drawLine(ax, ay, ax + 6, ay + 4, { r: 255, g: 165, b: 68, a: 255 });
          }
        }
      } else {
        // GATE CONTROL: Blue TOUCH nerve activates inhibitory blue star & slides cyan gate CLOSED over pain path!
        const touchPath: Array<[number, number]> = [[8, 225], [22, 148], [58, 128], [86, 148]];
        drawPolyline(buf, touchPath, { r: 78, g: 196, b: 245, a: 255 }, 3);
        buf.fillCircle(86, 148, 6, { r: 95, g: 212, b: 255, a: 255 });
        drawSparklePlus(buf, 86, 148, 9, { r: 190, g: 245, b: 255, a: 255 });

        const gateClose = Math.min(1, localTime / 0.9);
        const gateY = Math.round(52 + gateClose * 34);
        buf.fillRect(62, gateY, 10, 24, { r: 112, g: 222, b: 255, a: 255 });
        buf.fillRect(64, gateY + 2, 4, 20, { r: 225, g: 250, b: 255, a: 255 });
        buf.strokeRect(62, gateY, 10, 24, OUTLINE);

        const [tx, ty] = samplePolyline(touchPath, Math.min(1, localTime / 0.7));
        drawGlowingOrb(buf, tx, ty, 4, { r: 145, g: 235, b: 255, a: 255 }, { r: 65, g: 185, b: 245, a: 255 });
      }
      break;
    }

    case 'brain_pain': {
      drawGraphPaper(buf);
      const skin: RGBA = { r: 232, g: 174, b: 144, a: 255 };
      const skinDark: RGBA = { r: 188, g: 128, b: 102, a: 255 };
      const skull: RGBA = { r: 238, g: 225, b: 182, a: 255 };
      const painActive = localTime > 1.35;

      // Side-profile head facing LEFT
      buf.fillEllipse(104, 128, 62, 74, skin);
      buf.fillRect(46, 106, 26, 86, skin);
      // Nose & chin profile
      buf.fillRect(32, 138, 16, 14, skin);
      buf.fillRect(38, 152, 18, 42, skin);
      buf.fillRect(72, 192, 62, 95, skin);
      // Teal shirt collar at bottom
      buf.fillRect(70, 282, 110, 38, { r: 58, g: 122, b: 128, a: 255 });

      // Skull cutaway + folded pink cerebral cortex + cerebellum
      buf.fillEllipse(112, 112, 54, 52, skull);
      buf.fillEllipse(112, 112, 47, 45, { r: 218, g: 128, b: 152, a: 255 });
      // Folded gyri/sulci swirls inside brain
      for (let y = 72; y < 152; y++) {
        for (let x = 68; x < 156; x++) {
          const dx = (x - 112) / 45;
          const dy = (y - 112) / 42;
          if (dx * dx + dy * dy > 1) continue;
          const swirl = Math.sin(x * 0.22 + Math.sin(y * 0.18) * 2.5);
          if (swirl > 0.45) buf.setPixel(x, y, { r: 245, g: 182, b: 198, a: 255 });
          else if (swirl < -0.55) buf.setPixel(x, y, { r: 142, g: 64, b: 92, a: 255 });
        }
      }
      // Cerebellum (bottom-right)
      buf.fillEllipse(142, 152, 18, 12, { r: 175, g: 82, b: 112, a: 255 });
      for (let y = 144; y < 162; y += 3) buf.drawLine(126, y, 158, y, { r: 118, g: 48, b: 74, a: 255 });

      // Vertical spinal cord column descending from brainstem
      buf.fillRect(108, 160, 22, 160, skull);
      buf.fillRect(114, 160, 10, 160, { r: 188, g: 142, b: 112, a: 255 });

      // Eye + Mouth (calm -> grimace + blue pixel tears when signal hits brain!)
      if (!painActive) {
        buf.fillRect(46, 124, 9, 6, { r: 255, g: 255, b: 255, a: 255 });
        buf.fillRect(47, 125, 4, 4, { r: 42, g: 148, b: 178, a: 255 });
        buf.fillRect(40, 174, 14, 2, skinDark);
      } else {
        // Wincing squinted eye ">"
        buf.drawLine(46, 123, 55, 127, OUTLINE);
        buf.drawLine(55, 127, 46, 131, OUTLINE);
        // Open shouting mouth
        buf.fillEllipse(44, 176, 8, 6, { r: 142, g: 42, b: 56, a: 255 });
        buf.fillRect(39, 172, 8, 2, { r: 255, g: 255, b: 255, a: 255 });
        // Falling sky-blue pixel tears!
        const tDrop = (localTime - 1.35) * 32;
        buf.fillCircle(44, Math.round(138 + (tDrop % 24)), 3, { r: 112, g: 215, b: 255, a: 245 });
        buf.fillCircle(52, Math.round(146 + ((tDrop + 11) % 24)), 2, { r: 148, g: 230, b: 255, a: 245 });
      }

      // Signal orb climbing spinal cord into brain -> lighting up 2 glowing pain hotspots!
      const spinePath: Array<[number, number]> = [[119, 312], [119, 165], [108, 132], [116, 92]];
      const climb = Math.min(1, localTime / 1.35);
      const [sx, sy] = samplePolyline(spinePath, climb);
      drawGlowingOrb(buf, sx, sy, 5, { r: 255, g: 196, b: 78, a: 255 }, { r: 255, g: 92, b: 52, a: 255 });

      if (painActive) {
        const pulse = Math.round(Math.sin((localTime - 1.35) * 10) * 3);
        drawGlowingOrb(buf, 116, 90, 9 + pulse, { r: 255, g: 210, b: 92, a: 240 }, { r: 255, g: 82, b: 58, a: 255 });
        drawGlowingOrb(buf, 92, 128, 8 + pulse, { r: 255, g: 130, b: 92, a: 240 }, { r: 255, g: 58, b: 68, a: 255 });
      }
      break;
    }

    default:
      drawGraphPaper(buf);
      break;
  }
}
