import { describe, it, expect } from 'vitest';
import { evaluateCharacterAtTime } from '../../src/animation/stateMachine.js';
import { evaluateObjectAtTime } from '../../src/objects/interaction.js';
import { evaluateCameraAtTime } from '../../src/camera/cameraEngine.js';
import { buildRenderChunks } from '../../src/scene/timeline.js';
import type { CharacterDefinition, SceneCharacter, SceneObject, AnimationTrack } from '../../src/scene/schema.js';

describe('Pixel Animation Engine Core', () => {
  const charDef: CharacterDefinition = {
    id: 'hero',
    name: 'Hero',
    palette: { skin: '#f2c29b', hair: '#222222', outfitPrimary: '#3366aa', outfitSecondary: '#223344', outline: '#111111' },
    proportions: { width: 28, height: 52, headRatio: 0.28 },
    outfit: 'casual',
    hairStyle: 'short',
    accessories: [],
    scale: 1,
    anchor: { x: 0.5, y: 1.0 },
    attachmentPoints: { handRight: { x: 0.8, y: 0.55 } },
    supportedStates: ['idle', 'walk', 'grab', 'throw']
  };

  const sceneChar: SceneCharacter = {
    characterId: 'hero',
    x: 60,
    y: 350,
    facing: 'right',
    scale: 1,
    zIndex: 20,
    initialState: 'idle',
    initialExpression: 'neutral'
  };

  it('evaluates character walk interpolation and object grab -> throw ballistic trajectory', () => {
    const tracks: AnimationTrack[] = [
      { targetType: 'character', targetId: 'hero', startTime: 0, endTime: 1, state: 'walk', fromX: 60, toX: 120, loop: true, playbackSpeed: 1 },
      { targetType: 'character', targetId: 'hero', startTime: 1, endTime: 1.5, state: 'grab', loop: false, playbackSpeed: 1, interaction: { action: 'grab', objectId: 'ball1', anchor: 'handRight' } },
      { targetType: 'character', targetId: 'hero', startTime: 1.5, endTime: 2.0, state: 'throw', loop: false, playbackSpeed: 1, interaction: { action: 'throw', objectId: 'ball1', anchor: 'handRight', throwVx: 100, throwVy: -80, gravity: 200 } }
    ];

    const obj: SceneObject = {
      id: 'ball1',
      name: 'Ball',
      kind: 'ball',
      x: 125,
      y: 340,
      width: 10,
      height: 10,
      color: '#ffaa00',
      zIndex: 22,
      gravity: 200,
      vx: 0,
      vy: 0,
      groundY: 350,
      leaveTrail: true
    };

    const poseMidWalk = evaluateCharacterAtTime(sceneChar, charDef, tracks, 0.5);
    expect(poseMidWalk.state).toBe('walk');
    expect(poseMidWalk.x).toBeGreaterThan(75);
    expect(poseMidWalk.x).toBeLessThan(105);

    const poseGrab = evaluateCharacterAtTime(sceneChar, charDef, tracks, 1.2);
    const mapGrab = new Map([[poseGrab.characterId, poseGrab]]);
    const objHeld = evaluateObjectAtTime(obj, tracks, mapGrab, 1.2);
    expect(objHeld.attachedToCharacterId).toBe('hero');

    const poseThrow = evaluateCharacterAtTime(sceneChar, charDef, tracks, 2.0);
    const mapThrow = new Map([[poseThrow.characterId, poseThrow]]);
    const objThrown = evaluateObjectAtTime(obj, tracks, mapThrow, 2.0);
    expect(objThrown.attachedToCharacterId).toBeUndefined();
    expect(objThrown.x).toBeGreaterThan(poseThrow.x + 25);
    expect(objThrown.trail.length).toBeGreaterThan(0);
  });

  it('interpolates camera smoothly and produces deterministic shake', () => {
    const kfs = [
      { time: 0, x: 135, y: 240, zoom: 1.0, shakeIntensity: 0, shakeDuration: 0 },
      { time: 2, x: 185, y: 260, zoom: 1.5, shakeIntensity: 4, shakeDuration: 0.5 }
    ];
    const camMid = evaluateCameraAtTime(kfs, 1.0, 30, new Map(), 270, 480);
    expect(camMid.x).toBeCloseTo(160, 0);
    expect(camMid.zoom).toBeCloseTo(1.25, 2);

    const shakeA = evaluateCameraAtTime(kfs, 2.1, 63, new Map(), 270, 480);
    const shakeB = evaluateCameraAtTime(kfs, 2.1, 63, new Map(), 270, 480);
    expect(shakeA.shakeX).toBe(shakeB.shakeX);
    expect(shakeA.shakeY).toBe(shakeB.shakeY);
  });

  it('partitions timeline into contiguous non-overlapping chunks', () => {
    const chunks = buildRenderChunks(330, 30, 6.0);
    expect(chunks.length).toBe(2);
    expect(chunks[0]).toEqual({ chunkIndex: 0, startFrame: 0, endFrame: 180, frameCount: 180 });
    expect(chunks[1]).toEqual({ chunkIndex: 1, startFrame: 180, endFrame: 330, frameCount: 150 });
  });
});
