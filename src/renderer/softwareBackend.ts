import type { RenderProfileConfig } from '../scene/config.js';
import type { CharacterDefinition } from '../scene/schema.js';
import type { RenderBackend, RenderFrameContext } from './backend.js';
import { PixelBuffer, parseHexColor } from '../assets/pixelBuffer.js';
import { evaluateCharacterAtTime, type EvaluatedCharacterPose } from '../animation/stateMachine.js';
import { evaluateObjectAtTime } from '../objects/interaction.js';
import { evaluateCameraAtTime, worldToScreen } from '../camera/cameraEngine.js';
import { renderEnvironmentLayer } from '../compositing/environmentRenderer.js';
import { renderProceduralCharacter } from '../characters/characterRenderer.js';
import { renderProceduralObject } from '../objects/objectRenderer.js';
import { renderParticles } from '../particles/particleSystem.js';
import { applyPixelLighting, renderContactShadow } from '../lighting/lightingEngine.js';
import { applyTransitionOverlay, renderHudOverlay } from '../compositing/hudRenderer.js';

export class SoftwareRenderBackend implements RenderBackend {
  readonly name = 'software' as const;
  private profile!: RenderProfileConfig;

  async init(profile: RenderProfileConfig): Promise<void> {
    this.profile = profile;
  }

