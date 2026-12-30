import { z } from 'zod';

export const HexColorSchema = z.string().regex(/^#([0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/, 'Expected hex color #RRGGBB or #RRGGBBAA');

export const Vec2Schema = z.object({
  x: z.number(),
  y: z.number()
});

export const EasingSchema = z.enum([
  'linear',
  'easeIn',
  'easeOut',
  'easeInOut',
  'step',
  'bounce',
  'elastic'
]).default('easeInOut');

export const AnimationStateSchema = z.enum([
  'idle',
  'walk',
  'run',
  'jump',
  'fall',
  'turn',
  'look',
  'talk',
  'gesture',
  'react',
  'grab',
  'hold',
  'throw',
  'push',
  'pull',
  'collide',
  'custom'
]);

export const ExpressionSchema = z.enum([
  'neutral',
  'happy',
  'angry',
  'surprised',
  'sad',
  'focused',
  'pain',
  'speaking'
]).default('neutral');

export const CharacterPaletteSchema = z.object({
  skin: HexColorSchema,
  skinShadow: HexColorSchema.optional(),
  hair: HexColorSchema,
  outfitPrimary: HexColorSchema,
  outfitSecondary: HexColorSchema,
  accent: HexColorSchema.optional(),
  outline: HexColorSchema.default('#181425')
});

export const CharacterDefinitionSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  referenceArtwork: z.string().optional(),
  spriteSheet: z.string().optional(),
  palette: CharacterPaletteSchema,
  proportions: z.object({
    width: z.number().int().min(12).max(160).default(28),
    height: z.number().int().min(16).max(240).default(52),
    headRatio: z.number().min(0.15).max(0.5).default(0.28)
  }).default({}),
  outfit: z.string().default('casual'),
  hairStyle: z.enum(['short', 'long', 'spiky', 'cap', 'helmet', 'bun']).default('short'),
  accessories: z.array(z.string()).default([]),
  scale: z.number().positive().default(1),
  anchor: Vec2Schema.default({ x: 0.5, y: 1.0 }),
  attachmentPoints: z.record(z.string(), Vec2Schema).default({
    handRight: { x: 0.78, y: 0.55 },
    handLeft: { x: 0.22, y: 0.55 },
    headTop: { x: 0.5, y: 0.05 }
  }),
  supportedStates: z.array(AnimationStateSchema).default([
    'idle', 'walk', 'run', 'jump', 'fall', 'turn', 'look', 'talk',
    'gesture', 'react', 'grab', 'hold', 'throw', 'push', 'pull', 'collide'
  ])
});

export const EnvironmentLayerSchema = z.object({
  id: z.string().min(1),
  kind: z.enum([
    'sky',
    'mountains',
    'cityscape',
    'trees',
    'ground',
    'cobblestone',
    'interior',
    'cross_section',
    'glass_pane',
    'explainer_module',
    'domain_scene',
    'foreground',
    'image',
    'procedural'
  ]),
  parallax: z.number().min(0).max(2).default(1.0),
  zIndex: z.number().int().default(0),
  assetId: z.string().optional(),
  palette: z.array(HexColorSchema).optional(),
  scrollSpeed: Vec2Schema.default({ x: 0, y: 0 }),
  opacity: z.number().min(0).max(1).default(1),
  params: z.record(z.string(), z.unknown()).default({})
});

export const SceneCharacterSchema = z.object({
  characterId: z.string().min(1),
  x: z.number(),
  y: z.number(),
  facing: z.enum(['left', 'right']).default('right'),
  scale: z.number().positive().default(1),
  zIndex: z.number().int().default(20),
  initialState: AnimationStateSchema.default('idle'),
  initialExpression: ExpressionSchema.default('neutral')
});

