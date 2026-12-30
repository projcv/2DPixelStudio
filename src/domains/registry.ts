import type { PixelBuffer } from '../assets/pixelBuffer.js';
import type { StyleProfile } from '../styles/styleProfiles.js';
import type { CameraState } from '../camera/cameraEngine.js';

export interface DomainRenderContext {
  buf: PixelBuffer;
  domain: string;
  subject: string;
  localTime: number;
  seed: number;
  style: StyleProfile;
  cam: CameraState;
  params: Record<string, unknown>;
}

export type DomainRendererFn = (ctx: DomainRenderContext) => void;

const domainRegistry = new Map<string, DomainRendererFn>();

export function registerDomainRenderer(domain: string, fn: DomainRendererFn): void {
  domainRegistry.set(domain.toLowerCase(), fn);
}

export function renderDomainScene(ctx: DomainRenderContext): boolean {
  const fn = domainRegistry.get(ctx.domain.toLowerCase());
  if (!fn) return false;
  fn(ctx);
  return true;
}

export function listRegisteredDomains(): string[] {
  return Array.from(domainRegistry.keys());
}
