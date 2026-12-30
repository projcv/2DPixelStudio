import type { CameraKeyframe } from '../scene/schema.js';
import type { EvaluatedCharacterPose } from '../animation/stateMachine.js';
import { evaluateEasing, lerp } from '../animation/easing.js';
import { hashInt } from '../scene/rng.js';

export interface CameraState {
  x: number;
  y: number;
  zoom: number;
  shakeX: number;
  shakeY: number;
}

export function evaluateCameraAtTime(
  keyframes: CameraKeyframe[],
  localTime: number,
  frameIndex: number,
  characterPoses: Map<string, EvaluatedCharacterPose>,
  logicalWidth: number,
  logicalHeight: number
): CameraState {
  const defaultX = logicalWidth / 2;
  const defaultY = logicalHeight / 2;

  if (keyframes.length === 0) {
    return { x: defaultX, y: defaultY, zoom: 1, shakeX: 0, shakeY: 0 };
  }

  const sorted = [...keyframes].sort((a, b) => a.time - b.time);
  let prev = sorted[0];
  let next = sorted[sorted.length - 1];

  if (localTime <= sorted[0].time) {
    prev = sorted[0];
    next = sorted[0];
  } else if (localTime >= sorted[sorted.length - 1].time) {
    prev = sorted[sorted.length - 1];
    next = sorted[sorted.length - 1];
  } else {
    for (let i = 0; i < sorted.length - 1; i++) {
      if (localTime >= sorted[i].time && localTime <= sorted[i + 1].time) {
        prev = sorted[i];
        next = sorted[i + 1];
        break;
      }
    }
  }

  const span = next.time - prev.time;
  const rawT = span > 0.0001 ? (localTime - prev.time) / span : 0;
  const eased = evaluateEasing(rawT, next.easing ?? prev.easing ?? 'easeInOut');

  let x = lerp(prev.x, next.x, eased);
  let y = lerp(prev.y, next.y, eased);
  const zoom = lerp(prev.zoom, next.zoom, eased);

  const followId = prev.followTargetId ?? next.followTargetId;
  if (followId) {
    const pose = characterPoses.get(followId);
    if (pose) {
      x = lerp(x, pose.x, 0.75);
      y = lerp(y, pose.y - 24, 0.65);
    }
  }

  let shakeX = 0;
  let shakeY = 0;
  for (const kf of sorted) {
    if (kf.shakeIntensity > 0 && kf.shakeDuration > 0) {
      const dt = localTime - kf.time;
      if (dt >= 0 && dt <= kf.shakeDuration) {
        const decay = 1 - dt / kf.shakeDuration;
        const amp = kf.shakeIntensity * decay;
        shakeX += Math.round((hashInt(frameIndex * 17 + 3) * 2 - 1) * amp);
        shakeY += Math.round((hashInt(frameIndex * 31 + 9) * 2 - 1) * amp);
      }
    }
  }

  return { x, y, zoom, shakeX, shakeY };
}

export function worldToScreen(
  worldX: number,
  worldY: number,
  cam: CameraState,
  logicalWidth: number,
  logicalHeight: number,
  parallax = 1.0
): { x: number; y: number } {
  const cx = logicalWidth / 2;
  const cy = logicalHeight / 2;
  const camOffsetX = (cam.x - cx) * parallax;
  const camOffsetY = (cam.y - cy) * parallax;
  const sx = (worldX - cx - camOffsetX) * cam.zoom + cx + cam.shakeX;
  const sy = (worldY - cy - camOffsetY) * cam.zoom + cy + cam.shakeY;
  return { x: Math.round(sx), y: Math.round(sy) };
}
