import { Texture } from 'pixi.js';
import type { CritterDef, HatDef, StationId, TravelerDef } from '../engine/types';

const textureCache = new Map<string, Texture>();
const thumbUrlCache = new Map<string, string>();

function toCachedTexture(key: string, makeCanvas: () => HTMLCanvasElement): Texture {
  const cached = textureCache.get(key);
  if (cached) return cached;
  const tex = Texture.from(makeCanvas());
  textureCache.set(key, tex);
  return tex;
}

function toCachedDataUrl(key: string, makeCanvas: () => HTMLCanvasElement): string {
  const cached = thumbUrlCache.get(key);
  if (cached) return cached;
  if (typeof document === 'undefined') return '';
  const url = makeCanvas().toDataURL('image/png');
  thumbUrlCache.set(key, url);
  return url;
}

function hashSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function makeRng(seedStr: string): () => number {
  let s = hashSeed(seedStr) || 1234567;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function createCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

/**
 * Applies subtle watercolor/gouache paper grain across painted alpha pixels.
 */
function applyWatercolorGrain(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  seed: string,
  strength = 13
): void {
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  const rand = makeRng(seed);
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 12) continue;
    const n = (rand() - 0.5) * strength * 2;
    d[i] = Math.max(0, Math.min(255, d[i] + n));
    d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n * 0.9));
    d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n * 0.8));
  }
  ctx.putImageData(img, 0, 0);
}

/**
 * Draws an organic hand-inked closed polygon with slight artistic wobble (Ligne Claire).
 */
function drawOrganicPoly(
  ctx: CanvasRenderingContext2D,
  pts: [number, number][],
  fill: string | CanvasGradient,
  stroke = '#231811',
  lineWidth = 2.2,
  wobble = 1.1,
  seed = 'poly'
): void {
  const rand = makeRng(seed);
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i < pts.length; i++) {
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[(i + 1) % pts.length];
    const mx = (x1 + x2) / 2 + (rand() - 0.5) * wobble * 2;
    const my = (y1 + y2) / 2 + (rand() - 0.5) * wobble * 2;
    if (i === 0) ctx.moveTo(x1, y1);
    ctx.quadraticCurveTo(mx, my, x2, y2);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (lineWidth > 0) {
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
  ctx.restore();
}

function drawWoodPlank(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  baseTop = '#7b5336',
  baseBot = '#4b311e'
): void {
  const grad = ctx.createLinearGradient(x, y, x, y + h);
  grad.addColorStop(0, baseTop);
  grad.addColorStop(1, baseBot);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 4);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = '#24170f';
  ctx.lineWidth = 2;
  ctx.stroke();
  // Hand-drawn wood grain striations
  ctx.strokeStyle = 'rgba(32, 18, 10, 0.35)';
  ctx.lineWidth = 1.1;
  for (let i = 0; i < 3; i++) {
    const gy = y + h * (0.28 + i * 0.24);
    ctx.beginPath();
    ctx.moveTo(x + 6, gy);
    ctx.bezierCurveTo(x + w * 0.33, gy - 1.5, x + w * 0.66, gy + 1.8, x + w - 6, gy);
    ctx.stroke();
  }
  // Top highlight
  ctx.strokeStyle = 'rgba(255, 224, 180, 0.22)';
  ctx.beginPath();
  ctx.moveTo(x + 4, y + 2);
  ctx.lineTo(x + w - 4, y + 2);
  ctx.stroke();
  ctx.restore();
}

function drawContactShadow(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number
): void {
  const g = ctx.createRadialGradient(cx, cy, rx * 0.15, cx, cy, rx);
  g.addColorStop(0, 'rgba(11, 20, 17, 0.56)');
  g.addColorStop(0.65, 'rgba(11, 20, 17, 0.28)');
  g.addColorStop(1, 'rgba(11, 20, 17, 0)');
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(1, ry / rx);
  ctx.beginPath();
  ctx.arc(0, 0, rx, 0, Math.PI * 2);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.restore();
}

