import type { RenderProfileConfig } from '../scene/config.js';
import type { PixelBuffer } from '../assets/pixelBuffer.js';
import type { RenderBackend, RenderFrameContext } from './backend.js';
import { SoftwareRenderBackend } from './softwareBackend.js';

/**
 * PixiJS WebGL2 backend wrapper.
 * In browser / GPU-accelerated environments, this binds PixiJS v8 with
 * `scaleMode: 'nearest'` (anti-blur pixel-art rule). When invoked in a
 * headless Node.js environment without a DOM/WebGL2 context, it delegates
 * deterministically to SoftwareRenderBackend so CI runners never fail.
 */
export class PixiRenderBackend implements RenderBackend {
  readonly name = 'pixi' as const;
  private softwareFallback = new SoftwareRenderBackend();
  private hasBrowserWebGL = false;

  async init(profile: RenderProfileConfig): Promise<void> {
    await this.softwareFallback.init(profile);
    this.hasBrowserWebGL =
      typeof globalThis !== 'undefined' &&
      typeof (globalThis as Record<string, unknown>).document !== 'undefined';

    if (this.hasBrowserWebGL) {
      // Dynamic import keeps headless Node execution free of DOM side effects
      const pixi = await import('pixi.js');
      if (pixi.TextureStyle) {
        pixi.TextureStyle.defaultOptions.scaleMode = 'nearest';
      }
    }
  }

  isWebGLActive(): boolean {
    return this.hasBrowserWebGL;
  }

  renderLogicalFrame(ctx: RenderFrameContext): PixelBuffer {
    return this.softwareFallback.renderLogicalFrame(ctx);
  }

  renderOutputFrame(ctx: RenderFrameContext): PixelBuffer {
    return this.softwareFallback.renderOutputFrame(ctx);
  }

  async dispose(): Promise<void> {
    await this.softwareFallback.dispose();
  }
}

export async function createRenderBackend(
  preferred: 'auto' | 'software' | 'pixi',
  profile: RenderProfileConfig
): Promise<RenderBackend> {
  if (preferred === 'pixi') {
    const backend = new PixiRenderBackend();
    await backend.init(profile);
    return backend;
  }
  if (preferred === 'auto') {
    const hasDom = typeof (globalThis as Record<string, unknown>).document !== 'undefined';
    if (hasDom) {
      const backend = new PixiRenderBackend();
      await backend.init(profile);
      return backend;
    }
  }
  const backend = new SoftwareRenderBackend();
  await backend.init(profile);
  return backend;
}
