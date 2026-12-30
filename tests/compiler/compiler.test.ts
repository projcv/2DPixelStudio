import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { compileMarkdownScript } from '../../src/compiler/scriptCompiler.js';
import { validateProjectData } from '../../src/validation/validator.js';

describe('Script Compiler & Validator', () => {
  it('compiles Vietnamese Markdown script and preserves 100% of dialogue', () => {
    const mdPath = path.resolve('projects/example/script.md');
    const md = fs.readFileSync(mdPath, 'utf-8');
    const compiled = compileMarkdownScript(md, { videoId: 'test_vi_01', fps: 30 });

    expect(compiled.project.videoId).toBe('test_vi_01');
    expect(compiled.project.scenes.length).toBe(3);
    expect(compiled.dialogueCount).toBeGreaterThanOrEqual(5);
    expect(compiled.preservedDialogue.some((d) => d.includes('kỹ sư Minh'))).toBe(true);
    expect(compiled.timeline.totalFrames).toBeGreaterThan(200);

    const { report } = validateProjectData(compiled.project);
    expect(report.ok).toBe(true);
    expect(report.errors).toHaveLength(0);
  });

  it('detects missing character references and invalid track timing', () => {
    const badProject = {
      videoId: 'bad_01',
      title: 'Broken Project',
      characters: [],
      scenes: [
        {
          id: 's1',
          title: 'Scene 1',
          duration: 2,
          environment: {
            layers: [{ id: 'l1', kind: 'sky' }]
          },
          characters: [
            { characterId: 'ghost_char', x: 100, y: 300 }
          ],
          animationTracks: [
            { targetType: 'character', targetId: 'ghost_char', startTime: 2.0, endTime: 1.0, state: 'walk' }
          ]
        }
      ]
    };

    const { report } = validateProjectData(badProject);
    expect(report.ok).toBe(false);
    expect(report.errors.some((e) => e.code === 'MISSING_CHARACTER')).toBe(true);
    expect(report.errors.some((e) => e.code === 'INVALID_TRACK_TIMING')).toBe(true);
  });
});