export const SceneObjectSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  kind: z.enum([
    'crate',
    'ball',
    'pellet',
    'tool',
    'lantern',
    'scroll',
    'potion',
    'weapon',
    'medical_pin',
    'cell',
    'bee',
    'stinger',
    'venom_drop',
    'rbc',
    'platelet',
    'macrophage',
    'fibroblast',
    'water_drop',
    'flower',
    'forceps',
    'bullet',
    'custom_sprite'
  ]).default('crate'),
  assetId: z.string().optional(),
  x: z.number(),
  y: z.number(),
  width: z.number().int().positive().default(16),
  height: z.number().int().positive().default(16),
  color: HexColorSchema.default('#e4a672'),
  accentColor: HexColorSchema.optional(),
  zIndex: z.number().int().default(22),
  gravity: z.number().default(0),
  vx: z.number().default(0),
  vy: z.number().default(0),
  groundY: z.number().optional(),
  leaveTrail: z.boolean().default(false),
  trailColor: HexColorSchema.optional(),
  attachedTo: z.object({
    characterId: z.string(),
    anchor: z.string().default('handRight')
  }).optional()
});

export const AnimationTrackSchema = z.object({
  id: z.string().optional(),
  targetType: z.enum(['character', 'object']),
  targetId: z.string().min(1),
  startTime: z.number().min(0),
  endTime: z.number().positive(),
  state: AnimationStateSchema.optional(),
  expression: ExpressionSchema.optional(),
  fromX: z.number().optional(),
  fromY: z.number().optional(),
  toX: z.number().optional(),
  toY: z.number().optional(),
  facing: z.enum(['left', 'right']).optional(),
  easing: EasingSchema.optional(),
  loop: z.boolean().default(true),
  playbackSpeed: z.number().positive().default(1),
  interaction: z.object({
    action: z.enum(['grab', 'hold', 'throw', 'drop', 'collide', 'trigger']),
    objectId: z.string().min(1),
    anchor: z.string().default('handRight'),
    throwVx: z.number().optional(),
    throwVy: z.number().optional(),
    gravity: z.number().optional()
  }).optional()
});

export const CameraKeyframeSchema = z.object({
  time: z.number().min(0),
  x: z.number().default(180),
  y: z.number().default(320),
  zoom: z.number().min(0.4).max(4.0).default(1.0),
  easing: EasingSchema.optional(),
  followTargetId: z.string().optional(),
  shakeIntensity: z.number().min(0).max(20).default(0),
  shakeDuration: z.number().min(0).default(0)
});

export const LightSourceSchema = z.object({
  id: z.string().min(1),
  kind: z.enum(['ambient', 'directional', 'point', 'glow']),
  color: HexColorSchema.default('#fff4d6'),
  intensity: z.number().min(0).max(2).default(0.6),
  x: z.number().optional(),
  y: z.number().optional(),
  radius: z.number().positive().default(90),
  flickerSpeed: z.number().min(0).default(0),
  flickerAmount: z.number().min(0).max(1).default(0),
  castContactShadow: z.boolean().default(false)
});

export const ParticleEmitterSchema = z.object({
  id: z.string().min(1),
  kind: z.enum([
    'rain',
    'snow',
    'fog',
    'smoke',
    'fire',
    'sparks',
    'dust',
    'water',
    'explosion',
    'debris',
    'blood',
    'floating',
    'wind'
  ]),
  x: z.number().default(135),
  y: z.number().default(0),
  width: z.number().positive().default(270),
  height: z.number().positive().default(40),
  density: z.number().int().min(1).max(400).default(40),
  directionDeg: z.number().default(90),
  speed: z.number().min(0).default(60),
  lifetime: z.number().positive().default(2.0),
  startTime: z.number().min(0).default(0),
  endTime: z.number().positive().optional(),
  color: HexColorSchema.optional(),
  secondaryColor: HexColorSchema.optional(),
  zIndex: z.number().int().default(45)
});

