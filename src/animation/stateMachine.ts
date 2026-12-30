import type {
  AnimationState,
  AnimationTrack,
  CharacterDefinition,
  ExpressionType,
  SceneCharacter
} from '../scene/schema.js';
import { evaluateEasing, lerp } from './easing.js';

export interface EvaluatedCharacterPose {
  characterId: string;
  x: number;
  y: number;
  facing: 'left' | 'right';
  scale: number;
  zIndex: number;
  state: AnimationState;
  expression: ExpressionType;
  cyclePhase: number;
  bobY: number;
  armAngleL: number;
  armAngleR: number;
  legStride: number;
  mouthOpen: number;
  anchors: Record<string, { x: number; y: number }>;
}

export function evaluateCharacterAtTime(
  sceneChar: SceneCharacter,
  def: CharacterDefinition | undefined,
  tracks: AnimationTrack[],
  localTime: number
): EvaluatedCharacterPose {
  let x = sceneChar.x;
  let y = sceneChar.y;
  let facing: 'left' | 'right' = sceneChar.facing;
  let state: AnimationState = sceneChar.initialState;
  let expression: ExpressionType = sceneChar.initialExpression;
  let playbackSpeed = 1;
  let stateStartTime = 0;

  const charTracks = tracks
    .filter((tr) => tr.targetType === 'character' && tr.targetId === sceneChar.characterId)
    .sort((a, b) => a.startTime - b.startTime);

  for (const tr of charTracks) {
    if (localTime < tr.startTime) continue;

    if (localTime >= tr.endTime) {
      if (tr.toX !== undefined) x = tr.toX;
      if (tr.toY !== undefined) y = tr.toY;
      if (tr.facing) facing = tr.facing;
      if (tr.state) {
        state = tr.state;
        stateStartTime = tr.startTime;
      }
      if (tr.expression) expression = tr.expression;
      continue;
    }

    const duration = Math.max(0.0001, tr.endTime - tr.startTime);
    const rawT = (localTime - tr.startTime) / duration;
    const easedT = evaluateEasing(rawT, tr.easing ?? 'easeInOut');

    const startX = tr.fromX ?? x;
    const startY = tr.fromY ?? y;
    if (tr.toX !== undefined) x = lerp(startX, tr.toX, easedT);
    if (tr.toY !== undefined) y = lerp(startY, tr.toY, easedT);
    if (tr.facing) facing = tr.facing;
    if (tr.state) {
      state = tr.state;
      stateStartTime = tr.startTime;
    }
    if (tr.expression) expression = tr.expression;
    playbackSpeed = tr.playbackSpeed ?? 1;
  }

  const elapsed = Math.max(0, (localTime - stateStartTime) * playbackSpeed);
  const cyclePhase = (elapsed * 2.0) % 1;
  const sinWave = Math.sin(elapsed * Math.PI * 4);

  let bobY = 0;
  let armAngleL = 0;
  let armAngleR = 0;
  let legStride = 0;
  let mouthOpen = 0;

  switch (state) {
    case 'idle':
      bobY = Math.round(Math.sin(elapsed * Math.PI * 2) * 1);
      break;
    case 'walk':
      bobY = -Math.abs(Math.round(Math.sin(elapsed * Math.PI * 6) * 2));
      legStride = Math.sin(elapsed * Math.PI * 6);
      armAngleL = -legStride * 0.5;
      armAngleR = legStride * 0.5;
      break;
    case 'run':
      bobY = -Math.abs(Math.round(Math.sin(elapsed * Math.PI * 10) * 3));
      legStride = Math.sin(elapsed * Math.PI * 10) * 1.4;
      armAngleL = -legStride * 0.8;
      armAngleR = legStride * 0.8;
      break;
    case 'jump':
      bobY = -Math.round(Math.sin(Math.min(1, elapsed * 2) * Math.PI) * 14);
      armAngleL = -0.9;
      armAngleR = -0.9;
      break;
    case 'fall':
      bobY = Math.round(Math.sin(elapsed * Math.PI * 8) * 1);
      armAngleL = -1.1;
      armAngleR = -1.1;
      break;
    case 'talk':
      bobY = Math.round(Math.sin(elapsed * Math.PI * 2) * 0.8);
      mouthOpen = Math.abs(Math.sin(elapsed * Math.PI * 7)) > 0.35 ? 1 : 0;
      armAngleR = Math.sin(elapsed * Math.PI * 3) * 0.35;
      break;
    case 'gesture':
      armAngleR = -0.7 + Math.sin(elapsed * Math.PI * 5) * 0.3;
      mouthOpen = expression === 'speaking' ? (Math.sin(elapsed * Math.PI * 7) > 0 ? 1 : 0) : 0;
      break;
    case 'grab':
    case 'hold':
      armAngleR = -0.45;
      armAngleL = -0.2;
      break;
    case 'throw':
      armAngleR = lerp(-1.2, 0.7, Math.min(1, elapsed * 4));
      break;
    case 'push':
    case 'pull':
      armAngleL = -0.5;
      armAngleR = -0.5;
      bobY = Math.round(sinWave * 1);
      break;
    case 'react':
    case 'collide':
      bobY = -Math.round(Math.abs(Math.sin(elapsed * Math.PI * 6)) * 3);
      armAngleL = -0.75;
      armAngleR = -0.75;
      break;
    default:
      bobY = Math.round(Math.sin(elapsed * Math.PI * 2) * 1);
      break;
  }

  const width = (def?.proportions.width ?? 28) * sceneChar.scale;
  const height = (def?.proportions.height ?? 52) * sceneChar.scale;
  const anchorX = def?.anchor.x ?? 0.5;
  const anchorY = def?.anchor.y ?? 1.0;
  const topLeftX = x - width * anchorX;
  const topLeftY = y - height * anchorY + bobY;

  const anchors: Record<string, { x: number; y: number }> = {};
  const rawAnchors = def?.attachmentPoints ?? {
    handRight: { x: 0.78, y: 0.55 },
    handLeft: { x: 0.22, y: 0.55 },
    headTop: { x: 0.5, y: 0.05 }
  };

  for (const [key, pt] of Object.entries(rawAnchors)) {
    const localX = facing === 'right' ? pt.x : (1 - pt.x);
    anchors[key] = {
      x: Math.round(topLeftX + localX * width),
      y: Math.round(topLeftY + pt.y * height)
    };
  }

  return {
    characterId: sceneChar.characterId,
    x: Math.round(x),
    y: Math.round(y),
    facing,
    scale: sceneChar.scale,
    zIndex: sceneChar.zIndex,
    state,
    expression,
    cyclePhase,
    bobY,
    armAngleL,
    armAngleR,
    legStride,
    mouthOpen,
    anchors
  };
}
