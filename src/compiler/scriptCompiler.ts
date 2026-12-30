import type {
  AnimationState,
  AnimationTrack,
  AudioCue,
  CameraKeyframe,
  CharacterDefinition,
  EnvironmentLayer,
  HudOverlay,
  ParticleEmitter,
  PixelProject,
  SceneCharacter,
  SceneDefinition,
  SceneObject,
  TransitionConfig
} from '../scene/schema.js';
import { PixelProjectSchema } from '../scene/schema.js';
import { buildTimeline } from '../scene/timeline.js';

export interface CompileOptions {
  videoId?: string;
  profile?: 'preview' | 'production' | 'explainer' | 'master';
  fps?: number;
  seed?: number;
}

export interface CompileOutput {
  project: PixelProject;
  timeline: ReturnType<typeof buildTimeline>;
  dialogueCount: number;
  preservedDialogue: string[];
}

const DEFAULT_PALETTES = [
  { skin: '#f2c29b', hair: '#382a24', outfitPrimary: '#3e6fa8', outfitSecondary: '#24344a', accent: '#f4cc66', outline: '#181425' },
  { skin: '#e8b48c', hair: '#8c3b2b', outfitPrimary: '#9e3a46', outfitSecondary: '#3b242c', accent: '#f0e0a8', outline: '#181425' },
  { skin: '#f5cfa8', hair: '#2a3342', outfitPrimary: '#3d7d5e', outfitSecondary: '#22382f', accent: '#d9a066', outline: '#181425' }
];

function slugify(text: string): string {
  return text
    .replace(/[Đđ]/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '') || 'item';
}

function estimateSpeechDurationSec(text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  // ~2.6 words/sec for clear Vietnamese/English narration, minimum 1.6s
  return Math.max(1.6, Number((words / 2.6 + 0.5).toFixed(2)));
}

function buildDefaultEnvLayers(envKind: string, timeOfDay: 'day' | 'sunset' | 'night' | 'macro'): EnvironmentLayer[] {
  const norm = envKind.toLowerCase();
  if (norm.includes('cross') || norm.includes('macro') || norm.includes('cat_lop')) {
    return [
      { id: `${slugify(envKind)}_cross`, kind: 'cross_section', parallax: 0.9, zIndex: 1, scrollSpeed: { x: 0, y: 0 }, opacity: 1, params: {} }
    ];
  }
  if (norm.includes('interior') || norm.includes('phong') || norm.includes('lab')) {
    return [
      { id: `${slugify(envKind)}_interior`, kind: 'interior', parallax: 0.95, zIndex: 1, scrollSpeed: { x: 0, y: 0 }, opacity: 1, params: {} }
    ];
  }
  if (norm.includes('city') || norm.includes('pho') || norm.includes('thanh_pho')) {
    return [
      { id: `${slugify(envKind)}_sky`, kind: 'sky', parallax: 0.1, zIndex: 0, scrollSpeed: { x: 0, y: 0 }, opacity: 1, params: {} },
      { id: `${slugify(envKind)}_city`, kind: 'cityscape', parallax: 0.4, zIndex: 2, scrollSpeed: { x: 0, y: 0 }, opacity: 1, params: {} },
      { id: `${slugify(envKind)}_cobble`, kind: 'cobblestone', parallax: 1.0, zIndex: 5, scrollSpeed: { x: 0, y: 0 }, opacity: 1, params: {} }
    ];
  }
  return [
    { id: `${slugify(envKind)}_sky`, kind: 'sky', parallax: 0.1, zIndex: 0, scrollSpeed: { x: 0, y: 0 }, opacity: 1, params: {} },
    { id: `${slugify(envKind)}_mnt`, kind: 'mountains', parallax: 0.3, zIndex: 2, scrollSpeed: { x: 0, y: 0 }, opacity: 1, params: {} },
    { id: `${slugify(envKind)}_trees`, kind: 'trees', parallax: 0.55, zIndex: 4, scrollSpeed: { x: 0, y: 0 }, opacity: 1, params: {} },
    { id: `${slugify(envKind)}_ground`, kind: timeOfDay === 'night' ? 'cobblestone' : 'cobblestone', parallax: 1.0, zIndex: 6, scrollSpeed: { x: 0, y: 0 }, opacity: 1, params: {} }
  ];
}

/**
 * Compiles a Markdown script (supporting Vietnamese & English dialogue, narration,
 * scenes, camera, HUD badges/callouts, particles, SFX, BGM, and actions) into a
 * validated PixelProject JSON structure. Never silently drops dialogue.
 */
