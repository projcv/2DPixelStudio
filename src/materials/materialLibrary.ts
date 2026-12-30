import type { RGBA } from '../assets/pixelBuffer.js';
import { parseHexColor } from '../assets/pixelBuffer.js';

export type MaterialId =
  | 'skin'
  | 'hair'
  | 'fabric'
  | 'wood'
  | 'stone'
  | 'metal'
  | 'glass'
  | 'water'
  | 'fire'
  | 'ice'
  | 'soil'
  | 'vegetation'
  | 'bone'
  | 'muscle'
  | 'organic_tissue'
  | 'plastic'
  | 'concrete';

export type MaterialTextureKind =
  | 'smooth'
  | 'grain'
  | 'fibrous'
  | 'cellular'
  | 'stone'
  | 'metallic'
  | 'crystal'
  | 'liquid'
  | 'foliage'
  | 'fabric'
  | 'emissive'
  | 'noise';

export interface MaterialDefinition {
  id: MaterialId | string;
  label: string;
  base: RGBA;
  highlight: RGBA;
  shadow: RGBA;
  deepShadow: RGBA;
  outline: RGBA;
  textureKind: MaterialTextureKind;
  roughness: number;      // 0 (mirror) .. 1 (matte)
  reflectivity: number;   // 0 .. 1 specular strength
  transparency: number;   // 0 (opaque) .. 1 (invisible)
  emissive: number;       // 0 .. 1 self-illumination
  outlineBehavior: 'dark' | 'tinted' | 'bright' | 'none';
}

function mat(
  id: MaterialId,
  label: string,
  base: string,
  highlight: string,
  shadow: string,
  deepShadow: string,
  outline: string,
  textureKind: MaterialTextureKind,
  roughness: number,
  reflectivity: number,
  transparency: number,
  emissive: number,
  outlineBehavior: MaterialDefinition['outlineBehavior'] = 'dark'
): MaterialDefinition {
  return {
    id,
    label,
    base: parseHexColor(base),
    highlight: parseHexColor(highlight),
    shadow: parseHexColor(shadow),
    deepShadow: parseHexColor(deepShadow),
    outline: parseHexColor(outline),
    textureKind,
    roughness,
    reflectivity,
    transparency,
    emissive,
    outlineBehavior
  };
}

const BUILTIN_MATERIALS: Record<MaterialId, MaterialDefinition> = {
  skin: mat('skin', 'Human Skin', '#e8b08e', '#ffdbc2', '#c48668', '#8f5946', '#2b1816', 'smooth', 0.65, 0.15, 0, 0),
  hair: mat('hair', 'Hair', '#473026', '#7d5642', '#2e1d18', '#1c110f', '#120a09', 'fibrous', 0.45, 0.35, 0, 0),
  fabric: mat('fabric', 'Woven Fabric', '#466c96', '#749ec9', '#2c486b', '#1b2d45', '#121a29', 'fabric', 0.85, 0.06, 0, 0),
  wood: mat('wood', 'Timber Wood', '#96633c', '#c48c5a', '#6b4326', '#452917', '#24140b', 'grain', 0.78, 0.08, 0, 0),
  stone: mat('stone', 'Natural Stone', '#737c85', '#a6b0ba', '#4d555e', '#30363d', '#181c21', 'stone', 0.88, 0.08, 0, 0),
  metal: mat('metal', 'Machined Metal', '#8e9cab', '#dce8f5', '#586675', '#2e3845', '#141921', 'metallic', 0.22, 0.88, 0, 0),
  glass: mat('glass', 'Clear Glass', '#8fd6f0', '#e8fbff', '#4b9ec2', '#266585', '#c8f2ff', 'crystal', 0.08, 0.95, 0.45, 0, 'bright'),
  water: mat('water', 'Water', '#3896cc', '#9ce6ff', '#216799', '#123e66', '#102e4d', 'liquid', 0.12, 0.82, 0.25, 0, 'tinted'),
  fire: mat('fire', 'Fire & Plasma', '#ff8c24', '#fff59c', '#d9381e', '#7a1212', '#ffcf5c', 'emissive', 0.1, 0.0, 0.05, 1.0, 'none'),
  ice: mat('ice', 'Glacial Ice', '#9be2fa', '#f2fdff', '#5cb4d9', '#2d769e', '#d8f6ff', 'crystal', 0.15, 0.78, 0.2, 0, 'bright'),
  soil: mat('soil', 'Earth Soil', '#6e4c36', '#966d4f', '#4d3223', '#2e1d14', '#1c110c', 'noise', 0.95, 0.02, 0, 0),
  vegetation: mat('vegetation', 'Foliage', '#4c8f43', '#8cc959', '#2f6331', '#1b3d22', '#112416', 'foliage', 0.75, 0.1, 0, 0),
  bone: mat('bone', 'Cortical Bone', '#e8dec0', '#fffaf0', '#bfb291', '#8a7c60', '#2b251c', 'cellular', 0.62, 0.18, 0, 0),
  muscle: mat('muscle', 'Striated Muscle', '#a83642', '#d9626c', '#78222c', '#4a121b', '#260a10', 'fibrous', 0.52, 0.26, 0, 0),
  organic_tissue: mat('organic_tissue', 'Organic Tissue', '#cc647e', '#f29eb4', '#943e57', '#5c2235', '#2b101b', 'cellular', 0.58, 0.24, 0, 0),
  plastic: mat('plastic', 'Molded Plastic', '#d9454c', '#ff878c', '#a12830', '#63141b', '#1f0b0d', 'smooth', 0.28, 0.65, 0, 0),
  concrete: mat('concrete', 'Concrete', '#8d9194', '#b8bcbf', '#65696e', '#41454a', '#1f2226', 'noise', 0.92, 0.04, 0, 0)
};

const customMaterials = new Map<string, MaterialDefinition>();

export function getMaterial(id: string): MaterialDefinition {
  const custom = customMaterials.get(id);
  if (custom) return custom;
  if (id in BUILTIN_MATERIALS) {
    return BUILTIN_MATERIALS[id as MaterialId];
  }
  return BUILTIN_MATERIALS.stone;
}

export function registerMaterial(def: MaterialDefinition): void {
  customMaterials.set(def.id, def);
}

export function listMaterialIds(): string[] {
  return [...Object.keys(BUILTIN_MATERIALS), ...customMaterials.keys()];
}

export function recolorMaterial(baseId: string, baseHex: string, highlightHex?: string, shadowHex?: string): MaterialDefinition {
  const src = getMaterial(baseId);
  const b = parseHexColor(baseHex);
  const h = highlightHex ? parseHexColor(highlightHex) : {
    r: Math.min(255, Math.round(b.r * 1.28 + 18)),
    g: Math.min(255, Math.round(b.g * 1.28 + 18)),
    b: Math.min(255, Math.round(b.b * 1.28 + 18)),
    a: b.a
  };
  const s = shadowHex ? parseHexColor(shadowHex) : {
    r: Math.round(b.r * 0.72),
    g: Math.round(b.g * 0.72),
    b: Math.round(b.b * 0.72),
    a: b.a
  };
  const ds = {
    r: Math.round(s.r * 0.68),
    g: Math.round(s.g * 0.68),
    b: Math.round(s.b * 0.68),
    a: b.a
  };
  return { ...src, base: b, highlight: h, shadow: s, deepShadow: ds };
}
