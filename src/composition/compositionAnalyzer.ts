import type { PixelProject, SceneDefinition } from '../scene/schema.js';
import { measurePixelText } from '../compositing/pixelFont.js';

export interface CompositionIssue {
  severity: 'warning' | 'error';
  code: 'OUT_OF_SAFE_AREA' | 'CHARACTER_OVERLAP' | 'CALLOUT_COLLISION' | 'CROPPED_SUBJECT';
  sceneId: string;
  message: string;
}

export interface CompositionReport {
  ok: boolean;
  score: number; // 0..100
  issues: CompositionIssue[];
}

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
  label: string;
}

function boxesOverlap(a: Box, b: Box): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

export function analyzeSceneComposition(
  scene: SceneDefinition,
  logicalWidth: number,
  logicalHeight: number
): CompositionIssue[] {
  const issues: CompositionIssue[] = [];
  const safeMarginX = Math.round(logicalWidth * 0.04);
  const safeMarginY = Math.round(logicalHeight * 0.04);

  // 1. Character visibility & overlap checks
  const charBoxes: Box[] = scene.characters.map((c) => ({
    x: c.x - 18 * c.scale,
    y: c.y - 52 * c.scale,
    w: 36 * c.scale,
    h: 52 * c.scale,
    label: c.characterId
  }));

  for (const box of charBoxes) {
    if (box.x < -10 || box.x + box.w > logicalWidth + 10 || box.y < -10 || box.y + box.h > logicalHeight + 10) {
      issues.push({
        severity: 'warning',
        code: 'CROPPED_SUBJECT',
        sceneId: scene.id,
        message: `Character "${box.label}" extends outside logical frame (${logicalWidth}x${logicalHeight})`
      });
    }
  }

  for (let i = 0; i < charBoxes.length; i++) {
    for (let j = i + 1; j < charBoxes.length; j++) {
      if (boxesOverlap(charBoxes[i], charBoxes[j])) {
        issues.push({
          severity: 'warning',
          code: 'CHARACTER_OVERLAP',
          sceneId: scene.id,
          message: `Characters "${charBoxes[i].label}" and "${charBoxes[j].label}" overlap in initial staging`
        });
      }
    }
  }

  // 2. Callout label collision & safe area checks
  const callouts = scene.hud.callouts ?? [];
  const calloutBoxes: Array<{ box: Box; start: number; end: number }> = callouts.map((c) => {
    const tw = measurePixelText(c.label, 1) + 10;
    return {
      box: { x: c.labelX - 4, y: c.labelY - 4, w: tw, h: 16, label: c.id },
      start: c.startTime,
      end: c.endTime
    };
  });

  for (const { box } of calloutBoxes) {
    if (box.x < safeMarginX || box.x + box.w > logicalWidth - safeMarginX || box.y < safeMarginY || box.y + box.h > logicalHeight - safeMarginY) {
      issues.push({
        severity: 'warning',
        code: 'OUT_OF_SAFE_AREA',
        sceneId: scene.id,
        message: `Callout "${box.label}" is outside safe area margins`
      });
    }
  }

  for (let i = 0; i < calloutBoxes.length; i++) {
    for (let j = i + 1; j < calloutBoxes.length; j++) {
      const a = calloutBoxes[i];
      const b = calloutBoxes[j];
      const timeOverlap = a.start < b.end && b.start < a.end;
      if (timeOverlap && boxesOverlap(a.box, b.box)) {
        issues.push({
          severity: 'warning',
          code: 'CALLOUT_COLLISION',
          sceneId: scene.id,
          message: `Callouts "${a.box.label}" and "${b.box.label}" collide on screen simultaneously`
        });
      }
    }
  }

  return issues;
}

export function analyzeProjectComposition(
  project: PixelProject,
  logicalWidth: number,
  logicalHeight: number
): CompositionReport {
  const issues: CompositionIssue[] = [];
  for (const scene of project.scenes) {
    issues.push(...analyzeSceneComposition(scene, logicalWidth, logicalHeight));
  }
  const errorCount = issues.filter((i) => i.severity === 'error').length;
  const penalty = errorCount * 20 + (issues.length - errorCount) * 6;
  return {
    ok: errorCount === 0,
    score: Math.max(0, 100 - penalty),
    issues
  };
}
