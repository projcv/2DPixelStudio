import {
  drawShadedBezierTube,
  fillShadedPolygon,
  sampleCubicBezier,
  type Point2D,
  type ShadingContext
} from '../graphics/geometry.js';
import { getMaterial, recolorMaterial } from '../materials/materialLibrary.js';
import { registerDomainRenderer, type DomainRenderContext } from './registry.js';

function drawPolygonCircle(cx: number, cy: number, rx: number, ry: number, steps = 24, wobble = 0, phase = 0): Point2D[] {
  const pts: Point2D[] = [];
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const mod = 1 + Math.sin(a * 5 + phase) * wobble;
    pts.push({ x: cx + Math.cos(a) * rx * mod, y: cy + Math.sin(a) * ry * mod });
  }
  return pts;
}

function renderEukaryoticCell(ctx: DomainRenderContext): void {
  const { buf, localTime, seed, style } = ctx;
  const w = buf.width;
  const h = buf.height;
  const sc = w / 360;
  const cx = Math.round(w / 2);
  const cy = Math.round(h / 2);

  // Deep microscope aqueous fluid backdrop
  buf.fillDitheredGradient(
    0, 0, w, h,
    { r: 10, g: 22, b: 36, a: 255 },
    { r: 18, g: 44, b: 64, a: 255 },
    8
  );

  const shCtx: ShadingContext = {
    style,
    seed,
    pointLights: [
      { x: cx - 30 * sc, y: cy - 40 * sc, radius: 180 * sc, color: { r: 140, g: 235, b: 255, a: 255 }, intensity: 0.7 }
    ]
  };

  // 1. Translucent Plasma Membrane + Cytoplasm ('glass' + 'water')
  const membraneMat = recolorMaterial('glass', '#66c9e0', '#d8faff', '#2a7896');
  const cytoMat = recolorMaterial('water', '#2b708c', '#58adc9', '#19455c');
  fillShadedPolygon(buf, drawPolygonCircle(cx, cy, 142 * sc, 178 * sc, 36, 0.035, localTime * 0.8), membraneMat, shCtx);
  fillShadedPolygon(buf, drawPolygonCircle(cx, cy, 130 * sc, 166 * sc, 36, 0.035, localTime * 0.8), cytoMat, shCtx, { outline: false });

  // 2. Endoplasmic Reticulum folded ribbons ('organic_tissue')
  const erMat = recolorMaterial('organic_tissue', '#449e96', '#88e6d8', '#225c5c');
  for (let r = 0; r < 3; r++) {
    const rad = (62 + r * 14) * sc;
    const ribbon = sampleCubicBezier(
      { x: cx - rad, y: cy - 20 * sc },
      { x: cx - rad * 0.9, y: cy - rad * 1.1 },
      { x: cx + rad * 0.9, y: cy - rad * 1.1 },
      { x: cx + rad, y: cy - 15 * sc },
      18
    );
    drawShadedBezierTube(buf, ribbon, Math.round(4 * sc), Math.round(4 * sc), erMat, shCtx, true);
  }

  // 3. Central Nucleus + Nucleolus ('organic_tissue' recolored rich violet)
  const nucMat = recolorMaterial('organic_tissue', '#7e4ea8', '#c492f0', '#48246b');
  const nucleolusMat = recolorMaterial('fire', '#ff88a8', '#ffd8e4', '#a82e52');
  const nPulse = Math.sin(localTime * 2.2) * 2 * sc;
  fillShadedPolygon(buf, drawPolygonCircle(cx, cy - 16 * sc, 48 * sc + nPulse, 48 * sc + nPulse, 26), nucMat, shCtx);
  fillShadedPolygon(buf, drawPolygonCircle(cx + 8 * sc, cy - 20 * sc, 16 * sc, 16 * sc, 16), nucleolusMat, shCtx);

  // 4. Three distinct Mitochondria organelles with inner cristae ('fire' warm amber-orange)
  const mitoMat = recolorMaterial('plastic', '#e07a38', '#ffc478', '#8f3a18');
  const mitoPositions: Array<[number, number, number]> = [
    [cx - 64 * sc, cy + 72 * sc, 0.4],
    [cx + 68 * sc, cy + 62 * sc, -0.5],
    [cx + 12 * sc, cy + 114 * sc, 0.1]
  ];
  for (let i = 0; i < mitoPositions.length; i++) {
    const [mx, my, ang] = mitoPositions[i];
    const bob = Math.sin(localTime * 2.5 + i * 2) * 4 * sc;
    const pts = drawPolygonCircle(mx, my + bob, 26 * sc, 13 * sc, 16);
    // Rotate around organelle center
    const rotPts = pts.map((p) => {
      const dx = p.x - mx;
      const dy = p.y - (my + bob);
      return {
        x: mx + dx * Math.cos(ang) - dy * Math.sin(ang),
        y: my + bob + dx * Math.sin(ang) + dy * Math.cos(ang)
      };
    });
    fillShadedPolygon(buf, rotPts, mitoMat, shCtx);
  }

  // 5. Orbiting glowing ATP energy molecules
  for (let i = 0; i < 14; i++) {
    const a = localTime * 1.4 + (i / 14) * Math.PI * 2;
    const rx = (82 + (i % 3) * 18) * sc;
    const ry = (104 + (i % 2) * 24) * sc;
    const px = Math.round(cx + Math.cos(a) * rx);
    const py = Math.round(cy + Math.sin(a) * ry);
    buf.fillCircle(px, py, Math.round(4 * sc), { r: 120, g: 255, b: 215, a: 110 });
    buf.fillCircle(px, py, Math.max(1, Math.round(2 * sc)), { r: 235, g: 255, b: 245, a: 255 });
  }
}

