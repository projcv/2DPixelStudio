import {
  drawCastShadow,
  drawShadedBezierTube,
  fillShadedPolygon,
  sampleCubicBezier,
  type ShadingContext
} from '../graphics/geometry.js';
import {
  drawDetailedPixelFace,
  drawGlazedRoofTiles,
  pixelBrushStroke
} from '../graphics/pixelCraft.js';
import { getMaterial, recolorMaterial } from '../materials/materialLibrary.js';
import { registerDomainRenderer, type DomainRenderContext } from './registry.js';

function renderAncientCourtyard(ctx: DomainRenderContext): void {
  const { buf, localTime, seed, style } = ctx;
  const w = buf.width;
  const h = buf.height;
  const sc = w / 360;

  // Warm twilight amber sky
  buf.fillDitheredGradient(
    0, 0, w, Math.round(h * 0.56),
    { r: 42, g: 34, b: 68, a: 255 },
    { r: 224, g: 138, b: 92, a: 255 },
    10
  );

  // Flickering warm lantern point light illuminating the whole stone courtyard & scholar!
  const flicker = 0.92 + Math.sin(localTime * 7.5) * 0.1;
  const lanternX = Math.round(258 * sc);
  const lanternY = Math.round(268 * sc);
  const shCtx: ShadingContext = {
    style,
    seed,
    pointLights: [
      { x: lanternX, y: lanternY, radius: Math.round(165 * sc), color: { r: 255, g: 205, b: 105, a: 255 }, intensity: 1.1 * flicker }
    ]
  };

  const stoneMat = recolorMaterial('stone', '#8a8278', '#bfb6a8', '#59524a');
  const woodMat = getMaterial('wood');
  const tileMat = recolorMaterial('stone', '#425261', '#6b8094', '#26313b');
  const fireMat = getMaterial('fire');

  // Stone courtyard ground
  const groundY = Math.round(415 * sc);
  fillShadedPolygon(buf, [
    { x: 0, y: groundY }, { x: w, y: groundY }, { x: w, y: h }, { x: 0, y: h }
  ], stoneMat, shCtx, { outline: false });
  // Perspective paving slab joints
  for (let row = 0; row < 8; row++) {
    const ry = groundY + Math.round(row * row * 4.2 * sc);
    if (ry < h) buf.fillRect(0, ry, w, 1, { r: 38, g: 34, b: 32, a: 210 });
  }

  // Classical stone archway & individual glazed pagoda roof tiles
  fillShadedPolygon(buf, [
    { x: 26 * sc, y: 175 * sc }, { x: 76 * sc, y: 175 * sc }, { x: 76 * sc, y: groundY }, { x: 26 * sc, y: groundY }
  ], stoneMat, shCtx);
  fillShadedPolygon(buf, [
    { x: 284 * sc, y: 175 * sc }, { x: 334 * sc, y: 175 * sc }, { x: 334 * sc, y: groundY }, { x: 284 * sc, y: groundY }
  ], stoneMat, shCtx);
  // Carved stone pillar bases & capitals
  for (const px of [20, 278]) {
    fillShadedPolygon(buf, [
      { x: px * sc, y: groundY - 18 * sc }, { x: (px + 62) * sc, y: groundY - 18 * sc },
      { x: (px + 62) * sc, y: groundY }, { x: px * sc, y: groundY }
    ], stoneMat, shCtx);
  }
  drawGlazedRoofTiles(buf, 6 * sc, 354 * sc, 118 * sc, 192 * sc, tileMat.base);
  // Wooden crossbeam with carved bracket trim
  fillShadedPolygon(buf, [
    { x: 24 * sc, y: 190 * sc }, { x: 336 * sc, y: 190 * sc }, { x: 336 * sc, y: 212 * sc }, { x: 24 * sc, y: 212 * sc }
  ], woodMat, shCtx);
  buf.fillRect(Math.round(28 * sc), Math.round(196 * sc), Math.round(304 * sc), Math.round(3 * sc), { r: 215, g: 168, b: 78, a: 220 });

  // Hanging glowing paper lantern (swaying gently)
  const swayX = Math.round(Math.sin(localTime * 2.1) * 4 * sc);
  buf.drawLine(lanternX, Math.round(212 * sc), lanternX + swayX, lanternY - Math.round(16 * sc), { r: 32, g: 24, b: 20, a: 255 });
  buf.fillCircle(lanternX + swayX, lanternY, Math.round(42 * sc), { r: 255, g: 195, b: 92, a: 55 });
  fillShadedPolygon(buf, [
    { x: lanternX + swayX - 12 * sc, y: lanternY - 16 * sc },
    { x: lanternX + swayX + 12 * sc, y: lanternY - 16 * sc },
    { x: lanternX + swayX + 15 * sc, y: lanternY },
    { x: lanternX + swayX + 11 * sc, y: lanternY + 18 * sc },
    { x: lanternX + swayX - 11 * sc, y: lanternY + 18 * sc },
    { x: lanternX + swayX - 15 * sc, y: lanternY }
  ], fireMat, shCtx);

  // Historically proportioned Robed Scholar standing in courtyard holding a scroll
  const sx = Math.round(165 * sc);
  const sy = Math.round(495 * sc);
  const breathe = Math.round(Math.sin(localTime * 2.5) * 1.5 * sc);
  const robeMat = recolorMaterial('fabric', '#8c3038', '#c45258', '#521820');
  const sashMat = recolorMaterial('fabric', '#d4a648', '#fae08c', '#8a621c');
  const skinMat = getMaterial('skin');
  const hairMat = getMaterial('hair');
  const metalMat = getMaterial('metal');

  drawCastShadow(buf, sx, sy + 2, Math.round(34 * sc), Math.round(7 * sc), style.lightDir.x);

  // Flowing layered historical robe silhouette with crossed silk lapel & tapered drapery folds
  fillShadedPolygon(buf, [
    { x: sx - 22 * sc, y: sy - 116 * sc + breathe },
    { x: sx + 22 * sc, y: sy - 116 * sc + breathe },
    { x: sx + 36 * sc, y: sy },
    { x: sx - 36 * sc, y: sy }
  ], robeMat, shCtx);
  // Crossed traditional collar trim & silk folds via pixelBrushStroke
  pixelBrushStroke(buf, [
    { x: sx - 14 * sc, y: sy - 115 * sc + breathe },
    { x: sx + 2 * sc, y: sy - 92 * sc + breathe },
    { x: sx + 14 * sc, y: sy - 68 * sc + breathe }
  ], 5 * sc, { r: 244, g: 224, b: 175, a: 255 });
  pixelBrushStroke(buf, [
    { x: sx + 14 * sc, y: sy - 115 * sc + breathe },
    { x: sx + 2 * sc, y: sy - 94 * sc + breathe }
  ], 4 * sc, { r: 230, g: 205, b: 155, a: 255 });
  // Vertical drapery fold lines on lower robe
  for (const fx of [-16, -4, 10, 22]) {
    pixelBrushStroke(buf, [
      { x: sx + fx * 0.65 * sc, y: sy - 52 * sc + breathe },
      { x: sx + fx * sc, y: sy - 6 * sc }
    ], 2.5 * sc, { r: 58, g: 16, b: 24, a: 220 });
  }
  // Gold embroidered sash & jade belt clasp
  fillShadedPolygon(buf, [
    { x: sx - 23 * sc, y: sy - 68 * sc + breathe },
    { x: sx + 23 * sc, y: sy - 68 * sc + breathe },
    { x: sx + 25 * sc, y: sy - 56 * sc + breathe },
    { x: sx - 25 * sc, y: sy - 56 * sc + breathe }
  ], sashMat, shCtx);
  buf.fillRect(Math.round(sx - 5 * sc), Math.round(sy - 66 * sc + breathe), Math.round(10 * sc), Math.round(8 * sc), { r: 88, g: 196, b: 158, a: 255 });
  buf.strokeRect(Math.round(sx - 5 * sc), Math.round(sy - 66 * sc + breathe), Math.round(10 * sc), Math.round(8 * sc), { r: 28, g: 18, b: 22, a: 255 });
  // Wide raised sleeve holding ancient scroll
  drawShadedBezierTube(buf, sampleCubicBezier(
    { x: sx + 16 * sc, y: sy - 106 * sc + breathe },
    { x: sx + 32 * sc, y: sy - 92 * sc + breathe },
    { x: sx + 38 * sc, y: sy - 80 * sc + breathe },
    { x: sx + 48 * sc, y: sy - 84 * sc + breathe },
    10
  ), Math.round(10 * sc), Math.round(7 * sc), robeMat, shCtx, true);

  // Ancient parchment scroll with metal end caps
  const scrollMat = getMaterial('bone');
  fillShadedPolygon(buf, [
    { x: sx + 44 * sc, y: sy - 106 * sc + breathe },
    { x: sx + 56 * sc, y: sy - 106 * sc + breathe },
    { x: sx + 56 * sc, y: sy - 64 * sc + breathe },
    { x: sx + 44 * sc, y: sy - 64 * sc + breathe }
  ], scrollMat, shCtx);
  fillShadedPolygon(buf, [
    { x: sx + 42 * sc, y: sy - 110 * sc + breathe }, { x: sx + 58 * sc, y: sy - 110 * sc + breathe },
    { x: sx + 58 * sc, y: sy - 104 * sc + breathe }, { x: sx + 42 * sc, y: sy - 104 * sc + breathe }
  ], metalMat, shCtx);

  // Handcrafted detailed pixel face (sclera, iris, catchlight, brows, mustache, goatee) + scholar cap
  drawDetailedPixelFace(buf, sx, Math.round(sy - 134 * sc + breathe), Math.round(32 * sc), Math.round(38 * sc), {
    skin: skinMat.base,
    hair: hairMat.base,
    expression: 'focused',
    mustache: true,
    beard: true
  });
  // Ornate scholar cap with golden pin
  fillShadedPolygon(buf, [
    { x: sx - 17 * sc, y: sy - 154 * sc + breathe },
    { x: sx - 10 * sc, y: sy - 172 * sc + breathe },
    { x: sx + 10 * sc, y: sy - 172 * sc + breathe },
    { x: sx + 17 * sc, y: sy - 154 * sc + breathe },
    { x: sx + 15 * sc, y: sy - 146 * sc + breathe },
    { x: sx - 15 * sc, y: sy - 146 * sc + breathe }
  ], hairMat, shCtx);
  buf.fillRect(Math.round(sx - 15 * sc), Math.round(sy - 152 * sc + breathe), Math.round(30 * sc), Math.round(3 * sc), { r: 224, g: 184, b: 82, a: 255 });
}

registerDomainRenderer('history', (ctx) => {
  renderAncientCourtyard(ctx);
});
