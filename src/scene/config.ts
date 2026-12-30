import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export interface RenderProfileConfig {
  name: 'preview' | 'production' | 'explainer' | 'master';
  width: number;
  height: number;
  logicalWidth: number;
  logicalHeight: number;
  pixelScale: number;
  fps: number;
  videoCodec: string;
  crf: number;
  preset: string;
  pixFmt: string;
  colorSpace: string;
  audioCodec: string;
  audioBitrate: string;
  audioSampleRate: number;
  audioLufs: number;
  audioTruePeak: number;
  chunkSeconds: number;
  maxParallel: number;
  particleDensityScale: number;
}

export interface RenderProfilesFile {
  schemaVersion: string;
  defaultProfile: 'preview' | 'production' | 'explainer' | 'master';
  aspectRatio: string;
  logicalResolution: { width: number; height: number };
  profiles: Record<'preview' | 'production' | 'explainer' | 'master', RenderProfileConfig>;
}

export interface EngineConfig {
  engineVersion: string;
  defaultBackend: 'auto' | 'software' | 'pixi';
  supportedBackends: string[];
  pixelRules: {
    nearestNeighborOnly: boolean;
    integerScaling: boolean;
    dithering: string;
    outlineMode: string;
    alphaThreshold: number;
  };
  audio: {
    defaultSampleRate: number;
    duckingThresholdDb: number;
    duckingRatio: number;
    duckingAttackMs: number;
    duckingReleaseMs: number;
    bgmDefaultVolume: number;
    bgmDuckedVolume: number;
    dialogueDefaultVolume: number;
    sfxDefaultVolume: number;
    fadeInSec: number;
    fadeOutSec: number;
  };
  checkpoints: {
    intervalFrames: number;
    cleanupTempFrames: boolean;
  };
  cache: {
    directory: string;
    hashAlgorithm: string;
  };
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(__dirname, '..', '..');

let cachedProfiles: RenderProfilesFile | null = null;
let cachedEngine: EngineConfig | null = null;

export function loadRenderProfiles(): RenderProfilesFile {
  if (!cachedProfiles) {
    const filePath = path.join(REPO_ROOT, 'config', 'render_profiles.json');
    cachedProfiles = JSON.parse(fs.readFileSync(filePath, 'utf-8')) as RenderProfilesFile;
  }
  return cachedProfiles;
}

export function getRenderProfile(name?: string): RenderProfileConfig {
  const file = loadRenderProfiles();
  const key = (name ?? file.defaultProfile) as 'preview' | 'production' | 'explainer' | 'master';
  const profile = file.profiles[key];
  if (!profile) {
    throw new Error(`Unknown render profile "${name}". Available: ${Object.keys(file.profiles).join(', ')}`);
  }
  return profile;
}

export function loadEngineConfig(): EngineConfig {
  if (!cachedEngine) {
    const filePath = path.join(REPO_ROOT, 'config', 'engine.json');
    cachedEngine = JSON.parse(fs.readFileSync(filePath, 'utf-8')) as EngineConfig;
  }
  return cachedEngine;
}
