import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import type { RenderProfileConfig } from '../scene/config.js';
import type { PixelProject, TimelineData } from '../scene/schema.js';
import type { ProcessedAsset } from '../assets/pipeline.js';
import type { BackendKind } from './backend.js';
import { createRenderBackend } from './pixiBackend.js';
import { resolveFrame } from '../scene/timeline.js';

export interface EncodeOptions {
  framesDir: string;
  audioWavPath?: string;
  outputMp4Path: string;
  profile: RenderProfileConfig;
  startFrame?: number;
  frameCount?: number;
}

export interface QcReport {
  ok: boolean;
  filePath: string;
  fileSizeBytes: number;
  width: number;
  height: number;
  fps: number;
  durationSec: number;
  hasVideo: boolean;
  hasAudio: boolean;
  blackFrameSpans: number;
  errors: string[];
  warnings: string[];
}

function runExec(cmd: string, args: string[]): { status: number; stdout: string; stderr: string } {
  const res = spawnSync(cmd, args, { encoding: 'utf-8', maxBuffer: 20 * 1024 * 1024 });
  if (res.error) {
    throw new Error(`Failed to execute "${cmd}": ${res.error.message}`);
  }
  return {
    status: res.status ?? 1,
    stdout: res.stdout ?? '',
    stderr: res.stderr ?? ''
  };
}

export function encodeVideoFromFrames(opts: EncodeOptions): void {
  fs.mkdirSync(path.dirname(opts.outputMp4Path), { recursive: true });
  const pattern = path.join(opts.framesDir, 'frame_%06d.png');

  const args: string[] = [
    '-y',
    '-framerate', String(opts.profile.fps)
  ];
  if (opts.startFrame !== undefined) {
    args.push('-start_number', String(opts.startFrame));
  }
  args.push('-i', pattern);

  if (opts.frameCount !== undefined) {
    args.push('-frames:v', String(opts.frameCount));
  }

  if (opts.audioWavPath && fs.existsSync(opts.audioWavPath)) {
    args.push('-i', opts.audioWavPath);
  }

  args.push(
    '-c:v', opts.profile.videoCodec,
    '-crf', String(opts.profile.crf),
    '-preset', opts.profile.preset,
    '-pix_fmt', opts.profile.pixFmt,
    '-colorspace', opts.profile.colorSpace,
    '-color_primaries', opts.profile.colorSpace,
    '-color_trc', opts.profile.colorSpace,
    '-movflags', '+faststart'
  );

  if (opts.audioWavPath && fs.existsSync(opts.audioWavPath)) {
    args.push(
      '-c:a', opts.profile.audioCodec,
      '-b:a', opts.profile.audioBitrate,
      '-ar', String(opts.profile.audioSampleRate),
      '-shortest'
    );
  }

  args.push(opts.outputMp4Path);

  const res = runExec('ffmpeg', args);
  if (res.status !== 0) {
    throw new Error(`FFmpeg encoding failed (exit ${res.status}):\n${res.stderr}`);
  }
}

export interface DirectPipeRenderOptions {
  project: PixelProject;
  timeline: TimelineData;
  profile: RenderProfileConfig;
  assets: Map<string, ProcessedAsset>;
  outputMp4Path: string;
  audioWavPath?: string;
  startFrame?: number;
  endFrame?: number;
  backend?: BackendKind;
  previewPngPath?: string;
}

/**
 * High-speed deterministic renderer that streams logical RGBA frames directly
 * into FFmpeg and applies exact nearest-neighbor integer scaling (`flags=neighbor`),
 * avoiding intermediate PNG disk I/O while preserving bit-exact pixel edges.
 */
