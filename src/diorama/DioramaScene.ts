import {
  Application,
  Assets,
  Container,
  FillGradient,
  Graphics,
  Sprite,
  Text,
  Texture,
} from 'pixi.js';
import worldTreeBackdropUrl from '../assets/world-tree-backdrop.jpg';
import { CRITTERS, HATS, SEASONS, STATIONS, TRAVELERS, WEATHER_MODES } from '../engine/catalog';
import { formatNumber, getVisualTier } from '../engine/formulas';
import { getMoteSpawnIntervalSeconds } from '../engine/simulation';
import type { GameState, SeasonId, StationId } from '../engine/types';
import { createCritterRig, type RiggedCritterHandle } from './critterRig';
import { getCeremonyLanternTexture, getPropTexture, getTravelerTexture } from './painterlyCanvas';
import { createStationVisual, type StationVisualHandle } from './stationArt';

export interface DioramaCallbacks {
  onTapMote: (isGolden: boolean, screenX: number, screenY: number) => void;
  onPetCritter: (critterId: string, screenX: number, screenY: number) => void;
  onSelectStation: (stationId: StationId) => void;
  onTapTraveler: () => void;
}

interface FloatingPopup {
  node: Text;
  vy: number;
  life: number;
  maxLife: number;
}

interface DriftingMote {
  container: Container;
  glow: Sprite;
  core: Graphics;
  isGolden: boolean;
  vx: number;
  vy: number;
  phase: number;
  life: number;
}

interface SteamWisp {
  sprite: Sprite;
  vy: number;
  vx: number;
  life: number;
  maxLife: number;
}

interface CeremonyLantern {
  c: Container;
  vy: number;
  swayPhase: number;
  life: number;
}

const WORLD_WIDTH = 440;
const BACKDROP_W = 484;
const BACKDROP_H = 868;
const WORLD_HEIGHT = 910;

// Deck anchor coordinates calibrated directly to painted world-tree-backdrop.jpg balconies
const TIER_Y: Record<number, number> = {
  3: 222, // Shingled Pavilion Terrace
  2: 392, // Rope-Railed Loft Balcony
  1: 582, // Wide Timber Hearth Porch
  0: 766, // Mossy Root Ground & Stream Bank
};

const STATION_SLOTS: Record<StationId, { x: number; y: number }> = {
  dewmoss_basin: { x: 108, y: TIER_Y[0] },
  fern_glade: { x: 312, y: TIER_Y[0] + 2 },
  copper_kettle: { x: 124, y: TIER_Y[1] },
  hearth_cauldron: { x: 318, y: TIER_Y[1] },
  starlight_bench: { x: 128, y: TIER_Y[2] },
  honey_alembic: { x: 314, y: TIER_Y[2] },
  briarwick_counter: { x: 146, y: TIER_Y[3] },
  lantern_perch: { x: 296, y: TIER_Y[3] },
};

export class DioramaScene {
  private host: HTMLElement;
  private callbacks: DioramaCallbacks;
  private app: Application | null = null;
  private destroyed = false;

  private rootContainer = new Container();
  private skyBg = new Graphics();
  private worldLayer = new Container();
  private seasonTintOverlay = new Graphics();
  private propsLayer = new Container();
  private stationsLayer = new Container();
  private crittersLayer = new Container();
  private travelerLayer = new Container();
  private lightingLayer = new Container();
  private steamLayer = new Container();
  private weatherLayer = new Container();
  private motesLayer = new Container();
  private ceremonyLayer = new Container();
  private popupsLayer = new Container();

  private glowTexture: Texture = Texture.EMPTY;
  private dotTexture: Texture = Texture.EMPTY;
  private rainTexture: Texture = Texture.EMPTY;
  private backdropSprite: Sprite | null = null;

  private stationHandles = new Map<StationId, StationVisualHandle>();
  private critterHandles = new Map<string, RiggedCritterHandle>();
  private petBounceTimers = new Map<string, number>();

  private activeMotes: DriftingMote[] = [];
  private popups: FloatingPopup[] = [];
  private steamWisps: SteamWisp[] = [];
  private ceremonyLanterns: CeremonyLantern[] = [];
  private rainDrops: { sprite: Sprite; x: number; y: number; speed: number }[] = [];
  private ambientSpecks: { sprite: Sprite; x: number; y: number; speed: number; phase: number }[] = [];
  private stars: { sprite: Sprite; phase: number }[] = [];
  private streamRipples: { g: Graphics; baseW: number; phase: number }[] = [];

