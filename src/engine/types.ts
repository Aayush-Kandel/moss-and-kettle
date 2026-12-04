export type PipelineStage = 'forage' | 'simmer' | 'infuse' | 'serve';

export type StationId =
  | 'dewmoss_basin'
  | 'fern_glade'
  | 'copper_kettle'
  | 'hearth_cauldron'
  | 'starlight_bench'
  | 'honey_alembic'
  | 'briarwick_counter'
  | 'lantern_perch';

export type WeatherId =
  | 'misty_rain'
  | 'crescent_glow'
  | 'firefly_thaw'
  | 'starfall_night';

export type SeasonId =
  | 'autumn_amber'
  | 'frost_fern'
  | 'cherry_moon'
  | 'starlight_summer';

export type BuyMode = 1 | 10 | 25 | 'next';

export type CritterSpecies =
  | 'fox'
  | 'frog'
  | 'owl'
  | 'hedgehog'
  | 'red_panda'
  | 'moth'
  | 'squirrel'
  | 'otter'
  | 'mouse'
  | 'badger'
  | 'crow'
  | 'fawn';

export interface StationDef {
  id: StationId;
  name: string;
  stage: PipelineStage;
  tierIndex: number; // 0..3 visual floor on World-Tree
  slotSide: 'left' | 'right';
  flavor: string;
  baseCost: number;
  growthRate: number;
  baseRate: number; // Moon-Drops / sec at level 1
  unlockRequirementEarnings: number;
}

export interface CritterDef {
  id: string;
  name: string;
  species: CritterSpecies;
  title: string;
  affinityStage: PipelineStage;
  affinityWeather: WeatherId;
  stageBonus: number; // e.g. 0.65 => +65% on matching stage
  weatherBonus: number; // extra bonus when weather matches
  recruitCostDrops: number;
  recruitCostCharms: number;
  bodyColor: string;
  accentColor: string;
  bio: string;
}

export interface HatDef {
  id: string;
  name: string;
  style:
    | 'acorn_beret'
    | 'mushroom_cap'
    | 'wizard_hat'
    | 'brass_monocle'
    | 'firefly_crown'
    | 'kettle_helm'
    | 'moss_scarf'
    | 'starlight_bow'
    | 'leaf_hood'
    | 'rain_souwester'
    | 'honey_apron'
    | 'lantern_halo'
    | 'flower_wreath'
    | 'tea_whisk_pin';
  rarity: 'cozy' | 'rare' | 'celestial';
  costCharms: number;
  globalMultBonus: number; // e.g., 0.08 => +8% global output
  feverBonus: number;
  exclusivePack?: 'starter' | 'tailor';
  description: string;
}

export interface TeaDef {
  id: string;
  name: string;
  matchingWeather: WeatherId;
  flavorNotes: string;
  unlockCostDrops: number;
  counterMultiplier: number; // e.g. 2.2 when matching weather
  offWeatherMultiplier: number;
  colorHex: string;
}

export interface TravelerDef {
  id: string;
  name: string;
  title: string;
  species: string;
  favoriteTeaId: string;
  postcardTitle: string;
  postcardNote: string;
  tipMultiplier: number;
  charmReward: number;
  coatColor: string;
}

export interface PropDef {
  id: string;
  name: string;
  tierIndex: number;
  costCharms: number;
  effectLabel: string;
  globalMultBonus: number;
  offlineHoursBonus: number;
  moteRateBonus: number;
  description: string;
}

export interface ConstellationNodeDef {
  id: string;
  name: string;
  description: string;
  maxRank: number;
  baseSeedCost: number;
  costScaling: number;
  requiresId?: string;
  pos: { x: number; y: number }; // 0..100 normalized sky map
}

export interface SeasonDef {
  id: SeasonId;
  name: string;
  subtitle: string;
  skyTopHex: number;
  skyBottomHex: number;
  foliageHex: number;
  particleHex: number;
  globalBonusLabel: string;
}

export interface StationState {
  level: number;
  unlocked: boolean;
}

export interface CritterState {
  recruited: boolean;
  assignedStation: StationId | null;
  equippedHatId: string | null;
  affection: number;
  lastPetAt: number;
}

export interface ActiveTravelerState {
  travelerId: string;
  arrivedAt: number;
  expiresAt: number;
  served: boolean;
  favoriteMatched: boolean;
}

export interface DailyMarketOffer {
  offerId: string;
  kind: 'hat' | 'prop' | 'charms_pack' | 'elixir_rush';
  targetId: string;
  title: string;
  costCharms: number;
  purchased: boolean;
}

export interface SettingsState {
  musicVolume: number; // 0..1
  ambienceVolume: number; // 0..1
  sfxVolume: number; // 0..1
  hapticsEnabled: boolean;
  reducedMotion: boolean;
  buyMode: BuyMode;
}

export interface IAPState {
  supporterPass: boolean;
  starterSatchel: boolean;
  tailorTrunk: boolean;
}

export interface GameState {
  version: number;
  createdAt: number;
  lastSavedAt: number;
  lastMonotonicMs: number;

  // Currencies
  moonDrops: number;
  runEarnings: number;
  priorPrestigeEarnings: number;
  lifetimeEarnings: number;
  starlightSeeds: number;
  totalSeedsEarned: number;
  dewCharms: number;
  celestialRelics: number;

  // World & progression
  seasonId: SeasonId;
  seasonCycleCount: number;
  prestigeCount: number;
  weatherId: WeatherId;
  weatherChangedAt: number;
  selectedTeaId: string;
  reservoirLevel: number; // upgrades offline hours cap

  // Entities
  stations: Record<StationId, StationState>;
  critters: Record<string, CritterState>;
  unlockedHats: string[];
  unlockedTeas: string[];
  unlockedProps: string[];
  collectedPostcards: Record<string, number>; // travelerId -> visits count
  constellationRanks: Record<string, number>;
  achievements: string[];

  // Active & Timed buffs
  feverCount: number;
  feverExpiresAt: number;
  lanternSurgeExpiresAt: number; // 20m 2.5x Surge (Rewarded Ad or Supporter instant)
  activeTraveler: ActiveTravelerState | null;
  nextTravelerAt: number;
  lastAutoMoteAt?: number;
  lastSkyChimeAt?: number;

  // Daily / Paced check-in
  marketEpoch: number;
  marketOffers: DailyMarketOffer[];
  freeDailyGiftClaimedEpoch: number;

  // Counters
  motesTapped: number;
  crittersPetted: number;
  travelersServed: number;

  // Settings & Purchases
  settings: SettingsState;
  iap: IAPState;
}

export interface ProductionBreakdown {
  perStation: Record<StationId, number>;
  perStage: Record<PipelineStage, number>;
  harmonicMultiplier: number;
  harmonicRatio: number;
  bottleneckStage: PipelineStage | null;
  weatherTeaMultiplier: number;
  almanacMultiplier: number;
  seedsPassiveMultiplier: number;
  relicsMultiplier: number;
  constellationMultiplier: number;
  supporterMultiplier: number;
  feverMultiplier: number;
  surgeMultiplier: number;
  totalPerSecond: number;
}

export interface OfflineSummary {
  elapsedSeconds: number;
  cappedSeconds: number;
  capHours: number;
  wasCapped: boolean;
  dropsEarned: number;
  travelersVisited: number;
  newPostcards: string[];
  charmsFound: number;
}
