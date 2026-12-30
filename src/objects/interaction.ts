import type { AnimationTrack, SceneObject } from '../scene/schema.js';
import type { EvaluatedCharacterPose } from '../animation/stateMachine.js';
import { evaluateEasing, lerp } from '../animation/easing.js';

export interface EvaluatedObjectState {
  id: string;
  name: string;
  kind: SceneObject['kind'];
  assetId?: string;
  x: number;
  y: number;
  width: number;
  height: number;
  color: string;
  accentColor?: string;
  zIndex: number;
  attachedToCharacterId?: string;
  trail: Array<{ x: number; y: number }>;
  trailColor?: string;
}

export function evaluateObjectAtTime(
  obj: SceneObject,
  tracks: AnimationTrack[],
  characterPoses: Map<string, EvaluatedCharacterPose>,
  localTime: number
): EvaluatedObjectState {
  let x = obj.x;
  let y = obj.y;
  let attachedTo = obj.attachedTo ? { ...obj.attachedTo } : undefined;
  let activeThrow: {
    startTime: number;
    originX: number;
    originY: number;
    vx: number;
    vy: number;
    gravity: number;
  } | null = null;

  // Apply explicit object motion tracks
  const objTracks = tracks
    .filter((tr) => tr.targetType === 'object' && tr.targetId === obj.id)
    .sort((a, b) => a.startTime - b.startTime);

  for (const tr of objTracks) {
    if (localTime < tr.startTime) continue;
    if (localTime >= tr.endTime) {
      if (tr.toX !== undefined) x = tr.toX;
      if (tr.toY !== undefined) y = tr.toY;
      continue;
    }
    const dur = Math.max(0.0001, tr.endTime - tr.startTime);
    const t = evaluateEasing((localTime - tr.startTime) / dur, tr.easing ?? 'linear');
    x = lerp(tr.fromX ?? x, tr.toX ?? x, t);
    y = lerp(tr.fromY ?? y, tr.toY ?? y, t);
  }

  // Apply character-object interactions (grab, hold, throw, drop)
  const interactionTracks = tracks
    .filter((tr) => tr.interaction && tr.interaction.objectId === obj.id)
    .sort((a, b) => a.startTime - b.startTime);

  for (const tr of interactionTracks) {
    if (localTime < tr.startTime || !tr.interaction) continue;
    const inter = tr.interaction;
    if (inter.action === 'grab' || inter.action === 'hold') {
      attachedTo = { characterId: tr.targetId, anchor: inter.anchor };
      activeThrow = null;
    } else if (inter.action === 'drop') {
      const charPose = characterPoses.get(tr.targetId);
      const anchor = charPose?.anchors[inter.anchor];
      const ox = anchor?.x ?? x;
      const oy = anchor?.y ?? y;
      attachedTo = undefined;
      activeThrow = {
        startTime: tr.startTime,
        originX: ox,
        originY: oy,
        vx: 0,
        vy: 0,
        gravity: inter.gravity ?? (obj.gravity || 260)
      };
    } else if (inter.action === 'throw') {
      const charPose = characterPoses.get(tr.targetId);
      const anchor = charPose?.anchors[inter.anchor];
      const ox = anchor?.x ?? x;
      const oy = anchor?.y ?? y;
      const dir = charPose?.facing === 'left' ? -1 : 1;
      attachedTo = undefined;
      activeThrow = {
        startTime: tr.startTime,
        originX: ox,
        originY: oy,
        vx: inter.throwVx ?? dir * 110,
        vy: inter.throwVy ?? -85,
        gravity: inter.gravity ?? (obj.gravity || 260)
      };
    }
  }

  const trail: Array<{ x: number; y: number }> = [];

  if (attachedTo) {
    const pose = characterPoses.get(attachedTo.characterId);
    const anchor = pose?.anchors[attachedTo.anchor];
    if (anchor) {
      x = anchor.x - obj.width / 2;
      y = anchor.y - obj.height / 2;
    }
  } else if (activeThrow) {
    const dt = Math.max(0, localTime - activeThrow.startTime);
    x = activeThrow.originX + activeThrow.vx * dt;
    y = activeThrow.originY + activeThrow.vy * dt + 0.5 * activeThrow.gravity * dt * dt;
    if (obj.groundY !== undefined && y > obj.groundY) {
      y = obj.groundY;
    }
    if (obj.leaveTrail) {
      const steps = 10;
      for (let i = 1; i <= steps; i++) {
        const ptDt = Math.max(0, dt - i * 0.03);
        const tx = activeThrow.originX + activeThrow.vx * ptDt;
        let ty = activeThrow.originY + activeThrow.vy * ptDt + 0.5 * activeThrow.gravity * ptDt * ptDt;
        if (obj.groundY !== undefined && ty > obj.groundY) ty = obj.groundY;
        trail.push({ x: Math.round(tx), y: Math.round(ty) });
      }
    }
  } else if (obj.vx !== 0 || obj.vy !== 0 || obj.gravity !== 0) {
    const dt = localTime;
    x = obj.x + obj.vx * dt;
    y = obj.y + obj.vy * dt + 0.5 * obj.gravity * dt * dt;
    if (obj.groundY !== undefined && y > obj.groundY) {
      y = obj.groundY;
    }
    if (obj.leaveTrail && dt > 0) {
      const steps = 12;
      for (let i = 1; i <= steps; i++) {
        const ptDt = Math.max(0, dt - i * 0.025);
        const tx = obj.x + obj.vx * ptDt;
        let ty = obj.y + obj.vy * ptDt + 0.5 * obj.gravity * ptDt * ptDt;
        if (obj.groundY !== undefined && ty > obj.groundY) ty = obj.groundY;
        trail.push({ x: Math.round(tx), y: Math.round(ty) });
      }
    }
  } else if (obj.leaveTrail && objTracks.length > 0) {
    const steps = 8;
    for (let i = 1; i <= steps; i++) {
      const sampleT = Math.max(0, localTime - i * 0.03);
      let sx = obj.x;
      let sy = obj.y;
      for (const tr of objTracks) {
        if (sampleT < tr.startTime) continue;
        if (sampleT >= tr.endTime) {
          if (tr.toX !== undefined) sx = tr.toX;
          if (tr.toY !== undefined) sy = tr.toY;
          continue;
        }
        const dur = Math.max(0.0001, tr.endTime - tr.startTime);
        const k = evaluateEasing((sampleT - tr.startTime) / dur, tr.easing ?? 'linear');
        sx = lerp(tr.fromX ?? sx, tr.toX ?? sx, k);
        sy = lerp(tr.fromY ?? sy, tr.toY ?? sy, k);
      }
      trail.push({ x: Math.round(sx), y: Math.round(sy) });
    }
  }

  return {
    id: obj.id,
    name: obj.name,
    kind: obj.kind,
    assetId: obj.assetId,
    x: Math.round(x),
    y: Math.round(y),
    width: obj.width,
    height: obj.height,
    color: obj.color,
    accentColor: obj.accentColor,
    zIndex: obj.zIndex,
    attachedToCharacterId: attachedTo?.characterId,
    trail,
    trailColor: obj.trailColor
  };
}
