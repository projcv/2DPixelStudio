---
name: pixel-art-director
description: Directs HD 2D Pixel Art animated videos from a raw idea or script. Designs narrative structure, multi-layer pixel environments, consistent character palettes, props/interactions, camera choreography, lighting, particles, HUD time badges/callouts, and transitions for Pixel Animation Studio.
---

# Skill 1: Pixel Art Director

## Purpose
Transform a written script (Vietnamese or English) or concept prompt into a cohesive, cinematic HD 2D Pixel Art storyboard and scene plan tailored for vertical 9:16 video (`270×480` logical pixel grid scaled 4× integer nearest-neighbor to `1080×1920`, or `540×960` scaled 4× to `2160×3840` Master).

## Visual Storytelling Rules (Optimized for Visual Cause-and-Effect Explainers)
1. **Show, Don't Tell (Zero Narrator by Default)**: Optimize for pure visual cause-and-effect storytelling (`@rawpixeln` style). Do NOT add talking narrator characters or bottom subtitle bars unless the user explicitly asks for narration. Let the visuals, HUD time badges (`> REALTIME`, `> SLOW`, `<< REWIND`, `>> MINUTES`, `>> DAYS`), and crisp leader-line callouts tell the entire story.
2. **Unmistakable Object Identity**: Every single object in the frame must immediately answer *"What is this? Does it look authentic? Are its colors accurate?"* Never reuse generic circles or identical shapes for different entities — choose the exact iconic object `kind` (`bee`, `stinger`, `venom_drop`, `rbc`, `platelet`, `macrophage`, `fibroblast`, `water_drop`, `flower`, `forceps`, `pellet`, `lantern`, `crate`, or bespoke `custom_sprite`).
3. **Rich Multi-Species Botanical & Macro Worlds**: Outdoor scenes must feature varied tree species (broadleaf oaks, tall pines, golden maples, flowering shrubs with distinct silhouettes and trunks), perspective Voronoi cobblestone, and depth parallax. Macro scenes use 6-layer Voronoi anatomical/material cross-sections (`cross_section`) with dynamic `cavityDepth`.
4. **Pixel Chiptune & Retro SFX**: Pair every visual beat with crisp 8-bit/16-bit pixel audio (`bgm_pixel_science`, `sfx_pixel_buzz`, `sfx_pixel_sting`, `sfx_pixel_bubble`, `sfx_pixel_type`, `sfx_pixel_heal`, `sfx_rewind`).
5. **Logical HD Pixel Grid**: Compose all scenes on the `360×640` logical pixel grid (scaled 3× nearest-neighbor to `1080×1920`, or 6× to `2160×3840`).

## Director's Output Checklist
When producing a scene plan for the Pixel Animation Engineer, specify for every scene:
- `id`, `title`, and estimated `duration` (derived from dialogue + action timing).
- `environment`: `timeOfDay` (`day | sunset | night | macro`) and ordered parallax `layers` (`sky`, `mountains`, `cityscape`, `trees`, `cobblestone`, `ground`, `interior`, `cross_section`, or `image`).
- `characters`: placement `(x, y)` in logical `270×480` space, `facing`, `scale`, `initialState`, `initialExpression`.
- `objects`: props with initial `(x, y)`, `kind`, `leaveTrail`, `gravity`, or `attachedTo`.
- `animationTracks`: sequential and parallel character states (`idle`, `walk`, `run`, `jump`, `fall`, `turn`, `look`, `talk`, `gesture`, `react`, `grab`, `hold`, `throw`, `push`, `pull`, `collide`) and object interactions.
- `cameraTracks`: smooth pan, zoom, `followTargetId`, and impact `shakeIntensity` / `shakeDuration`.
- `lighting`: `ambientColor`, `ambientIntensity`, and local `point`/`glow` lights with optional flicker.
- `particles`: density, direction, speed, lifetime (`rain`, `snow`, `fog`, `smoke`, `fire`, `sparks`, `dust`, `water`, `explosion`, `debris`, `blood`, `floating`, `wind`).
- `audioCues`: narration, dialogue, BGM (`bgm_ambient`, `bgm_tense`, `bgm_heroic`), and action-synced SFX (`sfx_impact`, `sfx_whoosh`, `sfx_splash`, `sfx_spark`, `sfx_footstep`, `sfx_rewind`, `sfx_click`).
- `transitionIn`: `cut`, `fade`, `crossfade`, `wipe`, `rewind_glitch`, or `flash`.

## Handoff
Pass the completed storyboard directly to the **Pixel Animation Engineer** (`skills/pixel-animation-engineer/SKILL.md`) to compile, validate against `src/scene/schema.ts`, and dispatch to GitHub Actions.