export async function renderAndEncodeDirect(opts: DirectPipeRenderOptions): Promise<{
  backendUsed: string;
  framesRendered: number;
  durationMs: number;
}> {
  const t0 = Date.now();
  fs.mkdirSync(path.dirname(opts.outputMp4Path), { recursive: true });

  const startFrame = opts.startFrame ?? 0;
  const endFrame = opts.endFrame ?? opts.timeline.totalFrames;
  const backend = await createRenderBackend(opts.backend ?? 'auto', opts.profile);

  const args: string[] = [
    '-y',
    '-f', 'rawvideo',
    '-pix_fmt', 'rgba',
    '-s', `${opts.profile.logicalWidth}x${opts.profile.logicalHeight}`,
    '-r', String(opts.profile.fps),
    '-i', 'pipe:0'
  ];

  const hasAudio = Boolean(opts.audioWavPath && fs.existsSync(opts.audioWavPath));
  if (hasAudio && opts.audioWavPath) {
    args.push('-i', opts.audioWavPath);
  }

  args.push(
    '-vf', `scale=${opts.profile.width}:${opts.profile.height}:flags=neighbor`,
    '-c:v', opts.profile.videoCodec,
    '-crf', String(opts.profile.crf),
    '-preset', opts.profile.preset,
    '-pix_fmt', opts.profile.pixFmt,
    '-colorspace', opts.profile.colorSpace,
    '-color_primaries', opts.profile.colorSpace,
    '-color_trc', opts.profile.colorSpace,
    '-movflags', '+faststart'
  );

  if (hasAudio) {
    args.push(
      '-c:a', opts.profile.audioCodec,
      '-b:a', opts.profile.audioBitrate,
      '-ar', String(opts.profile.audioSampleRate),
      '-shortest'
    );
  }

  args.push(opts.outputMp4Path);

  const proc = spawn('ffmpeg', args, { stdio: ['pipe', 'ignore', 'pipe'] });
  let stderr = '';
  proc.stderr.on('data', (chunk: Buffer) => {
    stderr += chunk.toString('utf-8');
  });

  const exitPromise = new Promise<number>((resolve, reject) => {
    proc.on('error', reject);
    proc.on('close', (code) => resolve(code ?? 1));
  });

  let framesRendered = 0;
  try {
    for (let f = startFrame; f < endFrame; f++) {
      const active = resolveFrame(opts.project, opts.timeline, f);
      const logical = backend.renderLogicalFrame({
        project: opts.project,
        frame: active,
        profile: opts.profile,
        assets: opts.assets
      });

      if (opts.previewPngPath && f === startFrame) {
        logical.upscaleNearest(opts.profile.pixelScale).writePng(opts.previewPngPath);
      }

      const raw = Buffer.from(logical.data.buffer, logical.data.byteOffset, logical.data.byteLength);
      if (!proc.stdin.write(raw)) {
        await new Promise<void>((res) => proc.stdin.once('drain', res));
      }
      framesRendered++;
    }
    proc.stdin.end();
    const code = await exitPromise;
    if (code !== 0) {
      throw new Error(`FFmpeg direct pipe failed (exit ${code}):\n${stderr}`);
    }
  } finally {
    await backend.dispose();
  }

  return {
    backendUsed: backend.name,
    framesRendered,
    durationMs: Date.now() - t0
  };
}

export function concatVideoChunksWithAudio(
  chunkMp4Paths: string[],
  audioWavPath: string | undefined,
  outputMp4Path: string,
  profile: RenderProfileConfig
): void {
  fs.mkdirSync(path.dirname(outputMp4Path), { recursive: true });
  const listPath = path.join(path.dirname(outputMp4Path), 'concat_chunks.txt');
  const lines = chunkMp4Paths.map((p) => `file '${path.resolve(p).replace(/'/g, "'\\''")}'`);
  fs.writeFileSync(listPath, lines.join('\n'), 'utf-8');

  const args: string[] = [
    '-y',
    '-f', 'concat',
    '-safe', '0',
    '-i', listPath
  ];

  if (audioWavPath && fs.existsSync(audioWavPath)) {
    args.push('-i', audioWavPath);
    args.push(
      '-map', '0:v:0',
      '-map', '1:a:0',
      '-c:v', 'copy',
      '-c:a', profile.audioCodec,
      '-b:a', profile.audioBitrate,
      '-ar', String(profile.audioSampleRate),
      '-shortest'
    );
  } else {
    args.push('-c:v', 'copy');
  }

  args.push('-movflags', '+faststart', outputMp4Path);

  const res = runExec('ffmpeg', args);
  if (res.status !== 0) {
    throw new Error(`FFmpeg concat failed (exit ${res.status}):\n${res.stderr}`);
  }
}