export function compileMarkdownScript(markdown: string, opts: CompileOptions = {}): CompileOutput {
  const lines = markdown.split(/\r?\n/);
  let title = 'Untitled Pixel Video';
  let videoId = opts.videoId ?? 'pixel_video_01';
  const charactersMap = new Map<string, CharacterDefinition>();
  const globalAudio: AudioCue[] = [];
  const scenes: SceneDefinition[] = [];
  const preservedDialogue: string[] = [];

  type DraftScene = {
    id: string;
    title: string;
    envName: string;
    timeOfDay: 'day' | 'sunset' | 'night' | 'macro';
    characters: SceneCharacter[];
    objects: SceneObject[];
    animationTracks: AnimationTrack[];
    cameraTracks: CameraKeyframe[];
    particles: ParticleEmitter[];
    hud: HudOverlay;
    audioCues: AudioCue[];
    transitionIn?: TransitionConfig;
    cursorTime: number;
    minDuration: number;
  };

  let current: DraftScene | null = null;

  const ensureCharacter = (name: string): CharacterDefinition => {
    const id = slugify(name);
    let existing = charactersMap.get(id);
    if (!existing) {
      const pal = DEFAULT_PALETTES[charactersMap.size % DEFAULT_PALETTES.length];
      existing = {
        id,
        name: name.trim(),
        palette: { ...pal },
        proportions: { width: 28, height: 52, headRatio: 0.28 },
        outfit: 'casual',
        hairStyle: charactersMap.size % 2 === 0 ? 'short' : 'cap',
        accessories: [],
        scale: 1,
        anchor: { x: 0.5, y: 1.0 },
        attachmentPoints: {
          handRight: { x: 0.78, y: 0.55 },
          handLeft: { x: 0.22, y: 0.55 },
          headTop: { x: 0.5, y: 0.05 }
        },
        supportedStates: [
          'idle', 'walk', 'run', 'jump', 'fall', 'turn', 'look', 'talk',
          'gesture', 'react', 'grab', 'hold', 'throw', 'push', 'pull', 'collide'
        ]
      };
      charactersMap.set(id, existing);
    }
    return existing;
  };

  const ensureSceneCharacter = (draft: DraftScene, charDef: CharacterDefinition): SceneCharacter => {
    let sc = draft.characters.find((c) => c.characterId === charDef.id);
    if (!sc) {
      const slot = draft.characters.length;
      sc = {
        characterId: charDef.id,
        x: slot === 0 ? 88 : 182 - (slot - 1) * 28,
        y: 356,
        facing: slot === 0 ? 'right' : 'left',
        scale: 1.25,
        zIndex: 20 + slot,
        initialState: 'idle',
        initialExpression: 'neutral'
      };
      draft.characters.push(sc);
    }
    return sc;
  };

  const finalizeScene = (draft: DraftScene): SceneDefinition => {
    const duration = Math.max(draft.minDuration, Number((draft.cursorTime + 0.5).toFixed(2)), 2.5);
    const layers = buildDefaultEnvLayers(draft.envName, draft.timeOfDay);
    return {
      id: draft.id,
      title: draft.title,
      startTime: 0,
      duration,
      environment: {
        name: draft.envName,
        timeOfDay: draft.timeOfDay,
        backgroundColor: draft.timeOfDay === 'night' ? '#0f1326' : '#181425',
        layers
      },
      characters: draft.characters,
      objects: draft.objects,
      animationTracks: draft.animationTracks,
      cameraTracks: draft.cameraTracks.length > 0
        ? draft.cameraTracks
        : [{ time: 0, x: 135, y: 240, zoom: 1.0, shakeIntensity: 0, shakeDuration: 0 }],
      lighting: {
        ambientColor: draft.timeOfDay === 'sunset' ? '#ffd2b3' : draft.timeOfDay === 'night' ? '#9bb0e8' : '#ffffff',
        ambientIntensity: draft.timeOfDay === 'night' ? 0.65 : 0.92,
        lights: draft.timeOfDay === 'night'
          ? [{ id: `${draft.id}_lamp`, kind: 'point', color: '#ffcf70', intensity: 0.75, x: 135, y: 290, radius: 110, flickerSpeed: 3, flickerAmount: 0.08, castContactShadow: true }]
          : []
      },
      particles: draft.particles,
      hud: draft.hud,
      audioCues: draft.audioCues,
      transitionIn: draft.transitionIn ?? { type: 'fade', duration: 0.35, color: '#0d0d14' }
    };
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    if (line.startsWith('# ')) {
      title = line.slice(2).trim();
      if (!opts.videoId) videoId = slugify(title);
      continue;
    }

    const metaMatch = line.match(/^(VIDEO_ID|BGM|SEED)\s*:\s*(.+)$/i);
    if (metaMatch) {
      const key = metaMatch[1].toUpperCase();
      const val = metaMatch[2].trim();
      if (key === 'VIDEO_ID' && !opts.videoId) videoId = slugify(val);
      if (key === 'BGM') {
        const preset = val.includes('tense') ? 'bgm_tense' : val.includes('hero') ? 'bgm_heroic' : 'bgm_ambient';
        globalAudio.push({
          id: 'global_bgm',
          kind: 'bgm',
          synthPreset: preset,
          startTime: 0,
          volume: 0.35,
          fadeIn: 0.5,
          fadeOut: 0.8,
          loop: true
        });
      }
      continue;
    }

    const sceneMatch = line.match(/^##\s+(?:SCENE|CẢNH|CANH)\s*[^:]*:\s*(.+)$/i) || line.match(/^##\s+(.+)$/);
    if (sceneMatch) {
      if (current) scenes.push(finalizeScene(current));
      const sTitle = sceneMatch[1].trim();
      current = {
        id: `scene_${String(scenes.length + 1).padStart(2, '0')}_${slugify(sTitle).slice(0, 20)}`,
        title: sTitle,
        envName: sTitle,
        timeOfDay: 'day',
        characters: [],
        objects: [],
        animationTracks: [],
        cameraTracks: [{ time: 0, x: 135, y: 240, zoom: 1.0, shakeIntensity: 0, shakeDuration: 0 }],
        particles: [],
        hud: { bigTitles: [], reticles: [], callouts: [], subtitle: [] },
        audioCues: [],
        cursorTime: 0.3,
        minDuration: 3.0
      };
      continue;
    }

    if (!current) {
      current = {
        id: 'scene_01_intro',
        title: 'Opening Scene',
        envName: 'outdoor',
        timeOfDay: 'day',
        characters: [],
        objects: [],
        animationTracks: [],
        cameraTracks: [{ time: 0, x: 135, y: 240, zoom: 1.0, shakeIntensity: 0, shakeDuration: 0 }],
        particles: [],
        hud: { bigTitles: [], reticles: [], callouts: [], subtitle: [] },
        audioCues: [],
        cursorTime: 0.3,
        minDuration: 3.0
      };
    }

    // Directives inside scene
    const dirMatch = line.match(/^\[([A-Z_]+)\]\s*(.+)$/i);
    if (dirMatch) {
      const tag = dirMatch[1].toUpperCase();
      const val = dirMatch[2].trim();
      if (tag === 'ENV' || tag === 'ENVIRONMENT') {
        const parts = val.split('|').map((s) => s.trim());
        current.envName = parts[0] || current.envName;
        const tod = parts[1]?.toLowerCase();
        if (tod === 'day' || tod === 'sunset' || tod === 'night' || tod === 'macro') {
          current.timeOfDay = tod;
        }
      } else if (tag === 'BADGE') {
        current.hud.timeBadge = val;
      } else if (tag === 'CALLOUT') {
        const [label, tx, ty, lx, ly] = val.split('|').map((s) => s.trim());
        current.hud.callouts.push({
          id: `callout_${current.hud.callouts.length + 1}`,
          label: label || 'DETAIL',
          targetX: Number(tx) || 135,
          targetY: Number(ty) || 260,
          labelX: Number(lx) || 90,
          labelY: Number(ly) || 140,
          startTime: current.cursorTime,
          endTime: current.cursorTime + 2.5,
          color: '#ffffff'
        });
      } else if (tag === 'PARTICLE' || tag === 'FX') {
        const kind = val.toLowerCase() as ParticleEmitter['kind'];
        current.particles.push({
          id: `fx_${current.particles.length + 1}`,
          kind: ['rain', 'snow', 'fog', 'smoke', 'fire', 'sparks', 'dust', 'water', 'explosion', 'debris', 'blood', 'floating', 'wind'].includes(kind) ? kind : 'dust',
          x: 135,
          y: kind === 'rain' || kind === 'snow' ? 10 : 280,
          width: 270,
          height: 40,
          density: 45,
          directionDeg: kind === 'fire' || kind === 'smoke' ? -90 : 90,
          speed: kind === 'rain' ? 160 : 45,
          lifetime: 2.0,
          startTime: 0,
          zIndex: 45
        });
      } else if (tag === 'CAMERA') {
        const [mode, zoomStr] = val.split('|').map((s) => s.trim());
        const zoom = Number(zoomStr) || (mode.toLowerCase().includes('zoom') ? 1.35 : 1.0);
        current.cameraTracks.push({
          time: current.cursorTime + 1.5,
          x: mode.toLowerCase().includes('pan_right') ? 165 : mode.toLowerCase().includes('pan_left') ? 105 : 135,
          y: 240,
          zoom,
          easing: 'easeInOut',
          shakeIntensity: mode.toLowerCase().includes('shake') ? 4 : 0,
          shakeDuration: mode.toLowerCase().includes('shake') ? 0.5 : 0
        });
      } else if (tag === 'TRANSITION') {
        const t = val.toLowerCase();
        const type: TransitionConfig['type'] =
          t === 'rewind_glitch' || t === 'wipe' || t === 'flash' || t === 'cut' || t === 'crossfade'
            ? t
            : 'fade';
        current.transitionIn = { type, duration: type === 'cut' ? 0 : 0.4, color: '#0d0d14' };
      } else if (tag === 'SFX') {
        const presetMap: Record<string, AudioCue['synthPreset']> = {
          impact: 'sfx_impact',
          whoosh: 'sfx_whoosh',
          splash: 'sfx_splash',
          spark: 'sfx_spark',
          footstep: 'sfx_footstep',
          rewind: 'sfx_rewind',
          click: 'sfx_click'
        };
        current.audioCues.push({
          id: `sfx_${current.audioCues.length + 1}`,
          kind: 'sfx',
          synthPreset: presetMap[val.toLowerCase()] ?? 'sfx_impact',
          startTime: current.cursorTime,
          duration: 0.45,
          volume: 0.85,
          fadeIn: 0,
          fadeOut: 0.05,
          loop: false
        });
      } else if (tag === 'ACTION') {
        // [ACTION] CharacterName | walk | toX=180
        const [charName, stateRaw, toXRaw] = val.split('|').map((s) => s.trim());
        const chDef = ensureCharacter(charName || 'Hero');
        ensureSceneCharacter(current, chDef);
        const state = (stateRaw?.toLowerCase() || 'walk') as AnimationState;
        const toX = toXRaw ? Number(toXRaw.replace(/[^0-9.-]/g, '')) : undefined;
        current.animationTracks.push({
          targetType: 'character',
          targetId: chDef.id,
          startTime: current.cursorTime,
          endTime: current.cursorTime + 1.8,
          state,
          toX: Number.isFinite(toX) ? toX : undefined,
          loop: true,
          playbackSpeed: 1
        });
      }
      continue;
    }

    // Narration: "NARRATOR: ..." or "KỂ CHUYỆN: ..."
    const narrMatch = line.match(/^(NARRATOR|NARRATION|KỂ CHUYỆN|THUYẾT MINH)\s*:\s*(.+)$/i);
    if (narrMatch) {
      const text = narrMatch[2].trim();
      const dur = estimateSpeechDurationSec(text);
      preservedDialogue.push(text);
      current.hud.subtitle.push({
        text,
        startTime: current.cursorTime,
        endTime: current.cursorTime + dur
      });
      current.audioCues.push({
        id: `narr_${current.audioCues.length + 1}`,
        kind: 'narration',
        text,
        synthPreset: 'speech_tone',
        startTime: current.cursorTime,
        duration: dur,
        volume: 1.0,
        fadeIn: 0.05,
        fadeOut: 0.08,
        loop: false
      });
      current.cursorTime = Number((current.cursorTime + dur + 0.35).toFixed(2));
      continue;
    }

    // Character dialogue: "Name: Dialogue text"
    const dialMatch = line.match(/^([^:\[\]#]{2,28})\s*:\s*(.+)$/);
    if (dialMatch) {
      const speaker = dialMatch[1].trim();
      const text = dialMatch[2].trim();
      const chDef = ensureCharacter(speaker);
      ensureSceneCharacter(current, chDef);
      const dur = estimateSpeechDurationSec(text);
      preservedDialogue.push(text);

      current.animationTracks.push({
        targetType: 'character',
        targetId: chDef.id,
        startTime: current.cursorTime,
        endTime: current.cursorTime + dur,
        state: 'talk',
        expression: 'speaking',
        loop: true,
        playbackSpeed: 1
      });

      current.hud.subtitle.push({
        speaker: chDef.name,
        text,
        startTime: current.cursorTime,
        endTime: current.cursorTime + dur
      });

      current.audioCues.push({
        id: `dial_${current.audioCues.length + 1}`,
        kind: 'dialogue',
        speaker: chDef.name,
        text,
        synthPreset: 'speech_tone',
        startTime: current.cursorTime,
        duration: dur,
        volume: 1.0,
        fadeIn: 0.05,
        fadeOut: 0.08,
        loop: false
      });
      current.cursorTime = Number((current.cursorTime + dur + 0.35).toFixed(2));
    }
  }

  if (current) {
    scenes.push(finalizeScene(current));
  }

  if (scenes.length === 0) {
    throw new Error('Markdown script produced zero scenes.');
  }

  const project = PixelProjectSchema.parse({
    schemaVersion: '1.0.0',
    videoId,
    title,
    seed: opts.seed ?? 1337,
    profile: opts.profile ?? 'production',
    characters: Array.from(charactersMap.values()),
    assets: { schemaVersion: '1.0.0', generatedAt: new Date().toISOString(), assets: [] },
    scenes,
    globalAudio
  });

  const timeline = buildTimeline(project, opts.fps ?? 30);
  return {
    project,
    timeline,
    dialogueCount: preservedDialogue.length,
    preservedDialogue
  };
}
