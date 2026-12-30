import { PixelBuffer, type RGBA } from '../assets/pixelBuffer.js';

// Crisp 5x7 pixel bitmap font with full Vietnamese diacritic overlay support
const GLYPHS: Record<string, string[]> = {
  'A': ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  'B': ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  'C': ['01111', '10000', '10000', '10000', '10000', '10000', '01111'],
  'D': ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  'Đ': ['11110', '10001', '10001', '11101', '10001', '10001', '11110'],
  'E': ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  'F': ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  'G': ['01111', '10000', '10000', '10111', '10001', '10001', '01110'],
  'H': ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  'I': ['11111', '00100', '00100', '00100', '00100', '00100', '11111'],
  'J': ['00111', '00010', '00010', '00010', '10010', '10010', '01100'],
  'K': ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  'L': ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  'M': ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  'N': ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  'O': ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  'P': ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  'Q': ['01110', '10001', '10001', '10001', '10101', '10010', '01101'],
  'R': ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  'S': ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  'T': ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  'U': ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  'V': ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  'W': ['10001', '10001', '10001', '10101', '10101', '11011', '10001'],
  'X': ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
  'Y': ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
  'Z': ['11111', '00001', '00010', '00100', '01000', '10000', '11111'],
  '0': ['01110', '10011', '10101', '10101', '11001', '10001', '01110'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00110', '01000', '10000', '11111'],
  '3': ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  '6': ['01110', '10000', '11110', '10001', '10001', '10001', '01110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  '9': ['01110', '10001', '10001', '01111', '00001', '00010', '01100'],
  ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000'],
  '-': ['00000', '00000', '00000', '11111', '00000', '00000', '00000'],
  '.': ['00000', '00000', '00000', '00000', '00000', '01100', '01100'],
  ',': ['00000', '00000', '00000', '00000', '00100', '00100', '01000'],
  ':': ['00000', '00100', '00100', '00000', '00100', '00100', '00000'],
  '!': ['00100', '00100', '00100', '00100', '00100', '00000', '00100'],
  '?': ['01110', '10001', '00010', '00100', '00100', '00000', '00100'],
  '>': ['10000', '11000', '11100', '11110', '11100', '11000', '10000'],
  '<': ['00001', '00011', '00111', '01111', '00111', '00011', '00001'],
  '/': ['00001', '00010', '00100', '00100', '01000', '10000', '00000']
};

interface ParsedChar {
  base: string;
  marks: string[]; // combining Unicode marks (acute, grave, circumflex, breve, hook, tilde, dotBelow, horn)
}

function parseVietnameseUpper(text: string): ParsedChar[] {
  const replaced = text.replace(/▶/g, '>').replace(/◀/g, '<').toUpperCase();
  const result: ParsedChar[] = [];
  for (const ch of replaced) {
    if (ch === 'Đ') {
      result.push({ base: 'Đ', marks: [] });
      continue;
    }
    const nfd = ch.normalize('NFD');
    const base = nfd[0] ?? ' ';
    const marks = Array.from(nfd.slice(1));
    result.push({ base, marks });
  }
  return result;
}

function drawDiacritic(
  buf: PixelBuffer,
  marks: string[],
  x: number,
  y: number,
  color: RGBA,
  scale: number
): void {
  const put = (dx: number, dy: number) => buf.fillRect(x + dx * scale, y + dy * scale, scale, scale, color);
  let hasShapeAbove = false;
  for (const m of marks) {
    const code = m.charCodeAt(0);
    if (code === 0x0302) { // circumflex ^
      put(1, -2); put(2, -3); put(3, -2);
      hasShapeAbove = true;
    } else if (code === 0x0306) { // breve ˘
      put(1, -3); put(2, -2); put(3, -3);
      hasShapeAbove = true;
    } else if (code === 0x031b) { // horn (Ơ, Ư)
      put(4, -1); put(5, -2);
    } else if (code === 0x0323) { // dot below .
      put(2, 8);
    }
  }
  const toneShift = hasShapeAbove ? -2 : 0;
  for (const m of marks) {
    const code = m.charCodeAt(0);
    if (code === 0x0301) { // acute ´
      put(2, -2 + toneShift); put(3, -3 + toneShift);
    } else if (code === 0x0300) { // grave `
      put(2, -2 + toneShift); put(1, -3 + toneShift);
    } else if (code === 0x0309) { // hook above ̉
      put(2, -3 + toneShift); put(3, -3 + toneShift); put(2, -2 + toneShift);
    } else if (code === 0x0303) { // tilde ~
      put(1, -2 + toneShift); put(2, -3 + toneShift); put(3, -2 + toneShift);
    }
  }
}

export function measurePixelText(text: string, scale = 1): number {
  const chars = parseVietnameseUpper(text);
  return Math.max(0, chars.length * 6 * scale - scale);
}

export function drawPixelText(
  buf: PixelBuffer,
  text: string,
  x: number,
  y: number,
  color: RGBA,
  scale = 1,
  shadowColor?: RGBA
): void {
  const chars = parseVietnameseUpper(text);
  let cursorX = Math.floor(x);
  const startY = Math.floor(y);

  for (const { base, marks } of chars) {
    const glyph = GLYPHS[base] ?? GLYPHS[' '];
    for (let row = 0; row < glyph.length; row++) {
      const bits = glyph[row];
      for (let col = 0; col < bits.length; col++) {
        if (bits[col] === '1') {
          if (shadowColor) {
            buf.fillRect(cursorX + col * scale + 1, startY + row * scale + 1, scale, scale, shadowColor);
          }
          buf.fillRect(cursorX + col * scale, startY + row * scale, scale, scale, color);
        }
      }
    }
    if (marks.length > 0) {
      if (shadowColor) drawDiacritic(buf, marks, cursorX + 1, startY + 1, shadowColor, scale);
      drawDiacritic(buf, marks, cursorX, startY, color, scale);
    }
    cursorX += 6 * scale;
  }
}
