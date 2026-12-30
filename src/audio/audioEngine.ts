import fs from 'node:fs';
import path from 'node:path';
import type { AudioCue, PixelProject, TimelineData } from '../scene/schema.js';
import { loadEngineConfig } from '../scene/config.js';
import { DeterministicRNG } from '../scene/rng.js';

export interface AudioMixResult {
  wavPath: string;
  durationSec: number;
  sampleRate: number;
  cueCount: number;
  duckedWindows: Array<{ startSec: number; endSec: number }>;
  peakDb: number;
}

function writeWavStereo16(filePath: string, left: Float32Array, right: Float32Array, sampleRate: number): void {
  const numSamples = left.length;
  const numChannels = 2;
  const bytesPerSample = 2;
  const dataSize = numSamples * numChannels * bytesPerSample;
  const buffer = Buffer.alloc(44 + dataSize);

  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write('WAVE', 8);
  buffer.write('fmt ', 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20); // PCM
  buffer.writeUInt16LE(numChannels, 22);
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * numChannels * bytesPerSample, 28);
  buffer.writeUInt16LE(numChannels * bytesPerSample, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write('data', 36);
  buffer.writeUInt32LE(dataSize, 40);

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    const l = Math.max(-1, Math.min(1, left[i]));
    const r = Math.max(-1, Math.min(1, right[i]));
    buffer.writeInt16LE(Math.round(l * 32767), offset);
    buffer.writeInt16LE(Math.round(r * 32767), offset + 2);
    offset += 4;
  }

  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, buffer);
}

function pulseWave(phase: number, duty = 0.5): number {
  const p = phase - Math.floor(phase);
  return p < duty ? 1 : -1;
}

function triangleWave(phase: number): number {
  const p = phase - Math.floor(phase);
  return p < 0.5 ? (p * 4 - 1) : (3 - p * 4);
}

function pixelNoise(t: number, rateHz: number, seed: number): number {
  const step = Math.floor(t * rateHz);
  let n = Math.imul(step ^ seed, 1103515245) + 12345;
  n = (n ^ (n >>> 15)) >>> 0;
  return (n % 2000) / 1000 - 1;
}

