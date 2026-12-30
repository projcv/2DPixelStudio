import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { synthesizeProjectAudio } from '../../src/audio/audioEngine.js';
import { buildTimeline } from '../../src/scene/timeline.js';
import { PixelProjectSchema } from '../../src/scene/schema.js';

describe('Audio Engine', () => {
  it('synthesizes pixel chiptune & SFX WAV without clipping and supports BGM ducking when dialogue exists', () => {
    const raw = JSON.parse(fs.readFileSync(path.resolve('projects/example/project.json'), 'utf-8'));
    const project = PixelProjectSchema.parse(raw);
    const timeline = buildTimeline(project, 30);

    const tmpWav = path.join(os.tmpdir(), `pixel_audio_test_${Date.now()}.wav`);
    const res = synthesizeProjectAudio(project, timeline, tmpWav, 44100);

    expect(fs.existsSync(tmpWav)).toBe(true);
    expect(fs.statSync(tmpWav).size).toBeGreaterThan(44);
    expect(res.cueCount).toBeGreaterThanOrEqual(5);
    expect(res.peakDb).toBeLessThanOrEqual(0.0);

    // Also verify automatic BGM ducking when a narration cue is present
    const narrated = {
      ...project,
      scenes: [
        {
          ...project.scenes[0],
          audioCues: [
            ...project.scenes[0].audioCues,
            { id: 'test_voice', kind: 'narration' as const, synthPreset: 'speech_tone' as const, startTime: 0.5, duration: 1.5, volume: 1.0, fadeIn: 0.05, fadeOut: 0.05, loop: false }
          ]
        }
      ]
    };
    const narrTimeline = buildTimeline(narrated, 30);
    const resDuck = synthesizeProjectAudio(narrated, narrTimeline, tmpWav, 44100);
    expect(resDuck.duckedWindows.length).toBe(1);

    fs.rmSync(tmpWav, { force: true });
  });
});
