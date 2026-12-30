import type { PixelProject, SceneDefinition, TimelineData } from './schema.js';

export interface ActiveSceneFrame {
  scene: SceneDefinition;
  sceneIndex: number;
  globalTime: number;
  localTime: number;
  frameIndex: number;
  previousScene?: SceneDefinition;
  transitionProgress: number; // 0..1 during transitionIn, 1 when done
}

export interface RenderChunk {
  chunkIndex: number;
  startFrame: number;
  endFrame: number; // exclusive
  frameCount: number;
}

export function buildTimeline(project: PixelProject, fps: number): TimelineData {
  let cursor = 0;
  const scenes: TimelineData['scenes'] = [];
  const markers: TimelineData['markers'] = [];

  for (const scene of project.scenes) {
    const startTime = cursor;
    const endTime = cursor + scene.duration;
    const startFrame = Math.round(startTime * fps);
    const endFrame = Math.max(startFrame + 1, Math.round(endTime * fps));
    scenes.push({
      sceneId: scene.id,
      startTime,
      endTime,
      startFrame,
      endFrame
    });
    markers.push({
      time: startTime,
      label: scene.title,
      sceneId: scene.id
    });
    cursor = endTime;
  }

  const totalFrames = scenes.length > 0 ? scenes[scenes.length - 1].endFrame : 1;
  return {
    fps,
    totalDuration: cursor,
    totalFrames,
    markers,
    scenes
  };
}

export function resolveFrame(
  project: PixelProject,
  timeline: TimelineData,
  frameIndex: number
): ActiveSceneFrame {
  const clampedFrame = Math.max(0, Math.min(timeline.totalFrames - 1, frameIndex));
  const globalTime = clampedFrame / timeline.fps;

  let idx = timeline.scenes.findIndex(
    (s) => clampedFrame >= s.startFrame && clampedFrame < s.endFrame
  );
  if (idx < 0) idx = timeline.scenes.length - 1;

  const slot = timeline.scenes[idx];
  const scene = project.scenes[idx];
  const localTime = Math.max(0, globalTime - slot.startTime);
  const previousScene = idx > 0 ? project.scenes[idx - 1] : undefined;

  let transitionProgress = 1;
  if (scene.transitionIn && scene.transitionIn.duration > 0 && localTime < scene.transitionIn.duration) {
    transitionProgress = localTime / scene.transitionIn.duration;
  }

  return {
    scene,
    sceneIndex: idx,
    globalTime,
    localTime,
    frameIndex: clampedFrame,
    previousScene,
    transitionProgress
  };
}

export function buildRenderChunks(totalFrames: number, fps: number, chunkSeconds: number): RenderChunk[] {
  const framesPerChunk = Math.max(1, Math.round(fps * chunkSeconds));
  const chunks: RenderChunk[] = [];
  let chunkIndex = 0;
  for (let start = 0; start < totalFrames; start += framesPerChunk) {
    const end = Math.min(totalFrames, start + framesPerChunk);
    chunks.push({
      chunkIndex,
      startFrame: start,
      endFrame: end,
      frameCount: end - start
    });
    chunkIndex++;
  }
  return chunks;
}
