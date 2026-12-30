import type { PixelProject } from '../scene/schema.js';
import type { ActiveSceneFrame } from '../scene/timeline.js';
import type { ProcessedAsset } from '../assets/pipeline.js';
import type { RenderProfileConfig } from '../scene/config.js';
import type { PixelBuffer } from '../assets/pixelBuffer.js';

export type BackendKind = 'auto' | 'software' | 'pixi';

export interface RenderFrameContext {
  project: PixelProject;
  frame: ActiveSceneFrame;
  profile: RenderProfileConfig;
  assets: Map<string, ProcessedAsset>;
}

export interface RenderBackend {
  readonly name: 'software' | 'pixi';
  init(profile: RenderProfileConfig): Promise<void>;
  renderLogicalFrame(ctx: RenderFrameContext): PixelBuffer;
  renderOutputFrame(ctx: RenderFrameContext): PixelBuffer;
  dispose(): Promise<void>;
}
