import { PixelProjectSchema, type PixelProject } from '../scene/schema.js';
import { validateCharacterConsistency } from '../assets/pipeline.js';

export interface ValidationIssue {
  severity: 'error' | 'warning';
  code: string;
  sceneId?: string;
  message: string;
}

export interface ValidationReport {
  ok: boolean;
  videoId?: string;
  errors: ValidationIssue[];
  warnings: ValidationIssue[];
  stats: {
    sceneCount: number;
    characterCount: number;
    assetCount: number;
    totalDurationSec: number;
  };
}

export function validateProjectData(raw: unknown): {
  report: ValidationReport;
  project?: PixelProject;
} {
  const errors: ValidationIssue[] = [];
  const warnings: ValidationIssue[] = [];

  const parsed = PixelProjectSchema.safeParse(raw);
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      errors.push({
        severity: 'error',
        code: 'SCHEMA_INVALID',
        message: `${issue.path.join('.') || 'root'}: ${issue.message}`
      });
    }
    return {
      report: {
        ok: false,
        errors,
        warnings,
        stats: { sceneCount: 0, characterCount: 0, assetCount: 0, totalDurationSec: 0 }
      }
    };
  }

  const project = parsed.data;
  const charIds = new Set(project.characters.map((c) => c.id));
  const assetIds = new Set(project.assets.assets.map((a) => a.id));
  const sceneIds = new Set<string>();

  for (const msg of validateCharacterConsistency(project.characters)) {
    warnings.push({ severity: 'warning', code: 'CHARACTER_CONSISTENCY', message: msg });
  }

  let totalDurationSec = 0;

  for (const scene of project.scenes) {
    totalDurationSec += scene.duration;

    if (sceneIds.has(scene.id)) {
      errors.push({
        severity: 'error',
        code: 'DUPLICATE_SCENE_ID',
        sceneId: scene.id,
        message: `Duplicate scene ID "${scene.id}"`
      });
    }
    sceneIds.add(scene.id);

    const sceneCharIds = new Set<string>();
    for (const sc of scene.characters) {
      sceneCharIds.add(sc.characterId);
      if (!charIds.has(sc.characterId)) {
        errors.push({
          severity: 'error',
          code: 'MISSING_CHARACTER',
          sceneId: scene.id,
          message: `Scene "${scene.id}" references undefined character "${sc.characterId}"`
        });
      }
    }

    const sceneObjIds = new Set<string>();
    for (const obj of scene.objects) {
      sceneObjIds.add(obj.id);
      if (obj.assetId && !assetIds.has(obj.assetId)) {
        errors.push({
          severity: 'error',
          code: 'MISSING_ASSET',
          sceneId: scene.id,
          message: `Object "${obj.id}" references missing asset "${obj.assetId}"`
        });
      }
      if (obj.attachedTo && !sceneCharIds.has(obj.attachedTo.characterId)) {
        errors.push({
          severity: 'error',
          code: 'INVALID_ATTACHMENT',
          sceneId: scene.id,
          message: `Object "${obj.id}" attached to character "${obj.attachedTo.characterId}" not present in scene`
        });
      }
    }

    for (const layer of scene.environment.layers) {
      if (layer.kind === 'image' && (!layer.assetId || !assetIds.has(layer.assetId))) {
        errors.push({
          severity: 'error',
          code: 'MISSING_ENV_ASSET',
          sceneId: scene.id,
          message: `Environment image layer "${layer.id}" references missing asset "${layer.assetId ?? ''}"`
        });
      }
    }

    for (const tr of scene.animationTracks) {
      if (tr.endTime <= tr.startTime) {
        errors.push({
          severity: 'error',
          code: 'INVALID_TRACK_TIMING',
          sceneId: scene.id,
          message: `Animation track for "${tr.targetId}" has endTime (${tr.endTime}) <= startTime (${tr.startTime})`
        });
      }
      if (tr.targetType === 'character' && !sceneCharIds.has(tr.targetId)) {
        errors.push({
          severity: 'error',
          code: 'TRACK_TARGET_MISSING',
          sceneId: scene.id,
          message: `Animation track targets character "${tr.targetId}" not in scene "${scene.id}"`
        });
      }
      if (tr.targetType === 'object' && !sceneObjIds.has(tr.targetId)) {
        errors.push({
          severity: 'error',
          code: 'TRACK_TARGET_MISSING',
          sceneId: scene.id,
          message: `Animation track targets object "${tr.targetId}" not in scene "${scene.id}"`
        });
      }
      if (tr.interaction && !sceneObjIds.has(tr.interaction.objectId)) {
        errors.push({
          severity: 'error',
          code: 'INTERACTION_OBJECT_MISSING',
          sceneId: scene.id,
          message: `Interaction references object "${tr.interaction.objectId}" not in scene "${scene.id}"`
        });
      }
    }

    for (const cue of scene.audioCues) {
      if (cue.startTime > scene.duration) {
        warnings.push({
          severity: 'warning',
          code: 'AUDIO_BEYOND_SCENE',
          sceneId: scene.id,
          message: `Audio cue "${cue.id}" starts at ${cue.startTime}s after scene duration ${scene.duration}s`
        });
      }
    }
  }

  return {
    project,
    report: {
      ok: errors.length === 0,
      videoId: project.videoId,
      errors,
      warnings,
      stats: {
        sceneCount: project.scenes.length,
        characterCount: project.characters.length,
        assetCount: project.assets.assets.length,
        totalDurationSec: Number(totalDurationSec.toFixed(2))
      }
    }
  };
}
