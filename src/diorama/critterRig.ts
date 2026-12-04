import { Container, Graphics, Sprite } from 'pixi.js';
import type { CritterDef, HatDef } from '../engine/types';
import { getCritterBodyTexture, getHatTexture } from './painterlyCanvas';

export interface RiggedCritterHandle {
  root: Container;
  critterId: string;
  update: (timeSec: number, petBounce: number, isWorking: boolean) => void;
  setHat: (hat: HatDef | null) => void;
}

export function createCritterRig(
  def: CritterDef,
  initialHat: HatDef | null,
  onPet: (critterId: string, worldX: number, worldY: number) => void
): RiggedCritterHandle {
  const root = new Container();
  root.eventMode = 'static';
  root.cursor = 'pointer';
  root.hitArea = {
    contains: (x: number, y: number) => Math.abs(x) <= 28 && y >= -52 && y <= 14,
  };

  const bodyGroup = new Container();
  root.addChild(bodyGroup);

  const bodySprite = new Sprite(getCritterBodyTexture(def));
  bodySprite.anchor.set(0.5, 0.85);
  bodySprite.scale.set(0.66);
  bodyGroup.addChild(bodySprite);

  // Expressive animated eyes positioned over painted head face
  const eyesOpen = new Graphics();
  eyesOpen.circle(-4.2, -29.5, 1.9).fill(0x1f140f);
  eyesOpen.circle(4.2, -29.5, 1.9).fill(0x1f140f);
  eyesOpen.circle(-4.8, -30.2, 0.75).fill(0xfff9ee);
  eyesOpen.circle(3.6, -30.2, 0.75).fill(0xfff9ee);

  const eyesClosed = new Graphics();
  eyesClosed
    .moveTo(-6.2, -29.2)
    .quadraticCurveTo(-4.2, -27.4, -2.2, -29.2)
    .stroke({ width: 1.7, color: 0x221610 });
  eyesClosed
    .moveTo(2.2, -29.2)
    .quadraticCurveTo(4.2, -27.4, 6.2, -29.2)
    .stroke({ width: 1.7, color: 0x221610 });
  eyesClosed.visible = false;

  bodyGroup.addChild(eyesOpen, eyesClosed);

  // Tiny animated work prop (wooden spoon / teacup) held beside paw
  const workTool = new Graphics()
    .roundRect(10, -24, 2.8, 13, 1.2)
    .fill(0x9d6b43)
    .stroke({ width: 1.1, color: 0x26180f })
    .circle(11.4, -25, 3)
    .fill(0xd99e57)
    .stroke({ width: 1.1, color: 0x26180f });
  bodyGroup.addChild(workTool);

  const hatSprite = new Sprite();
  hatSprite.anchor.set(0.5, 0.78);
  hatSprite.scale.set(0.66);
  hatSprite.position.set(0, -34);
  hatSprite.visible = false;
  bodyGroup.addChild(hatSprite);

  let currentHatId: string | null | undefined = undefined;
  const applyHat = (hat: HatDef | null) => {
    const nextId = hat?.id ?? null;
    if (nextId === currentHatId) return;
    currentHatId = nextId;
    if (hat) {
      hatSprite.texture = getHatTexture(hat);
      hatSprite.visible = true;
    } else {
      hatSprite.visible = false;
    }
  };
  applyHat(initialHat);

  root.on('pointertap', (e) => {
    e.stopPropagation();
    onPet(def.id, e.global.x, e.global.y);
  });

  const phaseOffset =
    def.id.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0) * 0.37;

  return {
    root,
    critterId: def.id,
    setHat: applyHat,
    update(timeSec: number, petBounce: number, isWorking: boolean) {
      const t = timeSec + phaseOffset;
      const speed = isWorking ? 3.2 : 1.7;
      const bob = Math.sin(t * speed) * (isWorking ? 1.8 : 0.9);
      const sway = Math.sin(t * (speed * 0.5)) * (isWorking ? 0.045 : 0.02);

      const bounceY = Math.sin(petBounce * Math.PI) * -9;
      const squash = 1 + Math.sin(petBounce * Math.PI) * 0.13;

      bodyGroup.position.set(0, bob + bounceY);
      bodyGroup.scale.set(1 / Math.sqrt(squash), squash);
      bodyGroup.rotation = sway;

      workTool.visible = isWorking;
      if (isWorking) {
        workTool.rotation = Math.sin(t * 5.8) * 0.32;
      }

      const blinkCycle = t % 4.6;
      const blinking = blinkCycle > 4.42;
      eyesOpen.visible = !blinking;
      eyesClosed.visible = blinking;
    },
  };
}
