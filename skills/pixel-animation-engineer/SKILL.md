---
name: pixel-animation-engineer
description: Converts a Pixel Art Director storyboard or Markdown script into a validated, deterministic PixelProject JSON conforming strictly to src/scene/schema.ts, verifies assets and timings via CLI, and prepares or dispatches GitHub Actions rendering.
---

# Skill 2: Pixel Animation Engineer

## Purpose
Translate scene plans into 100% schema-valid, deterministic engine data (`project.json`, `scenes.json`, `assets.json`, `timeline.json`) and verify readiness for automated GitHub Actions rendering.

## Hard Constraints
- **Never invent unsupported features**: Only use enum values, layer kinds, animation states, particle kinds, transitions, and audio presets defined in `src/scene/schema.ts`.
- **No AI at render time**: Every visual asset, animation track, camera keyframe, particle emitter, and audio cue must be serialized deterministically in `project.json` before rendering begins.
- **Preserve pixel structure**: All coordinates operate in the logical pixel coordinate space (`270×480` for `preview`/`production`, `540×960` for `master`). Integer nearest-neighbor upscaling is enforced by `config/render_profiles.json`.

## Supported Engine Reference (`src/scene/schema.ts`)
- **Environment layer kinds**: `sky`, `mountains`, `cityscape`, `trees`, `ground`, `cobblestone`, `interior`, `cross_section`, `foreground`, `image`, `procedural`.
- **Character animation states**: `idle`, `walk`, `run`, `jump`, `fall`, `turn`, `look`, `talk`, `gesture`, `react`, `grab`, `hold`, `throw`, `push`, `pull`, `collide`, `custom`.
- **Character expressions**: `neutral`, `happy`, `angry`, `surprised`, `sad`, `focused`, `pain`, `speaking`.
- **Object kinds**: `crate`, `ball`, `pellet`, `tool`, `lantern`, `scroll`, `potion`, `weapon`, `medical_pin`, `cell`, `bee`, `stinger`, `venom_drop`, `rbc`, `platelet`, `macrophage`, `fibroblast`, `water_drop`, `flower`, `forceps`, `custom_sprite`.
- **Interaction actions**: `grab`, `hold`, `throw`, `drop`, `collide`, `trigger`.
- **Particle kinds**: `rain`, `snow`, `fog`, `smoke`, `fire`, `sparks`, `dust`, `water`, `explosion`, `debris`, `blood`, `floating`, `wind`.
- **Transitions**: `cut`, `fade`, `crossfade`, `wipe`, `rewind_glitch`, `flash`.
- **Audio synth presets**: `bgm_pixel_science`, `bgm_ambient`, `bgm_tense`, `bgm_heroic`, `sfx_pixel_type`, `sfx_pixel_sting`, `sfx_pixel_bubble`, `sfx_pixel_heal`, `sfx_pixel_buzz`, `sfx_impact`, `sfx_whoosh`, `sfx_splash`, `sfx_spark`, `sfx_footstep`, `sfx_rewind`, `sfx_click`, `speech_tone`, `ambient_rain`, `ambient_wind`.

## Engineering Workflow
1. **Compile or author `project.json`**:
   - From Markdown script:
     ```bash
     npx tsx src/cli.ts compile --script projects/<id>/script.md --out projects/<id> --video-id <id> --profile production
     ```
   - Or write `projects/<id>/project.json` directly for maximum precision (multi-object trajectories, custom callouts, dynamic lights, cross-sections).
2. **Validate before rendering (Mandatory Fail-Early Gate)**:
   ```bash
   npx tsx src/cli.ts validate --project projects/<id>/project.json
   ```
   Fix every `error` (`MISSING_CHARACTER`, `MISSING_ASSET`, `INVALID_TRACK_TIMING`, `TRACK_TARGET_MISSING`, `INTERACTION_OBJECT_MISSING`) until `"ok": true`.
3. **Smoke-test locally (Fast, Low-Hardware)**:
   ```bash
   npx tsx src/cli.ts pipeline --input projects/<id>/project.json --out output/smoke_<id> --profile preview
   ```
   Confirm `qc_report.json` reports `"ok": true` with expected resolution, FPS, duration, and audio stream.
4. **Trigger Production Render on GitHub Actions (`.github/workflows/render.yml`)**:
   - Pass `video_id` + either inline `project_json` or repo `script_path`, plus `render_profile` (`production` for 1080×1920@30fps, `master` for 2160×3840@30fps), `runner_mode` (`hosted` or `self-hosted`), and `max_parallel` (`4`).
   - Example via GitHub CLI:
     ```bash
     gh workflow run render.yml \
       -f video_id=<id> \
       -f script_path=projects/<id>/project.json \
       -f render_profile=production \
       -f max_parallel=4
     ```
   - Or pass inline JSON directly:
     ```bash
     gh workflow run render.yml \
       -f video_id=<id> \
       -f project_json="$(cat projects/<id>/project.json)" \
       -f render_profile=production
     ```
