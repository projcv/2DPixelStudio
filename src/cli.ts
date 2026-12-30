import fs from 'node:fs';
import path from 'node:path';
import { getRenderProfile, loadEngineConfig } from './scene/config.js';
import { buildRenderChunks, buildTimeline } from './scene/timeline.js';
import { compileMarkdownScript } from './compiler/scriptCompiler.js';
import { validateProjectData } from './validation/validator.js';
import { analyzeProjectComposition } from './composition/compositionAnalyzer.js';
import { buildContactSheet } from './qc/qualityGate.js';
import { AssetPipeline } from './assets/pipeline.js';
import { synthesizeProjectAudio } from './audio/audioEngine.js';
import { renderFrameRange } from './renderer/frameRenderer.js';
import {
  concatVideoChunksWithAudio,
  encodeVideoFromFrames,
  renderAndEncodeDirect,
  validateEncodedVideo
} from './renderer/ffmpegEncoder.js';
import type { BackendKind } from './renderer/backend.js';
import type { PixelProject } from './scene/schema.js';

function parseArgs(argv: string[]): { command: string; flags: Record<string, string | boolean> } {
  const [command = 'help', ...rest] = argv;
  const flags: Record<string, string | boolean> = {};
  for (let i = 0; i < rest.length; i++) {
    const token = rest[i];
    if (token.startsWith('--')) {
      const key = token.slice(2);
      const next = rest[i + 1];
      if (!next || next.startsWith('--')) {
        flags[key] = true;
      } else {
        flags[key] = next;
        i++;
      }
    }
  }
  return { command, flags };
}

function strFlag(flags: Record<string, string | boolean>, key: string, fallback?: string): string {
  const val = flags[key];
  if (typeof val === 'string') return val;
  if (fallback !== undefined) return fallback;
  throw new Error(`Missing required flag --${key}`);
}

function loadProjectJson(filePath: string): PixelProject {
  const raw = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
  const { report, project } = validateProjectData(raw);
  if (!report.ok || !project) {
    throw new Error(`Project validation failed:\n${JSON.stringify(report.errors, null, 2)}`);
  }
  return project;
}