function buildStationCanvas(stationId: StationId, visualTier: number): HTMLCanvasElement {
  const tierKey = Math.min(4, visualTier);
  const key = `station_${stationId}_t${tierKey}`;

  const W = 160;
  const H = 136;
  const [canvas, ctx] = createCanvas(W, H);
  const cx = W / 2;
  const baseY = 104;

  drawContactShadow(ctx, cx, baseY + 10, 56, 14);

  switch (stationId) {
    case 'dewmoss_basin': {
      // Carved stone + cedar trough with lush emerald moss cushions & glowing water pool
      drawWoodPlank(ctx, cx - 48, baseY - 12, 96, 24, '#6d4e34', '#3f2b1b');
      const poolGrad = ctx.createLinearGradient(cx, baseY - 10, cx, baseY + 2);
      poolGrad.addColorStop(0, '#55c29c');
      poolGrad.addColorStop(1, '#246657');
      drawOrganicPoly(
        ctx,
        [
          [cx - 40, baseY - 9],
          [cx + 40, baseY - 9],
          [cx + 36, baseY + 1],
          [cx - 36, baseY + 1],
        ],
        poolGrad,
        '#1b3a30',
        1.6,
        0.7,
        'basin_pool'
      );
      // Soft mossy pillows with sprout blades
      [
        [cx - 36, baseY - 10, 13, '#4c9463'],
        [cx - 22, baseY - 13, 10, '#6bc481'],
        [cx + 34, baseY - 9, 12, '#4c9463'],
        [cx + 22, baseY - 12, 9, '#6bc481'],
      ].forEach(([mx, my, mr, mc], idx) => {
        const g = ctx.createRadialGradient(
          (mx as number) - 3,
          (my as number) - 4,
          1,
          mx as number,
          my as number,
          mr as number
        );
        g.addColorStop(0, '#9cf0b3');
        g.addColorStop(0.5, mc as string);
        g.addColorStop(1, '#28573a');
        ctx.beginPath();
        ctx.arc(mx as number, my as number, mr as number, Math.PI, 0);
        ctx.closePath();
        ctx.fillStyle = g;
        ctx.fill();
        ctx.strokeStyle = '#1f3627';
        ctx.lineWidth = 1.6;
        ctx.stroke();
        // Little water lily / moss sprout
        ctx.beginPath();
        ctx.moveTo(mx as number, (my as number) - (mr as number));
        ctx.quadraticCurveTo(
          (mx as number) + (idx % 2 === 0 ? -4 : 4),
          (my as number) - (mr as number) - 9,
          (mx as number) + (idx % 2 === 0 ? -7 : 7),
          (my as number) - (mr as number) - 11
        );
        ctx.strokeStyle = '#7cd899';
        ctx.lineWidth = 1.8;
        ctx.stroke();
      });
      break;
    }
    case 'fern_glade': {
      // Layered mossy mound + feathered fern leaves + hand-inked glowing mushrooms
      drawOrganicPoly(
        ctx,
        [
          [cx - 48, baseY + 6],
          [cx - 28, baseY - 10],
          [cx + 24, baseY - 11],
          [cx + 48, baseY + 6],
        ],
        '#2e543a',
        '#192e20',
        2,
        1.4,
        'fern_mound'
      );
      // Feathered fern fronds
      [-28, -12, 12, 30].forEach((ox, i) => {
        const h = i % 2 === 0 ? 44 : 34;
        const lean = ox * 0.45;
        ctx.save();
        ctx.strokeStyle = '#1f3d28';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(cx + ox * 0.4, baseY - 4);
        ctx.quadraticCurveTo(cx + ox + lean * 0.3, baseY - h * 0.65, cx + ox + lean, baseY - h);
        ctx.stroke();
        ctx.strokeStyle = i % 2 === 0 ? '#68ba7e' : '#539e68';
        ctx.lineWidth = 2;
        ctx.stroke();
        // Side leaflets
        for (let step = 0.25; step <= 0.85; step += 0.2) {
          const lx = cx + ox * 0.4 + (ox + lean - ox * 0.4) * step;
          const ly = baseY - 4 - (h - 4) * step;
          ctx.beginPath();
          ctx.ellipse(lx - 4, ly, 5, 2.2, -0.4, 0, Math.PI * 2);
          ctx.ellipse(lx + 4, ly, 5, 2.2, 0.4, 0, Math.PI * 2);
          ctx.fillStyle = '#6ec485';
          ctx.fill();
        }
        ctx.restore();
      });
      // Spotted glowing ember-cap mushrooms
      [
        [cx - 18, baseY - 6, 15, '#e06743'],
        [cx + 16, baseY - 4, 12, '#f2aa4c'],
      ].forEach(([mx, my, mr, col]) => {
        const x = mx as number;
        const y = my as number;
        const r = mr as number;
        drawOrganicPoly(
          ctx,
          [
            [x - 4, y + 6],
            [x - 3, y - 10],
            [x + 3, y - 10],
            [x + 4, y + 6],
          ],
          '#efe2c9',
          '#2b1f18',
          1.7,
          0.5,
          `stem_${x}`
        );
        const capG = ctx.createRadialGradient(x - 3, y - 15, 2, x, y - 10, r);
        capG.addColorStop(0, '#ffd48f');
        capG.addColorStop(0.55, col as string);
        capG.addColorStop(1, '#7a2f1d');
        ctx.beginPath();
        ctx.ellipse(x, y - 10, r, r * 0.56, 0, Math.PI, 0);
        ctx.closePath();
        ctx.fillStyle = capG;
        ctx.fill();
        ctx.strokeStyle = '#291710';
        ctx.lineWidth = 1.8;
        ctx.stroke();
        ctx.fillStyle = '#fff1d4';
        ctx.beginPath();
        ctx.arc(x - r * 0.38, y - 13, 2.2, 0, Math.PI * 2);
        ctx.arc(x + r * 0.28, y - 14, 1.8, 0, Math.PI * 2);
        ctx.fill();
      });
      break;
    }
    case 'copper_kettle': {
      // Stone hearth ring + glowing embers + timber tripod + hammered copper kettle
      drawOrganicPoly(
        ctx,
        [
          [cx - 32, baseY + 7],
          [cx - 26, baseY - 4],
          [cx + 26, baseY - 4],
          [cx + 32, baseY + 7],
        ],
        '#5a514c',
        '#241d19',
        2,
        1.1,
        'hearth_stones'
      );
      const fireG = ctx.createRadialGradient(cx, baseY - 4, 2, cx, baseY - 4, 22);
      fireG.addColorStop(0, '#fff2ad');
      fireG.addColorStop(0.5, '#f48636');
      fireG.addColorStop(1, 'rgba(180, 50, 20, 0)');
      ctx.fillStyle = fireG;
      ctx.beginPath();
      ctx.ellipse(cx, baseY - 4, 22, 9, 0, 0, Math.PI * 2);
      ctx.fill();

      // Timber tripod poles
      ctx.strokeStyle = '#3a2417';
      ctx.lineWidth = 4.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx - 34, baseY + 4);
      ctx.lineTo(cx, baseY - 56);
      ctx.lineTo(cx + 34, baseY + 4);
      ctx.stroke();

      // Hammered copper kettle body with specular sheen + bounce firelight
      const potG = ctx.createRadialGradient(cx - 7, baseY - 32, 3, cx, baseY - 26, 26);
      potG.addColorStop(0, '#ffd49e');
      potG.addColorStop(0.45, '#d4743f');
      potG.addColorStop(1, '#6f3218');

      // Spout
      drawOrganicPoly(
        ctx,
        [
          [cx + 16, baseY - 30],
          [cx + 34, baseY - 42],
          [cx + 36, baseY - 36],
          [cx + 18, baseY - 21],
        ],
        '#cc6b39',
        '#28160c',
        1.8,
        0.5,
        'kettle_spout'
      );
      // Handle arc
      ctx.beginPath();
      ctx.arc(cx, baseY - 34, 23, Math.PI * 1.12, Math.PI * -0.12);
      ctx.strokeStyle = '#28160c';
      ctx.lineWidth = 4.5;
      ctx.stroke();
      ctx.strokeStyle = '#d4824c';
      ctx.lineWidth = 2.2;
      ctx.stroke();

      ctx.beginPath();
      ctx.ellipse(cx, baseY - 26, 22, 18, 0, 0, Math.PI * 2);
      ctx.fillStyle = potG;
      ctx.fill();
      ctx.strokeStyle = '#28160c';
      ctx.lineWidth = 2.2;
      ctx.stroke();

      // Lid & knob
      drawWoodPlank(ctx, cx - 10, baseY - 46, 20, 6, '#ec9e63', '#a24f26');
      ctx.beginPath();
      ctx.arc(cx, baseY - 48, 3.5, 0, Math.PI * 2);
      ctx.fillStyle = '#f2b86d';
      ctx.fill();
      ctx.strokeStyle = '#28160c';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      break;
    }
    case 'hearth_cauldron': {
      // Glowing hearth coals + round iron cauldron + swirling mint broth
      const fireG = ctx.createRadialGradient(cx, baseY - 4, 2, cx, baseY - 4, 24);
      fireG.addColorStop(0, '#ffe896');
      fireG.addColorStop(0.6, '#eb7534');
      fireG.addColorStop(1, 'rgba(120, 30, 15, 0)');
      ctx.fillStyle = fireG;
      ctx.beginPath();
      ctx.ellipse(cx, baseY - 4, 24, 9, 0, 0, Math.PI * 2);
      ctx.fill();

      const ironG = ctx.createRadialGradient(cx - 8, baseY - 28, 4, cx, baseY - 22, 29);
      ironG.addColorStop(0, '#69727a');
      ironG.addColorStop(0.55, '#3b4147');
      ironG.addColorStop(1, '#1c2024');
      ctx.beginPath();
      ctx.ellipse(cx, baseY - 22, 26, 22, 0, 0, Math.PI * 2);
      ctx.fillStyle = ironG;
      ctx.fill();
      ctx.strokeStyle = '#15181c';
      ctx.lineWidth = 2.2;
      ctx.stroke();

      // Rim + broth swirl
      const brothG = ctx.createRadialGradient(cx - 4, baseY - 37, 2, cx, baseY - 36, 22);
      brothG.addColorStop(0, '#bafad4');
      brothG.addColorStop(0.6, '#5cc78f');
      brothG.addColorStop(1, '#26694a');
      ctx.beginPath();
      ctx.ellipse(cx, baseY - 36, 22, 7.5, 0, 0, Math.PI * 2);
      ctx.fillStyle = brothG;
      ctx.fill();
      ctx.strokeStyle = '#212529';
      ctx.lineWidth = 2;
      ctx.stroke();
      break;
    }
    case 'starlight_bench': {
      // Hand-inked wooden table + glowing glass potion flasks & mortar
      drawWoodPlank(ctx, cx - 44, baseY - 24, 9, 30, '#694429', '#3d2515');
      drawWoodPlank(ctx, cx + 35, baseY - 24, 9, 30, '#694429', '#3d2515');
      drawWoodPlank(ctx, cx - 52, baseY - 28, 104, 11, '#8c5d3a', '#593922');

      // Glass flasks
      [
        [cx - 26, baseY - 30, 18, 28, '#c4a5e8', '#73549e'],
        [cx + 6, baseY - 30, 22, 34, '#79e6b2', '#2c7e58'],
      ].forEach(([fx, fy, fw, fh, liqTop, liqBot]) => {
        const x = fx as number;
        const y = fy as number;
        const w = fw as number;
        const h = fh as number;
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(x, y - h, w, h, 8);
        ctx.fillStyle = 'rgba(205, 238, 248, 0.25)';
        ctx.fill();
        ctx.strokeStyle = '#253138';
        ctx.lineWidth = 1.8;
        ctx.stroke();
        const lg = ctx.createLinearGradient(x, y - h * 0.55, x, y);
        lg.addColorStop(0, liqTop as string);
        lg.addColorStop(1, liqBot as string);
        ctx.beginPath();
        ctx.roundRect(x + 2, y - h * 0.58, w - 4, h * 0.55, 5);
        ctx.fillStyle = lg;
        ctx.fill();
        // Cork stopper
        drawWoodPlank(ctx, x + w * 0.25, y - h - 5, w * 0.5, 6, '#c89b67', '#865f37');
        ctx.restore();
      });
      break;
    }
    case 'honey_alembic': {
      drawWoodPlank(ctx, cx - 42, baseY - 12, 84, 16, '#795235', '#462c1b');
      // Amber glass alembic spheres + spiral copper condenser tube
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(cx - 18, baseY - 46);
      ctx.bezierCurveTo(cx - 18, baseY - 68, cx + 22, baseY - 66, cx + 22, baseY - 38);
      ctx.strokeStyle = '#2d1c10';
      ctx.lineWidth = 5;
      ctx.stroke();
      ctx.strokeStyle = '#f2d8a8';
      ctx.lineWidth = 2.6;
      ctx.stroke();
      ctx.restore();

      [
        [cx - 18, baseY - 28, 17, '#ffd775', '#d97a29'],
        [cx + 22, baseY - 23, 13, '#ffe399', '#e39432'],
      ].forEach(([ax, ay, ar, c1, c2]) => {
        const g = ctx.createRadialGradient(
          (ax as number) - 4,
          (ay as number) - 5,
          2,
          ax as number,
          ay as number,
          ar as number
        );
        g.addColorStop(0, c1 as string);
        g.addColorStop(0.65, c2 as string);
        g.addColorStop(1, '#783c12');
        ctx.beginPath();
        ctx.arc(ax as number, ay as number, ar as number, 0, Math.PI * 2);
        ctx.fillStyle = g;
        ctx.fill();
        ctx.strokeStyle = '#2e1a0c';
        ctx.lineWidth = 2;
        ctx.stroke();
      });
      break;
    }
    case 'briarwick_counter': {
      // Shingled striped cozy awning + timber bar + warm porcelain teacups
      drawWoodPlank(ctx, cx - 50, baseY - 24, 100, 30, '#784f32', '#492d1b');
      drawWoodPlank(ctx, cx - 54, baseY - 29, 108, 9, '#9d6c48', '#68442a');
      // Timber posts
      drawWoodPlank(ctx, cx - 48, baseY - 60, 7, 36, '#5c3c26', '#382214');
      drawWoodPlank(ctx, cx + 41, baseY - 60, 7, 36, '#5c3c26', '#382214');
      // Striped warm burgundy & cream roof awning
      const awningG = ctx.createLinearGradient(cx, baseY - 78, cx, baseY - 54);
      awningG.addColorStop(0, '#9e4c3f');
      awningG.addColorStop(1, '#682b24');
      drawOrganicPoly(
        ctx,
        [
          [cx - 52, baseY - 76],
          [cx + 52, baseY - 76],
          [cx + 60, baseY - 55],
          [cx - 60, baseY - 55],
        ],
        awningG,
        '#2d1410',
        2.2,
        0.8,
        'briar_awning'
      );
      // Warm ceramic teacups on counter
      [cx - 22, cx + 4, cx + 26].forEach((tx, idx) => {
        ctx.beginPath();
        ctx.roundRect(tx - 6, baseY - 39, 12, 10, 4);
        ctx.fillStyle = idx === 1 ? '#f2ba66' : '#f4ead6';
        ctx.fill();
        ctx.strokeStyle = '#2d2016';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      });
      break;
    }
    case 'lantern_perch': {
      drawWoodPlank(ctx, cx - 44, baseY - 12, 88, 12, '#7d5437', '#4b301d');
      drawWoodPlank(ctx, cx + 20, baseY - 74, 8, 64, '#5e3c24', '#372112');
      drawWoodPlank(ctx, cx - 18, baseY - 74, 46, 7, '#6b452a', '#3d2515');
      // Hanging ribbed paper sky-lantern
      ctx.beginPath();
      ctx.moveTo(cx - 6, baseY - 67);
      ctx.lineTo(cx - 6, baseY - 54);
      ctx.strokeStyle = '#2b1b10';
      ctx.lineWidth = 2;
      ctx.stroke();

      const lG = ctx.createRadialGradient(cx - 6, baseY - 40, 2, cx - 6, baseY - 40, 18);
      lG.addColorStop(0, '#fff7cf');
      lG.addColorStop(0.55, '#f7b24a');
      lG.addColorStop(1, '#a9541d');
      ctx.beginPath();
      ctx.roundRect(cx - 18, baseY - 54, 24, 28, 9);
      ctx.fillStyle = lG;
      ctx.fill();
      ctx.strokeStyle = '#40200b';
      ctx.lineWidth = 2;
      ctx.stroke();
      break;
    }
  }

  // Upgrade Tier Ornaments (Lv 25, 50, 100, 150+) painted directly with rim highlights
  if (tierKey >= 1) {
    ctx.beginPath();
    ctx.arc(cx - 46, baseY - 44, 6, 0, Math.PI * 2);
    ctx.fillStyle = '#f8c35f';
    ctx.fill();
    ctx.strokeStyle = '#381e0a';
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }
  if (tierKey >= 2) {
    ctx.beginPath();
    ctx.arc(cx + 46, baseY - 44, 6, 0, Math.PI * 2);
    ctx.fillStyle = '#f8c35f';
    ctx.fill();
    ctx.strokeStyle = '#381e0a';
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }
  if (tierKey >= 3) {
    ctx.beginPath();
    ctx.arc(cx, baseY - 82, 5.5, 0, Math.PI * 2);
    ctx.fillStyle = '#d3b3f5';
    ctx.fill();
    ctx.strokeStyle = '#28183e';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  applyWatercolorGrain(ctx, W, H, key, 14);
  return canvas;
}