  private rainContainer = new Container();
  private specksContainer = new Container();
  private starsContainer = new Container();
  private lanternGlowSprites: { sprite: Sprite; baseAlpha: number; phase: number }[] = [];
  private swayingPropSprites: { sprite: Sprite; phase: number }[] = [];

  private currentState: GameState | null = null;
  private lastSeason: SeasonId | null = null;
  private lastPropsKey = '';
  private lastTravelerId: string | null = null;

  private scrollY = 390;
  private targetScrollY: number | null = null;
  private velocityY = 0;
  private dragging = false;
  private isDrawerOpen = true;
  private lastPointerY = 0;
  private pointerDownY = 0;
  private totalTimeSec = 0;
  private nextMoteSpawnIn = 2.5;
  private nextSteamIn = 0.35;

  private travelerBubble: Container | null = null;

  constructor(host: HTMLElement, callbacks: DioramaCallbacks) {
    this.host = host;
    this.callbacks = callbacks;
  }

  public async init(initialState: GameState): Promise<void> {
    this.currentState = initialState;
    const app = new Application();
    await app.init({
      resizeTo: this.host,
      backgroundAlpha: 1,
      backgroundColor: 0x0b1615,
      antialias: true,
      autoDensity: true,
      preferWebGLVersion: 1,
      resolution: Math.min(window.devicePixelRatio || 1, 1.5),
    });

    if (this.destroyed) {
      app.destroy(true, { children: true, texture: true });
      return;
    }

    app.ticker.maxFPS = 45;
    this.app = app;
    this.host.appendChild(app.canvas);
    app.canvas.style.display = 'block';
    app.canvas.style.width = '100%';
    app.canvas.style.height = '100%';
    app.canvas.style.touchAction = 'none';

    this.glowTexture = this.buildRadialGlowTexture(app);
    this.dotTexture = this.buildDotTexture(app);
    this.rainTexture = this.buildRainStreakTexture(app);

    let backdropTex: Texture = Texture.EMPTY;
    try {
      backdropTex = await Assets.load<Texture>(worldTreeBackdropUrl);
    } catch {
      backdropTex = Texture.EMPTY;
    }

    app.stage.addChild(this.skyBg);
    app.stage.addChild(this.starsContainer);
    app.stage.addChild(this.rootContainer);

    this.rootContainer.addChild(this.worldLayer);
    this.rootContainer.addChild(this.seasonTintOverlay);
    this.rootContainer.addChild(this.propsLayer);
    this.rootContainer.addChild(this.stationsLayer);
    this.rootContainer.addChild(this.crittersLayer);
    this.rootContainer.addChild(this.travelerLayer);
    this.rootContainer.addChild(this.lightingLayer);
    this.rootContainer.addChild(this.steamLayer);
    this.rootContainer.addChild(this.weatherLayer);
    this.rootContainer.addChild(this.motesLayer);
    this.rootContainer.addChild(this.ceremonyLayer);
    this.rootContainer.addChild(this.popupsLayer);

    this.weatherLayer.addChild(this.rainContainer);
    this.weatherLayer.addChild(this.specksContainer);

    this.initParticles();
    this.buildPaintedBackdropAndLighting(backdropTex);
    this.buildStations();
    this.syncState(initialState);
    this.attachPanGestures(app);

    app.ticker.add((ticker) => {
      this.update(ticker.deltaMS / 1000);
    });
  }

  private buildRadialGlowTexture(app: Application): Texture {
    const g = new Graphics();
    const grad = new FillGradient({
      type: 'radial',
      center: { x: 64, y: 64 },
      innerRadius: 0,
      outerCenter: { x: 64, y: 64 },
      outerRadius: 64,
      textureSpace: 'global',
      colorStops: [
        { offset: 0, color: 0xffffff },
        { offset: 0.45, color: 0xffd78c },
        { offset: 1, color: 0x000000 },
      ],
    });
    g.circle(64, 64, 64).fill(grad);
    const tex = app.renderer.generateTexture({ target: g, resolution: 1 });
    g.destroy();
    return tex;
  }

  private buildDotTexture(app: Application): Texture {
    const g = new Graphics().circle(4, 4, 3.5).fill(0xffffff);
    const tex = app.renderer.generateTexture({ target: g, resolution: 1 });
    g.destroy();
    return tex;
  }

  private buildRainStreakTexture(app: Application): Texture {
    const g = new Graphics()
      .moveTo(4, 0)
      .lineTo(1, 18)
      .stroke({ width: 1.4, color: 0xaad4eb, alpha: 0.38 });
    const tex = app.renderer.generateTexture({ target: g, resolution: 1 });
    g.destroy();
    return tex;
  }