export const HudOverlaySchema = z.object({
  timeBadge: z.string().optional(), // e.g. "▶ SLOW", "◀◀ REWIND", "▶▶ MINUTES"
  bigTitles: z.array(z.object({
    text: z.string().min(1),
    x: z.number(),
    y: z.number(),
    scale: z.number().int().min(1).max(4).default(2),
    color: HexColorSchema.default('#ffe066'),
    colorBottom: HexColorSchema.optional(),
    startTime: z.number().min(0).default(0),
    endTime: z.number().positive().default(999)
  })).default([]),
  reticles: z.array(z.object({
    x: z.number(),
    y: z.number(),
    w: z.number(),
    h: z.number(),
    color: HexColorSchema.default('#70f5d8'),
    startTime: z.number().min(0),
    endTime: z.number().positive()
  })).default([]),
  callouts: z.array(z.object({
    id: z.string().min(1),
    label: z.string().min(1),
    targetX: z.number(),
    targetY: z.number(),
    labelX: z.number(),
    labelY: z.number(),
    startTime: z.number().min(0),
    endTime: z.number().positive(),
    color: HexColorSchema.default('#ffffff')
  })).default([]),
  subtitle: z.object({
    text: z.string(),
    speaker: z.string().optional(),
    startTime: z.number().min(0),
    endTime: z.number().positive()
  }).array().default([])
});

export const TransitionSchema = z.object({
  type: z.enum(['cut', 'fade', 'crossfade', 'wipe', 'split_open', 'rewind_glitch', 'flash']).default('fade'),
  duration: z.number().min(0).max(2).default(0.35),
  color: HexColorSchema.default('#0d0d14')
});

export const AudioCueSchema = z.object({
  id: z.string().min(1),
  kind: z.enum(['dialogue', 'narration', 'bgm', 'sfx', 'ambient']),
  speaker: z.string().optional(),
  text: z.string().optional(),
  file: z.string().optional(),
  synthPreset: z.enum([
    'speech_tone',
    'bgm_ambient',
    'bgm_tense',
    'bgm_heroic',
    'bgm_pixel_science',
    'sfx_impact',
    'sfx_whoosh',
    'sfx_splash',
    'sfx_spark',
    'sfx_footstep',
    'sfx_rewind',
    'sfx_click',
    'sfx_pixel_type',
    'sfx_pixel_sting',
    'sfx_pixel_bubble',
    'sfx_pixel_heal',
    'sfx_pixel_buzz',
    'sfx_pixel_gunshot',
    'sfx_pixel_ping',
    'sfx_pixel_shatter',
    'ambient_rain',
    'ambient_wind'
  ]).optional(),
  startTime: z.number().min(0),
  duration: z.number().positive().optional(),
  volume: z.number().min(0).max(2).default(1.0),
  fadeIn: z.number().min(0).default(0),
  fadeOut: z.number().min(0).default(0),
  loop: z.boolean().default(false)
});

export const SceneDefinitionSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  startTime: z.number().min(0).default(0),
  endTime: z.number().positive().optional(),
  duration: z.number().positive(),
  environment: z.object({
    name: z.string().default('default'),
    timeOfDay: z.enum(['day', 'sunset', 'night', 'macro']).default('day'),
    backgroundColor: HexColorSchema.default('#181425'),
    layers: z.array(EnvironmentLayerSchema).min(1)
  }),
  characters: z.array(SceneCharacterSchema).default([]),
  objects: z.array(SceneObjectSchema).default([]),
  animationTracks: z.array(AnimationTrackSchema).default([]),
  cameraTracks: z.array(CameraKeyframeSchema).default([{ time: 0, x: 135, y: 240, zoom: 1.0, shakeIntensity: 0, shakeDuration: 0 }]),
  lighting: z.object({
    ambientColor: HexColorSchema.default('#ffffff'),
    ambientIntensity: z.number().min(0).max(1).default(0.85),
    lights: z.array(LightSourceSchema).default([])
  }).default({}),
  particles: z.array(ParticleEmitterSchema).default([]),
  hud: HudOverlaySchema.default({}),
  audioCues: z.array(AudioCueSchema).default([]),
  transitionIn: TransitionSchema.optional(),
  transitionOut: TransitionSchema.optional()
});

