import { PixelBuffer, shadeColor, type RGBA } from '../assets/pixelBuffer.js';
import { hash2D } from '../assets/pixelArtPrimitives.js';
import type { Point2D } from './geometry.js';

/**
 * Pixel-art equivalent of MeoCamStudio's calligraphic tapered brush `net()`.
 * Draws crisp variable-width tapered pixel strokes along a curve (for eyebrows,
 * clothing folds, wood grain, hair locks, and anatomical line art).
 */
export function pixelBrushStroke(
  buf: PixelBuffer,
  pts: Point2D[],
  maxWidth: number,
  color: RGBA
): void {
  if (pts.length < 2) return;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) * 1.4));
    for (let s = 0; s <= steps; s++) {
      const segT = s / steps;
      const globalT = (i + segT) / (pts.length - 1);
      const r = Math.max(0.5, (maxWidth / 2) * Math.pow(Math.sin(Math.PI * (0.05 + 0.9 * globalT)), 0.72));
      const x = Math.round(a.x + (b.x - a.x) * segT);
      const y = Math.round(a.y + (b.y - a.y) * segT);
      if (r <= 0.8) {
        buf.setPixel(x, y, color);
      } else {
        buf.fillCircle(x, y, Math.round(r), color);
      }
    }
  }
}

export interface PixelFaceOptions {
  skin: RGBA;
  hair: RGBA;
  irisColor?: RGBA;
  expression?: 'neutral' | 'happy' | 'focused' | 'angry' | 'surprised' | 'sad';
  beard?: boolean;
  mustache?: boolean;
  glasses?: boolean;
  blush?: boolean;
}

/**
 * Detailed handcrafted pixel-art face (inspired by MeoCamStudio's `mat.js`),
 * complete with sclera, shaded iris, pupil, specular catchlight, angled brows,
 * nose bridge shadow, sculpted mouth, beard/mustache, and optional glasses.
 */
