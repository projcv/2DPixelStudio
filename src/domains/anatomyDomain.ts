import {
  drawCastShadow,
  drawShadedBezierTube,
  fillShadedPolygon,
  sampleCubicBezier,
  type Point2D,
  type ShadingContext
} from '../graphics/geometry.js';
import { getMaterial, recolorMaterial } from '../materials/materialLibrary.js';
import { registerDomainRenderer, type DomainRenderContext } from './registry.js';

function drawGridBg(ctx: DomainRenderContext): void {
  const { buf } = ctx;
  buf.clear({ r: 16, g: 20, b: 27, a: 255 });
  for (let x = 0; x < buf.width; x += 18) buf.fillRect(x, 0, 1, buf.height, { r: 26, g: 33, b: 43, a: 255 });
  for (let y = 0; y < buf.height; y += 18) buf.fillRect(0, y, buf.width, 1, { r: 26, g: 33, b: 43, a: 255 });
}

function renderFootNervousSystem(ctx: DomainRenderContext): void {
  const { buf, localTime, seed, style } = ctx;
  const w = buf.width;
  const h = buf.height;
  const sc = w / 180; // resolution-independent scale
  const shCtx: ShadingContext = { style, seed };

  drawGridBg(ctx);

  // Perspective wooden plank floor using universal 'wood' material
  const woodMat = getMaterial('wood');
  const floorY = Math.round(248 * sc);
  for (let row = 0; row < 6; row++) {
    const y0 = floorY + Math.round(row * 14 * sc);
    const y1 = y0 + Math.round(13 * sc);
    fillShadedPolygon(buf, [
      { x: 0, y: y0 }, { x: w, y: y0 }, { x: w, y: y1 }, { x: 0, y: y1 }
    ], woodMat, { ...shCtx, seed: seed + row * 19 }, { outline: false });
    buf.fillRect(0, y0, w, 1, { r: 42, g: 24, b: 14, a: 255 });
  }

  // Molded plastic hazard block on floor using 'plastic' material
  const plasticMat = getMaterial('plastic');
  const bx = Math.round(62 * sc);
  const by = floorY - Math.round(12 * sc);
  drawCastShadow(buf, bx + Math.round(18 * sc), floorY + 2, Math.round(20 * sc), Math.round(3 * sc), style.lightDir.x);
  fillShadedPolygon(buf, [
    { x: bx, y: by },
    { x: bx + 34 * sc, y: by },
    { x: bx + 34 * sc, y: floorY },
    { x: bx, y: floorY }
  ], plasticMat, shCtx);
  for (let i = 0; i < 3; i++) {
    const sx = bx + (4 + i * 10) * sc;
    fillShadedPolygon(buf, [
      { x: sx, y: by - 4 * sc },
      { x: sx + 7 * sc, y: by - 4 * sc },
      { x: sx + 7 * sc, y: by },
      { x: sx, y: by }
    ], plasticMat, shCtx);
  }

  // Organic Bézier anatomical human foot + calf using 'skin', 'bone', 'muscle', and 'fabric' materials
  const liftY = Math.round((Math.sin(localTime * 2.2) * 8 + 16) * sc);
  const skinMat = getMaterial('skin');
  const fabricMat = getMaterial('fabric');

  // Pant cuff
  fillShadedPolygon(buf, [
    { x: 118 * sc, y: -4 * sc + liftY },
    { x: 178 * sc, y: -4 * sc + liftY },
    { x: 178 * sc, y: 34 * sc + liftY },
    { x: 116 * sc, y: 34 * sc + liftY }
  ], fabricMat, shCtx);

  // Sculpted leg & foot silhouette via cubic Bézier contour
  const contour: Point2D[] = [
    ...sampleCubicBezier(
      { x: 122 * sc, y: 32 * sc + liftY },
      { x: 116 * sc, y: 86 * sc + liftY },
      { x: 108 * sc, y: 122 * sc + liftY },
      { x: 86 * sc, y: 138 * sc + liftY },
      18
    ),
    ...sampleCubicBezier(
      { x: 86 * sc, y: 138 * sc + liftY },
      { x: 56 * sc, y: 146 * sc + liftY },
      { x: 34 * sc, y: 152 * sc + liftY },
      { x: 38 * sc, y: 168 * sc + liftY },
      14
    ),
    ...sampleCubicBezier(
      { x: 38 * sc, y: 168 * sc + liftY },
      { x: 64 * sc, y: 174 * sc + liftY },
      { x: 106 * sc, y: 166 * sc + liftY },
      { x: 136 * sc, y: 184 * sc + liftY },
      16
    ),
    ...sampleCubicBezier(
      { x: 136 * sc, y: 184 * sc + liftY },
      { x: 166 * sc, y: 186 * sc + liftY },
      { x: 172 * sc, y: 142 * sc + liftY },
      { x: 168 * sc, y: 32 * sc + liftY },
      18
    )
  ];
  fillShadedPolygon(buf, contour, skinMat, shCtx);

  // Internal anatomical cutaway window showing tibia/tarsal bone + tibial nerve!
  const boneMat = getMaterial('bone');
  const muscleMat = getMaterial('muscle');
  const boneCurve = sampleCubicBezier(
    { x: 145 * sc, y: 42 * sc + liftY },
    { x: 140 * sc, y: 105 * sc + liftY },
    { x: 136 * sc, y: 145 * sc + liftY },
    { x: 70 * sc, y: 160 * sc + liftY },
    20
  );
  drawShadedBezierTube(buf, boneCurve, Math.round(7 * sc), Math.round(3.5 * sc), boneMat, shCtx, true);

  // Subtle muscle tendon along heel
  const muscleCurve = sampleCubicBezier(
    { x: 156 * sc, y: 45 * sc + liftY },
    { x: 156 * sc, y: 108 * sc + liftY },
    { x: 154 * sc, y: 148 * sc + liftY },
    { x: 144 * sc, y: 172 * sc + liftY },
    14
  );
  drawShadedBezierTube(buf, muscleCurve, Math.round(4 * sc), Math.round(3 * sc), muscleMat, shCtx, false);

  // Glowing golden tibial nerve highway + travelling action-potential impulse!
  const nerveMat = recolorMaterial('fire', '#ffe066', '#ffffff', '#e09e28');
  const nerveCurve = sampleCubicBezier(
    { x: 56 * sc, y: 164 * sc + liftY },
    { x: 104 * sc, y: 156 * sc + liftY },
    { x: 132 * sc, y: 120 * sc + liftY },
    { x: 136 * sc, y: 36 * sc + liftY },
    28
  );
  drawShadedBezierTube(buf, nerveCurve, Math.max(1, Math.round(1.6 * sc)), Math.max(1, Math.round(1.6 * sc)), nerveMat, shCtx, false);

  // Travelling luminous pain impulse orb along the nerve
  const pulseIdx = Math.floor(((localTime * 0.75) % 1) * (nerveCurve.length - 1));
  const pt = nerveCurve[pulseIdx];
  buf.fillCircle(pt.x, pt.y, Math.round(8 * sc), { r: 255, g: 215, b: 80, a: 90 });
  buf.fillCircle(pt.x, pt.y, Math.round(4 * sc), { r: 255, g: 245, b: 140, a: 255 });
  buf.fillCircle(pt.x, pt.y, Math.max(1, Math.round(2 * sc)), { r: 255, g: 255, b: 255, a: 255 });
}

registerDomainRenderer('anatomy', (ctx) => {
  renderFootNervousSystem(ctx);
});