async function main(): Promise<void> {
  const { command, flags } = parseArgs(process.argv.slice(2));
  const engineCfg = loadEngineConfig();

  switch (command) {
    case 'compile': {
      const scriptPath = strFlag(flags, 'script');
      const outDir = strFlag(flags, 'out');
      const profileName = typeof flags.profile === 'string' ? flags.profile : 'production';
      const profile = getRenderProfile(profileName);
      const videoId = typeof flags['video-id'] === 'string' ? flags['video-id'] : undefined;

      const md = fs.readFileSync(scriptPath, 'utf-8');
      const compiled = compileMarkdownScript(md, {
        videoId,
        profile: profile.name,
        fps: profile.fps
      });

      fs.mkdirSync(outDir, { recursive: true });
      fs.writeFileSync(path.join(outDir, 'project.json'), JSON.stringify(compiled.project, null, 2));
      fs.writeFileSync(path.join(outDir, 'scenes.json'), JSON.stringify(compiled.project.scenes, null, 2));
      fs.writeFileSync(path.join(outDir, 'assets.json'), JSON.stringify(compiled.project.assets, null, 2));
      fs.writeFileSync(path.join(outDir, 'timeline.json'), JSON.stringify(compiled.timeline, null, 2));
      console.log(JSON.stringify({
        ok: true,
        videoId: compiled.project.videoId,
        scenes: compiled.project.scenes.length,
        dialogueCount: compiled.dialogueCount,
        totalDuration: compiled.timeline.totalDuration,
        totalFrames: compiled.timeline.totalFrames,
        outDir
      }, null, 2));
      break;
    }

    case 'validate': {
      const projectPath = strFlag(flags, 'project');
      const raw = JSON.parse(fs.readFileSync(projectPath, 'utf-8'));
      const { report, project } = validateProjectData(raw);
      const profile = getRenderProfile(project?.profile ?? 'production');
      const composition = project
        ? analyzeProjectComposition(project, profile.logicalWidth, profile.logicalHeight)
        : undefined;
      const outPayload = { ...report, composition };
      if (typeof flags.out === 'string') {
        fs.mkdirSync(path.dirname(flags.out), { recursive: true });
        fs.writeFileSync(flags.out, JSON.stringify(outPayload, null, 2));
      }
      console.log(JSON.stringify(outPayload, null, 2));
      if (!report.ok) process.exit(1);
      break;
    }

    case 'qc-sheet': {
      const imagesArg = strFlag(flags, 'images');
      const outPng = strFlag(flags, 'out');
      const cols = typeof flags.cols === 'string' ? Number(flags.cols) : undefined;
      const paths = imagesArg.split(',').map((s) => s.trim()).filter(Boolean);
      const sheetRes = buildContactSheet(paths, outPng, { cols });
      console.log(JSON.stringify({ ok: true, outPng, ...sheetRes }, null, 2));
      break;
    }

    case 'prepare-assets': {
      const projectPath = strFlag(flags, 'project');
      const outDir = strFlag(flags, 'out');
      const project = loadProjectJson(projectPath);
      const profileName = typeof flags.profile === 'string' ? flags.profile : project.profile;
      const profile = getRenderProfile(profileName);
      const timeline = buildTimeline(project, profile.fps);
      const chunks = buildRenderChunks(timeline.totalFrames, profile.fps, profile.chunkSeconds);

      fs.mkdirSync(outDir, { recursive: true });
      const pipeline = new AssetPipeline(path.resolve(engineCfg.cache.directory));
      const assetRes = pipeline.prepareProjectAssets(project, path.dirname(projectPath));
      const audioRes = synthesizeProjectAudio(
        project,
        timeline,
        path.join(outDir, 'mix.wav'),
        profile.audioSampleRate
      );

      fs.writeFileSync(path.join(outDir, 'project.json'), JSON.stringify(project, null, 2));
      fs.writeFileSync(path.join(outDir, 'timeline.json'), JSON.stringify(timeline, null, 2));
      fs.writeFileSync(path.join(outDir, 'chunks.json'), JSON.stringify(chunks, null, 2));
      fs.writeFileSync(
        path.join(outDir, 'chunk_indices.json'),
        JSON.stringify(chunks.map((c) => c.chunkIndex))
      );
      fs.writeFileSync(
        path.join(outDir, 'prepare_report.json'),
        JSON.stringify({
          videoId: project.videoId,
          profile: profile.name,
          totalFrames: timeline.totalFrames,
          totalDuration: timeline.totalDuration,
          chunkCount: chunks.length,
          assetWarnings: assetRes.warnings,
          audio: audioRes
        }, null, 2)
      );
      console.log(JSON.stringify({
        ok: true,
        videoId: project.videoId,
        profile: profile.name,
        totalFrames: timeline.totalFrames,
        chunkCount: chunks.length,
        audioWav: audioRes.wavPath
      }, null, 2));
      break;
    }

    case 'render': {
      const projectPath = strFlag(flags, 'project');
      const framesDir = strFlag(flags, 'frames-dir');
      const project = loadProjectJson(projectPath);
      const profileName = typeof flags.profile === 'string' ? flags.profile : project.profile;
      const profile = getRenderProfile(profileName);
      const timeline = buildTimeline(project, profile.fps);
      const chunks = buildRenderChunks(timeline.totalFrames, profile.fps, profile.chunkSeconds);

      let startFrame = typeof flags['start-frame'] === 'string' ? Number(flags['start-frame']) : 0;
      let endFrame = typeof flags['end-frame'] === 'string' ? Number(flags['end-frame']) : timeline.totalFrames;

      if (typeof flags.chunk === 'string') {
        const idx = Number(flags.chunk);
        const chunk = chunks[idx];
        if (!chunk) throw new Error(`Invalid chunk index ${idx} (total chunks: ${chunks.length})`);
        startFrame = chunk.startFrame;
        endFrame = chunk.endFrame;
      }

      const pipeline = new AssetPipeline(path.resolve(engineCfg.cache.directory));
      const assetRes = pipeline.prepareProjectAssets(project, path.dirname(projectPath));
      const backend = (typeof flags.backend === 'string' ? flags.backend : engineCfg.defaultBackend) as BackendKind;

      if (flags.pipe && typeof flags['chunk-mp4'] === 'string') {
        const directRes = await renderAndEncodeDirect({
          project,
          timeline,
          profile,
          assets: assetRes.assets,
          outputMp4Path: flags['chunk-mp4'],
          startFrame,
          endFrame,
          backend,
          previewPngPath: typeof flags['preview-png'] === 'string' ? flags['preview-png'] : undefined
        });
        console.log(JSON.stringify({ ok: true, mode: 'direct_pipe', ...directRes }, null, 2));
        break;
      }

      const res = await renderFrameRange({
        project,
        timeline,
        profile,
        assets: assetRes.assets,
        framesDir,
        startFrame,
        endFrame,
        backend,
        resume: !flags['no-resume'],
        checkpointInterval: engineCfg.checkpoints.intervalFrames
      });

      if (typeof flags['chunk-mp4'] === 'string') {
        encodeVideoFromFrames({
          framesDir,
          outputMp4Path: flags['chunk-mp4'],
          profile,
          startFrame,
          frameCount: endFrame - startFrame
        });
      }

      console.log(JSON.stringify({ ok: true, ...res }, null, 2));
      break;
    }

    case 'encode': {
      const outMp4 = strFlag(flags, 'out');
      const profileName = typeof flags.profile === 'string' ? flags.profile : 'production';
      const profile = getRenderProfile(profileName);
      const audioWav = typeof flags.audio === 'string' ? flags.audio : undefined;

      if (typeof flags['chunks-dir'] === 'string') {
        const dir = flags['chunks-dir'];
        const chunkFiles = fs.readdirSync(dir)
          .filter((f) => f.endsWith('.mp4'))
          .sort()
          .map((f) => path.join(dir, f));
        if (chunkFiles.length === 0) throw new Error(`No chunk MP4 files found in ${dir}`);
        concatVideoChunksWithAudio(chunkFiles, audioWav, outMp4, profile);
      } else {
        const framesDir = strFlag(flags, 'frames-dir');
        encodeVideoFromFrames({
          framesDir,
          audioWavPath: audioWav,
          outputMp4Path: outMp4,
          profile
        });
      }

      console.log(JSON.stringify({ ok: true, outputMp4: outMp4, profile: profile.name }, null, 2));
      break;
    }

    case 'qc': {
      const videoPath = strFlag(flags, 'video');
      const profileName = typeof flags.profile === 'string' ? flags.profile : 'production';
      const profile = getRenderProfile(profileName);
      const minDur = typeof flags['min-duration'] === 'string' ? Number(flags['min-duration']) : undefined;
      const report = validateEncodedVideo(videoPath, {
        width: profile.width,
        height: profile.height,
        fps: profile.fps,
        minDurationSec: minDur,
        requireAudio: !flags['no-audio']
      });
      if (typeof flags.out === 'string') {
        fs.mkdirSync(path.dirname(flags.out), { recursive: true });
        fs.writeFileSync(flags.out, JSON.stringify(report, null, 2));
      }
      console.log(JSON.stringify(report, null, 2));
      if (!report.ok) process.exit(1);
      break;
    }

    case 'pipeline': {
      const inputPath = strFlag(flags, 'input');
      const outDir = strFlag(flags, 'out');
      const profileName = typeof flags.profile === 'string' ? flags.profile : 'production';
      const profile = getRenderProfile(profileName);
      fs.mkdirSync(outDir, { recursive: true });

      let project: PixelProject;
      if (inputPath.endsWith('.md') || inputPath.endsWith('.txt')) {
        const md = fs.readFileSync(inputPath, 'utf-8');
        const compiled = compileMarkdownScript(md, {
          videoId: typeof flags['video-id'] === 'string' ? flags['video-id'] : undefined,
          profile: profile.name,
          fps: profile.fps
        });
        project = compiled.project;
      } else {
        project = loadProjectJson(inputPath);
      }

      const timeline = buildTimeline(project, profile.fps);
      const framesDir = path.join(outDir, 'frames');
      const audioWav = path.join(outDir, 'mix.wav');
      const mp4Path = path.join(outDir, `${project.videoId}.mp4`);

      const assetPipe = new AssetPipeline(path.resolve(engineCfg.cache.directory));
      const assetRes = assetPipe.prepareProjectAssets(project, path.dirname(inputPath));
      synthesizeProjectAudio(project, timeline, audioWav, profile.audioSampleRate);

      const usePngFrames = Boolean(flags['save-frames']);
      if (usePngFrames) {
        await renderFrameRange({
          project,
          timeline,
          profile,
          assets: assetRes.assets,
          framesDir,
          startFrame: 0,
          endFrame: timeline.totalFrames,
          backend: (typeof flags.backend === 'string' ? flags.backend : 'auto') as BackendKind
        });
        encodeVideoFromFrames({
          framesDir,
          audioWavPath: audioWav,
          outputMp4Path: mp4Path,
          profile
        });
      } else {
        await renderAndEncodeDirect({
          project,
          timeline,
          profile,
          assets: assetRes.assets,
          outputMp4Path: mp4Path,
          audioWavPath: audioWav,
          backend: (typeof flags.backend === 'string' ? flags.backend : 'auto') as BackendKind,
          previewPngPath: path.join(outDir, 'preview.png')
        });
      }

      const qc = validateEncodedVideo(mp4Path, {
        width: profile.width,
        height: profile.height,
        fps: profile.fps,
        minDurationSec: timeline.totalDuration
      });

      fs.writeFileSync(path.join(outDir, 'qc_report.json'), JSON.stringify(qc, null, 2));
      console.log(JSON.stringify({ ok: qc.ok, mp4Path, qc }, null, 2));
      if (!qc.ok) process.exit(1);
      break;
    }

    default: {
      console.log('Pixel Animation Studio CLI');
      console.log('Commands: compile | validate | prepare-assets | render | encode | qc | pipeline');
      break;
    }
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