export function drawDetailedPixelFace(
  buf: PixelBuffer,
  cx: number,
  cy: number,
  headW: number,
  headH: number,
  opts: PixelFaceOptions
): void {
  const outline: RGBA = { r: 22, g: 14, b: 20, a: 255 };
  const skinHi = shadeColor(opts.skin, 1.14);
  const skinMid = shadeColor(opts.skin, 0.86);
  const skinDark = shadeColor(opts.skin, 0.68);
  const hairDark = shadeColor(opts.hair, 0.7);
  const iris = opts.irisColor ?? { r: 58, g: 38, b: 28, a: 255 };
  const white: RGBA = { r: 252, g: 250, b: 245, a: 255 };

  const rx = Math.max(8, Math.round(headW / 2));
  const ry = Math.max(10, Math.round(headH / 2));

  // Sculpted jawline & cheeks
  buf.fillEllipse(cx, cy - Math.round(ry * 0.1), rx, Math.round(ry * 0.88), opts.skin);
  buf.fillEllipse(cx, cy + Math.round(ry * 0.36), Math.round(rx * 0.78), Math.round(ry * 0.64), opts.skin);
  // Directional cheek highlight (left) & jaw shadow (right/bottom)
  buf.fillEllipse(cx - Math.round(rx * 0.34), cy - Math.round(ry * 0.08), Math.round(rx * 0.36), Math.round(ry * 0.45), skinHi);
  buf.fillEllipse(cx + Math.round(rx * 0.45), cy + Math.round(ry * 0.12), Math.round(rx * 0.36), Math.round(ry * 0.52), skinMid);
  // Ears
  buf.fillEllipse(cx - rx - 1, cy + 1, Math.max(2, Math.round(rx * 0.18)), Math.max(3, Math.round(ry * 0.24)), skinMid);
  buf.fillEllipse(cx + rx + 1, cy + 1, Math.max(2, Math.round(rx * 0.18)), Math.max(3, Math.round(ry * 0.24)), skinDark);

  // Subtle warm blush
  if (opts.blush) {
    buf.fillEllipse(cx - Math.round(rx * 0.45), cy + Math.round(ry * 0.2), Math.max(2, Math.round(rx * 0.22)), Math.max(1, Math.round(ry * 0.1)), { r: 235, g: 112, b: 102, a: 120 });
    buf.fillEllipse(cx + Math.round(rx * 0.45), cy + Math.round(ry * 0.2), Math.max(2, Math.round(rx * 0.22)), Math.max(1, Math.round(ry * 0.1)), { r: 235, g: 112, b: 102, a: 120 });
  }

  // Detailed pixel eyes (sclera + iris + pupil + catchlight + upper lash line)
  const eyeY = cy - Math.round(ry * 0.05);
  const eyeOff = Math.max(4, Math.round(rx * 0.42));
  const ew = Math.max(4, Math.round(rx * 0.32));
  const eh = Math.max(3, Math.round(ry * 0.24));

  for (const s of [-1, 1]) {
    const ex = cx + s * eyeOff;
    buf.fillRect(ex - Math.floor(ew / 2), eyeY - Math.floor(eh / 2), ew, eh, white);
    buf.fillRect(ex - Math.floor(ew / 3), eyeY - Math.floor(eh / 2), Math.max(2, Math.round(ew * 0.65)), eh, iris);
    buf.fillRect(ex - 1, eyeY, 2, Math.max(2, Math.floor(eh * 0.5)), outline);
    // Crisp white specular catchlight
    buf.setPixel(ex - Math.floor(ew / 3), eyeY - Math.floor(eh / 2), white);
    // Upper lash contour
    buf.fillRect(ex - Math.floor(ew / 2) - 1, eyeY - Math.floor(eh / 2) - 1, ew + 2, 1, outline);
    // Eyebrow angled by expression
    const browY = eyeY - Math.floor(eh / 2) - 3;
    const tilt = opts.expression === 'angry' || opts.expression === 'focused' ? s * 2 : opts.expression === 'sad' ? -s * 2 : 0;
    buf.drawLine(ex - Math.floor(ew / 2) - 1, browY + tilt, ex + Math.floor(ew / 2) + 1, browY - tilt, hairDark);
    buf.drawLine(ex - Math.floor(ew / 2) - 1, browY + tilt + 1, ex + Math.floor(ew / 2) + 1, browY - tilt + 1, opts.hair);
  }

  // Nose bridge & tip shadow
  buf.drawLine(cx, eyeY + 1, cx + 1, cy + Math.round(ry * 0.24), skinMid);
  buf.fillRect(cx - 1, cy + Math.round(ry * 0.25), 3, 1, skinDark);

  // Mustache / goatee / beard for historical or mature characters
  const mouthY = cy + Math.round(ry * 0.48);
  if (opts.mustache) {
    buf.fillEllipse(cx - 3, mouthY - 2, Math.max(3, Math.round(rx * 0.3)), 2, opts.hair);
    buf.fillEllipse(cx + 3, mouthY - 2, Math.max(3, Math.round(rx * 0.3)), 2, opts.hair);
  }
  if (opts.beard) {
    buf.fillEllipse(cx, cy + Math.round(ry * 0.78), Math.round(rx * 0.52), Math.round(ry * 0.34), opts.hair);
    buf.fillEllipse(cx, cy + Math.round(ry * 0.88), Math.round(rx * 0.32), Math.round(ry * 0.36), hairDark);
  }

  // Mouth
  const mw = Math.max(4, Math.round(rx * 0.42));
  if (opts.expression === 'happy') {
    buf.drawLine(cx - mw, mouthY - 1, cx, mouthY + 1, { r: 145, g: 58, b: 62, a: 255 });
    buf.drawLine(cx, mouthY + 1, cx + mw, mouthY - 1, { r: 145, g: 58, b: 62, a: 255 });
  } else {
    buf.fillRect(cx - Math.floor(mw * 0.7), mouthY, Math.round(mw * 1.4), 1, skinDark);
  }

  if (opts.glasses) {
    const gw = ew + 4;
    const gh = eh + 4;
    buf.strokeRect(cx - eyeOff - Math.floor(gw / 2), eyeY - Math.floor(gh / 2), gw, gh, outline);
    buf.strokeRect(cx + eyeOff - Math.floor(gw / 2), eyeY - Math.floor(gh / 2), gw, gh, outline);
    buf.drawLine(cx - eyeOff + Math.floor(gw / 2), eyeY, cx + eyeOff - Math.floor(gw / 2), eyeY, outline);
  }
}

