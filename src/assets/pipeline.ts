import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { AssetEntry, CharacterDefinition, PixelProject } from '../scene/schema.js';
import { PixelBuffer, parseHexColor } from './pixelBuffer.js';

export interface ProcessedAsset {
  entry: AssetEntry;
  hash: string;
  buffer?: PixelBuffer;
  frames?: PixelBuffer[];
  cached: boolean;
}

export interface AssetPipelineResult {
  assets: Map<string, ProcessedAsset>;
  manifestPath?: string;
  warnings: string[];
}

export function computeContentHash(data: Buffer | string): string {
  return crypto.createHash('sha256').update(data).digest('hex');
}

export function validateCharacterConsistency(characters: CharacterDefinition[]): string[] {
  const issues: string[] = [];
  const seenIds = new Set<string>();
  for (const ch of characters) {
    if (seenIds.has(ch.id)) {
      issues.push(`Duplicate character ID "${ch.id}"`);
    }
    seenIds.add(ch.id);
    if (!ch.palette.skin || !ch.palette.outfitPrimary || !ch.palette.outline) {
      issues.push(`Character "${ch.id}" is missing required palette entries`);
    }
    if (!ch.attachmentPoints.handRight) {
      issues.push(`Character "${ch.id}" is missing handRight attachment point`);
    }
  }
  return issues;
}

export class AssetPipeline {
  private cacheDir: string;

  constructor(cacheDir: string) {
    this.cacheDir = cacheDir;
    fs.mkdirSync(this.cacheDir, { recursive: true });
  }

  prepareProjectAssets(project: PixelProject, projectDir: string): AssetPipelineResult {
    const assets = new Map<string, ProcessedAsset>();
    const warnings: string[] = [];

    for (const issue of validateCharacterConsistency(project.characters)) {
      warnings.push(issue);
    }

    for (const entry of project.assets.assets) {
      if (entry.kind === 'audio') {
        const hash = computeContentHash(JSON.stringify(entry));
        assets.set(entry.id, { entry: { ...entry, hash }, hash, cached: false });
        continue;
      }

      if (entry.source === 'procedural' || !entry.path) {
        const hash = computeContentHash(JSON.stringify({ id: entry.id, kind: entry.kind, metadata: entry.metadata }));
        assets.set(entry.id, { entry: { ...entry, hash }, hash, cached: false });
        continue;
      }

      const resolved = path.isAbsolute(entry.path)
        ? entry.path
        : path.resolve(projectDir, entry.path);

      if (!fs.existsSync(resolved)) {
        warnings.push(`Asset "${entry.id}" file not found at "${resolved}"; falling back to procedural rendering`);
        const hash = computeContentHash(`missing:${entry.id}:${entry.path}`);
        assets.set(entry.id, { entry: { ...entry, hash }, hash, cached: false });
        continue;
      }

      const fileBytes = fs.readFileSync(resolved);
      const targetW = typeof entry.metadata.targetWidth === 'number' ? entry.metadata.targetWidth : undefined;
      const targetH = typeof entry.metadata.targetHeight === 'number' ? entry.metadata.targetHeight : undefined;
      const hash = computeContentHash(Buffer.concat([
        fileBytes,
        Buffer.from(JSON.stringify({
          pixelGrid: entry.pixelGrid,
          targetW,
          targetH,
          removeBgColor: entry.removeBgColor,
          palette: entry.palette,
          spriteSlice: entry.spriteSlice
        }))
      ]));

      const cachedPngPath = path.join(this.cacheDir, `${entry.id}_${hash.slice(0, 16)}.png`);
      let buffer: PixelBuffer;
      let cached = false;

      if (fs.existsSync(cachedPngPath)) {
        buffer = PixelBuffer.fromPngFile(cachedPngPath);
        cached = true;
      } else {
        buffer = PixelBuffer.fromPngFile(resolved);
        if (entry.removeBgColor) {
          buffer.removeBackground(parseHexColor(entry.removeBgColor));
        }
        if (targetW && targetH) {
          buffer = buffer.resizeNearest(targetW, targetH);
        } else if (entry.pixelGrid > 1) {
          buffer = buffer.snapToPixelGrid(entry.pixelGrid);
        }
        if (entry.palette && entry.palette.length > 0) {
          buffer.quantizeToPalette(entry.palette.map(parseHexColor));
        }
        buffer.writePng(cachedPngPath);
      }

      let frames: PixelBuffer[] | undefined;
      if (entry.spriteSlice) {
        const s = entry.spriteSlice;
        frames = buffer.sliceSpriteSheet(s.frameWidth, s.frameHeight, s.columns, s.rows);
      }

      assets.set(entry.id, {
        entry: { ...entry, hash, width: buffer.width, height: buffer.height },
        hash,
        buffer,
        frames,
        cached
      });
    }

    return { assets, warnings };
  }
}