function synthCueSample(
  cue: AudioCue,
  localSec: number,
  durSec: number,
  seed: number
): number {
  const preset = cue.synthPreset ?? (
    cue.kind === 'bgm' ? 'bgm_pixel_science' :
    cue.kind === 'sfx' ? 'sfx_pixel_sting' :
    cue.kind === 'ambient' ? 'ambient_wind' : 'speech_tone'
  );
  const envIn = cue.fadeIn > 0 ? Math.min(1, localSec / cue.fadeIn) : Math.min(1, localSec / 0.01);
  const envOut = cue.fadeOut > 0 ? Math.min(1, Math.max(0, (durSec - localSec) / cue.fadeOut)) : Math.min(1, Math.max(0, (durSec - localSec) / 0.015));
  const env = envIn * envOut;

  switch (preset) {
    case 'bgm_pixel_science': {
      // Gentle 16-bit documentary chiptune: soft triangle bass + muted 25% pulse arpeggio
      const bpm = 104;
      const stepSec = 60 / bpm / 2; // 8th notes
      const stepIdx = Math.floor(localSec / stepSec);
      const stepFrac = (localSec % stepSec) / stepSec;
      const bassNotes = [130.81, 130.81, 146.83, 146.83, 164.81, 164.81, 146.83, 110.0];
      const arpNotes = [523.25, 659.25, 783.99, 659.25, 587.33, 739.99, 880.0, 739.99];
      const bassHz = bassNotes[Math.floor(stepIdx / 4) % bassNotes.length];
      const arpHz = arpNotes[stepIdx % arpNotes.length];
      const bass = triangleWave(localSec * bassHz) * 0.28;
      const arpEnv = Math.exp(-stepFrac * 6.5);
      const arp = pulseWave(localSec * arpHz, 0.25) * 0.09 * arpEnv;
      return (bass + arp) * env;
    }
    case 'sfx_pixel_type': {
      // Crisp 8-bit callout typewriter ticks
      const tickRate = 18;
      const frac = (localSec * tickRate) % 1;
      const tickEnv = frac < 0.22 ? Math.exp(-frac * 28) : 0;
      const hz = 1280 + ((Math.floor(localSec * tickRate) % 3) * 140);
      return pulseWave(localSec * hz, 0.25) * tickEnv * 0.42 * env;
    }
    case 'sfx_pixel_sting': {
      // Sharp retro pitch-drop square + crisp noise impact
      const freq = 620 * Math.exp(-localSec * 14) + 75;
      const sq = pulseWave(localSec * freq, 0.5) * Math.exp(-localSec * 10);
      const ns = pixelNoise(localSec, 9000, seed) * Math.exp(-localSec * 22) * 0.65;
      return (sq * 0.6 + ns) * 0.72 * env;
    }
    case 'sfx_pixel_bubble': {
      // Rising pixel liquid/venom bubble blips
      const idx = Math.floor(localSec * 9);
      const frac = (localSec * 9) % 1;
      const freq = 340 + idx * 55 + frac * 260;
      const blipEnv = Math.exp(-frac * 7);
      return triangleWave(localSec * freq) * blipEnv * 0.52 * env;
    }
    case 'sfx_pixel_buzz': {
      // Retro 8-bit bee wing buzz (modulated low pulse)
      const mod = 1 + 0.08 * Math.sin(2 * Math.PI * 18 * localSec);
      return pulseWave(localSec * 148 * mod, 0.22) * 0.24 * env;
    }
    case 'sfx_pixel_gunshot': {
      // Punchy "BỤP!" muzzle blast: heavy sub pitch-drop + crunchy retro noise burst
      const pitch = 240 * Math.exp(-localSec * 16) + 38;
      const body = triangleWave(localSec * pitch) * Math.exp(-localSec * 11) * 0.85;
      const crack = pixelNoise(localSec, 11000, seed + 7) * Math.exp(-localSec * 18) * 0.95;
      const lowPunch = pulseWave(localSec * (95 * Math.exp(-localSec * 9) + 32), 0.5) * Math.exp(-localSec * 14) * 0.45;
      return (body + crack + lowPunch) * 0.85 * env;
    }
    case 'sfx_pixel_ping': {
      // Crisp metallic "KENG!" glass/steel stress fracture ring
      const d1 = Math.exp(-localSec * 11);
      const d2 = Math.exp(-localSec * 18);
      const r1 = pulseWave(localSec * 1860, 0.25) * 0.35 * d1;
      const r2 = triangleWave(localSec * 2790) * 0.45 * d1;
      const r3 = pulseWave(localSec * 4180, 0.18) * 0.28 * d2;
      const click = pixelNoise(localSec, 16000, seed + 19) * Math.exp(-localSec * 65) * 0.65;
      return (r1 + r2 + r3 + click) * 0.82 * env;
    }
    case 'sfx_pixel_shatter': {
      // Explosive "CHOANG!!" glass shatter: sharp burst + 18 cascading crystalline shard tinkles
      const burst = pixelNoise(localSec, 14000, seed + 31) * Math.exp(-localSec * 9.5) * 0.72;
      const crunch = pixelNoise(localSec, 5500, seed + 53) * Math.exp(-localSec * 16) * 0.5;
      let tinkles = 0;
      for (let k = 0; k < 14; k++) {
        const onset = (k * 0.048) + ((k * 37) % 10) * 0.004;
        if (localSec >= onset) {
          const dt = localSec - onset;
          const hz = 2150 + ((k * 523) % 2800);
          const decay = Math.exp(-dt * (12 + (k % 5) * 3));
          tinkles += pulseWave(dt * hz, 0.22) * decay * 0.14;
        }
      }
      return (burst + crunch + tinkles) * 0.9 * env;
    }
    case 'sfx_pixel_heal': {
      // Warm 16-bit major-7th crystal chime arpeggio
      const notes = [523.25, 659.25, 783.99, 987.77, 1046.5];
      const idx = Math.min(notes.length - 1, Math.floor(localSec * 8));
      const noteLocal = localSec - idx / 8;
      const chimeEnv = Math.exp(-Math.max(0, noteLocal) * 6);
      const sig = pulseWave(localSec * notes[idx], 0.25) * 0.35 + triangleWave(localSec * notes[idx] * 0.5) * 0.3;
      return sig * chimeEnv * 0.55 * env;
    }
    case 'bgm_ambient':
    case 'bgm_tense':
    case 'bgm_heroic': {
      const notes = preset === 'bgm_tense'
        ? [110, 116.54, 130.81, 123.47]
        : preset === 'bgm_heroic'
          ? [196, 246.94, 293.66, 392]
          : [146.83, 174.61, 220, 196];
      const step = Math.floor(localSec * 1.5) % notes.length;
      const freq = notes[step];
      const pad = 0.55 * Math.sin(2 * Math.PI * freq * localSec) +
        0.25 * Math.sin(2 * Math.PI * freq * 1.5 * localSec) +
        0.15 * Math.sin(2 * Math.PI * freq * 0.5 * localSec);
      return pad * 0.35 * env;
    }
    case 'speech_tone': {
      // Clear synthetic speech-cadence formant pulse for deterministic offline/CI sync verification
      const rng = DeterministicRNG.fromString(cue.id, seed);
      const baseHz = 175 + (rng.next() * 75);
      const syllable = Math.sin(2 * Math.PI * 5.2 * localSec) > -0.25 ? 1 : 0.12;
      const pitchMod = 1 + 0.08 * Math.sin(2 * Math.PI * 2.1 * localSec);
      const sig = 0.6 * Math.sin(2 * Math.PI * baseHz * pitchMod * localSec) +
        0.3 * Math.sin(2 * Math.PI * baseHz * 2.02 * pitchMod * localSec);
      return sig * syllable * 0.48 * env;
    }
    case 'sfx_impact': {
      const decay = Math.exp(-localSec * 11);
      const thump = Math.sin(2 * Math.PI * (120 * Math.exp(-localSec * 6) + 38) * localSec);
      return thump * decay * 0.85 * env;
    }
    case 'sfx_whoosh': {
      const bell = Math.sin(Math.PI * Math.min(1, localSec / Math.max(0.05, durSec)));
      const sweep = Math.sin(2 * Math.PI * (220 + 480 * bell) * localSec);
      return sweep * bell * 0.45 * env;
    }
    case 'sfx_rewind': {
      const freq = 320 + 620 * ((localSec * 8) % 1);
      return Math.sin(2 * Math.PI * freq * localSec) * 0.4 * env;
    }
    case 'sfx_splash':
    case 'ambient_rain':
    case 'ambient_wind': {
      const n = Math.sin(localSec * 12345.67 + seed) * Math.cos(localSec * 5432.1);
      return n * 0.25 * env;
    }
    case 'sfx_spark':
    case 'sfx_click': {
      const decay = Math.exp(-localSec * 25);
      return Math.sin(2 * Math.PI * 1450 * localSec) * decay * 0.6 * env;
    }
    case 'sfx_footstep': {
      const decay = Math.exp(-localSec * 18);
      return Math.sin(2 * Math.PI * 95 * localSec) * decay * 0.55 * env;
    }
    default:
      return 0;
  }
}