export function getStationTexture(stationId: StationId, visualTier: number): Texture {
  const tierKey = Math.min(4, visualTier);
  return toCachedTexture(`station_${stationId}_t${tierKey}`, () =>
    buildStationCanvas(stationId, tierKey)
  );
}

export function getStationThumbUrl(stationId: StationId, visualTier = 1): string {
  const tierKey = Math.min(4, visualTier);
  return toCachedDataUrl(`thumb_station_${stationId}_t${tierKey}`, () =>
    buildStationCanvas(stationId, tierKey)
  );
}

function buildCritterCanvas(def: CritterDef, drawStaticEyes: boolean): HTMLCanvasElement {
  const key = `critter_body_${def.id}_${drawStaticEyes ? 'eyes' : 'blank'}`;

  const W = 96;
  const H = 96;
  const [canvas, ctx] = createCanvas(W, H);
  const cx = W / 2;
  const cy = 62;

  drawContactShadow(ctx, cx, cy + 20, 22, 7);

  // Soft plush gouache radial fill with unified top-left highlight & warm dark underside
  const bodyG = ctx.createRadialGradient(cx - 7, cy - 10, 3, cx, cy, 24);
  bodyG.addColorStop(0, def.accentColor);
  bodyG.addColorStop(0.28, def.bodyColor);
  bodyG.addColorStop(1, '#261a14');

  // Tail / wings
  if (def.species === 'fox' || def.species === 'red_panda' || def.species === 'squirrel') {
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(cx + 18, cy + 2, 13, 8, -0.3, 0, Math.PI * 2);
    ctx.fillStyle = def.bodyColor;
    ctx.fill();
    ctx.strokeStyle = '#221610';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx + 26, cy - 1, 5.5, 0, Math.PI * 2);
    ctx.fillStyle = def.accentColor;
    ctx.fill();
    ctx.restore();
  } else if (def.species === 'moth') {
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(cx - 17, cy - 4, 13, 16, -0.25, 0, Math.PI * 2);
    ctx.ellipse(cx + 17, cy - 4, 13, 16, 0.25, 0, Math.PI * 2);
    ctx.fillStyle = def.accentColor;
    ctx.fill();
    ctx.strokeStyle = '#362c42';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.restore();
  }

  // Plump torso
  ctx.beginPath();
  ctx.ellipse(cx, cy, 18, 17, 0, 0, Math.PI * 2);
  ctx.fillStyle = bodyG;
  ctx.fill();
  ctx.strokeStyle = '#221610';
  ctx.lineWidth = 2.2;
  ctx.stroke();

  // Soft cream tummy patch
  ctx.beginPath();
  ctx.ellipse(cx, cy + 3, 11, 11, 0, 0, Math.PI * 2);
  ctx.fillStyle = def.accentColor;
  ctx.fill();

  // Head
  const hy = cy - 20;
  // Species ears
  if (def.species === 'fox' || def.species === 'red_panda' || def.species === 'squirrel') {
    drawOrganicPoly(
      ctx,
      [
        [cx - 15, hy - 3],
        [cx - 11, hy - 22],
        [cx - 2, hy - 9],
      ],
      def.bodyColor,
      '#221610',
      2,
      0.5,
      `earL_${def.id}`
    );
    drawOrganicPoly(
      ctx,
      [
        [cx + 15, hy - 3],
        [cx + 11, hy - 22],
        [cx + 2, hy - 9],
      ],
      def.bodyColor,
      '#221610',
      2,
      0.5,
      `earR_${def.id}`
    );
  } else if (def.species === 'owl') {
    drawOrganicPoly(
      ctx,
      [
        [cx - 16, hy - 6],
        [cx - 18, hy - 18],
        [cx - 5, hy - 11],
      ],
      def.bodyColor,
      '#221610',
      2,
      0.4,
      `earL_${def.id}`
    );
    drawOrganicPoly(
      ctx,
      [
        [cx + 16, hy - 6],
        [cx + 18, hy - 18],
        [cx + 5, hy - 11],
      ],
      def.bodyColor,
      '#221610',
      2,
      0.4,
      `earR_${def.id}`
    );
  } else if (def.species === 'frog') {
    [cx - 9, cx + 9].forEach((ex) => {
      ctx.beginPath();
      ctx.arc(ex, hy - 11, 6.5, 0, Math.PI * 2);
      ctx.fillStyle = def.bodyColor;
      ctx.fill();
      ctx.strokeStyle = '#221610';
      ctx.lineWidth = 2;
      ctx.stroke();
    });
  } else if (def.species === 'mouse' || def.species === 'otter' || def.species === 'badger') {
    [cx - 12, cx + 12].forEach((ex) => {
      ctx.beginPath();
      ctx.arc(ex, hy - 11, 7.2, 0, Math.PI * 2);
      ctx.fillStyle = def.bodyColor;
      ctx.fill();
      ctx.strokeStyle = '#221610';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(ex, hy - 11, 3.8, 0, Math.PI * 2);
      ctx.fillStyle = def.accentColor;
      ctx.fill();
    });
  } else if (def.species === 'fawn') {
    ctx.beginPath();
    ctx.ellipse(cx - 12, hy - 13, 5, 9, -0.35, 0, Math.PI * 2);
    ctx.ellipse(cx + 12, hy - 13, 5, 9, 0.35, 0, Math.PI * 2);
    ctx.fillStyle = def.bodyColor;
    ctx.fill();
    ctx.strokeStyle = '#221610';
    ctx.lineWidth = 1.9;
    ctx.stroke();
  } else if (def.species === 'hedgehog') {
    ctx.beginPath();
    ctx.arc(cx, hy - 3, 18, 0, Math.PI * 2);
    ctx.fillStyle = '#584131';
    ctx.fill();
    ctx.strokeStyle = '#221610';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  const headG = ctx.createRadialGradient(cx - 5, hy - 6, 2, cx, hy, 18);
  headG.addColorStop(0, def.accentColor);
  headG.addColorStop(0.25, def.bodyColor);
  headG.addColorStop(1, '#2b1d15');
  ctx.beginPath();
  ctx.ellipse(cx, hy, 16.5, 13.5, 0, 0, Math.PI * 2);
  ctx.fillStyle = headG;
  ctx.fill();
  ctx.strokeStyle = '#221610';
  ctx.lineWidth = 2.2;
  ctx.stroke();

  // Snout / beak + blush
  if (def.species === 'owl' || def.species === 'crow') {
    drawOrganicPoly(
      ctx,
      [
        [cx - 4, hy + 1],
        [cx + 4, hy + 1],
        [cx, hy + 7],
      ],
      '#f2b655',
      '#2a1a0d',
      1.5,
      0.2,
      `beak_${def.id}`
    );
  } else {
    ctx.beginPath();
    ctx.ellipse(cx, hy + 4, 8.5, 5.5, 0, 0, Math.PI * 2);
    ctx.fillStyle = def.accentColor;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx, hy + 2, 2.3, 0, Math.PI * 2);
    ctx.fillStyle = '#221610';
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(240, 138, 128, 0.5)';
  ctx.beginPath();
  ctx.arc(cx - 9, hy + 3.5, 3, 0, Math.PI * 2);
  ctx.arc(cx + 9, hy + 3.5, 3, 0, Math.PI * 2);
  ctx.fill();

  // Tiny paws
  [cx - 10, cx + 10].forEach((px) => {
    ctx.beginPath();
    ctx.arc(px, cy + 5, 4.2, 0, Math.PI * 2);
    ctx.fillStyle = def.bodyColor;
    ctx.fill();
    ctx.strokeStyle = '#221610';
    ctx.lineWidth = 1.6;
    ctx.stroke();
  });

  if (drawStaticEyes) {
    const hy = cy - 20;
    [cx - 5.2, cx + 5.2].forEach((ex) => {
      ctx.beginPath();
      ctx.arc(ex, hy - 2.2, 2.2, 0, Math.PI * 2);
      ctx.fillStyle = '#1f140f';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(ex - 0.7, hy - 2.9, 0.75, 0, Math.PI * 2);
      ctx.fillStyle = '#fff9ee';
      ctx.fill();
    });
  }

  applyWatercolorGrain(ctx, W, H, key, 10);
  return canvas;
}