export function validateEncodedVideo(
  mp4Path: string,
  expected: { width: number; height: number; fps: number; minDurationSec?: number; requireAudio?: boolean }
): QcReport {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!fs.existsSync(mp4Path)) {
    return {
      ok: false,
      filePath: mp4Path,
      fileSizeBytes: 0,
      width: 0,
      height: 0,
      fps: 0,
      durationSec: 0,
      hasVideo: false,
      hasAudio: false,
      blackFrameSpans: 0,
      errors: [`Output file not found: ${mp4Path}`],
      warnings
    };
  }

  const stat = fs.statSync(mp4Path);
  const probe = runExec('ffprobe', [
    '-v', 'error',
    '-show_streams',
    '-show_format',
    '-of', 'json',
    mp4Path
  ]);

  if (probe.status !== 0) {
    return {
      ok: false,
      filePath: mp4Path,
      fileSizeBytes: stat.size,
      width: 0,
      height: 0,
      fps: 0,
      durationSec: 0,
      hasVideo: false,
      hasAudio: false,
      blackFrameSpans: 0,
      errors: [`ffprobe failed: ${probe.stderr}`],
      warnings
    };
  }

  const meta = JSON.parse(probe.stdout) as {
    streams?: Array<{
      codec_type?: string;
      width?: number;
      height?: number;
      avg_frame_rate?: string;
      duration?: string;
    }>;
    format?: { duration?: string };
  };

  const vStream = meta.streams?.find((s) => s.codec_type === 'video');
  const aStream = meta.streams?.find((s) => s.codec_type === 'audio');
  const hasVideo = Boolean(vStream);
  const hasAudio = Boolean(aStream);

  const width = vStream?.width ?? 0;
  const height = vStream?.height ?? 0;
  let fps = 0;
  if (vStream?.avg_frame_rate) {
    const [num, den] = vStream.avg_frame_rate.split('/').map(Number);
    fps = den ? Number((num / den).toFixed(2)) : Number(num);
  }
  const durationSec = Number(Number(meta.format?.duration ?? vStream?.duration ?? 0).toFixed(2));

  if (!hasVideo) errors.push('Missing video stream');
  if (expected.requireAudio !== false && !hasAudio) errors.push('Missing audio stream');
  if (width !== expected.width || height !== expected.height) {
    errors.push(`Resolution mismatch: got ${width}x${height}, expected ${expected.width}x${expected.height}`);
  }
  if (Math.abs(fps - expected.fps) > 1.0) {
    errors.push(`FPS mismatch: got ${fps}, expected ${expected.fps}`);
  }
  if (expected.minDurationSec !== undefined && durationSec < expected.minDurationSec * 0.9) {
    errors.push(`Duration too short: got ${durationSec}s, expected >= ${expected.minDurationSec}s`);
  }

  // Detect unintended long black spans (> 0.8s)
  const blackRes = runExec('ffmpeg', [
    '-i', mp4Path,
    '-vf', 'blackdetect=d=0.8:pix_th=0.08',
    '-an',
    '-f', 'null',
    '-'
  ]);
  const blackMatches = blackRes.stderr.match(/black_start:/g) ?? [];
  if (blackMatches.length > 0) {
    warnings.push(`Detected ${blackMatches.length} prolonged black span(s) (>0.8s)`);
  }

  return {
    ok: errors.length === 0,
    filePath: mp4Path,
    fileSizeBytes: stat.size,
    width,
    height,
    fps,
    durationSec,
    hasVideo,
    hasAudio,
    blackFrameSpans: blackMatches.length,
    errors,
    warnings
  };
}
