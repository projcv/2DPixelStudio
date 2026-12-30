import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PixelProjectSchema } from '../../src/scene/schema.js';
import { getRenderProfile } from '../../src/scene/config.js';
import { buildTimeline } from '../../src/scene/timeline.js';
import { AssetPipeline } from '../../src/assets/pipeline.js';
import { renderFrameRange } from '../../src/renderer/frameRenderer.js';
import { synthesizeProjectAudio } from '../../src/audio/audioEngine.js';
import { encodeVideoFromFrames, validateEncodedVideo } from '../../src/renderer/ffmpegEncoder.js';

describe('Rendering & FFmpeg Smoke Integration', () => {
  it('renders a short synthetic scene with checkpoint resume, encodes MP4, and passes QC', async () => {
    const raw = JSON.parse(fs.readFileSync(path.resolve('projects/example/project.json'), 'utf-8'));
    const fullProject = PixelProjectSchema.parse(raw);
    // Keep smoke test fast: 1.0s clip at preview profile (15fps = 15 frames)
    const smokeProject = {
      ...fullProject,
      videoId: 'smoke_test_01',
      scenes: [{ ...fullProject.scenes[0], duration: 1.0 }]
    };

    const profile = getRenderProfile('preview');
    const timeline = buildTimeline(smokeProject, profile.fps);
    const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pixel-smoke-'));
    const framesDir = path.join(workDir, 'frames');
    const audioWav = path.join(workDir, 'mix.wav');
    const mp4Path = path.join(workDir, 'smoke.mp4');

    try {
      const assetPipe = new AssetPipeline(path.join(workDir, 'cache'));
      const assetRes = assetPipe.prepareProjectAssets(smokeProject, path.resolve('projects/example'));
      synthesizeProjectAudio(smokeProject, timeline, audioWav, profile.audioSampleRate);

      // First render pass
      const pass1 = await renderFrameRange({
        project: smokeProject,
        timeline,
        profile,
        assets: assetRes.assets,
        framesDir,
        startFrame: 0,
        endFrame: timeline.totalFrames,
        backend: 'software',
        checkpointInterval: 5
      });
      expect(pass1.renderedCount).toBe(timeline.totalFrames);
      expect(fs.existsSync(pass1.checkpointPath)).toBe(true);

      // Second pass verifies checkpoint resume skips already-rendered frames
      const pass2 = await renderFrameRange({
        project: smokeProject,
        timeline,
        profile,
        assets: assetRes.assets,
        framesDir,
        startFrame: 0,
        endFrame: timeline.totalFrames,
        backend: 'software',
        resume: true
      });
      expect(pass2.skippedCount).toBe(timeline.totalFrames);
      expect(pass2.renderedCount).toBe(0);

      // Encode and run FFprobe QC gate
      encodeVideoFromFrames({
        framesDir,
        audioWavPath: audioWav,
        outputMp4Path: mp4Path,
        profile
      });

      const qc = validateEncodedVideo(mp4Path, {
        width: profile.width,
        height: profile.height,
        fps: profile.fps,
        minDurationSec: 0.9
      });
      expect(qc.ok).toBe(true);
      expect(qc.hasVideo).toBe(true);
      expect(qc.hasAudio).toBe(true);
      expect(qc.width).toBe(720);
      expect(qc.height).toBe(1280);
    } finally {
      fs.rmSync(workDir, { recursive: true, force: true });
    }
  });
});
