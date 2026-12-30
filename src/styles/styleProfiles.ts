export type StyleProfileId =
  | 'detailed_illustrated'
  | 'cinematic'
  | 'retro_16bit'
  | 'modern_hd'
  | 'dark_atmospheric'
  | 'scientific_educational'
  | 'stylized_historical';

export interface StyleProfile {
  id: StyleProfileId;
  name: string;
  outlineThickness: 1 | 2;
  outlineMode: 'dark' | 'tinted' | 'selective';
  shadingContrast: number;      // 0.6 .. 1.5
  ditherStrength: number;       // 0 .. 1
  lightDir: { x: number; y: number; z: number };
  rimStrength: number;          // 0 .. 1
  textureDensity: number;       // 0.4 .. 1.4
  ambientIntensity: number;     // 0.4 .. 1.0
  ambientTint: string;
  gridBackdrop: boolean;
}

const STYLE_PROFILES: Record<StyleProfileId, StyleProfile> = {
  detailed_illustrated: {
    id: 'detailed_illustrated',
    name: 'Detailed Illustrated Pixel Art',
    outlineThickness: 1,
    outlineMode: 'tinted',
    shadingContrast: 1.12,
    ditherStrength: 0.65,
    lightDir: { x: -0.55, y: -0.62, z: 0.56 },
    rimStrength: 0.42,
    textureDensity: 1.15,
    ambientIntensity: 0.94,
    ambientTint: '#fffcf5',
    gridBackdrop: false
  },
  cinematic: {
    id: 'cinematic',
    name: 'Cinematic Pixel Art',
    outlineThickness: 1,
    outlineMode: 'dark',
    shadingContrast: 1.32,
    ditherStrength: 0.55,
    lightDir: { x: -0.68, y: -0.52, z: 0.51 },
    rimStrength: 0.68,
    textureDensity: 1.0,
    ambientIntensity: 0.82,
    ambientTint: '#e6f0ff',
    gridBackdrop: false
  },
  retro_16bit: {
    id: 'retro_16bit',
    name: 'Retro 16-bit',
    outlineThickness: 1,
    outlineMode: 'dark',
    shadingContrast: 1.05,
    ditherStrength: 0.85,
    lightDir: { x: -0.5, y: -0.65, z: 0.57 },
    rimStrength: 0.2,
    textureDensity: 0.85,
    ambientIntensity: 0.98,
    ambientTint: '#ffffff',
    gridBackdrop: false
  },
  modern_hd: {
    id: 'modern_hd',
    name: 'Modern High-Detail Pixel Art',
    outlineThickness: 1,
    outlineMode: 'selective',
    shadingContrast: 1.2,
    ditherStrength: 0.5,
    lightDir: { x: -0.52, y: -0.64, z: 0.56 },
    rimStrength: 0.58,
    textureDensity: 1.25,
    ambientIntensity: 0.92,
    ambientTint: '#f5fbff',
    gridBackdrop: false
  },
  dark_atmospheric: {
    id: 'dark_atmospheric',
    name: 'Dark Atmospheric Pixel Art',
    outlineThickness: 1,
    outlineMode: 'dark',
    shadingContrast: 1.4,
    ditherStrength: 0.72,
    lightDir: { x: -0.45, y: -0.72, z: 0.52 },
    rimStrength: 0.75,
    textureDensity: 1.1,
    ambientIntensity: 0.62,
    ambientTint: '#8da8d8',
    gridBackdrop: false
  },
  scientific_educational: {
    id: 'scientific_educational',
    name: 'Scientific Educational Pixel Art',
    outlineThickness: 1,
    outlineMode: 'dark',
    shadingContrast: 1.08,
    ditherStrength: 0.45,
    lightDir: { x: -0.48, y: -0.68, z: 0.55 },
    rimStrength: 0.48,
    textureDensity: 0.95,
    ambientIntensity: 0.96,
    ambientTint: '#ffffff',
    gridBackdrop: true
  },
  stylized_historical: {
    id: 'stylized_historical',
    name: 'Stylized Historical Pixel Art',
    outlineThickness: 1,
    outlineMode: 'tinted',
    shadingContrast: 1.18,
    ditherStrength: 0.68,
    lightDir: { x: -0.6, y: -0.55, z: 0.58 },
    rimStrength: 0.38,
    textureDensity: 1.2,
    ambientIntensity: 0.9,
    ambientTint: '#ffe9cc',
    gridBackdrop: false
  }
};

export function getStyleProfile(id?: string): StyleProfile {
  if (id && id in STYLE_PROFILES) {
    return STYLE_PROFILES[id as StyleProfileId];
  }
  return STYLE_PROFILES.detailed_illustrated;
}

export function listStyleProfiles(): StyleProfile[] {
  return Object.values(STYLE_PROFILES);
}