export const AssetEntrySchema = z.object({
  id: z.string().min(1),
  kind: z.enum(['character', 'environment', 'object', 'effect', 'texture', 'audio']),
  source: z.enum(['ai_generated', 'procedural', 'file']),
  path: z.string().optional(),
  hash: z.string().optional(),
  width: z.number().int().positive().optional(),
  height: z.number().int().positive().optional(),
  pixelGrid: z.number().int().positive().default(1),
  palette: z.array(HexColorSchema).optional(),
  removeBgColor: HexColorSchema.optional(),
  spriteSlice: z.object({
    frameWidth: z.number().int().positive(),
    frameHeight: z.number().int().positive(),
    columns: z.number().int().positive(),
    rows: z.number().int().positive()
  }).optional(),
  version: z.string().default('1.0.0'),
  metadata: z.record(z.string(), z.unknown()).default({})
});

export const AssetManifestSchema = z.object({
  schemaVersion: z.string().default('1.0.0'),
  generatedAt: z.string().optional(),
  assets: z.array(AssetEntrySchema).default([])
});

export const TimelineMarkerSchema = z.object({
  time: z.number().min(0),
  label: z.string().min(1),
  sceneId: z.string().min(1)
});

export const TimelineDataSchema = z.object({
  fps: z.number().int().positive().default(30),
  totalDuration: z.number().positive(),
  totalFrames: z.number().int().positive(),
  markers: z.array(TimelineMarkerSchema).default([]),
  scenes: z.array(z.object({
    sceneId: z.string(),
    startTime: z.number(),
    endTime: z.number(),
    startFrame: z.number().int(),
    endFrame: z.number().int()
  }))
});

export const PixelProjectSchema = z.object({
  schemaVersion: z.string().default('1.0.0'),
  videoId: z.string().min(1),
  title: z.string().min(1),
  description: z.string().optional(),
  seed: z.number().int().default(1337),
  profile: z.enum(['preview', 'production', 'explainer', 'master']).default('production'),
  styleProfile: z.enum([
    'detailed_illustrated',
    'cinematic',
    'retro_16bit',
    'modern_hd',
    'dark_atmospheric',
    'scientific_educational',
    'stylized_historical'
  ]).default('detailed_illustrated'),
  characters: z.array(CharacterDefinitionSchema).default([]),
  assets: AssetManifestSchema.default({ schemaVersion: '1.0.0', assets: [] }),
  scenes: z.array(SceneDefinitionSchema).min(1),
  globalAudio: z.array(AudioCueSchema).default([])
});

export type HexColor = z.infer<typeof HexColorSchema>;
export type Vec2 = z.infer<typeof Vec2Schema>;
export type EasingType = z.infer<typeof EasingSchema>;
export type AnimationState = z.infer<typeof AnimationStateSchema>;
export type ExpressionType = z.infer<typeof ExpressionSchema>;
export type CharacterDefinition = z.infer<typeof CharacterDefinitionSchema>;
export type EnvironmentLayer = z.infer<typeof EnvironmentLayerSchema>;
export type SceneCharacter = z.infer<typeof SceneCharacterSchema>;
export type SceneObject = z.infer<typeof SceneObjectSchema>;
export type AnimationTrack = z.infer<typeof AnimationTrackSchema>;
export type CameraKeyframe = z.infer<typeof CameraKeyframeSchema>;
export type LightSource = z.infer<typeof LightSourceSchema>;
export type ParticleEmitter = z.infer<typeof ParticleEmitterSchema>;
export type HudOverlay = z.infer<typeof HudOverlaySchema>;
export type TransitionConfig = z.infer<typeof TransitionSchema>;
export type AudioCue = z.infer<typeof AudioCueSchema>;
export type SceneDefinition = z.infer<typeof SceneDefinitionSchema>;
export type AssetEntry = z.infer<typeof AssetEntrySchema>;
export type AssetManifest = z.infer<typeof AssetManifestSchema>;
export type TimelineData = z.infer<typeof TimelineDataSchema>;
export type PixelProject = z.infer<typeof PixelProjectSchema>;
