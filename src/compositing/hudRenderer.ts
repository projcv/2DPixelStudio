import type { HudOverlay, TransitionConfig } from '../scene/schema.js';
import type { CameraState } from '../camera/cameraEngine.js';
import { worldToScreen } from '../camera/cameraEngine.js';
import { PixelBuffer, parseHexColor } from '../assets/pixelBuffer.js';
import { drawPixelText, measurePixelText } from './pixelFont.js';
import { hashInt } from '../scene/rng.js';

export function renderHudOverlay(
  buf: PixelBuffer,
  hud: HudOverlay,
  localTime: number,
  cam: CameraState
): void {
  const bgDark = { r: 10, g: 12, b: 20, a: 222 };
  const white = { r: 248, g: 248, b: 252, a: 255 };
  const shadow = { r: 8, g: 8, b: 14, a: 235 };

  // Top-left time/speed badge (e.g. "▶ SLOW", "◀◀ REWIND", "▶▶ HOURS")
  if (hud.timeBadge) {
    const tw = measurePixelText(hud.timeBadge, 1);
    buf.fillRect(6, 8, tw + 10, 13, bgDark);
    buf.strokeRect(6, 8, tw + 10, 13, { r: 105, g: 115, b: 145, a: 230 });
    drawPixelText(buf, hud.timeBadge, 11, 11, white, 1, shadow);
  }

  // Animated targeting reticles "[   ]" (inspired by reference video's cyan zoom bracket)
  for (const ret of hud.reticles ?? []) {
    if (localTime < ret.startTime || localTime > ret.endTime) continue;
    const pulse = Math.round(Math.sin((localTime - ret.startTime) * 14) * 1.5);
    const rx = Math.round(ret.x - ret.w / 2) - pulse;
    const ry = Math.round(ret.y - ret.h / 2) - pulse;
    const rw = Math.round(ret.w) + pulse * 2;
    const rh = Math.round(ret.h) + pulse * 2;
    const arm = Math.max(5, Math.round(Math.min(rw, rh) * 0.25));
    const col = parseHexColor(ret.color);
    // 4 L-shaped corner brackets with 2px thickness
    buf.fillRect(rx, ry, arm, 2, col); buf.fillRect(rx, ry, 2, arm, col);
    buf.fillRect(rx + rw - arm, ry, arm, 2, col); buf.fillRect(rx + rw - 2, ry, 2, arm, col);
    buf.fillRect(rx, ry + rh - 2, arm, 2, col); buf.fillRect(rx, ry + rh - arm, 2, arm, col);
    buf.fillRect(rx + rw - arm, ry + rh - 2, arm, 2, col); buf.fillRect(rx + rw - 2, ry + rh - arm, 2, arm, col);
  }

  // Bold pixel titles (e.g. "OUCH!", "SIGNAL!", "REFLEX!", "RUBBING HELPS!", "LESS PAIN!")
  for (const bt of hud.bigTitles ?? []) {
    if (localTime < bt.startTime || localTime > bt.endTime) continue;
    const col = parseHexColor(bt.color);
    const tw = measurePixelText(bt.text, bt.scale);
    const bx = bt.x < 0 ? Math.max(4, Math.floor((buf.width - tw) / 2)) : Math.round(bt.x);
    const by = Math.round(bt.y);
    // Thick dark pixel outline around big title
    for (const [ox, oy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [1, 1], [2, 2]]) {
      drawPixelText(buf, bt.text, bx + ox, by + oy, shadow, bt.scale);
    }
    drawPixelText(buf, bt.text, bx, by, col, bt.scale);
  }

  // Scientific / cinematic pixel-art callouts with leader line + target dot + typewriter reveal
  for (const callout of hud.callouts) {
    if (localTime < callout.startTime || localTime > callout.endTime) continue;
    const elapsed = localTime - callout.startTime;
    const revealChars = Math.min(callout.label.length, Math.max(1, Math.floor(elapsed * 26)));
    const visibleLabel = callout.label.slice(0, revealChars);

    const targetPt = worldToScreen(callout.targetX, callout.targetY, cam, buf.width, buf.height, 1.0);
    const fullW = measurePixelText(callout.label, 1) + 10;
    const lx = Math.max(10, Math.min(buf.width - fullW - 6, Math.round(callout.labelX)));
    const ly = Math.max(36, Math.min(buf.height - 68, Math.round(callout.labelY)));

    const lineColor = parseHexColor(callout.color);
    const tw = measurePixelText(visibleLabel, 1);
    const boxX = lx - 4;
    const boxY = ly - 4;
    const boxW = tw + 9;
    const boxH = 15;

    // Crisp dark-outlined leader line
    const anchorX = Math.round(boxX + boxW / 2);
    const anchorY = ly < targetPt.y ? boxY + boxH : boxY;
    buf.drawLine(anchorX + 1, anchorY + 1, targetPt.x + 1, targetPt.y + 1, shadow);
    buf.drawLine(anchorX - 1, anchorY, targetPt.x - 1, targetPt.y, shadow);
    buf.drawLine(anchorX, anchorY, targetPt.x, targetPt.y, lineColor);

    // Target reticle dot
    buf.fillRect(targetPt.x - 2, targetPt.y - 2, 5, 5, shadow);
    buf.fillRect(targetPt.x - 1, targetPt.y - 1, 3, 3, lineColor);

    // Label plate
    buf.fillRect(boxX, boxY, boxW, boxH, bgDark);
    buf.strokeRect(boxX, boxY, boxW, boxH, lineColor);
    drawPixelText(buf, visibleLabel, lx, ly, lineColor, 1, shadow);
  }

  // Bottom safe-area subtitles with full Vietnamese diacritics support
  for (const sub of hud.subtitle) {
    if (localTime < sub.startTime || localTime > sub.endTime) continue;
    const text = sub.speaker ? `${sub.speaker}: ${sub.text}` : sub.text;
    const maxChars = Math.floor((buf.width - 30) / 6);
    const words = text.split(/\s+/);
    const lines: string[] = [];
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (candidate.length > maxChars && current) {
        lines.push(current);
        current = word;
      } else {
        current = candidate;
      }
    }
    if (current) lines.push(current);

    const lineH = 14;
    const boxH = lines.length * lineH + 12;
    const boxY = buf.height - boxH - 20;
    buf.fillRect(10, boxY, buf.width - 20, boxH, { r: 10, g: 12, b: 20, a: 220 });
    buf.strokeRect(10, boxY, buf.width - 20, boxH, { r: 120, g: 132, b: 165, a: 215 });

    lines.forEach((line, idx) => {
      const lw = measurePixelText(line, 1);
      const tx = Math.max(14, Math.floor((buf.width - lw) / 2));
      drawPixelText(buf, line, tx, boxY + 8 + idx * lineH, white, 1, shadow);
    });
  }
}

