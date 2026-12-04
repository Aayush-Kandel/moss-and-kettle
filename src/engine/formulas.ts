import type {
  ConstellationNodeDef,
  GameState,
  PipelineStage,
  ProductionBreakdown,
  StationDef,
  StationId,
} from './types';

const SUFFIXES = [
  '',
  'K',
  'M',
  'B',
  'T',
  'Qa',
  'Qi',
  'Sx',
  'Sp',
  'Oc',
  'No',
  'Dc',
  'Ud',
  'Dd',
  'Td',
];

export const MILESTONE_THRESHOLDS = [
  25, 50, 75, 100, 150, 200, 250, 300, 400, 500, 650, 800, 1000,
] as const;

export const PRESTIGE_BASE_CONSTANT = 8_000_000; // ~30-45m first Sky-Lantern Release target

export function formatNumber(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return '0';
  if (value < 1000) {
    return value < 10 && value % 1 !== 0 ? value.toFixed(1) : Math.floor(value).toString();
  }
  const tier = Math.floor(Math.log10(value) / 3);
  if (tier < SUFFIXES.length) {
    const scaled = value / Math.pow(10, tier * 3);
    const decimals = scaled >= 100 ? 0 : scaled >= 10 ? 1 : 2;
    return `${scaled.toFixed(decimals)}${SUFFIXES[tier]}`;
  }
  return value.toExponential(2).replace('+', '');
}

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${rem}s`;
  return `${rem}s`;
}

export function getMilestoneMultiplier(level: number): number {
  let mult = 1;
  for (const threshold of MILESTONE_THRESHOLDS) {
    if (level >= threshold) {
      mult *= threshold % 100 === 0 ? 2.5 : 2.0;
    }
  }
  return mult;
}

export function getNextMilestone(level: number): number {
  for (const threshold of MILESTONE_THRESHOLDS) {
    if (level < threshold) return threshold;
  }
  return Math.ceil((level + 1) / 200) * 200;
}

export function getVisualTier(level: number): number {
  if (level >= 150) return 4;
  if (level >= 100) return 3;
  if (level >= 50) return 2;
  if (level >= 25) return 1;
  return 0;
}

/**
 * Exact geometric series cost for purchasing `count` levels starting at `ownedLevel`.
 */
export function getBulkPurchaseCost(
  baseCost: number,
  growthRate: number,
  ownedLevel: number,
  count: number
): number {
  if (count <= 0) return 0;
  const first = baseCost * Math.pow(growthRate, ownedLevel);
  if (count === 1) return Math.ceil(first);
  const total = first * ((Math.pow(growthRate, count) - 1) / (growthRate - 1));
  return Math.ceil(total);
}

export function getMaxAffordableCount(
  baseCost: number,
  growthRate: number,
  ownedLevel: number,
  currency: number,
  cap = 250
): number {
  const first = baseCost * Math.pow(growthRate, ownedLevel);
  if (currency < first) return 0;
  const raw = Math.floor(
    Math.log((currency * (growthRate - 1)) / first + 1) / Math.log(growthRate)
  );
  const bounded = Math.max(0, Math.min(cap, raw));
  // Guard against floating-point overshoot by 1
  if (bounded > 0 && getBulkPurchaseCost(baseCost, growthRate, ownedLevel, bounded) > currency) {
    return bounded - 1;
  }
  return bounded;
}

export function getConstellationCost(def: ConstellationNodeDef, currentRank: number): number {
  return Math.ceil(def.baseSeedCost * Math.pow(def.costScaling, currentRank));
}

export function getReservoirCapHours(state: GameState): number {
  const baseHours = 2 + state.reservoirLevel * 2; // 2h -> 4h -> 6h -> ...
  const starBonus = (state.constellationRanks['deep_reservoir'] ?? 0) * 2;
  return Math.min(24, baseHours + starBonus);
}

export function getReservoirUpgradeCost(reservoirLevel: number): number {
  return Math.ceil(3_500 * Math.pow(6.5, reservoirLevel));
}

export function computeCumulativeSeedsFromEarnings(
  effectiveEarnings: number,
  seedGainMultiplier = 1
): number {
  if (effectiveEarnings < PRESTIGE_BASE_CONSTANT) return 0;
  const raw = Math.pow(effectiveEarnings / PRESTIGE_BASE_CONSTANT, 0.48) * seedGainMultiplier;
  return Math.floor(raw);
}

export function computePendingSeeds(
  state: GameState,
  seedGainMultiplier = 1
): number {
  const effective = state.runEarnings + state.priorPrestigeEarnings;
  const totalAtCurrent = computeCumulativeSeedsFromEarnings(effective, seedGainMultiplier);
  return Math.max(0, totalAtCurrent - state.totalSeedsEarned);
}

export function computeHarmony(
  perStage: Record<PipelineStage, number>,
  unlockedStages: PipelineStage[],
  maxHarmonyBonus: number
): { multiplier: number; ratio: number; bottleneck: PipelineStage | null } {
  if (unlockedStages.length < 2) {
    return { multiplier: 1, ratio: 1, bottleneck: null };
  }
  let minVal = Infinity;
  let maxVal = 0;
  let bottleneck: PipelineStage | null = null;
  for (const stage of unlockedStages) {
    const val = perStage[stage];
    if (val < minVal) {
      minVal = val;
      bottleneck = stage;
    }
    if (val > maxVal) {
      maxVal = val;
    }
  }
  if (maxVal <= 0 || minVal <= 0) {
    return { multiplier: 1, ratio: 0, bottleneck };
  }
  // Ratio compares weakest stage to strongest stage; smooth curve rewards smart balancing
  const ratio = Math.min(1, minVal / maxVal);
  // Above 0.15 ratio starts unlocking Harmony; at 0.70+ reaches full Harmony bonus!
  const normalized = Math.max(0, Math.min(1, (ratio - 0.12) / 0.58));
  const multiplier = 1 + normalized * (maxHarmonyBonus - 1);
  return {
    multiplier,
    ratio,
    bottleneck: ratio >= 0.7 ? null : bottleneck,
  };
}

export function computeSeasonRelicReward(state: GameState): number {
  // Require at least 40 cumulative seeds and Briarwick Counter unlocked
  if (state.totalSeedsEarned < 40 || !state.stations.briarwick_counter.unlocked) {
    return 0;
  }
  return Math.max(1, Math.floor(Math.pow(state.totalSeedsEarned / 25, 0.65)));
}

export function getFeverMultiplier(state: GameState, now: number, feverPowerRank: number): number {
  if (state.feverCount <= 0 || now > state.feverExpiresAt) return 1;
  const maxStack = 5;
  const stacks = Math.min(maxStack, state.feverCount);
  const perStack = 0.65 + feverPowerRank * 0.18;
  return 1 + stacks * perStack; // up to 4.25x+ at 5 stacks
}

export function getProductionBreakdownStub(
  stationsList: StationDef[],
  state: GameState,
  helpers: {
    getCritterMultiplierForStation: (station: StationDef) => number;
    getWeatherTeaMultiplier: () => number;
    getAlmanacGlobalMultiplier: () => number;
    getConstellationGlobalMultiplier: () => number;
    getMaxHarmonyMultiplier: () => number;
    getFeverPowerRank: () => number;
    getSeedValuePercent: () => number;
  },
  now: number
): ProductionBreakdown {
  const perStation = {} as Record<StationId, number>;
  const perStage: Record<PipelineStage, number> = {
    forage: 0,
    simmer: 0,
    infuse: 0,
    serve: 0,
  };
  const unlockedStagesSet = new Set<PipelineStage>();

  for (const def of stationsList) {
    const st = state.stations[def.id];
    if (!st || !st.unlocked || st.level <= 0) {
      perStation[def.id] = 0;
      continue;
    }
    unlockedStagesSet.add(def.stage);
    const milestoneMult = getMilestoneMultiplier(st.level);
    const critterMult = helpers.getCritterMultiplierForStation(def);
    const raw = def.baseRate * st.level * milestoneMult * critterMult;
    perStation[def.id] = raw;
    perStage[def.stage] += raw;
  }

  const unlockedStages = Array.from(unlockedStagesSet);
  const harmony = computeHarmony(
    perStage,
    unlockedStages,
    helpers.getMaxHarmonyMultiplier()
  );

  const weatherTeaMultiplier = helpers.getWeatherTeaMultiplier();
  const almanacMultiplier = helpers.getAlmanacGlobalMultiplier();
  const seedsPassiveMultiplier =
    1 + state.starlightSeeds * helpers.getSeedValuePercent();
  const relicsMultiplier = Math.pow(1.35, state.celestialRelics);
  const constellationMultiplier = helpers.getConstellationGlobalMultiplier();
  const supporterMultiplier = state.iap.supporterPass ? 1.15 : 1.0;
  const feverMultiplier = getFeverMultiplier(state, now, helpers.getFeverPowerRank());
  const surgeMultiplier = now < state.lanternSurgeExpiresAt ? 2.5 : 1.0;

  const baseSum = Object.values(perStation).reduce((acc, v) => acc + v, 0);
  const globalMult =
    harmony.multiplier *
    weatherTeaMultiplier *
    almanacMultiplier *
    seedsPassiveMultiplier *
    relicsMultiplier *
    constellationMultiplier *
    supporterMultiplier *
    feverMultiplier *
    surgeMultiplier;

  const totalPerSecond = baseSum * globalMult;

  return {
    perStation,
    perStage,
    harmonicMultiplier: harmony.multiplier,
    harmonicRatio: harmony.ratio,
    bottleneckStage: harmony.bottleneck,
    weatherTeaMultiplier,
    almanacMultiplier,
    seedsPassiveMultiplier,
    relicsMultiplier,
    constellationMultiplier,
    supporterMultiplier,
    feverMultiplier,
    surgeMultiplier,
    totalPerSecond,
  };
}
