import type { PixelBuffer } from '../assets/pixelBuffer.js';

export type DepthBand =
  | 'sky'
  | 'far'
  | 'terrain'
  | 'water'
  | 'ground_detail'
  | 'y_sorted'
  | 'foreground'
  | 'overlay';

const BAND_ORDER: Record<DepthBand, number> = {
  sky: 0,
  far: 1,
  terrain: 2,
  water: 3,
  ground_detail: 4,
  y_sorted: 5,
  foreground: 6,
  overlay: 7
};

export interface DepthRenderItem {
  band: DepthBand;
  footY: number;
  order?: number;
  draw: (buf: PixelBuffer) => void;
}

/**
 * Universal Depth-Sorted Render Queue.
 * Guarantees ground details (grass, wildflowers, cast shadows) can NEVER
 * accidentally render on top of upright subjects (trees, characters, buildings),
 * while all upright objects sort naturally back-to-front by their ground `footY`.
 */
export class SceneDepthQueue {
  private items: DepthRenderItem[] = [];

  add(item: DepthRenderItem): void {
    this.items.push(item);
  }

  flush(buf: PixelBuffer): void {
    this.items.sort((a, b) => {
      const ba = BAND_ORDER[a.band];
      const bb = BAND_ORDER[b.band];
      if (ba !== bb) return ba - bb;
      if (a.footY !== b.footY) return a.footY - b.footY;
      return (a.order ?? 0) - (b.order ?? 0);
    });
    for (const item of this.items) {
      item.draw(buf);
    }
    this.items.length = 0;
  }
}