export function applyTransitionOverlay(
  buf: PixelBuffer,
  transition: TransitionConfig | undefined,
  progress: number,
  frameIndex: number
): void {
  if (!transition || progress >= 1 || transition.type === 'cut') return;
  const t = Math.max(0, Math.min(1, progress));
  const color = parseHexColor(transition.color);

  switch (transition.type) {
    case 'fade': {
      const alpha = Math.round((1 - t) * 255);
      buf.fillRect(0, 0, buf.width, buf.height, { ...color, a: alpha });
      break;
    }
    case 'flash': {
      const alpha = Math.round((1 - t) * 230);
      buf.fillRect(0, 0, buf.width, buf.height, { r: 255, g: 255, b: 255, a: alpha });
      break;
    }
    case 'wipe': {
      const wipeX = Math.round(buf.width * t);
      buf.fillRect(wipeX, 0, buf.width - wipeX, buf.height, color);
      break;
    }
    case 'split_open': {
      // Iconic horizontal microscope shutter opening from center line (like 0:03 and 0:13 in reference)
      const halfOpen = Math.round((buf.height / 2) * t);
      const midY = Math.floor(buf.height / 2);
      const topH = Math.max(0, midY - halfOpen);
      const botY = Math.min(buf.height, midY + halfOpen);
      buf.fillRect(0, 0, buf.width, topH, color);
      buf.fillRect(0, botY, buf.width, buf.height - botY, color);
      // Crisp white horizontal shutter border lines
      buf.fillRect(0, topH, buf.width, 2, { r: 240, g: 245, b: 252, a: 245 });
      buf.fillRect(0, Math.max(0, botY - 2), buf.width, 2, { r: 240, g: 245, b: 252, a: 245 });
      break;
    }
    case 'rewind_glitch': {
      const copy = new Uint8ClampedArray(buf.data);
      for (let y = 0; y < buf.height; y++) {
        const band = Math.floor(y / 6);
        const shift = Math.round((hashInt(frameIndex * 97 + band * 13) - 0.5) * 28 * (1 - t));
        const isScanline = (y % 4) === 0;
        for (let x = 0; x < buf.width; x++) {
          const sx = (x + shift + buf.width) % buf.width;
          const si = (y * buf.width + sx) * 4;
          const di = (y * buf.width + x) * 4;
          const dim = isScanline ? 0.65 : 1.0;
          buf.data[di] = Math.round(copy[si] * dim);
          buf.data[di + 1] = Math.round(copy[si + 1] * dim);
          buf.data[di + 2] = Math.round(copy[si + 2] * dim);
        }
      }
      const barH = Math.round(36 * (1 - t));
      for (let y = 0; y < barH; y++) {
        for (let x = 0; x < buf.width; x += 2) {
          const v = hashInt(frameIndex * 131 + y * 53 + x) > 0.7 ? 235 : 22;
          buf.fillRect(x, y, 2, 1, { r: v, g: v, b: v, a: 230 });
        }
      }
      break;
    }
    default:
      break;
  }
}