  private initParticles(): void {
    this.starsContainer.removeChildren();
    this.rainContainer.removeChildren();
    this.specksContainer.removeChildren();
    this.stars = [];
    this.rainDrops = [];
    this.ambientSpecks = [];

    for (let i = 0; i < 32; i++) {
      const sprite = new Sprite(this.dotTexture);
      sprite.anchor.set(0.5);
      sprite.position.set(Math.random() * WORLD_WIDTH, Math.random() * 240);
      sprite.scale.set(0.22 + Math.random() * 0.32);
      sprite.tint = 0xf6eedb;
      this.starsContainer.addChild(sprite);
      this.stars.push({ sprite, phase: Math.random() * Math.PI * 2 });
    }
    for (let i = 0; i < 30; i++) {
      const sprite = new Sprite(this.rainTexture);
      const x = Math.random() * WORLD_WIDTH;
      const y = Math.random() * WORLD_HEIGHT;
      sprite.position.set(x, y);
      sprite.scale.set(0.8 + Math.random() * 0.45);
      this.rainContainer.addChild(sprite);
      this.rainDrops.push({ sprite, x, y, speed: 380 + Math.random() * 160 });
    }
    for (let i = 0; i < 26; i++) {
      const sprite = new Sprite(this.dotTexture);
      sprite.anchor.set(0.5);
      const x = Math.random() * WORLD_WIDTH;
      const y = Math.random() * WORLD_HEIGHT;
      sprite.position.set(x, y);
      sprite.scale.set(0.32 + Math.random() * 0.42);
      this.specksContainer.addChild(sprite);
      this.ambientSpecks.push({
        sprite,
        x,
        y,
        speed: 13 + Math.random() * 14,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  private buildPaintedBackdropAndLighting(backdropTex: Texture): void {
    this.worldLayer.removeChildren();
    this.lightingLayer.removeChildren();
    this.lanternGlowSprites = [];
    this.streamRipples = [];

    // Seamless night sky above and deep moss-shadow vignette gradient below stream edge
    const topExt = new Graphics()
      .rect(-60, -240, WORLD_WIDTH + 120, 260)
      .fill(0x0b1a23);
    const botGrad = new FillGradient({
      type: 'linear',
      start: { x: 0, y: BACKDROP_H - 8 },
      end: { x: 0, y: BACKDROP_H + 160 },
      textureSpace: 'global',
      colorStops: [
        { offset: 0, color: 0x16443e },
        { offset: 0.45, color: 0x0e2823 },
        { offset: 1, color: 0x0b110d },
      ],
    });
    const botExt = new Graphics()
      .rect(-60, BACKDROP_H - 8, WORLD_WIDTH + 120, 220)
      .fill(botGrad);
    this.worldLayer.addChild(topExt, botExt);

    if (backdropTex !== Texture.EMPTY) {
      const bg = new Sprite(backdropTex);
      bg.position.set((WORLD_WIDTH - BACKDROP_W) / 2, 0);
      bg.width = BACKDROP_W;
      bg.height = BACKDROP_H;
      this.backdropSprite = bg;
      this.worldLayer.addChild(bg);
    }

    // Animated water caustics over the painted stream at the bottom
    [
      { x: 350, y: 816, w: 34, phase: 0 },
      { x: 155, y: 842, w: 42, phase: 1.7 },
      { x: 255, y: 852, w: 28, phase: 3.1 },
    ].forEach((r) => {
      const rg = new Graphics()
        .ellipse(0, 0, r.w, 3)
        .stroke({ width: 1.6, color: 0xbef5df, alpha: 0.35 });
      rg.position.set(r.x, r.y);
      this.worldLayer.addChild(rg);
      this.streamRipples.push({ g: rg, baseW: r.w, phase: r.phase });
    });

    // Directional warm bounce glow pools synced to painted fireplace, hanging lanterns, and windows
    const lightAnchors = [
      { x: 220, y: 556, scale: 1.15, alpha: 0.42 }, // Carved Hearth Fireplace
      { x: 122, y: 312, scale: 0.78, alpha: 0.34 }, // Left Loft Lantern
      { x: 325, y: 322, scale: 0.78, alpha: 0.34 }, // Right Loft Lantern
      { x: 262, y: 318, scale: 0.65, alpha: 0.25 }, // Upper Trunk Window
      { x: 175, y: 470, scale: 0.6, alpha: 0.24 },  // Mid Trunk Window
      { x: 172, y: 694, scale: 0.62, alpha: 0.26 }, // Root Trunk Window
    ];
    lightAnchors.forEach((la, idx) => {
      const glow = new Sprite(this.glowTexture);
      glow.anchor.set(0.5);
      glow.position.set(la.x, la.y);
      glow.scale.set(la.scale);
      glow.tint = 0xf4aa46;
      glow.blendMode = 'add';
      glow.alpha = la.alpha;
      this.lightingLayer.addChild(glow);
      this.lanternGlowSprites.push({
        sprite: glow,
        baseAlpha: la.alpha,
        phase: idx * 1.1,
      });
    });
  }

  private applySeasonalWash(seasonId: SeasonId): void {
    this.skyBg.clear();
    const season = SEASONS[seasonId];
    this.skyBg.rect(0, 0, 2000, 2000).fill(season.skyTopHex);

    this.seasonTintOverlay.clear();
    if (seasonId !== 'autumn_amber') {
      const tintColor =
        seasonId === 'frost_fern'
          ? 0x76b8eb
          : seasonId === 'cherry_moon'
          ? 0xe890bc
          : 0x5ad49a;
      this.seasonTintOverlay
        .rect(-60, -240, WORLD_WIDTH + 120, WORLD_HEIGHT + 300)
        .fill({ color: tintColor, alpha: 0.14 });
    }
    if (this.backdropSprite) {
      this.backdropSprite.tint =
        seasonId === 'frost_fern'
          ? 0xd6ebff
          : seasonId === 'cherry_moon'
          ? 0xf7dfea
          : seasonId === 'starlight_summer'
          ? 0xe0faed
          : 0xffffff;
    }
  }

  private buildStations(): void {
    this.stationsLayer.removeChildren();
    this.stationHandles.clear();

    for (const def of STATIONS) {
      const anchor = STATION_SLOTS[def.id];
      const handle = createStationVisual(def.id, (id) =>
        this.callbacks.onSelectStation(id)
      );
      handle.root.position.set(anchor.x, anchor.y);
      this.stationsLayer.addChild(handle.root);
      this.stationHandles.set(def.id, handle);
    }
  }

  public syncState(state: GameState): void {
    this.currentState = state;
    if (this.lastSeason !== state.seasonId) {
      this.lastSeason = state.seasonId;
      this.applySeasonalWash(state.seasonId);
      if (this.app) {
        this.app.renderer.background.color = SEASONS[state.seasonId].skyTopHex;
      }
    }

    const propsKey = state.unlockedProps.join(',');
    if (propsKey !== this.lastPropsKey) {
      this.lastPropsKey = propsKey;
      this.rebuildProps(state.unlockedProps);
    }

    const hatMap = Object.fromEntries(HATS.map((h) => [h.id, h]));
    const recruitedList = CRITTERS.filter((c) => state.critters[c.id]?.recruited);

    for (let i = 0; i < recruitedList.length; i++) {
      const cDef = recruitedList[i];
      const cState = state.critters[cDef.id];
      let handle = this.critterHandles.get(cDef.id);
      const hat = cState.equippedHatId ? hatMap[cState.equippedHatId] ?? null : null;

      if (!handle) {
        handle = createCritterRig(cDef, hat, (cid, sx, sy) => {
          this.petBounceTimers.set(cid, 1);
          this.spawnHeartPopup(sx, sy);
          this.callbacks.onPetCritter(cid, sx, sy);
        });
        this.crittersLayer.addChild(handle.root);
        this.critterHandles.set(cDef.id, handle);
      } else {
        handle.setHat(hat);
      }

      if (cState.assignedStation && state.stations[cState.assignedStation]?.unlocked) {
        const sAnchor = STATION_SLOTS[cState.assignedStation];
        const sDef = STATIONS.find((s) => s.id === cState.assignedStation);
        if (sDef && sAnchor) {
          const offsetX = sDef.slotSide === 'left' ? 40 : -40;
          handle.root.position.set(sAnchor.x + offsetX + ((i % 2) * 10 - 5), sAnchor.y - 2);
        }
      } else {
        const loungeX = 188 + ((i % 4) - 1.5) * 22;
        const loungeY = TIER_Y[i % 2] + 6;
        handle.root.position.set(loungeX, loungeY);
      }
    }

    const activeTravelerId = state.activeTraveler?.travelerId ?? null;
    if (activeTravelerId !== this.lastTravelerId) {
      this.lastTravelerId = activeTravelerId;
      this.rebuildTraveler(activeTravelerId);
    }
  }

  private rebuildProps(unlockedProps: string[]): void {
    this.propsLayer.removeChildren();
    this.swayingPropSprites = [];

    const propLayout: Record<string, { x: number; y: number; sway?: boolean; scale?: number }> = {
      stone_lantern: { x: 224, y: TIER_Y[0] + 6, scale: 0.72 },
      lily_pond: { x: 248, y: TIER_Y[0] + 54, scale: 0.8 },
      firefly_post: { x: 256, y: TIER_Y[1] + 4, scale: 0.74 },
      rain_bell: { x: 180, y: TIER_Y[1] - 28, sway: true, scale: 0.66 },
      wind_chimes: { x: 220, y: TIER_Y[2] - 42, sway: true, scale: 0.68 },
      hanging_baskets: { x: 186, y: TIER_Y[2] - 24, sway: true, scale: 0.68 },
      brass_telescope: { x: 244, y: TIER_Y[3] + 2, scale: 0.72 },
      tea_bookcase: { x: 192, y: TIER_Y[3] + 2, scale: 0.72 },
    };

    for (const propId of unlockedProps) {
      const cfg = propLayout[propId];
      if (!cfg) continue;
      const sprite = new Sprite(getPropTexture(propId));
      sprite.anchor.set(0.5, cfg.sway ? 0.15 : 0.88);
      sprite.scale.set(cfg.scale ?? 0.7);
      sprite.position.set(cfg.x, cfg.y);
      this.propsLayer.addChild(sprite);
      if (cfg.sway) {
        this.swayingPropSprites.push({
          sprite,
          phase: propId.charCodeAt(0) * 0.4,
        });
      }
    }
  }

  private rebuildTraveler(travelerId: string | null): void {
    this.travelerLayer.removeChildren();
    this.travelerBubble = null;
    if (!travelerId) return;

    const tDef = TRAVELERS.find((t) => t.id === travelerId);
    if (!tDef) return;

    const holder = new Container();
    holder.position.set(220, TIER_Y[3] - 2);
    holder.eventMode = 'static';
    holder.cursor = 'pointer';
    holder.hitArea = {
      contains: (x: number, y: number) => Math.abs(x) <= 36 && y >= -65 && y <= 24,
    };

    const body = new Sprite(getTravelerTexture(tDef));
    body.anchor.set(0.5, 0.85);
    body.scale.set(0.7);
    holder.addChild(body);

    const bubble = new Container();
    bubble.position.set(0, -56);
    const bg = new Graphics()
      .roundRect(-24, -16, 48, 28, 12)
      .fill(0xf5ebd4)
      .stroke({ width: 2, color: 0xe39a4b });
    const cup = new Graphics()
      .roundRect(-7, -8, 14, 11, 4)
      .fill(0x72c794)
      .stroke({ width: 1.4, color: 0x1e3828 })
      .circle(0, -11, 2.5)
      .fill(0xe39a4b);
    bubble.addChild(bg, cup);
    holder.addChild(bubble);
    this.travelerBubble = bubble;

    holder.on('pointertap', (e) => {
      e.stopPropagation();
      this.callbacks.onTapTraveler();
    });

    this.travelerLayer.addChild(holder);
  }

  private attachPanGestures(app: Application): void {
    app.stage.eventMode = 'static';
    app.stage.hitArea = app.screen;

    app.stage.on('pointerdown', (e) => {
      this.dragging = true;
      this.targetScrollY = null;
      this.lastPointerY = e.global.y;
      this.pointerDownY = e.global.y;
      this.velocityY = 0;
    });

    app.stage.on('pointermove', (e) => {
      if (!this.dragging) return;
      const dy = e.global.y - this.lastPointerY;
      this.lastPointerY = e.global.y;
      const scale = this.getWorldScale();
      this.scrollY -= dy / scale;
      this.velocityY = -(dy / scale) * 0.85;
      this.clampScroll();
    });

    const endDrag = (e: { global: { y: number } }) => {
      if (!this.dragging) return;
      this.dragging = false;
      if (Math.abs(e.global.y - this.pointerDownY) < 4) {
        this.velocityY = 0;
      }
    };
    app.stage.on('pointerup', endDrag);
    app.stage.on('pointerupoutside', endDrag);
  }

  private getVisibleAboveDockWorldH(): number {
    if (!this.app) return 460;
    const scale = this.getWorldScale();
    const dockPx = this.isDrawerOpen
      ? Math.min(this.app.screen.height * 0.4, 340) + 102
      : 98;
    return Math.max(240, (this.app.screen.height - dockPx) / scale);
  }

  private getMaxScroll(): number {
    return Math.max(0, BACKDROP_H - this.getVisibleAboveDockWorldH());
  }

  public setDrawerOpen(drawerOpen: boolean, focusTier?: number): void {
    this.isDrawerOpen = drawerOpen;
    if (focusTier !== undefined) {
      this.focusTier(focusTier, drawerOpen);
    } else {
      this.clampScroll();
    }
  }

  public focusTier(tierIndex: number, drawerOpen = this.isDrawerOpen): void {
    this.isDrawerOpen = drawerOpen;
    if (!this.app) return;
    const visibleAboveDockWorldH = this.getVisibleAboveDockWorldH();
    const desiredCenter = TIER_Y[tierIndex] ?? TIER_Y[0];
    const rawTarget = desiredCenter - visibleAboveDockWorldH * 0.56;
    this.targetScrollY = Math.max(0, Math.min(this.getMaxScroll(), rawTarget));
  }

  public spawnPopupText(screenX: number, screenY: number, label: string, color = 0xf5ecd9): void {
    if (!this.app) return;
    const local = this.rootContainer.toLocal({ x: screenX, y: screenY });
    const txt = new Text({
      text: label,
      style: {
        fontFamily: 'Nunito, sans-serif',
        fontSize: 16,
        fontWeight: '800',
        fill: color,
        stroke: { color: 0x18120d, width: 4 },
      },
    });
    txt.anchor.set(0.5);
    txt.position.set(local.x, local.y - 12);
    this.popupsLayer.addChild(txt);
    this.popups.push({ node: txt, vy: -38, life: 0, maxLife: 1.05 });
  }

  private spawnHeartPopup(screenX: number, screenY: number): void {
    this.spawnPopupText(screenX, screenY, '+Cozy', 0xf6a4b5);
  }

  public pulseStation(stationId: StationId): void {
    const handle = this.stationHandles.get(stationId);
    handle?.triggerPulse();
  }

  public triggerLanternCeremony(): void {
    const count = this.currentState?.settings.reducedMotion ? 8 : 24;
    const lanternTex = getCeremonyLanternTexture();
    for (let i = 0; i < count; i++) {
      const c = new Container();
      const x = 40 + Math.random() * (WORLD_WIDTH - 80);
      const y = 460 + Math.random() * 340;
      const body = new Sprite(lanternTex);
      body.anchor.set(0.5);
      body.scale.set(0.76);
      const glow = new Sprite(this.glowTexture);
      glow.anchor.set(0.5);
      glow.scale.set(0.75);
      glow.tint = 0xf7b952;
      glow.blendMode = 'add';
      glow.alpha = 0.65;
      c.addChild(glow, body);
      c.position.set(x, y);
      this.ceremonyLayer.addChild(c);
      this.ceremonyLanterns.push({
        c,
        vy: -(52 + Math.random() * 60),
        swayPhase: Math.random() * Math.PI * 2,
        life: 6.5,
      });
    }
  }

  private spawnDriftingMote(): void {
    if (this.activeMotes.length >= 4) return;
    const isGolden = Math.random() < 0.24;
    const c = new Container();
    c.eventMode = 'static';
    c.cursor = 'pointer';
    c.hitArea = {
      contains: (x: number, y: number) => x * x + y * y <= 38 * 38,
    };

    const glow = new Sprite(this.glowTexture);
    glow.anchor.set(0.5);
    glow.scale.set(isGolden ? 0.88 : 0.68);
    glow.tint = isGolden ? 0xffd262 : 0x72c794;
    glow.blendMode = 'add';
    glow.alpha = 0.72;

    const core = new Graphics()
      .circle(0, 0, isGolden ? 8 : 6)
      .fill(isGolden ? 0xffe894 : 0xaef5ce)
      .stroke({ width: 2, color: 0xfff8e8, alpha: 0.75 });

    c.addChild(glow, core);

    const viewTop = this.scrollY;
    const viewH = this.app ? this.app.screen.height / this.getWorldScale() : 520;
    const spawnFromLeft = Math.random() < 0.5;
    const x = spawnFromLeft ? 28 : WORLD_WIDTH - 28;
    const y = Math.max(150, Math.min(WORLD_HEIGHT - 120, viewTop + viewH * (0.2 + Math.random() * 0.42)));
    c.position.set(x, y);

    const moteObj: DriftingMote = {
      container: c,
      glow,
      core,
      isGolden,
      vx: (spawnFromLeft ? 1 : -1) * (24 + Math.random() * 18),
      vy: -8 + Math.random() * 16,
      phase: Math.random() * Math.PI * 2,
      life: 13,
    };

    c.on('pointertap', (e) => {
      e.stopPropagation();
      const idx = this.activeMotes.indexOf(moteObj);
      if (idx !== -1) {
        this.activeMotes.splice(idx, 1);
      }
      this.motesLayer.removeChild(c);
      c.destroy({ children: true });
      this.callbacks.onTapMote(isGolden, e.global.x, e.global.y);
    });

    this.motesLayer.addChild(c);
    this.activeMotes.push(moteObj);
  }

  private getWorldScale(): number {
    if (!this.app) return 1;
    return this.app.screen.width / WORLD_WIDTH;
  }

  private clampScroll(): void {
    if (!this.app) return;
    this.scrollY = Math.max(0, Math.min(this.getMaxScroll(), this.scrollY));
  }

  private update(dt: number): void {
    if (!this.app || !this.currentState) return;
    const reduced = this.currentState.settings.reducedMotion;
    this.totalTimeSec += dt;

    const scale = this.getWorldScale();
    this.rootContainer.scale.set(scale);
    this.app.stage.hitArea = this.app.screen;

    if (this.targetScrollY !== null) {
      const diff = this.targetScrollY - this.scrollY;
      this.scrollY += diff * Math.min(1, dt * 8);
      if (Math.abs(diff) < 1.5) this.targetScrollY = null;
    } else if (!this.dragging && Math.abs(this.velocityY) > 0.2) {
      this.scrollY += this.velocityY;
      this.velocityY *= Math.pow(0.06, dt);
    }
    this.clampScroll();

    this.rootContainer.y = -this.scrollY * scale;
    this.starsContainer.scale.set(scale);
    this.starsContainer.y = -this.scrollY * scale * 0.1;

    for (const s of this.stars) {
      s.sprite.alpha = reduced
        ? 0.5
        : 0.3 + 0.55 * (0.5 + 0.5 * Math.sin(this.totalTimeSec * 1.6 + s.phase));
    }

    for (const lg of this.lanternGlowSprites) {
      const pulse = reduced ? 0 : Math.sin(this.totalTimeSec * 2.1 + lg.phase) * 0.08;
      lg.sprite.alpha = lg.baseAlpha + pulse;
    }

    for (const rip of this.streamRipples) {
      if (!reduced) {
        const wFactor = 0.88 + 0.16 * Math.sin(this.totalTimeSec * 1.6 + rip.phase);
        rip.g.scale.set(wFactor, 1);
        rip.g.alpha = 0.45 + 0.3 * Math.sin(this.totalTimeSec * 1.9 + rip.phase);
      }
    }

    for (const spProp of this.swayingPropSprites) {
      spProp.sprite.rotation = reduced
        ? 0
        : Math.sin(this.totalTimeSec * 1.45 + spProp.phase) * 0.055;
    }

    for (const def of STATIONS) {
      const handle = this.stationHandles.get(def.id);
      const st = this.currentState.stations[def.id];
      if (handle && st) {
        handle.update(
          reduced ? 0 : this.totalTimeSec,
          getVisualTier(st.level),
          st.unlocked
        );
      }
    }

    for (const [cid, handle] of this.critterHandles.entries()) {
      const cState = this.currentState.critters[cid];
      const bounce = this.petBounceTimers.get(cid) ?? 0;
      if (bounce > 0) {
        this.petBounceTimers.set(cid, Math.max(0, bounce - dt * 2.4));
      }
      const isWorking = Boolean(
        cState?.assignedStation &&
          this.currentState.stations[cState.assignedStation]?.unlocked
      );
      handle.update(reduced ? 0 : this.totalTimeSec, bounce, isWorking);
    }

    if (this.travelerBubble && !reduced) {
      this.travelerBubble.y = -56 + Math.sin(this.totalTimeSec * 3.2) * 3.5;
    }

    // Gentle kettle steam rising from Tier 1 Hearth & Copper Kettle
    this.nextSteamIn -= dt;
    if (this.nextSteamIn <= 0 && !reduced) {
      this.nextSteamIn = 0.44;
      if (this.currentState.stations.copper_kettle.unlocked && this.steamWisps.length < 8) {
        const sprite = new Sprite(this.dotTexture);
        sprite.anchor.set(0.5);
        sprite.tint = 0xefe7d6;
        sprite.alpha = 0.24;
        sprite.position.set(148 + (Math.random() - 0.5) * 12, TIER_Y[1] - 40);
        this.steamLayer.addChild(sprite);
        this.steamWisps.push({
          sprite,
          vy: -(20 + Math.random() * 14),
          vx: (Math.random() - 0.5) * 8,
          life: 0,
          maxLife: 1.9,
        });
      }
    }

    for (let i = this.steamWisps.length - 1; i >= 0; i--) {
      const w = this.steamWisps[i];
      w.life += dt;
      w.sprite.y += w.vy * dt;
      w.sprite.x += w.vx * dt;
      w.sprite.scale.set(1.2 + w.life * 1.1);
      w.sprite.alpha = Math.max(0, 0.25 * (1 - w.life / w.maxLife));
      if (w.life >= w.maxLife) {
        this.steamLayer.removeChild(w.sprite);
        w.sprite.destroy();
        this.steamWisps.splice(i, 1);
      }
    }

    const weatherInfo = WEATHER_MODES[this.currentState.weatherId];
    const seasonInfo = SEASONS[this.currentState.seasonId];
    const showRain = weatherInfo.rainIntensity > 0 && !reduced;
    this.rainContainer.visible = showRain;
    if (showRain) {
      const activeCount = Math.floor(this.rainDrops.length * weatherInfo.rainIntensity);
      for (let i = 0; i < this.rainDrops.length; i++) {
        const r = this.rainDrops[i];
        r.sprite.visible = i < activeCount;
        if (!r.sprite.visible) continue;
        r.y += r.speed * dt;
        r.x -= r.speed * 0.14 * dt;
        if (r.y > WORLD_HEIGHT) r.y = 0;
        if (r.x < 0) r.x = WORLD_WIDTH;
        r.sprite.position.set(r.x, r.y);
      }
    }

    for (const sp of this.ambientSpecks) {
      if (!reduced) {
        sp.y -= sp.speed * dt;
        sp.x += Math.sin(this.totalTimeSec * 1.2 + sp.phase) * 9 * dt;
        if (sp.y < 60) sp.y = WORLD_HEIGHT - 20;
      }
      sp.sprite.tint = seasonInfo.particleHex;
      sp.sprite.position.set(sp.x, sp.y);
      sp.sprite.alpha =
        0.24 + 0.35 * (0.5 + 0.5 * Math.sin(this.totalTimeSec * 2 + sp.phase));
    }

    this.nextMoteSpawnIn -= dt;
    if (this.nextMoteSpawnIn <= 0) {
      const base = getMoteSpawnIntervalSeconds(this.currentState);
      this.nextMoteSpawnIn = base * (0.75 + Math.random() * 0.5);
      this.spawnDriftingMote();
    }

    for (let i = this.activeMotes.length - 1; i >= 0; i--) {
      const m = this.activeMotes[i];
      m.life -= dt;
      m.container.x += m.vx * dt;
      m.container.y += (m.vy + Math.sin(this.totalTimeSec * 2.5 + m.phase) * 16) * dt;
      m.glow.alpha = 0.55 + Math.sin(this.totalTimeSec * 4 + m.phase) * 0.25;
      if (
        m.life <= 0 ||
        m.container.x < -30 ||
        m.container.x > WORLD_WIDTH + 30
      ) {
        this.motesLayer.removeChild(m.container);
        m.container.destroy({ children: true });
        this.activeMotes.splice(i, 1);
      }
    }

    for (let i = this.ceremonyLanterns.length - 1; i >= 0; i--) {
      const cl = this.ceremonyLanterns[i];
      cl.life -= dt;
      cl.c.y += cl.vy * dt;
      cl.c.x += Math.sin(this.totalTimeSec * 1.8 + cl.swayPhase) * 14 * dt;
      cl.c.alpha = Math.min(1, cl.life * 0.6);
      if (cl.life <= 0) {
        this.ceremonyLayer.removeChild(cl.c);
        cl.c.destroy({ children: true });
        this.ceremonyLanterns.splice(i, 1);
      }
    }

    for (let i = this.popups.length - 1; i >= 0; i--) {
      const p = this.popups[i];
      p.life += dt;
      p.node.y += p.vy * dt;
      p.node.alpha = Math.max(0, 1 - p.life / p.maxLife);
      if (p.life >= p.maxLife) {
        this.popupsLayer.removeChild(p.node);
        p.node.destroy();
        this.popups.splice(i, 1);
      }
    }
  }

  public showDropPopup(screenX: number, screenY: number, amount: number, isGolden = false): void {
    this.spawnPopupText(
      screenX,
      screenY,
      `+${formatNumber(amount)}`,
      isGolden ? 0xffe28a : 0x8ef2bd
    );
  }

  public destroy(): void {
    this.destroyed = true;
    this.app?.destroy(true, { children: true, texture: true });
    this.app = null;
  }
}
