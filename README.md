# PIXEL ANIMATION STUDIO

Automated **HD 2D Pixel Art Animation & Video Rendering Studio** powered by TypeScript, PixiJS + deterministic CPU Pixel Rasterizer, FFmpeg, and parallel **GitHub Actions** chunk rendering.

- **Primary Output (`production`)**: `1080 × 1920` (9:16), `30 FPS`, logical `270 × 480` pixel grid scaled 4× integer nearest-neighbor (zero blur).
- **Master Output (`master`)**: `2160 × 3840` (9:16), `30 FPS`, logical `540 × 960` pixel grid scaled 4× integer nearest-neighbor.
- **Preview Output (`preview`)**: `540 × 960` (9:16), `15 FPS` for fast local smoke tests.

## Quick Start

```bash
npm install
npm run typecheck
npm test
```

### Compile a Markdown Script (Vietnamese/English)
```bash
npm run compile -- --script projects/example/script.md --out output/compiled --video-id demo_01
```

### Validate a Project JSON
```bash
npm run validate -- --project projects/example/project.json
```

### Run End-to-End Local Preview Render
```bash
npm run pipeline -- --input projects/example/project.json --out output/demo_preview --profile preview
```

## GitHub Actions Production Rendering (`.github/workflows/render.yml`)

Trigger manually via **Actions → Render Pixel Animation Video → Run workflow** or via GitHub CLI:

1. **By repository JSON / Markdown script path**:
   ```bash
   gh workflow run render.yml \
     -f video_id=pixel_demo_01 \
     -f script_path=projects/example/project.json \
     -f render_profile=production \
     -f max_parallel=4
   ```
2. **By passing inline `video_id` + `project_json` directly**:
   ```bash
   gh workflow run render.yml \
     -f video_id=pixel_custom_01 \
     -f project_json="$(cat projects/example/project.json)" \
     -f render_profile=production
   ```

Pipeline stages:
1. **Validate Project** (fail-early schema + reference + timing gate)
2. **Prepare Assets & Audio** (SHA-256 asset cache + timeline chunk partitioning + synchronized audio mix with BGM ducking)
3. **Render Frames (Parallel Matrix)** (hosted `ubuntu-latest` CPU fallback or `self-hosted` GPU runner, checkpointed frame rendering)
4. **Encode, QC & Publish** (FFmpeg concat + AAC muxing + `ffprobe`/black-frame QC gate + Artifact & optional Release upload)

## AI Skills
- [`skills/pixel-art-director/SKILL.md`](skills/pixel-art-director/SKILL.md) — Storyboarding, HD pixel composition, character palettes, camera & HUD callouts.
- [`skills/pixel-animation-engineer/SKILL.md`](skills/pixel-animation-engineer/SKILL.md) — Schema-strict JSON authoring, validation, and GitHub Actions dispatch.