function buildGearPolygon(cx: number, cy: number, outerR: number, innerR: number, teeth: number, angle: number): Point2D[] {
  const pts: Point2D[] = [];
  const step = (Math.PI * 2) / teeth;
  for (let i = 0; i < teeth; i++) {
    const a0 = angle + i * step;
    const a1 = a0 + step * 0.22;
    const a2 = a0 + step * 0.48;
    const a3 = a0 + step * 0.72;
    pts.push({ x: cx + Math.cos(a0) * innerR, y: cy + Math.sin(a0) * innerR });
    pts.push({ x: cx + Math.cos(a1) * outerR, y: cy + Math.sin(a1) * outerR });
    pts.push({ x: cx + Math.cos(a2) * outerR, y: cy + Math.sin(a2) * outerR });
    pts.push({ x: cx + Math.cos(a3) * innerR, y: cy + Math.sin(a3) * innerR });
  }
  return pts;
}

function renderMechanicalGearbox(ctx: DomainRenderContext): void {
  const { buf, localTime, seed, style } = ctx;
  const w = buf.width;
  const h = buf.height;
  const sc = w / 360;

  // Industrial workshop blueprint dark steel backdrop
  buf.fillDitheredGradient(
    0, 0, w, h,
    { r: 18, g: 22, b: 30, a: 255 },
    { r: 30, g: 36, b: 48, a: 255 },
    8
  );
  for (let x = 0; x < w; x += Math.round(24 * sc)) buf.fillRect(x, 0, 1, h, { r: 38, g: 46, b: 60, a: 120 });
  for (let y = 0; y < h; y += Math.round(24 * sc)) buf.fillRect(0, y, w, 1, { r: 38, g: 46, b: 60, a: 120 });

  const shCtx: ShadingContext = {
    style,
    seed,
    pointLights: [
      { x: 180 * sc, y: 220 * sc, radius: 190 * sc, color: { r: 255, g: 215, b: 145, a: 255 }, intensity: 0.75 }
    ]
  };

  const steelMat = getMaterial('metal');
  const brassMat = recolorMaterial('metal', '#cfa048', '#ffea9e', '#7d561b');
  const copperMat = recolorMaterial('metal', '#b86842', '#f2aa78', '#6b341c');
  const glassMat = getMaterial('glass');
  const concreteMat = getMaterial('concrete');

  // Heavy machined cast-iron housing frame
  fillShadedPolygon(buf, [
    { x: 26 * sc, y: 126 * sc }, { x: 334 * sc, y: 126 * sc }, { x: 334 * sc, y: 530 * sc }, { x: 26 * sc, y: 530 * sc }
  ], concreteMat, shCtx);
  buf.fillRect(Math.round(42 * sc), Math.round(142 * sc), Math.round(276 * sc), Math.round(372 * sc), { r: 16, g: 20, b: 28, a: 255 });

  // Interlocking rotating gears (exact opposite angular velocity ratio!)
  const ang1 = localTime * 1.4;
  const ang2 = -ang1 * (12 / 8) + 0.25;
  const ang3 = ang1 * (12 / 10);

  // Gear 1: Large Brass Drive Gear (12 teeth)
  const g1x = 138 * sc;
  const g1y = 290 * sc;
  fillShadedPolygon(buf, buildGearPolygon(g1x, g1y, 72 * sc, 56 * sc, 12, ang1), brassMat, shCtx);
  fillShadedPolygon(buf, drawPolygonCircle(g1x, g1y, 20 * sc, 20 * sc, 16), steelMat, shCtx);

  // Gear 2: Interlocked Steel Pinion Gear (8 teeth)
  const g2x = 248 * sc;
  const g2y = 236 * sc;
  fillShadedPolygon(buf, buildGearPolygon(g2x, g2y, 48 * sc, 36 * sc, 8, ang2), steelMat, shCtx);
  fillShadedPolygon(buf, drawPolygonCircle(g2x, g2y, 13 * sc, 13 * sc, 14), copperMat, shCtx);

  // Gear 3: Lower Copper Torque Gear (10 teeth)
  const g3x = 228 * sc;
  const g3y = 382 * sc;
  fillShadedPolygon(buf, buildGearPolygon(g3x, g3y, 58 * sc, 44 * sc, 10, ang3), copperMat, shCtx);
  fillShadedPolygon(buf, drawPolygonCircle(g3x, g3y, 16 * sc, 16 * sc, 14), steelMat, shCtx);

  // Reciprocating Crank Connecting Rod driven by Gear 1
  const crankX = g1x + Math.cos(ang1) * 34 * sc;
  const crankY = g1y + Math.sin(ang1) * 34 * sc;
  const pistonY = 468 * sc + Math.sin(ang1) * 26 * sc;
  drawShadedBezierTube(buf, [
    { x: crankX, y: crankY },
    { x: 112 * sc, y: pistonY }
  ], Math.round(6 * sc), Math.round(6 * sc), steelMat, shCtx, true);
  // Piston head inside cylinder
  fillShadedPolygon(buf, [
    { x: 82 * sc, y: pistonY - 14 * sc }, { x: 142 * sc, y: pistonY - 14 * sc },
    { x: 142 * sc, y: pistonY + 14 * sc }, { x: 82 * sc, y: pistonY + 14 * sc }
  ], brassMat, shCtx);

  // Circular Pressure Gauge with glass dome & oscillating red needle
  const gx = 92 * sc;
  const gy = 188 * sc;
  fillShadedPolygon(buf, drawPolygonCircle(gx, gy, 28 * sc, 28 * sc, 20), brassMat, shCtx);
  fillShadedPolygon(buf, drawPolygonCircle(gx, gy, 21 * sc, 21 * sc, 18), glassMat, shCtx);
  const needleAng = -2.2 + (Math.sin(localTime * 3.5) * 0.5 + 0.5) * 2.8;
  buf.drawLine(gx, gy, gx + Math.cos(needleAng) * 16 * sc, gy + Math.sin(needleAng) * 16 * sc, { r: 235, g: 52, b: 52, a: 255 });
  buf.fillCircle(gx, gy, Math.round(3 * sc), { r: 24, g: 24, b: 30, a: 255 });
}

registerDomainRenderer('science', (ctx) => {
  renderEukaryoticCell(ctx);
});

registerDomainRenderer('technology', (ctx) => {
  renderMechanicalGearbox(ctx);
});