/**
 * Handcrafted scalloped pixel-art foliage cluster (overlapping leafy puffs with
 * directional sunlit highlights, shadow undersides, and individual pixel leaf tips).
 */
export function drawClusteredFoliage(
  buf: PixelBuffer,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  palette: { shadow: RGBA; dark: RGBA; mid: RGBA; hi: RGBA; outline: RGBA },
  seed: number
): void {
  const temp = new PixelBuffer(buf.width, buf.height);
  const puffCount = 14;
  // Pass 1: Deep shadow base puffs
  for (let i = 0; i < puffCount; i++) {
    const ang = (i / puffCount) * Math.PI * 2;
    const dist = 0.52 + hash2D(i, 1, seed) * 0.32;
    const px = Math.round(cx + Math.cos(ang) * rx * dist);
    const py = Math.round(cy + Math.sin(ang) * ry * dist + 3);
    const pr = Math.max(4, Math.round(Math.min(rx, ry) * (0.28 + hash2D(i, 2, seed) * 0.18)));
    temp.fillCircle(px, py, pr, palette.shadow);
  }
  temp.fillEllipse(cx, cy + 2, Math.round(rx * 0.78), Math.round(ry * 0.76), palette.dark);

  // Pass 2: Mid-tone leaf clusters shifted slightly up-left
  for (let i = 0; i < puffCount; i++) {
    const ang = (i / puffCount) * Math.PI * 2;
    const dist = 0.45 + hash2D(i, 3, seed) * 0.3;
    const px = Math.round(cx + Math.cos(ang) * rx * dist - 2);
    const py = Math.round(cy + Math.sin(ang) * ry * dist - 2);
    const pr = Math.max(3, Math.round(Math.min(rx, ry) * (0.24 + hash2D(i, 4, seed) * 0.15)));
    temp.fillCircle(px, py, pr, palette.mid);
  }

  // Pass 3: Sunlit top-left highlight clusters + crisp individual pixel leaf specks
  for (let i = 0; i < 9; i++) {
    const px = Math.round(cx - rx * 0.42 + hash2D(i, 5, seed) * rx * 0.75);
    const py = Math.round(cy - ry * 0.55 + hash2D(i, 6, seed) * ry * 0.55);
    const pr = Math.max(2, Math.round(Math.min(rx, ry) * (0.14 + hash2D(i, 7, seed) * 0.12)));
    temp.fillCircle(px, py, pr, palette.hi);
  }
  // Dappled leaf pixel highlights
  for (let i = 0; i < 28; i++) {
    const lx = Math.round(cx + (hash2D(i, 8, seed) - 0.5) * rx * 1.4);
    const ly = Math.round(cy + (hash2D(i, 9, seed) - 0.5) * ry * 1.2);
    if (temp.getPixel(lx, ly).a > 128) {
      temp.fillRect(lx, ly, 2, 2, ly < cy ? palette.hi : palette.shadow);
    }
  }

  temp.applyPixelOutline(palette.outline);
  buf.blit(temp, 0, 0);
}

/**
 * True 2.5D Layered Pixel Cluster primitive.
 * Renders a crisp solid pixel lobe with a 1px sunlit upper-left rim,
 * rich midtone body, 2px cool shadowed underside, and a crisp dark 2.5D
 * separation contour cast onto whatever layer sits behind it.
 */
