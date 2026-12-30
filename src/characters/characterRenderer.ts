import type { CharacterDefinition } from '../scene/schema.js';
import type { EvaluatedCharacterPose } from '../animation/stateMachine.js';
import { PixelBuffer, parseHexColor, shadeColor } from '../assets/pixelBuffer.js';

/**
 * High-detail HD pixel-art character renderer with anatomical taper,
 * 4-tone directional shading, jacket lapels/collar/belt, layered hair,
 * catchlight eyes, and crisp 1px dark contour outline.
 */
export function renderProceduralCharacter(
  def: CharacterDefinition,
  pose: EvaluatedCharacterPose
): PixelBuffer {
  const w = Math.max(36, def.proportions.width);
  const h = Math.max(72, def.proportions.height);
  const pad = 12;
  const buf = new PixelBuffer(w + pad * 2, h + pad * 2);

  const skin = parseHexColor(def.palette.skin);
  const skinHi = shadeColor(skin, 1.12);
  const skinMid = def.palette.skinShadow ? parseHexColor(def.palette.skinShadow) : shadeColor(skin, 0.84);
  const skinDeep = shadeColor(skinMid, 0.8);

  const hair = parseHexColor(def.palette.hair);
  const hairHi = shadeColor(hair, 1.32);
  const hairDark = shadeColor(hair, 0.72);

  const primary = parseHexColor(def.palette.outfitPrimary);
  const primaryHi = shadeColor(primary, 1.22);
  const primaryDark = shadeColor(primary, 0.74);

  const secondary = parseHexColor(def.palette.outfitSecondary);
  const secondaryHi = shadeColor(secondary, 1.18);
  const secondaryDark = shadeColor(secondary, 0.72);

  const accent = def.palette.accent ? parseHexColor(def.palette.accent) : { r: 244, g: 204, b: 102, a: 255 };
  const outline = parseHexColor(def.palette.outline);
  const boot = { r: 42, g: 34, b: 38, a: 255 };
  const bootHi = { r: 78, g: 64, b: 70, a: 255 };

  const cx = Math.floor(buf.width / 2);
  const headH = Math.max(14, Math.round(h * def.proportions.headRatio));
  const headW = Math.max(13, Math.round(headH * 0.88));
  const neckH = 3;
  const torsoH = Math.round(h * 0.35);
  const torsoW = Math.round(w * 0.60);
  const legH = Math.max(16, h - headH - neckH - torsoH);
  const legW = Math.max(6, Math.floor(torsoW * 0.36));

  const topY = pad;
  const headX = cx - Math.floor(headW / 2);
  const torsoY = topY + headH + neckH;
  const torsoX = cx - Math.floor(torsoW / 2);
  const legY = torsoY + torsoH;

  // Back arm (left) rendered behind torso
  const armLen = Math.max(14, Math.round(torsoH * 0.92));
  const armW = Math.max(5, Math.round(torsoW * 0.24));
  const lDx = Math.round(Math.sin(pose.armAngleL) * armLen);
  const lDy = Math.round(Math.cos(pose.armAngleL) * armLen);
  for (let i = 0; i <= armLen; i++) {
    const t = i / armLen;
    const ax = Math.round(torsoX - 2 + lDx * t);
    const ay = Math.round(torsoY + 3 + lDy * t);
    const isHand = i > armLen - 5;
    buf.fillRect(ax, ay, armW, armW, isHand ? skinMid : primaryDark);
    if (!isHand) buf.fillRect(ax, ay, 1, armW, primary);
  }

  // Legs with knee shading & boots
  const stridePx = Math.round(pose.legStride * 6);
  const leftLegX = cx - legW - 1 - Math.max(0, stridePx);
  const rightLegX = cx + 1 + Math.max(0, -stridePx);

  // Back leg
  buf.fillRect(leftLegX, legY, legW, legH - 5, secondaryDark);
  buf.fillRect(leftLegX + 1, legY, Math.max(2, legW - 3), legH - 6, secondary);
  buf.fillRect(leftLegX - 1, legY + legH - 6, legW + 3, 6, boot);
  buf.fillRect(leftLegX, legY + legH - 5, legW - 1, 2, bootHi);

  // Front leg
  buf.fillRect(rightLegX, legY, legW, legH - 5, secondary);
  buf.fillRect(rightLegX + 1, legY, 2, legH - 6, secondaryHi);
  buf.fillRect(rightLegX + legW - 2, legY, 2, legH - 5, secondaryDark);
  buf.fillRect(rightLegX - 1, legY + legH - 6, legW + 3, 6, boot);
  buf.fillRect(rightLegX, legY + legH - 5, legW, 2, bootHi);

  // Tapered jacket torso with 3-tone shading, collar & belt buckle
  buf.fillRect(torsoX - 1, torsoY, torsoW + 2, 5, primary); // shoulders
  buf.fillRect(torsoX, torsoY + 4, torsoW, torsoH - 4, primary);
  buf.fillRect(torsoX, torsoY + 1, 3, torsoH - 3, primaryHi); // left rim highlight
  buf.fillRect(torsoX + torsoW - 4, torsoY + 1, 4, torsoH - 2, primaryDark); // right shadow
  // Jacket center placket & collar
  buf.fillRect(cx - 1, torsoY + 3, 2, torsoH - 7, primaryDark);
  buf.fillRect(cx - 4, torsoY, 8, 3, shadeColor(primary, 1.3));
  // Belt + buckle
  buf.fillRect(torsoX, torsoY + torsoH - 4, torsoW, 3, { r: 48, g: 36, b: 32, a: 255 });
  buf.fillRect(cx - 2, torsoY + torsoH - 4, 4, 3, accent);

  // Neck
  buf.fillRect(cx - 3, topY + headH - 1, 6, neckH + 2, skinMid);
  buf.fillRect(cx - 2, topY + headH, 3, neckH, skin);

  // Sculpted head (rounded jawline & 3-tone skin shading)
  buf.fillRect(headX + 1, topY, headW - 2, headH, skin);
  buf.fillRect(headX, topY + 2, headW, headH - 4, skin);
  buf.fillRect(headX + 2, topY + 2, 3, headH - 5, skinHi);
  buf.fillRect(headX + headW - 3, topY + 2, 3, headH - 4, skinMid);
  buf.fillRect(headX + 2, topY + headH - 2, headW - 4, 2, skinDeep);

  // Layered hair with silhouette & specular band
  if (def.hairStyle === 'cap' || def.hairStyle === 'helmet') {
    buf.fillRect(headX - 1, topY - 3, headW + 2, Math.round(headH * 0.44), hair);
    buf.fillRect(headX + 1, topY - 2, Math.round(headW * 0.55), 3, hairHi);
    buf.fillRect(headX + 2, topY + Math.round(headH * 0.28), headW + 5, 3, hairDark);
  } else if (def.hairStyle === 'long') {
    buf.fillRect(headX - 3, topY - 2, headW + 6, Math.round(headH * 0.46), hair);
    buf.fillRect(headX - 3, topY + 3, 5, headH + 12, hairDark);
    buf.fillRect(headX - 2, topY + 4, 2, headH + 10, hair);
    buf.fillRect(headX + headW - 1, topY + 3, 4, headH + 9, hair);
    buf.fillRect(headX + 1, topY - 1, Math.round(headW * 0.6), 2, hairHi);
  } else {
    buf.fillRect(headX - 1, topY - 3, headW + 2, Math.round(headH * 0.40), hair);
    buf.fillRect(headX - 2, topY + 1, 3, Math.round(headH * 0.35), hairDark);
    buf.fillRect(headX + 2, topY - 2, Math.round(headW * 0.5), 2, hairHi);
    buf.fillRect(headX + 2, topY + Math.round(headH * 0.28), headW - 3, 2, hairDark);
  }

  // Expressive eyes with sclera, iris, catchlight, and brow
  const eyeY = topY + Math.round(headH * 0.46);
  const eyeX1 = headX + Math.round(headW * 0.34);
  const eyeX2 = headX + Math.round(headW * 0.70);
  const eyeWhite = { r: 248, g: 248, b: 252, a: 255 };
  const iris = { r: 30, g: 36, b: 56, a: 255 };

  if (pose.expression === 'pain') {
    buf.drawLine(eyeX1 - 1, eyeY, eyeX1 + 2, eyeY + 2, iris);
    buf.drawLine(eyeX2 - 1, eyeY + 2, eyeX2 + 2, eyeY, iris);
  } else {
    buf.fillRect(eyeX1, eyeY, 3, 3, eyeWhite);
    buf.fillRect(eyeX1 + 1, eyeY + 1, 2, 2, iris);
    buf.setPixel(eyeX1 + 1, eyeY, eyeWhite);

    buf.fillRect(eyeX2, eyeY, 3, 3, eyeWhite);
    buf.fillRect(eyeX2 + 1, eyeY + 1, 2, 2, iris);
    buf.setPixel(eyeX2 + 1, eyeY, eyeWhite);
  }

  if (pose.expression === 'angry' || pose.expression === 'focused') {
    buf.fillRect(eyeX1 - 1, eyeY - 2, 4, 1, hairDark);
    buf.fillRect(eyeX2 - 1, eyeY - 2, 4, 1, hairDark);
  } else {
    buf.fillRect(eyeX1, eyeY - 2, 3, 1, hairDark);
    buf.fillRect(eyeX2, eyeY - 2, 3, 1, hairDark);
  }

  // Subtle nose & mouth
  buf.setPixel(headX + Math.round(headW * 0.58), eyeY + 4, skinMid);
  const mouthY = topY + Math.round(headH * 0.78);
  const mouthX = headX + Math.round(headW * 0.48);
  if (pose.mouthOpen > 0 || pose.expression === 'surprised' || pose.expression === 'speaking') {
    buf.fillRect(mouthX, mouthY, 4, 3, { r: 128, g: 34, b: 48, a: 255 });
    buf.fillRect(mouthX + 1, mouthY, 2, 1, eyeWhite);
  } else if (pose.expression === 'happy') {
    buf.fillRect(mouthX, mouthY, 4, 1, { r: 162, g: 64, b: 70, a: 255 });
    buf.setPixel(mouthX + 4, mouthY - 1, { r: 162, g: 64, b: 70, a: 255 });
  } else {
    buf.fillRect(mouthX, mouthY, 4, 1, skinDeep);
  }

  // Front arm (right) rendered in front of torso
  const rDx = Math.round(Math.sin(pose.armAngleR) * armLen);
  const rDy = Math.round(Math.cos(pose.armAngleR) * armLen);
  for (let i = 0; i <= armLen; i++) {
    const t = i / armLen;
    const ax = Math.round(torsoX + torsoW - 2 + rDx * t);
    const ay = Math.round(torsoY + 3 + rDy * t);
    const isHand = i > armLen - 5;
    buf.fillRect(ax, ay, armW, armW, isHand ? skin : primary);
    if (!isHand) {
      buf.fillRect(ax, ay, 1, armW, primaryHi);
      buf.fillRect(ax + armW - 1, ay, 1, armW, primaryDark);
    }
  }

  // Crisp 1px pixel-art outer contour
  buf.applyPixelOutline(outline);
  return buf;
}
