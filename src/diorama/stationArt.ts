import { Container, Sprite } from 'pixi.js';
import type { StationId } from '../engine/types';
import { getStationTexture } from './painterlyCanvas';

export interface StationVisualHandle {
  root: Container;
  triggerPulse: () => void;
  update: (timeSec: number, visualTier: number, unlocked: boolean) => void;
}

export function createStationVisual(
  stationId: StationId,
  onSelect: (stationId: StationId) => void
): StationVisualHandle {
  const root = new Container();
  root.eventMode = 'static';
  root.cursor = 'pointer';
  root.hitArea = {
    contains: (x: number, y: number) => Math.abs(x) <= 56 && y >= -76 && y <= 24,
  };

  const sprite = new Sprite(getStationTexture(stationId, 0));
  sprite.anchor.set(0.5, 0.84);
  sprite.scale.set(0.68);
  root.addChild(sprite);

  let lastTier = 0;
  let lastUnlocked: boolean | null = null;
  let pulseTimer = 0;
  const phase = stationId.split('').reduce((a, c) => a + c.charCodeAt(0), 0) * 0.23;

  root.on('pointertap', (e) => {
    e.stopPropagation();
    onSelect(stationId);
  });

  return {
    root,
    triggerPulse() {
      pulseTimer = 1;
    },
    update(timeSec: number, visualTier: number, unlocked: boolean) {
      if (unlocked !== lastUnlocked) {
        lastUnlocked = unlocked;
        root.alpha = unlocked ? 1 : 0.24;
      }

      if (visualTier !== lastTier) {
        lastTier = visualTier;
        sprite.texture = getStationTexture(stationId, visualTier);
      }

      if (pulseTimer > 0) {
        pulseTimer = Math.max(0, pulseTimer - 0.08);
      }

      if (unlocked && timeSec > 0) {
        // Gentle hand-animated breathing squash/stretch for kettles & looms + upgrade pop
        const breathe = Math.sin(timeSec * 2.3 + phase) * 0.018;
        const burst = Math.sin(pulseTimer * Math.PI) * 0.14;
        sprite.scale.set(
          0.68 * (1 - breathe * 0.5 + burst * 0.55),
          0.68 * (1 + breathe + burst)
        );
        if (stationId === 'lantern_perch') {
          sprite.rotation = Math.sin(timeSec * 1.6 + phase) * 0.03;
        }
      } else {
        sprite.scale.set(0.68);
        sprite.rotation = 0;
      }
    },
  };
}
