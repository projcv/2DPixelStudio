import { describe, it, expect } from 'vitest';
import { getMaterial, listMaterialIds, recolorMaterial } from '../../src/materials/materialLibrary.js';
import { getStyleProfile, listStyleProfiles } from '../../src/styles/styleProfiles.js';
import { PixelBuffer } from '../../src/assets/pixelBuffer.js';
import { fillShadedPolygon, sampleCubicBezier, drawShadedBezierTube } from '../../src/graphics/geometry.js';
import { listRegisteredDomains, renderDomainScene } from '../../src/domains/index.js';
import { computeFrameQualityMetrics } from '../../src/qc/qualityGate.js';
import { analyzeProjectComposition } from '../../src/composition/compositionAnalyzer.js';
import { PixelProjectSchema } from '../../src/scene/schema.js';

describe('Universal Graphics Engine Core', () => {
  it('provides all 17 required materials with distinct properties and recoloring', () => {
    const ids = listMaterialIds();
    const required = [
      'skin', 'hair', 'fabric', 'wood', 'stone', 'metal', 'glass', 'water',
      'fire', 'ice', 'soil', 'vegetation', 'bone', 'muscle', 'organic_tissue',
      'plastic', 'concrete'
    ];
    for (const r of required) {
      expect(ids).toContain(r);
      const m = getMaterial(r);
      expect(m.id).toBe(r);
    }
    expect(getMaterial('metal').reflectivity).toBeGreaterThan(getMaterial('stone').reflectivity);
    expect(getMaterial('glass').transparency).toBeGreaterThan(0);
    expect(getMaterial('fire').emissive).toBe(1);

    const brass = recolorMaterial('metal', '#cfa048');
    expect(brass.base.r).toBe(207);
    expect(brass.reflectivity).toBe(getMaterial('metal').reflectivity);
  });

  it('provides 7 reusable style profiles', () => {
    const profiles = listStyleProfiles();
    expect(profiles.length).toBeGreaterThanOrEqual(7);
    expect(getStyleProfile('cinematic').shadingContrast).toBeGreaterThan(getStyleProfile('retro_16bit').shadingContrast);
    expect(getStyleProfile('scientific_educational').gridBackdrop).toBe(true);
  });

  it('rasterizes shaded Bézier polygons and tubes deterministically', () => {
    const style = getStyleProfile('detailed_illustrated');
    const a = new PixelBuffer(120, 120);
    const b = new PixelBuffer(120, 120);
    const curve = sampleCubicBezier({ x: 10, y: 100 }, { x: 40, y: 20 }, { x: 80, y: 20 }, { x: 110, y: 100 }, 20);

    drawShadedBezierTube(a, curve, 8, 4, getMaterial('wood'), { style, seed: 42 }, true);
    drawShadedBezierTube(b, curve, 8, 4, getMaterial('wood'), { style, seed: 42 }, true);
    expect(Buffer.compare(Buffer.from(a.data), Buffer.from(b.data))).toBe(0);

    fillShadedPolygon(a, [{ x: 30, y: 40 }, { x: 90, y: 40 }, { x: 80, y: 95 }, { x: 40, y: 95 }], getMaterial('metal'), { style, seed: 42 });
    const metrics = computeFrameQualityMetrics(a);
    expect(metrics.uniqueColorSample).toBeGreaterThan(4);
    expect(metrics.contrastStdDev).toBeGreaterThan(10);
  });

  it('renders all 5 universal domains through the shared registry and passes image metrics', () => {
    const domains = listRegisteredDomains();
    for (const d of ['anatomy', 'nature', 'history', 'science', 'technology']) {
      expect(domains).toContain(d);
      const buf = new PixelBuffer(180, 320);
      const ok = renderDomainScene({
        buf,
        domain: d,
        subject: 'default',
        localTime: 1.0,
        seed: 2026,
        style: getStyleProfile('detailed_illustrated'),
        cam: { x: 90, y: 160, zoom: 1, shakeX: 0, shakeY: 0 },
        params: {}
      });
      expect(ok).toBe(true);
      const m = computeFrameQualityMetrics(buf);
      expect(m.nonBlackRatio).toBeGreaterThan(0.5);
      expect(m.contrastStdDev).toBeGreaterThan(15);
      expect(m.uniqueColorSample).toBeGreaterThan(12);
    }
  });

  it('detects colliding callouts in composition analysis', () => {
    const proj = PixelProjectSchema.parse({
      videoId: 'comp_test',
      title: 'Composition Test',
      scenes: [{
        id: 's1',
        title: 'S1',
        duration: 2,
        environment: { layers: [{ id: 'l1', kind: 'sky' }] },
        hud: {
          callouts: [
            { id: 'c1', label: 'LABEL ONE', targetX: 100, targetY: 200, labelX: 50, labelY: 80, startTime: 0, endTime: 2 },
            { id: 'c2', label: 'LABEL TWO', targetX: 150, targetY: 220, labelX: 55, labelY: 84, startTime: 0.5, endTime: 2 }
          ]
        }
      }]
    });
    const report = analyzeProjectComposition(proj, 360, 640);
    expect(report.issues.some((i) => i.code === 'CALLOUT_COLLISION')).toBe(true);
    expect(report.score).toBeLessThan(100);
  });
});
