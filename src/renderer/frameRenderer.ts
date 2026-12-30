import fs from 'node:fs';
import path from 'node:path';
import type { PixelProject, TimelineData } from '../scene/schema.js';
import type { RenderProfileConfig } from '../scene/config.js';
import type { ProcessedAsset } from '../assets/pipeline.js';
import type { BackendKind } from './backend.js';
import { createRenderBackend } from './pixiBackend.js';
import { resolveFrame } from '../scene/timeline.js';
import { computeContentHash } from '../assets/pipeline.js';

export interface RenderCheckpoint {
  videoId: string;
  profile: string;
  startFrame: number;
  endFrame: number;
  lastCompletedFrame: number;
  projectHash: string;
  updatedAt: string;
}

export interface RenderRangeOptions {
  project: PixelProject;
  timeline: TimelineData;
  profile: RenderProfileConfig;
  assets: Map<string, ProcessedAsset>;
  framesDir: string;
  startFrame: number;
  endFrame: number;
  backend?: BackendKind;
  resume?: boolean;
  checkpointInterval?: number;
  onProgress?: (rendered: number, total: number, frameIndex: number) => void;
}

export interface RenderRangeResult {
  backendUsed: string;
  startFrame: number;
  endFrame: number;
  renderedCount: number;
  skippedCount: number;
  durationMs: number;
  checkpointPath: string;
}

export function frameFileName(frameIndex: number): string {
  return `frame_${String(frameIndex).padStart(6, '0')}.png`;
}

export async function renderFrameRange(opts: RenderRangeOptions): Promise<RenderRangeResult> {
  const t0 = Date.now();
  fs.mkdirSync(opts.framesDir, { recursive: true });

  const checkpointPath = path.join(
    opts.framesDir,
    `checkpoint_${opts.startFrame}_${opts.endFrame}.json`
  );
  const projectHash = computeContentHash(JSON.stringify({
    project: opts.project,
    profile: opts.profile.name,
    fps: opts.timeline.fps
  }));

  let resumeFrom = opts.startFrame;
  if (opts.resume !== false && fs.existsSync(checkpointPath)) {
    try {
      const cp = JSON.parse(fs.readFileSync(checkpointPath, 'utf-8')) as RenderCheckpoint;
      if (cp.projectHash === projectHash && cp.lastCompletedFrame >= opts.startFrame) {
        resumeFrom = Math.min(opts.endFrame, cp.lastCompletedFrame + 1);
      }
    } catch {
      // Ignore corrupt checkpoint and start cleanly
    }
  }

  const backend = await createRenderBackend(opts.backend ?? 'auto', opts.profile);
  const interval = opts.checkpointInterval ?? 30;
  let renderedCount = 0;
  let skippedCount = 0;
  const totalInRange = Math.max(0, opts.endFrame - opts.startFrame);

  try {
    for (let f = opts.startFrame; f < opts.endFrame; f++) {
      const outPath = path.join(opts.framesDir, frameFileName(f));
      if (f < resumeFrom && fs.existsSync(outPath) && fs.statSync(outPath).size > 0) {
        skippedCount++;
        continue;
      }

      const active = resolveFrame(opts.project, opts.timeline, f);
      const outputBuf = backend.renderOutputFrame({
        project: opts.project,
        frame: active,
        profile: opts.profile,
        assets: opts.assets
      });
      outputBuf.writePng(outPath);
      renderedCount++;

      if (renderedCount % interval === 0 || f === opts.endFrame - 1) {
        const cp: RenderCheckpoint = {
          videoId: opts.project.videoId,
          profile: opts.profile.name,
          startFrame: opts.startFrame,
          endFrame: opts.endFrame,
          lastCompletedFrame: f,
          projectHash,
          updatedAt: new Date().toISOString()
        };
        fs.writeFileSync(checkpointPath, JSON.stringify(cp, null, 2));
      }

      opts.onProgress?.(renderedCount + skippedCount, totalInRange, f);
    }
  } finally {
    await backend.dispose();
  }

  return {
    backendUsed: backend.name,
    startFrame: opts.startFrame,
    endFrame: opts.endFrame,
    renderedCount,
    skippedCount,
    durationMs: Date.now() - t0,
    checkpointPath
  };
}