export function draw25DLayeredLobe(
  buf: PixelBuffer,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  pal: { rimHi: RGBA; hi: RGBA; mid: RGBA; shadow: RGBA; darkOutline: RGBA },
  seed: number
): void {
  const irx = Math.max(3, Math.round(rx));
  const iry = Math.max(3, Math.round(ry));
  const icx = Math.round(cx);
  const icy = Math.round(cy);

  // 1. 2.5D drop-shadow rim cast downward-right onto the layer behind
  for (let dy = -iry; dy <= iry + 2; dy++) {
    for (let dx = -irx; dx <= irx + 1; dx++) {
      const nx = (dx - 1) / irx;
      const ny = (dy - 2) / iry;
      if (nx * nx + ny * ny <= 1.0) {
        buf.setPixel(icx + dx, icy + dy, pal.darkOutline);
      }
    }
  }

  // 2. Crisp scalloped solid pixel lobe with 4 distinct cel-shaded bands (ZERO blur/dither)
  for (let dy = -iry; dy <= iry; dy++) {
    for (let dx = -irx; dx <= irx; dx++) {
      const ang = Math.atan2(dy, dx);
      const scallop = 0.92 + Math.sin(ang * 5 + seed) * 0.09;
      const nx = dx / (irx * scallop);
      const ny = dy / (iry * scallop);
      const d2 = nx * nx + ny * ny;
      if (d2 > 1.0) continue;

      const light = -nx * 0.55 - ny * 0.72;
      let col: RGBA;
      if (d2 > 0.78 && light > 0.35) col = pal.rimHi;       // crisp 1px sunlit top-left rim
      else if (light > 0.32) col = pal.hi;                  // sunlit upper cluster
      else if (light > -0.18) col = pal.mid;                // solid midtone
      else col = pal.shadow;                                // cool lower-right shadow
      buf.setPixel(icx + dx, icy + dy, col);
    }
  }
}

/** Draw curved Asian/classical glazed pixel roof tiles row-by-row with highlights & eaves shadow */
export function drawGlazedRoofTiles(
  buf: PixelBuffer,
  xLeft: number,
  xRight: number,
  yPeak: number,
  yEave: number,
  baseCol: RGBA
): void {
  const hi = shadeColor(baseCol, 1.32);
  const dark = shadeColor(baseCol, 0.62);
  const outline: RGBA = { r: 20, g: 18, b: 26, a: 255 };
  const midX = (xLeft + xRight) / 2;
  const rows = Math.max(4, Math.floor((yEave - yPeak) / 6));

  for (let r = 0; r < rows; r++) {
    const t0 = r / rows;
    const t1 = (r + 1) / rows;
    const y0 = Math.round(yPeak + t0 * (yEave - yPeak));
    const y1 = Math.round(yPeak + t1 * (yEave - yPeak));
    // Concave pagoda sweep
    const halfW = Math.round(((xRight - xLeft) / 2) * Math.pow(t1, 0.82));
    const rx0 = Math.round(midX - halfW);
    const rx1 = Math.round(midX + halfW);

    buf.fillRect(rx0, y0, rx1 - rx0, y1 - y0, baseCol);
    // Individual scalloped tile ridges
    for (let tx = rx0; tx < rx1; tx += 8) {
      buf.fillRect(tx, y0, 2, y1 - y0, hi);
      buf.fillRect(tx + 6, y0, 2, y1 - y0, dark);
      buf.fillRect(tx + 1, y1 - 2, 6, 2, outline);
    }
    buf.fillRect(rx0, y0, rx1 - rx0, 1, outline);
  }
  // Ornate ridge cap & upturned eave tips
  buf.fillRect(Math.round(midX - 24), yPeak - 4, 48, 5, { r: 215, g: 175, b: 82, a: 255 });
  buf.strokeRect(Math.round(midX - 24), yPeak - 4, 48, 5, outline);
}