  renderLogicalFrame(ctx: RenderFrameContext): PixelBuffer {
    const { project, frame, profile, assets } = ctx;
    const { scene, localTime, frameIndex, transitionProgress } = frame;
    const lw = profile.logicalWidth;
    const lh = profile.logicalHeight;
    const buf = new PixelBuffer(lw, lh);

    // 1. Background clear
    buf.clear(parseHexColor(scene.environment.backgroundColor));

    // 2. Build character definition lookup & evaluate all character poses
    const charDefMap = new Map<string, CharacterDefinition>();
    for (const c of project.characters) charDefMap.set(c.id, c);

    const charPoses = new Map<string, EvaluatedCharacterPose>();
    for (const sc of scene.characters) {
      const def = charDefMap.get(sc.characterId);
      charPoses.set(
        sc.characterId,
        evaluateCharacterAtTime(sc, def, scene.animationTracks, localTime)
      );
    }

    // 3. Evaluate camera
    const cam = evaluateCameraAtTime(scene.cameraTracks, localTime, frameIndex, charPoses, lw, lh);

    // 4. Evaluate interactive objects
    const evalObjects = scene.objects.map((o) =>
      evaluateObjectAtTime(o, scene.animationTracks, charPoses, localTime)
    );

    // 5. Render environment layers sorted by zIndex (< 20 are background/midground)
    const sortedEnv = [...scene.environment.layers].sort((a, b) => a.zIndex - b.zIndex);
    for (const layer of sortedEnv) {
      if (layer.zIndex < 20) {
        renderEnvironmentLayer(buf, layer, scene.environment.timeOfDay, localTime, project.seed, cam, assets, project.styleProfile);
      }
    }

    // 6. Render contact shadows for grounded characters & objects
    for (const pose of charPoses.values()) {
      const pt = worldToScreen(pose.x, pose.y, cam, lw, lh, 1.0);
      renderContactShadow(buf, pt.x, pt.y, Math.round(10 * pose.scale * cam.zoom), Math.round(3 * cam.zoom));
    }

    // 7. Render characters & objects sorted by zIndex
    type DrawItem = { zIndex: number; draw: () => void };
    const drawables: DrawItem[] = [];

    for (const pose of charPoses.values()) {
      drawables.push({
        zIndex: pose.zIndex,
        draw: () => {
          const def = charDefMap.get(pose.characterId);
          const asset = def?.spriteSheet ? assets.get(def.spriteSheet) : undefined;
          let sprite: PixelBuffer;
          if (asset?.frames && asset.frames.length > 0) {
            const idx = Math.floor(pose.cyclePhase * asset.frames.length) % asset.frames.length;
            sprite = asset.frames[idx];
          } else if (asset?.buffer) {
            sprite = asset.buffer;
          } else {
            const fallbackDef: CharacterDefinition = def ?? {
              id: pose.characterId,
              name: pose.characterId,
              palette: {
                skin: '#f2c29b',
                hair: '#3a2d28',
                outfitPrimary: '#3e6fa8',
                outfitSecondary: '#26344a',
                outline: '#181425'
              },
              proportions: { width: 28, height: 52, headRatio: 0.28 },
              outfit: 'casual',
              hairStyle: 'short',
              accessories: [],
              scale: 1,
              anchor: { x: 0.5, y: 1.0 },
              attachmentPoints: { handRight: { x: 0.78, y: 0.55 } },
              supportedStates: ['idle', 'walk', 'talk']
            };
            sprite = renderProceduralCharacter(fallbackDef, pose);
          }

          const pt = worldToScreen(pose.x, pose.y + pose.bobY, cam, lw, lh, 1.0);
          const drawScale = pose.scale * cam.zoom;
          const anchorX = def?.anchor.x ?? 0.5;
          const anchorY = def?.anchor.y ?? 1.0;
          const dstX = pt.x - Math.round(sprite.width * drawScale * anchorX);
          const dstY = pt.y - Math.round(sprite.height * drawScale * anchorY);
          buf.blit(sprite, dstX, dstY, {
            scale: drawScale,
            flipX: pose.facing === 'left'
          });
        }
      });
    }

    for (const obj of evalObjects) {
      drawables.push({
        zIndex: obj.zIndex,
        draw: () => {
          // Render motion trail first if enabled
          if (obj.trail.length > 0) {
            const trailCol = parseHexColor(obj.trailColor ?? obj.color);
            obj.trail.forEach((ptWorld, idx) => {
              const pt = worldToScreen(ptWorld.x + obj.width / 2, ptWorld.y + obj.height / 2, cam, lw, lh, 1.0);
              const alpha = Math.max(30, Math.round(180 * (1 - idx / obj.trail.length)));
              const r = Math.max(1, Math.round((obj.width * 0.35) * (1 - idx / (obj.trail.length * 1.4))));
              buf.fillCircle(pt.x, pt.y, r, { r: trailCol.r, g: trailCol.g, b: trailCol.b, a: alpha });
            });
          }

          const asset = obj.assetId ? assets.get(obj.assetId) : undefined;
          const sprite = asset?.buffer ?? renderProceduralObject(obj);
          const pt = worldToScreen(obj.x, obj.y, cam, lw, lh, 1.0);
          buf.blit(sprite, pt.x - 2, pt.y - 2, { scale: cam.zoom });
        }
      });
    }

    drawables.sort((a, b) => a.zIndex - b.zIndex);
    for (const d of drawables) d.draw();

    // 8. Foreground environment layers (zIndex >= 20)
    for (const layer of sortedEnv) {
      if (layer.zIndex >= 20) {
        renderEnvironmentLayer(buf, layer, scene.environment.timeOfDay, localTime, project.seed, cam, assets, project.styleProfile);
      }
    }

    // 9. Particles
    renderParticles(buf, scene.particles, localTime, project.seed, cam, profile.particleDensityScale);

    // 10. Pixel-quantized lighting pass
    applyPixelLighting(buf, scene.lighting, localTime, cam);

    // 11. HUD overlay (time badges, callouts, subtitles)
    renderHudOverlay(buf, scene.hud, localTime, cam);

    // 12. Scene transition overlay
    applyTransitionOverlay(buf, scene.transitionIn, transitionProgress, frameIndex);

    return buf;
  }

  renderOutputFrame(ctx: RenderFrameContext): PixelBuffer {
    const logical = this.renderLogicalFrame(ctx);
    const scaleX = Math.max(1, Math.round(this.profile.width / logical.width));
    return logical.upscaleNearest(scaleX);
  }

  async dispose(): Promise<void> {
    // Nothing to release for pure memory buffer
  }
}