export function synthesizeProjectAudio(
  project: PixelProject,
  timeline: TimelineData,
  outputWavPath: string,
  sampleRate = 44100
): AudioMixResult {
  const engineCfg = loadEngineConfig();
  const totalSamples = Math.max(1, Math.ceil(timeline.totalDuration * sampleRate));
  const bgmBuf = new Float32Array(totalSamples);
  const voiceBuf = new Float32Array(totalSamples);
  const sfxBuf = new Float32Array(totalSamples);

  const duckedWindows: Array<{ startSec: number; endSec: number }> = [];
  let cueCount = 0;

  const scheduleCue = (cue: AudioCue, globalStart: number, maxEnd: number): void => {
    const startSec = Math.max(0, globalStart);
    const durSec = cue.loop
      ? Math.max(0.1, maxEnd - startSec)
      : Math.min(maxEnd - startSec, cue.duration ?? (cue.kind === 'sfx' ? 0.45 : 2.0));
    if (durSec <= 0) return;

    const startIdx = Math.floor(startSec * sampleRate);
    const endIdx = Math.min(totalSamples, Math.floor((startSec + durSec) * sampleRate));
    const target = cue.kind === 'bgm' || cue.kind === 'ambient'
      ? bgmBuf
      : (cue.kind === 'dialogue' || cue.kind === 'narration' ? voiceBuf : sfxBuf);

    if (cue.kind === 'dialogue' || cue.kind === 'narration') {
      duckedWindows.push({ startSec, endSec: startSec + durSec });
    }

    for (let i = startIdx; i < endIdx; i++) {
      const localSec = (i - startIdx) / sampleRate;
      target[i] += synthCueSample(cue, localSec, durSec, project.seed) * cue.volume;
    }
    cueCount++;
  };

  for (const cue of project.globalAudio) {
    scheduleCue(cue, cue.startTime, timeline.totalDuration);
  }

  for (let i = 0; i < project.scenes.length; i++) {
    const scene = project.scenes[i];
    const slot = timeline.scenes[i];
    for (const cue of scene.audioCues) {
      scheduleCue(cue, slot.startTime + cue.startTime, slot.endTime);
    }
  }

  // Mix with smooth BGM ducking whenever dialogue/narration is active
  const left = new Float32Array(totalSamples);
  const right = new Float32Array(totalSamples);
  const duckRatio = engineCfg.audio.bgmDuckedVolume / Math.max(0.01, engineCfg.audio.bgmDefaultVolume);

  let currentDuck = 1.0;
  let maxAbs = 0.0001;

  for (let i = 0; i < totalSamples; i++) {
    const t = i / sampleRate;
    let voiceActive = false;
    for (const w of duckedWindows) {
      if (t >= w.startSec - 0.05 && t <= w.endSec + 0.12) {
        voiceActive = true;
        break;
      }
    }
    const targetDuck = voiceActive ? duckRatio : 1.0;
    currentDuck += (targetDuck - currentDuck) * 0.002;

    const mixed = bgmBuf[i] * currentDuck + voiceBuf[i] + sfxBuf[i];
    // Soft tanh limiter to prevent clipping
    const limited = Math.tanh(mixed);
    left[i] = limited;
    right[i] = limited;
    const abs = Math.abs(limited);
    if (abs > maxAbs) maxAbs = abs;
  }

  writeWavStereo16(outputWavPath, left, right, sampleRate);

  return {
    wavPath: outputWavPath,
    durationSec: timeline.totalDuration,
    sampleRate,
    cueCount,
    duckedWindows,
    peakDb: Number((20 * Math.log10(maxAbs)).toFixed(2))
  };
}