export function getCritterBodyTexture(def: CritterDef): Texture {
  return toCachedTexture(`critter_body_${def.id}`, () => buildCritterCanvas(def, false));
}

export function getCritterThumbUrl(def: CritterDef): string {
  return toCachedDataUrl(`thumb_critter_${def.id}`, () => buildCritterCanvas(def, true));
}

function buildHatCanvas(hat: HatDef): HTMLCanvasElement {
  const key = `hat_${hat.id}`;

  const W = 64;
  const H = 64;
  const [canvas, ctx] = createCanvas(W, H);
  const cx = 32;
  const cy = 36;

  switch (hat.style) {
    case 'acorn_beret': {
      const gold = hat.id === 'golden_acorn_beret';
      const g = ctx.createRadialGradient(cx - 4, cy - 6, 2, cx, cy, 18);
      g.addColorStop(0, gold ? '#ffe99d' : '#ab7b4e');
      g.addColorStop(1, gold ? '#b6781f' : '#4a2e1a');
      ctx.beginPath();
      ctx.ellipse(cx, cy, 17, 9, 0, 0, Math.PI * 2);
      ctx.fillStyle = g;
      ctx.fill();
      ctx.strokeStyle = '#24160d';
      ctx.lineWidth = 2;
      ctx.stroke();
      drawWoodPlank(ctx, cx - 2.5, cy - 14, 5, 8, '#6e462a', '#3b2212');
      break;
    }
    case 'mushroom_cap': {
      const g = ctx.createRadialGradient(cx - 5, cy - 6, 2, cx, cy, 19);
      g.addColorStop(0, '#ee786e');
      g.addColorStop(1, '#852822');
      ctx.beginPath();
      ctx.ellipse(cx, cy, 19, 10, 0, Math.PI, 0);
      ctx.closePath();
      ctx.fillStyle = g;
      ctx.fill();
      ctx.strokeStyle = '#281210';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#faf0da';
      ctx.beginPath();
      ctx.arc(cx - 7, cy - 4, 2.8, 0, Math.PI * 2);
      ctx.arc(cx + 5, cy - 5, 2.4, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'wizard_hat': {
      ctx.beginPath();
      ctx.ellipse(cx, cy + 3, 21, 5.5, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#333b6b';
      ctx.fill();
      ctx.strokeStyle = '#f2ba5e';
      ctx.lineWidth = 1.8;
      ctx.stroke();
      drawOrganicPoly(
        ctx,
        [
          [cx - 12, cy + 2],
          [cx + 1, cy - 26],
          [cx + 12, cy + 2],
        ],
        '#3d4880',
        '#f2ba5e',
        1.8,
        0.7,
        'wiz'
      );
      break;
    }
    case 'moss_scarf': {
      ctx.beginPath();
      ctx.ellipse(cx, cy + 4, 17, 6.5, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#539964';
      ctx.fill();
      ctx.strokeStyle = '#1e3624';
      ctx.lineWidth = 2;
      ctx.stroke();
      drawWoodPlank(ctx, cx + 6, cy + 3, 7, 15, '#6ec485', '#3d7a4f');
      break;
    }
    case 'rain_souwester': {
      ctx.beginPath();
      ctx.ellipse(cx, cy + 3, 21, 7, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#e8b648';
      ctx.fill();
      ctx.strokeStyle = '#36220a';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(cx, cy - 1, 13, 9, 0, Math.PI, 0);
      ctx.closePath();
      ctx.fillStyle = '#f5ca64';
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'leaf_hood': {
      const g = ctx.createLinearGradient(cx - 16, cy - 12, cx + 16, cy + 8);
      g.addColorStop(0, '#7cd18e');
      g.addColorStop(1, '#2f6e44');
      drawOrganicPoly(
        ctx,
        [
          [cx - 17, cy + 6],
          [cx - 11, cy - 12],
          [cx + 6, cy - 15],
          [cx + 18, cy + 5],
        ],
        g,
        '#1b3a24',
        2,
        1.1,
        'leaf_hood'
      );
      break;
    }
    case 'honey_apron': {
      ctx.beginPath();
      ctx.roundRect(cx - 12, cy - 8, 24, 22, 5);
      ctx.fillStyle = '#efe0c1';
      ctx.fill();
      ctx.strokeStyle = '#2d1e12';
      ctx.lineWidth = 1.9;
      ctx.stroke();
      ctx.fillStyle = '#e59b3c';
      ctx.fillRect(cx - 9, cy - 1, 18, 4);
      break;
    }
    case 'brass_monocle': {
      ctx.beginPath();
      ctx.arc(cx + 3, cy, 10, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(182, 228, 245, 0.35)';
      ctx.fill();
      ctx.strokeStyle = '#e5a94c';
      ctx.lineWidth = 2.6;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx + 12, cy + 4);
      ctx.quadraticCurveTo(cx + 18, cy + 12, cx + 11, cy + 19);
      ctx.strokeStyle = '#d4943a';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      break;
    }
    case 'tea_whisk_pin': {
      drawWoodPlank(ctx, cx - 16, cy - 1, 32, 4, '#d1a86d', '#8c6638');
      ctx.beginPath();
      ctx.arc(cx - 13, cy + 1, 5.5, 0, Math.PI * 2);
      ctx.fillStyle = '#6ec485';
      ctx.fill();
      ctx.strokeStyle = '#1e3624';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      break;
    }
    case 'kettle_helm': {
      const g = ctx.createRadialGradient(cx - 4, cy - 6, 2, cx, cy, 17);
      g.addColorStop(0, '#ffcb8c');
      g.addColorStop(0.55, '#c46433');
      g.addColorStop(1, '#5e2812');
      ctx.beginPath();
      ctx.ellipse(cx, cy + 2, 17, 10, 0, Math.PI, 0);
      ctx.closePath();
      ctx.fillStyle = g;
      ctx.fill();
      ctx.strokeStyle = '#26140a';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy - 10, 3.4, 0, Math.PI * 2);
      ctx.fillStyle = '#f2b866';
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'flower_wreath': {
      ctx.beginPath();
      ctx.ellipse(cx, cy + 1, 17, 6.5, 0, 0, Math.PI * 2);
      ctx.strokeStyle = '#3d6e47';
      ctx.lineWidth = 4;
      ctx.stroke();
      [
        [cx - 12, cy - 1, '#f7e58b'],
        [cx, cy - 5, '#eb94a8'],
        [cx + 12, cy - 1, '#fff5dc'],
      ].forEach(([fx, fy, col]) => {
        ctx.beginPath();
        ctx.arc(fx as number, fy as number, 4.2, 0, Math.PI * 2);
        ctx.fillStyle = col as string;
        ctx.fill();
        ctx.strokeStyle = '#2d1e14';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      });
      break;
    }
    case 'firefly_crown': {
      ctx.beginPath();
      ctx.ellipse(cx, cy + 2, 16, 5.5, 0, 0, Math.PI * 2);
      ctx.strokeStyle = '#5c3c22';
      ctx.lineWidth = 3;
      ctx.stroke();
      [-10, 0, 10].forEach((ox) => {
        ctx.beginPath();
        ctx.arc(cx + ox, cy - 3, 4.2, 0, Math.PI * 2);
        ctx.fillStyle = '#ffe994';
        ctx.fill();
        ctx.strokeStyle = '#754614';
        ctx.lineWidth = 1.3;
        ctx.stroke();
      });
      break;
    }
    case 'lantern_halo': {
      ctx.beginPath();
      ctx.ellipse(cx, cy - 4, 15, 4.8, 0, 0, Math.PI * 2);
      ctx.strokeStyle = '#f5c26b';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.beginPath();
      ctx.roundRect(cx - 4, cy - 2, 8, 10, 3);
      ctx.fillStyle = '#ffe694';
      ctx.fill();
      ctx.strokeStyle = '#59310f';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      break;
    }
    default: {
      ctx.beginPath();
      ctx.ellipse(cx, cy, 15, 7, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#f2a949';
      ctx.fill();
      ctx.strokeStyle = '#2d1c0c';
      ctx.lineWidth = 1.8;
      ctx.stroke();
      break;
    }
  }

  applyWatercolorGrain(ctx, W, H, key, 9);
  return canvas;
}

export function getHatTexture(hat: HatDef): Texture {
  return toCachedTexture(`hat_${hat.id}`, () => buildHatCanvas(hat));
}

export function getHatThumbUrl(hat: HatDef): string {
  return toCachedDataUrl(`thumb_hat_${hat.id}`, () => buildHatCanvas(hat));
}

function buildTravelerCanvas(def: TravelerDef): HTMLCanvasElement {
  const key = `traveler_${def.id}`;

  const W = 96;
  const H = 104;
  const [canvas, ctx] = createCanvas(W, H);
  const cx = W / 2;
  const cy = 68;

  drawContactShadow(ctx, cx, cy + 20, 22, 6.5);

  // Hand-inked woolen travel cloak with gouache highlight & umber shadow
  const cloakG = ctx.createRadialGradient(cx - 8, cy - 10, 3, cx, cy + 2, 28);
  cloakG.addColorStop(0, '#f3e5cc');
  cloakG.addColorStop(0.28, def.coatColor);
  cloakG.addColorStop(1, '#251912');

  drawOrganicPoly(
    ctx,
    [
      [cx - 19, cy + 16],
      [cx - 13, cy - 12],
      [cx + 13, cy - 12],
      [cx + 19, cy + 16],
    ],
    cloakG,
    '#231811',
    2.2,
    0.8,
    `cloak_${def.id}`
  );

  // Warm woven traveler scarf collar
  ctx.beginPath();
  ctx.ellipse(cx, cy - 11, 14, 6, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#e5a34d';
  ctx.fill();
  ctx.strokeStyle = '#231811';
  ctx.lineWidth = 1.9;
  ctx.stroke();

  const hy = cy - 24;
  const sp = def.species.toLowerCase();
  if (sp.includes('hare') || sp.includes('rabbit')) {
    ctx.beginPath();
    ctx.ellipse(cx - 6, hy - 18, 4.5, 11, -0.18, 0, Math.PI * 2);
    ctx.ellipse(cx + 6, hy - 18, 4.5, 11, 0.18, 0, Math.PI * 2);
    ctx.fillStyle = def.coatColor;
    ctx.fill();
    ctx.strokeStyle = '#231811';
    ctx.lineWidth = 1.9;
    ctx.stroke();
  } else {
    // Coiled woodland hood ears
    [cx - 9, cx + 9].forEach((ex) => {
      ctx.beginPath();
      ctx.arc(ex, hy - 11, 6, 0, Math.PI * 2);
      ctx.fillStyle = def.coatColor;
      ctx.fill();
      ctx.strokeStyle = '#231811';
      ctx.lineWidth = 1.9;
      ctx.stroke();
    });
  }

  // Head + warm cream face muzzle
  const headG = ctx.createRadialGradient(cx - 4, hy - 4, 2, cx, hy, 16);
  headG.addColorStop(0, '#f5ebd8');
  headG.addColorStop(0.45, def.coatColor);
  headG.addColorStop(1, '#261a13');
  ctx.beginPath();
  ctx.ellipse(cx, hy, 14, 12.5, 0, 0, Math.PI * 2);
  ctx.fillStyle = headG;
  ctx.fill();
  ctx.strokeStyle = '#231811';
  ctx.lineWidth = 2.1;
  ctx.stroke();

  // Gentle cream muzzle patch + bright button eyes
  ctx.beginPath();
  ctx.ellipse(cx, hy + 3.5, 7, 4.5, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#efe1c8';
  ctx.fill();
  [cx - 4.2, cx + 4.2].forEach((ex) => {
    ctx.beginPath();
    ctx.arc(ex, hy - 1.5, 1.8, 0, Math.PI * 2);
    ctx.fillStyle = '#1d120c';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(ex - 0.6, hy - 2.1, 0.65, 0, Math.PI * 2);
    ctx.fillStyle = '#fff9ee';
    ctx.fill();
  });

  // Brass hand lantern carried beside cloak
  ctx.beginPath();
  ctx.roundRect(cx + 17, cy - 2, 8, 11, 2.5);
  ctx.fillStyle = '#f8c35f';
  ctx.fill();
  ctx.strokeStyle = '#231811';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  applyWatercolorGrain(ctx, W, H, key, 11);
  return canvas;
}

export function getTravelerTexture(def: TravelerDef): Texture {
  return toCachedTexture(`traveler_${def.id}`, () => buildTravelerCanvas(def));
}

export function getTravelerThumbUrl(def: TravelerDef): string {
  return toCachedDataUrl(`thumb_traveler_${def.id}`, () => buildTravelerCanvas(def));
}

function buildPropCanvas(propId: string): HTMLCanvasElement {
  const key = `prop_${propId}`;
  const W = 80;
  const H = 80;
  const [canvas, ctx] = createCanvas(W, H);
  const cx = W / 2;
  const baseY = 64;

  if (propId !== 'wind_chimes' && propId !== 'hanging_baskets' && propId !== 'rain_bell') {
    drawContactShadow(ctx, cx, baseY + 5, 22, 5.5);
  }

  switch (propId) {
    case 'stone_lantern': {
      drawOrganicPoly(
        ctx,
        [
          [cx - 12, baseY + 2],
          [cx - 9, baseY - 22],
          [cx + 9, baseY - 22],
          [cx + 12, baseY + 2],
        ],
        '#6e7870',
        '#212722',
        2,
        0.7,
        'prop_sl_base'
      );
      ctx.beginPath();
      ctx.arc(cx, baseY - 14, 5.5, 0, Math.PI * 2);
      ctx.fillStyle = '#ffd573';
      ctx.fill();
      ctx.strokeStyle = '#38220c';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      drawOrganicPoly(
        ctx,
        [
          [cx - 16, baseY - 22],
          [cx, baseY - 34],
          [cx + 16, baseY - 22],
        ],
        '#5b665d',
        '#212722',
        2,
        0.8,
        'prop_sl_roof'
      );
      break;
    }
    case 'lily_pond': {
      const pG = ctx.createRadialGradient(cx - 4, baseY - 4, 2, cx, baseY, 26);
      pG.addColorStop(0, '#6ed1b2');
      pG.addColorStop(1, '#235e50');
      ctx.beginPath();
      ctx.ellipse(cx, baseY - 4, 26, 10, 0, 0, Math.PI * 2);
      ctx.fillStyle = pG;
      ctx.fill();
      ctx.strokeStyle = '#1b3a30';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(cx - 7, baseY - 5, 10, 4.5, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#539e66';
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx + 8, baseY - 7, 5, 0, Math.PI * 2);
      ctx.fillStyle = '#fae1ee';
      ctx.fill();
      ctx.strokeStyle = '#522e3c';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      break;
    }
    case 'firefly_post': {
      drawWoodPlank(ctx, cx - 3, baseY - 42, 6, 44, '#6d472b', '#3b2313');
      drawWoodPlank(ctx, cx - 2, baseY - 42, 18, 5, '#7a5234', '#472b18');
      const jarG = ctx.createRadialGradient(cx + 12, baseY - 26, 2, cx + 12, baseY - 26, 10);
      jarG.addColorStop(0, '#fff7bf');
      jarG.addColorStop(0.65, '#f5ba4a');
      jarG.addColorStop(1, '#99581a');
      ctx.beginPath();
      ctx.roundRect(cx + 6, baseY - 34, 12, 16, 4);
      ctx.fillStyle = jarG;
      ctx.fill();
      ctx.strokeStyle = '#2c190a';
      ctx.lineWidth = 1.8;
      ctx.stroke();
      break;
    }
    case 'rain_bell': {
      ctx.beginPath();
      ctx.moveTo(cx, baseY - 46);
      ctx.lineTo(cx, baseY - 34);
      ctx.strokeStyle = '#2d1c10';
      ctx.lineWidth = 2;
      ctx.stroke();
      drawOrganicPoly(
        ctx,
        [
          [cx - 11, baseY - 16],
          [cx - 6, baseY - 34],
          [cx + 6, baseY - 34],
          [cx + 11, baseY - 16],
        ],
        '#d97b43',
        '#2d160a',
        2,
        0.5,
        'rain_bell'
      );
      ctx.beginPath();
      ctx.roundRect(cx - 2, baseY - 16, 4, 14, 1);
      ctx.fillStyle = '#f2deb6';
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'wind_chimes': {
      drawWoodPlank(ctx, cx - 16, baseY - 42, 32, 6, '#7a5234', '#472b18');
      [-10, 0, 10].forEach((ox, idx) => {
        drawWoodPlank(ctx, cx + ox - 2.5, baseY - 36, 5, 18 + idx * 4, '#d9c598', '#8c7850');
      });
      break;
    }
    case 'hanging_baskets': {
      ctx.beginPath();
      ctx.moveTo(cx, baseY - 44);
      ctx.lineTo(cx - 11, baseY - 26);
      ctx.moveTo(cx, baseY - 44);
      ctx.lineTo(cx + 11, baseY - 26);
      ctx.strokeStyle = '#332215';
      ctx.lineWidth = 1.8;
      ctx.stroke();
      drawOrganicPoly(
        ctx,
        [
          [cx - 14, baseY - 26],
          [cx + 14, baseY - 26],
          [cx + 9, baseY - 14],
          [cx - 9, baseY - 14],
        ],
        '#8c5e3a',
        '#2b1a0e',
        1.8,
        0.5,
        'herb_basket'
      );
      [-7, 0, 7].forEach((ox) => {
        ctx.beginPath();
        ctx.arc(cx + ox, baseY - 29, 6, 0, Math.PI * 2);
        ctx.fillStyle = ox === 0 ? '#6fc488' : '#539c69';
        ctx.fill();
        ctx.strokeStyle = '#1e3824';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      });
      break;
    }
    case 'brass_telescope': {
      drawWoodPlank(ctx, cx - 2, baseY - 26, 4, 28, '#5e4126', '#332011');
      ctx.beginPath();
      ctx.moveTo(cx, baseY - 24);
      ctx.lineTo(cx - 12, baseY + 2);
      ctx.moveTo(cx, baseY - 24);
      ctx.lineTo(cx + 12, baseY + 2);
      ctx.strokeStyle = '#5e4126';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.save();
      ctx.translate(cx, baseY - 28);
      ctx.rotate(-0.35);
      drawWoodPlank(ctx, -15, -5, 30, 10, '#f2ba5e', '#9e6922');
      ctx.restore();
      break;
    }
    default: {
      // tea_bookcase
      drawWoodPlank(ctx, cx - 18, baseY - 40, 36, 42, '#694429', '#3d2515');
      drawWoodPlank(ctx, cx - 14, baseY - 22, 28, 3, '#4a2e1b', '#2d1a0e');
      [
        [cx - 12, baseY - 36, 6, 13, '#d67855'],
        [cx - 5, baseY - 35, 5, 12, '#6ec485'],
        [cx + 1, baseY - 37, 6, 14, '#e5a34d'],
        [cx - 10, baseY - 17, 6, 12, '#b794dc'],
        [cx - 2, baseY - 16, 7, 11, '#79a8d9'],
      ].forEach(([bx, by, bw, bh, bc]) => {
        ctx.fillStyle = bc as string;
        ctx.fillRect(bx as number, by as number, bw as number, bh as number);
        ctx.strokeStyle = '#24150c';
        ctx.lineWidth = 1.3;
        ctx.strokeRect(bx as number, by as number, bw as number, bh as number);
      });
      break;
    }
  }

  applyWatercolorGrain(ctx, W, H, key, 10);
  return canvas;
}

export function getPropTexture(propId: string): Texture {
  return toCachedTexture(`prop_${propId}`, () => buildPropCanvas(propId));
}

export function getPropThumbUrl(propId: string): string {
  return toCachedDataUrl(`thumb_prop_${propId}`, () => buildPropCanvas(propId));
}

export function getCeremonyLanternTexture(): Texture {
  return toCachedTexture('ceremony_lantern', () => {
    const W = 40;
    const H = 52;
    const [canvas, ctx] = createCanvas(W, H);
    const cx = 20;
    const cy = 26;
    const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, 17);
    g.addColorStop(0, '#fff7cf');
    g.addColorStop(0.55, '#f5aa42');
    g.addColorStop(1, '#a64d19');
    ctx.beginPath();
    ctx.roundRect(cx - 10, cy - 14, 20, 28, 7);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = '#3b1d0a';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(72, 34, 12, 0.45)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(cx - 9, cy - 4);
    ctx.lineTo(cx + 9, cy - 4);
    ctx.moveTo(cx - 9, cy + 5);
    ctx.lineTo(cx + 9, cy + 5);
    ctx.stroke();
    applyWatercolorGrain(ctx, W, H, 'ceremony_lantern', 9);
    return canvas;
  });
}
