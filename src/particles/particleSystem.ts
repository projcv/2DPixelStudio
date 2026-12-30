import type { ParticleEmitter } from '../scene/schema.js';
import type { CameraState } from '../camera/cameraEngine.js';
import { worldToScreen } from '../camera/cameraEngine.js';
import { DeterministicRNG } from '../scene/rng.js';
import { PixelBuffer, parseHexColor, type RGBA } from '../assets/pixelBuffer.js';

const DEFAULT_COLORS: Record<ParticleEmitter['kind'], [RGBA, RGBA]> = {
  rain: [{ r: 165, g: 215, b: 255, a: 210 }, { r: 110, g: 170, b: 230, a: 180 }],
  snow: [{ r: 245, g: 250, b: 255, a: 240 }, { r: 205, g: 225, b: 245, a: 200 }],
  fog: [{ r: 215, g: 225, b: 235, a: 55 }, { r: 175, g: 190, b: 210, a: 35 }],
  smoke: [{ r: 130, g: 135, b: 145, a: 150 }, { r: 80, g: 85, b: 95, a: 100 }],
  fire: [{ r: 255, g: 195, b: 60, a: 245 }, { r: 235, g: 80, b: 30, a: 220 }],
  sparks: [{ r: 255, g: 240, b: 130, a: 255 }, { r: 255, g: 140, b: 40, a: 240 }],
  dust: [{ r: 210, g: 190, b: 155, a: 160 }, { r: 175, g: 155, b: 120, a: 110 }],
  water: [{ r: 100, g: 195, b: 245, a: 210 }, { r: 210, g: 245, b: 255, a: 220 }],
  explosion: [{ r: 255, g: 220, b: 85, a: 255 }, { r: 225, g: 65, b: 30, a: 235 }],
  debris: [{ r: 135, g: 105, b: 85, a: 255 }, { r: 90, g: 70, b: 58, a: 255 }],
  blood: [{ r: 195, g: 28, b: 38, a: 245 }, { r: 130, g: 16, b: 26, a: 230 }],
  floating: [{ r: 255, g: 245, b: 170, a: 220 }, { r: 170, g: 245, b: 215, a: 180 }],
  wind: [{ r: 230, g: 240, b: 245, a: 130 }, { r: 190, g: 210, b: 220, a: 90 }]
};

export function renderParticles(
  buf: PixelBuffer,
  emitters: ParticleEmitter[],
  localTime: number,
  seed: number,
  cam: CameraState,
  densityScale = 1.0
): void {
  for (const em of emitters) {
    if (localTime < em.startTime) continue;
    if (em.endTime !== undefined && localTime > em.endTime) continue;

    const rng = DeterministicRNG.fromString(em.id, seed);
    const count = Math.max(1, Math.round(em.density * densityScale));
    const rad = (em.directionDeg * Math.PI) / 180;
    const baseVx = Math.cos(rad) * em.speed;
    const baseVy = Math.sin(rad) * em.speed;
    const [defA, defB] = DEFAULT_COLORS[em.kind];
    const colA = em.color ? parseHexColor(em.color) : defA;
    const colB = em.secondaryColor ? parseHexColor(em.secondaryColor) : defB;

    for (let i = 0; i < count; i++) {
      const phaseOffset = rng.range(0, em.lifetime);
      const spawnX = em.x - em.width / 2 + rng.range(0, em.width);
      const spawnY = em.y - em.height / 2 + rng.range(0, em.height);
      const spreadAngle = rng.range(-0.35, 0.35);
      const speedJitter = rng.range(0.65, 1.35);
      const size = rng.int(1, em.kind === 'fog' || em.kind === 'smoke' ? 5 : 2);
      const useSecond = rng.next() > 0.5;

      const elapsed = localTime - em.startTime + phaseOffset;
      const age = elapsed % em.lifetime;
      const lifeRatio = age / em.lifetime;

      const vx = (baseVx * Math.cos(spreadAngle) - baseVy * Math.sin(spreadAngle)) * speedJitter;
      const vy = (baseVx * Math.sin(spreadAngle) + baseVy * Math.cos(spreadAngle)) * speedJitter;

      let gravity = 0;
      if (em.kind === 'blood' || em.kind === 'debris' || em.kind === 'water' || em.kind === 'sparks') {
        gravity = 95;
      } else if (em.kind === 'fire' || em.kind === 'smoke') {
        gravity = -25;
      }

      const wx = spawnX + vx * age + (em.kind === 'floating' || em.kind === 'snow' ? Math.sin(age * 4 + i) * 6 : 0);
      const wy = spawnY + vy * age + 0.5 * gravity * age * age;

      const pt = worldToScreen(wx, wy, cam, buf.width, buf.height, 1.0);
      const baseCol = useSecond ? colB : colA;
      const fadeAlpha = Math.round(baseCol.a * (1 - lifeRatio * 0.65));
      const color: RGBA = { r: baseCol.r, g: baseCol.g, b: baseCol.b, a: Math.max(0, fadeAlpha) };

      if (em.kind === 'rain') {
        buf.drawLine(pt.x, pt.y, pt.x + Math.round(vx * 0.04), pt.y + Math.round(vy * 0.05) + 4, color);
      } else if (em.kind === 'wind') {
        buf.drawLine(pt.x, pt.y, pt.x + 8, pt.y, color);
      } else if (em.kind === 'smoke' || em.kind === 'fog' || em.kind === 'explosion') {
        buf.fillCircle(pt.x, pt.y, size, color);
      } else {
        buf.fillRect(pt.x, pt.y, size, size, color);
      }
    }
  }
}
