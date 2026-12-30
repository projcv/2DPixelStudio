import type { EvaluatedObjectState } from './interaction.js';
import { PixelBuffer, parseHexColor, shadeColor } from '../assets/pixelBuffer.js';
import { drawShadedSphere } from '../assets/pixelArtPrimitives.js';

/**
 * Iconic, unmistakable HD pixel-art object renderer.
 * Every object kind has a unique silhouette, authentic color palette,
 * internal anatomical/material detail, and 1px dark contour outline
 * so viewers immediately recognize "what is this?" without text explanation.
 */
export function renderProceduralObject(obj: EvaluatedObjectState): PixelBuffer {
  const pad = 6;
  const buf = new PixelBuffer(obj.width + pad * 2, obj.height + pad * 2);
  const base = parseHexColor(obj.color);
  const hi = shadeColor(base, 1.35);
  const dark = shadeColor(base, 0.58);
  const accent = obj.accentColor ? parseHexColor(obj.accentColor) : { r: 255, g: 242, b: 175, a: 255 };
  const outline = { r: 18, g: 14, b: 24, a: 255 };

  const w = obj.width;
  const h = obj.height;
  const cx = pad + Math.floor(w / 2);
  const cy = pad + Math.floor(h / 2);

  switch (obj.kind) {
    case 'bee': {
      // Unmistakable pixel honeybee: translucent fluttering wings, fuzzy thorax, yellow/black striped abdomen, antennae & stinger
      const yellow = { r: 248, g: 196, b: 42, a: 255 };
      const yellowHi = { r: 255, g: 235, b: 118, a: 255 };
      const stripe = { r: 34, g: 26, b: 28, a: 255 };
      const wing = { r: 220, g: 242, b: 255, a: 215 };
      const wingRim = { r: 148, g: 190, b: 222, a: 235 };

      // Translucent wings on top
      buf.fillEllipse(cx - 2, cy - Math.round(h * 0.34), Math.max(4, Math.round(w * 0.24)), Math.max(3, Math.round(h * 0.22)), wingRim);
      buf.fillEllipse(cx - 2, cy - Math.round(h * 0.34), Math.max(3, Math.round(w * 0.19)), Math.max(2, Math.round(h * 0.16)), wing);
      buf.fillEllipse(cx + 5, cy - Math.round(h * 0.28), Math.max(3, Math.round(w * 0.18)), Math.max(2, Math.round(h * 0.16)), wing);

      // Striped oval abdomen (left-center)
      const abdRx = Math.max(5, Math.round(w * 0.30));
      const abdRy = Math.max(4, Math.round(h * 0.24));
      const abdX = cx - Math.round(w * 0.12);
      const abdY = cy + 2;
      for (let dy = -abdRy; dy <= abdRy; dy++) {
        for (let dx = -abdRx; dx <= abdRx; dx++) {
          if ((dx * dx) / (abdRx * abdRx) + (dy * dy) / (abdRy * abdRy) <= 1) {
            const band = Math.floor((dx + abdRx) / Math.max(2, Math.round(abdRx * 0.42))) % 2;
            const col = band === 0 ? stripe : (dy < -1 ? yellowHi : yellow);
            buf.setPixel(abdX + dx, abdY + dy, col);
          }
        }
      }
      // Sharp stinger at tail
      buf.drawLine(abdX - abdRx, abdY + 1, abdX - abdRx - 4, abdY + 3, stripe);

      // Fuzzy amber thorax + dark head + eye + antennae (right side)
      const headX = cx + Math.round(w * 0.24);
      buf.fillCircle(cx + Math.round(w * 0.10), cy + 1, Math.max(3, Math.round(h * 0.20)), { r: 210, g: 145, b: 48, a: 255 });
      buf.fillCircle(headX, cy + 1, Math.max(3, Math.round(h * 0.17)), stripe);
      buf.fillRect(headX + 1, cy - 1, 2, 2, { r: 255, g: 255, b: 255, a: 255 }); // eye highlight
      buf.drawLine(headX + 2, cy - 2, headX + 6, cy - 6, stripe); // antenna
      buf.drawLine(headX + 3, cy - 1, headX + 7, cy - 3, stripe);
      break;
    }

    case 'stinger': {
      // Barbed chitin stinger + pulsing amber venom sac at top
      const sacCol = { r: 235, g: 175, b: 45, a: 245 };
      const sacHi = { r: 255, g: 232, b: 120, a: 255 };
      const chitin = { r: 62, g: 46, b: 42, a: 255 };
      const chitinHi = { r: 118, g: 92, b: 80, a: 255 };
      // Venom sac bulb at top
      buf.fillEllipse(cx, pad + Math.round(h * 0.18), Math.max(4, Math.round(w * 0.36)), Math.max(4, Math.round(h * 0.16)), sacCol);
      buf.fillEllipse(cx - 2, pad + Math.round(h * 0.15), Math.max(2, Math.round(w * 0.16)), Math.max(2, Math.round(h * 0.08)), sacHi);
      // Tapered needle shaft with backward barbs
      const topY = pad + Math.round(h * 0.28);
      const botY = pad + h - 1;
      for (let y = topY; y <= botY; y++) {
        const t = (y - topY) / Math.max(1, botY - topY);
        const halfW = Math.max(1, Math.round((1 - t) * (w * 0.24)));
        buf.fillRect(cx - halfW, y, halfW * 2, 1, chitin);
        if (halfW > 1) buf.setPixel(cx - halfW + 1, y, chitinHi);
        // Micro barbs along lower half
        if (t > 0.35 && t < 0.85 && (y % 5 === 0)) {
          buf.drawLine(cx - halfW, y, cx - halfW - 3, y - 2, chitin);
          buf.drawLine(cx + halfW, y, cx + halfW + 3, y - 2, chitin);
        }
      }
      break;
    }

    case 'venom_drop': {
      // Glowing toxic amber-emerald droplet with bright specular highlight
      const r = Math.max(3, Math.floor(Math.min(w, h) * 0.38));
      const dropY = cy + 2;
      for (let dy = -r - 3; dy <= r; dy++) {
        const span = dy < 0 ? Math.max(1, Math.round(r * (1 + dy / (r + 3)))) : Math.round(Math.sqrt(Math.max(0, r * r - dy * dy)));
        for (let dx = -span; dx <= span; dx++) {
          const isCore = dx * dx + dy * dy < (r * 0.55) * (r * 0.55);
          buf.setPixel(cx + dx, dropY + dy, isCore ? hi : base);
        }
      }
      buf.fillRect(cx - Math.max(1, Math.floor(r * 0.35)), dropY - 1, 2, 2, { r: 255, g: 255, b: 225, a: 255 });
      break;
    }

    case 'rbc': {
      // Unmistakable biconcave Red Blood Cell (crimson outer ring + pale concave dimple)
      const rx = Math.max(4, Math.floor(w * 0.46));
      const ry = Math.max(3, Math.floor(h * 0.36));
      buf.fillEllipse(cx, cy, rx, ry, { r: 205, g: 32, b: 44, a: 255 });
      buf.fillEllipse(cx - 1, cy - 1, Math.max(2, rx - 2), Math.max(2, ry - 1), { r: 235, g: 64, b: 72, a: 255 });
      // Concave dimple in center
      buf.fillEllipse(cx, cy, Math.max(2, Math.floor(rx * 0.48)), Math.max(1, Math.floor(ry * 0.45)), { r: 148, g: 20, b: 30, a: 255 });
      buf.setPixel(cx - Math.floor(rx * 0.45), cy - Math.floor(ry * 0.45), { r: 255, g: 165, b: 170, a: 255 });
      break;
    }

    case 'platelet': {
      // Spiky star-like pale-lavender clotting platelet with tiny pseudopod tendrils
      const r = Math.max(3, Math.floor(Math.min(w, h) * 0.28));
      const pCol = { r: 230, g: 220, b: 252, a: 255 };
      const pCore = { r: 175, g: 152, b: 225, a: 255 };
      for (let a = 0; a < 6; a++) {
        const ang = (a / 6) * Math.PI * 2 + 0.3;
        buf.drawLine(cx, cy, cx + Math.round(Math.cos(ang) * (r + 4)), cy + Math.round(Math.sin(ang) * (r + 4)), pCol);
      }
      buf.fillCircle(cx, cy, r, pCol);
      buf.fillCircle(cx, cy, Math.max(1, r - 2), pCore);
      break;
    }

    case 'macrophage':
    case 'cell': {
      // Large ruffled cream-gold immune macrophage with distinct lobed purple nucleus & pseudopods
      const r = Math.max(5, Math.floor(Math.min(w, h) * 0.38));
      for (let a = 0; a < 9; a++) {
        const ang = (a / 9) * Math.PI * 2;
        const dist = r * (a % 2 === 0 ? 0.72 : 0.55);
        buf.fillCircle(cx + Math.round(Math.cos(ang) * dist), cy + Math.round(Math.sin(ang) * dist), Math.max(2, Math.floor(r * 0.44)), base);
      }
      buf.fillCircle(cx, cy, r, base);
      buf.fillCircle(cx - 1, cy - 1, Math.max(3, Math.floor(r * 0.76)), hi);
      // Kidney/lobed purple-violet nucleus
      buf.fillCircle(cx - 2, cy, Math.max(2, Math.floor(r * 0.38)), accent);
      buf.fillCircle(cx + 2, cy + 1, Math.max(2, Math.floor(r * 0.34)), accent);
      buf.setPixel(cx - 2, cy - 1, { r: 255, g: 245, b: 255, a: 255 });
      break;
    }

    case 'fibroblast': {
      // Elongated spindle-shaped teal collagen-building repair cell
      const rx = Math.max(6, Math.floor(w * 0.48));
      const ry = Math.max(3, Math.floor(h * 0.24));
      buf.fillEllipse(cx, cy, rx, ry, base);
      buf.fillEllipse(cx, cy - 1, Math.max(3, rx - 3), Math.max(2, ry - 1), hi);
      buf.fillEllipse(cx, cy, Math.max(2, Math.floor(rx * 0.32)), Math.max(2, Math.floor(ry * 0.65)), accent);
      break;
    }

    case 'water_drop': {
      const r = Math.max(3, Math.floor(Math.min(w, h) * 0.38));
      const dropY = cy + 2;
      for (let dy = -r - 3; dy <= r; dy++) {
        const span = dy < 0 ? Math.max(1, Math.round(r * (1 + dy / (r + 3)))) : Math.round(Math.sqrt(Math.max(0, r * r - dy * dy)));
        for (let dx = -span; dx <= span; dx++) {
          buf.setPixel(cx + dx, dropY + dy, dx < 0 && dy < 1 ? { r: 165, g: 230, b: 255, a: 245 } : { r: 72, g: 175, b: 235, a: 235 });
        }
      }
      buf.fillRect(cx - 2, dropY - 1, 2, 2, { r: 255, g: 255, b: 255, a: 255 });
      break;
    }

    case 'flower': {
      // Distinct pixel daisy/blossom with stem, green leaves, 5 petals & golden pollen center
      const stem = { r: 58, g: 128, b: 52, a: 255 };
      buf.fillRect(cx - 1, cy + 2, 2, Math.max(4, Math.floor(h * 0.45)), stem);
      buf.fillEllipse(cx - 4, cy + Math.floor(h * 0.28), 3, 2, { r: 88, g: 165, b: 68, a: 255 });
      buf.fillEllipse(cx + 4, cy + Math.floor(h * 0.22), 3, 2, { r: 88, g: 165, b: 68, a: 255 });
      const pr = Math.max(3, Math.floor(w * 0.22));
      for (let a = 0; a < 5; a++) {
        const ang = (a / 5) * Math.PI * 2 - Math.PI / 2;
        buf.fillCircle(cx + Math.round(Math.cos(ang) * (pr + 1)), cy - 2 + Math.round(Math.sin(ang) * (pr + 1)), pr, base);
      }
      buf.fillCircle(cx, cy - 2, Math.max(2, pr - 1), accent);
      break;
    }

    case 'bullet': {
      // Sleek pointed copper-jacketed bullet with brass base, specular gleam & shockwave rim
      const copper = { r: 222, g: 138, b: 64, a: 255 };
      const copperHi = { r: 255, g: 214, b: 142, a: 255 };
      const copperDark = { r: 142, g: 72, b: 30, a: 255 };
      const brass = { r: 235, g: 198, b: 84, a: 255 };
      const bodyH = Math.max(6, Math.round(h * 0.72));
      const topY = cy - Math.floor(bodyH / 2);
      const bodyLen = Math.round(w * 0.62);
      // Brass rear casing collar
      buf.fillRect(pad, topY, Math.max(3, Math.round(w * 0.2)), bodyH, brass);
      // Copper cylindrical jacket
      buf.fillRect(pad + Math.round(w * 0.2), topY, bodyLen - Math.round(w * 0.2), bodyH, copper);
      buf.fillRect(pad + 2, topY + 1, bodyLen - 2, 2, copperHi);
      buf.fillRect(pad + 2, topY + bodyH - 2, bodyLen - 2, 2, copperDark);
      // Pointed ogive nose cone (right side)
      const noseStart = pad + bodyLen;
      const noseLen = Math.max(4, w - bodyLen);
      for (let dx = 0; dx < noseLen; dx++) {
        const t = dx / noseLen;
        const halfH = Math.max(1, Math.round((bodyH / 2) * Math.sqrt(Math.max(0, 1 - t * t))));
        buf.fillRect(noseStart + dx, cy - halfH, 1, halfH * 2, t > 0.65 ? copperHi : copper);
        if (halfH > 1) buf.setPixel(noseStart + dx, cy - halfH + 1, copperHi);
        buf.setPixel(noseStart + dx, cy + halfH - 1, copperDark);
      }
      break;
    }

    case 'forceps': {
      // Twin-pronged sleek metallic surgical tweezers
      const steel = { r: 195, g: 208, b: 220, a: 255 };
      const steelDark = { r: 108, g: 120, b: 135, a: 255 };
      buf.drawLine(cx - 2, pad, cx - Math.floor(w * 0.34), pad + h - 3, steel);
      buf.drawLine(cx - 1, pad, cx - Math.floor(w * 0.34) + 1, pad + h - 3, steelDark);
      buf.drawLine(cx + 2, pad, cx + Math.floor(w * 0.34), pad + h - 3, steel);
      buf.drawLine(cx + 1, pad, cx + Math.floor(w * 0.34) - 1, pad + h - 3, steelDark);
      break;
    }

    case 'ball':
    case 'pellet': {
      const r = Math.max(3, Math.floor(Math.min(w, h) / 2));
      drawShadedSphere(buf, cx, cy, r, base, hi, dark, outline);
      buf.fillRect(cx - Math.max(1, Math.floor(r * 0.4)), cy - Math.max(1, Math.floor(r * 0.4)), 2, 2, { r: 255, g: 255, b: 255, a: 255 });
      return buf;
    }

    case 'lantern': {
      buf.fillRect(cx - 2, pad, 4, 2, dark);
      buf.fillRect(pad + 1, pad + 2, w - 2, 3, dark);
      buf.fillRect(pad + 2, pad + 5, w - 4, h - 8, { r: 255, g: 215, b: 105, a: 245 });
      buf.fillRect(pad + 4, pad + 6, Math.max(2, w - 8), Math.max(3, h - 10), { r: 255, g: 252, b: 225, a: 255 });
      buf.fillRect(pad + 2, pad + 5, 1, h - 8, dark);
      buf.fillRect(pad + w - 3, pad + 5, 1, h - 8, dark);
      buf.fillRect(pad + 1, pad + h - 3, w - 2, 3, dark);
      break;
    }

    case 'weapon':
    case 'tool': {
      const barrelH = Math.max(5, Math.floor(h * 0.42));
      const barrelY = pad + Math.floor(h * 0.22);
      buf.fillRect(pad, barrelY, w, barrelH, base);
      buf.fillRect(pad, barrelY, w, 2, hi);
      buf.fillRect(pad, barrelY + barrelH - 2, w, 2, dark);
      const gripX = pad + Math.floor(w * 0.48);
      const gripW = Math.floor(w * 0.36);
      buf.fillRect(gripX, barrelY + barrelH - 1, gripW, Math.max(4, Math.floor(h * 0.34)), accent);
      break;
    }

    case 'crate':
    default: {
      buf.fillRect(pad, pad, w, h, base);
      buf.strokeRect(pad, pad, w, h, dark);
      buf.drawLine(pad + 2, pad + 2, pad + w - 3, pad + h - 3, dark);
      buf.fillRect(pad + 1, pad + 1, w - 2, 2, hi);
      break;
    }
  }

  buf.applyPixelOutline(outline);
  return buf;
}
