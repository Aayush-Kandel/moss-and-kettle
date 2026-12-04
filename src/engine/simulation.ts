import {
  ACHIEVEMENTS,
  CONSTELLATION_NODES,
  CRITTERS,
  HATS,
  PROPS,
  SEASON_ORDER,
  STATIONS,
  TEAS,
  TRAVELERS,
  WEATHER_ORDER,
} from './catalog';
import {
  computeHarmony,
  computePendingSeeds,
  computeSeasonRelicReward,
  getBulkPurchaseCost,
  getConstellationCost,
  getFeverMultiplier,
  getMaxAffordableCount,
  getMilestoneMultiplier,
  getNextMilestone,
  getReservoirCapHours,
  getReservoirUpgradeCost,
} from './formulas';
import type {
  BuyMode,
  CritterDef,
  DailyMarketOffer,
  GameState,
  OfflineSummary,
  PipelineStage,
  ProductionBreakdown,
  StationDef,
  StationId,
  WeatherId,
} from './types';

export const SAVE_VERSION = 1;
const WEATHER_ROTATION_MS = 6 * 60 * 1000;
const TRAVELER_VISIT_DURATION_MS = 45 * 1000;
const MARKET_EPOCH_MS = 6 * 60 * 60 * 1000; // refreshes every 6h

const STATION_MAP = Object.fromEntries(STATIONS.map((s) => [s.id, s])) as Record<
  StationId,
  StationDef
>;
const CRITTER_MAP = Object.fromEntries(CRITTERS.map((c) => [c.id, c])) as Record<
  string,
  CritterDef
>;
const HAT_MAP = Object.fromEntries(HATS.map((h) => [h.id, h]));
const TEA_MAP = Object.fromEntries(TEAS.map((t) => [t.id, t]));
const PROP_MAP = Object.fromEntries(PROPS.map((p) => [p.id, p]));
const CONSTELLATION_MAP = Object.fromEntries(
  CONSTELLATION_NODES.map((n) => [n.id, n])
);

export function createDailyMarketOffers(
  epoch: number,
  unlockedHats: string[],
  unlockedProps: string[]
): DailyMarketOffer[] {
  const lockedHats = HATS.filter(
    (h) => !h.exclusivePack && !unlockedHats.includes(h.id)
  );
  const lockedProps = PROPS.filter((p) => !unlockedProps.includes(p.id));
  const offers: DailyMarketOffer[] = [];

  if (lockedHats.length > 0) {
    const hat = lockedHats[epoch % lockedHats.length];
    offers.push({
      offerId: `hat_${epoch}_${hat.id}`,
      kind: 'hat',
      targetId: hat.id,
      title: hat.name,
      costCharms: Math.max(4, Math.floor(hat.costCharms * 0.85)),
      purchased: false,
    });
  } else {
    offers.push({
      offerId: `elixir_${epoch}_1`,
      kind: 'elixir_rush',
      targetId: 'surge_45m',
      title: '45m Tea Rush Flask',
      costCharms: 8,
      purchased: false,
    });
  }

  if (lockedProps.length > 0) {
    const prop = lockedProps[(epoch + 2) % lockedProps.length];
    offers.push({
      offerId: `prop_${epoch}_${prop.id}`,
      kind: 'prop',
      targetId: prop.id,
      title: prop.name,
      costCharms: Math.max(6, Math.floor(prop.costCharms * 0.85)),
      purchased: false,
    });
  } else {
    offers.push({
      offerId: `elixir_${epoch}_2`,
      kind: 'elixir_rush',
      targetId: 'instant_2h',
      title: '2h Bottled Moonshine Brew',
      costCharms: 10,
      purchased: false,
    });
  }

  offers.push({
    offerId: `elixir_${epoch}_3`,
    kind: 'elixir_rush',
    targetId: 'instant_1h',
    title: '1h Pocket Steep Flask',
    costCharms: 5,
    purchased: false,
  });

  return offers;
}

export function createInitialState(now = Date.now(), monotonicMs = 0): GameState {
  const stations = {} as GameState['stations'];
  for (const s of STATIONS) {
    stations[s.id] = {
      level: s.id === 'dewmoss_basin' ? 1 : 0,
      unlocked: s.id === 'dewmoss_basin',
    };
  }

  const critters: GameState['critters'] = {};
  for (const c of CRITTERS) {
    critters[c.id] = {
      recruited: c.id === 'pippin_fox',
      assignedStation: c.id === 'pippin_fox' ? 'dewmoss_basin' : null,
      equippedHatId: null,
      affection: 0,
      lastPetAt: 0,
    };
  }

  const epoch = Math.floor(now / MARKET_EPOCH_MS);

  return {
    version: SAVE_VERSION,
    createdAt: now,
    lastSavedAt: now,
    lastMonotonicMs: monotonicMs,

    moonDrops: 15,
    runEarnings: 0,
    priorPrestigeEarnings: 0,
    lifetimeEarnings: 0,
    starlightSeeds: 0,
    totalSeedsEarned: 0,
    dewCharms: 8,
    celestialRelics: 0,

    seasonId: 'autumn_amber',
    seasonCycleCount: 0,
    prestigeCount: 0,
    weatherId: 'misty_rain',
    weatherChangedAt: now,
    selectedTeaId: 'dewmoss_green',
    reservoirLevel: 0,

    stations,
    critters,
    unlockedHats: [],
    unlockedTeas: ['dewmoss_green'],
    unlockedProps: [],
    collectedPostcards: {},
    constellationRanks: {},
    achievements: [],

    feverCount: 0,
    feverExpiresAt: 0,
    lanternSurgeExpiresAt: 0,
    activeTraveler: null,
    nextTravelerAt: now + 20_000,

    marketEpoch: epoch,
    marketOffers: createDailyMarketOffers(epoch, [], []),
    freeDailyGiftClaimedEpoch: 0,

    motesTapped: 0,
    crittersPetted: 0,
    travelersServed: 0,

    settings: {
      musicVolume: 0.55,
      ambienceVolume: 0.7,
      sfxVolume: 0.75,
      hapticsEnabled: true,
      reducedMotion: false,
      buyMode: 1,
    },
    iap: {
      supporterPass: false,
      starterSatchel: false,
      tailorTrunk: false,
    },
  };
}

export function getProductionBreakdown(
  state: GameState,
  now = Date.now()
): ProductionBreakdown {
  const perStation = {} as Record<StationId, number>;
  const perStage: Record<PipelineStage, number> = {
    forage: 0,
    simmer: 0,
    infuse: 0,
    serve: 0,
  };
  const stageBalanceScore: Record<PipelineStage, number> = {
    forage: 0,
    simmer: 0,
    infuse: 0,
    serve: 0,
  };
  const stageUnlockedCount: Record<PipelineStage, number> = {
    forage: 0,
    simmer: 0,
    infuse: 0,
    serve: 0,
  };
  const unlockedStagesSet = new Set<PipelineStage>();

  // Build station -> assigned critter multiplier map
  const stationCritterMult = new Map<StationId, number>();
  for (const [critterId, cState] of Object.entries(state.critters)) {
    if (!cState.recruited || !cState.assignedStation) continue;
    const cDef = CRITTER_MAP[critterId];
    if (!cDef) continue;
    const stationDef = STATION_MAP[cState.assignedStation];
    if (!stationDef) continue;

    let mult = 1.15; // base presence boost
    if (cDef.affinityStage === stationDef.stage) {
      mult += cDef.stageBonus;
    }
    if (cDef.affinityWeather === state.weatherId) {
      mult += cDef.weatherBonus;
    }
    if (cState.equippedHatId) {
      const hat = HAT_MAP[cState.equippedHatId];
      if (hat) mult += hat.globalMultBonus * 0.5;
    }
    const existing = stationCritterMult.get(cState.assignedStation) ?? 1;
    stationCritterMult.set(cState.assignedStation, existing * mult);
  }

  const activeTea = TEA_MAP[state.selectedTeaId] ?? TEAS[0];
  const isWeatherMatch = activeTea.matchingWeather === state.weatherId;
  const weatherTeaMultiplier = isWeatherMatch
    ? activeTea.counterMultiplier
    : activeTea.offWeatherMultiplier;

  for (const def of STATIONS) {
    const st = state.stations[def.id];
    if (!st || !st.unlocked || st.level <= 0) {
      perStation[def.id] = 0;
      continue;
    }
    unlockedStagesSet.add(def.stage);
    const milestoneMult = getMilestoneMultiplier(st.level);
    const critterMult = stationCritterMult.get(def.id) ?? 1;
    const serveTeaBonus = def.stage === 'serve' ? 1.25 : 1.0;
    const raw = def.baseRate * st.level * milestoneMult * critterMult * serveTeaBonus;
    perStation[def.id] = raw;
    perStage[def.stage] += raw;
    const tierWeight = 1 + def.tierIndex * 1.35;
    stageBalanceScore[def.stage] += (st.level + def.tierIndex * 2) * tierWeight * critterMult;
    stageUnlockedCount[def.stage] += 1;
  }

  const normalizedStageScore: Record<PipelineStage, number> = {
    forage: stageUnlockedCount.forage > 0 ? stageBalanceScore.forage / stageUnlockedCount.forage : 0,
    simmer: stageUnlockedCount.simmer > 0 ? stageBalanceScore.simmer / stageUnlockedCount.simmer : 0,
    infuse: stageUnlockedCount.infuse > 0 ? stageBalanceScore.infuse / stageUnlockedCount.infuse : 0,
    serve: stageUnlockedCount.serve > 0 ? stageBalanceScore.serve / stageUnlockedCount.serve : 0,
  };

  const harmonicCap =
    2.5 + (state.constellationRanks['harmonic_mastery'] ?? 0) * 0.6;
  const harmony = computeHarmony(
    normalizedStageScore,
    Array.from(unlockedStagesSet),
    harmonicCap
  );

  // Almanac + Hats + Props cumulative passive boost
  const discoveryCount =
    state.unlockedTeas.length +
    Object.keys(state.collectedPostcards).length +
    state.unlockedHats.length;
  let propsBoost = 0;
  for (const pid of state.unlockedProps) {
    const p = PROP_MAP[pid];
    if (p) propsBoost += p.globalMultBonus;
  }
  let hatsBoost = 0;
  for (const hid of state.unlockedHats) {
    const h = HAT_MAP[hid];
    if (h) hatsBoost += h.globalMultBonus;
  }
  const almanacMultiplier =
    (1 + discoveryCount * 0.035) * (1 + propsBoost) * (1 + hatsBoost * 0.5);

  const seedPotencyRank = state.constellationRanks['seed_alchemy'] ?? 0;
  const perSeedPercent = 0.1 + seedPotencyRank * 0.05;
  const seedsPassiveMultiplier = 1 + state.starlightSeeds * perSeedPercent;

  const relicsMultiplier = Math.pow(1.35, state.celestialRelics);
  const quickeningRank = state.constellationRanks['quickening_dew'] ?? 0;
  const constellationMultiplier = 1 + quickeningRank * 0.35;
  const supporterMultiplier = state.iap.supporterPass ? 1.15 : 1.0;
  const feverMultiplier = getFeverMultiplier(
    state,
    now,
    state.constellationRanks['fever_echo'] ?? 0
  );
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
    totalPerSecond: baseSum * globalMult,
  };
}

export function getSeedGainMultiplier(state: GameState): number {
  const harvestRank = state.constellationRanks['seed_harvest'] ?? 0;
  return (1 + harvestRank * 0.2) * (1 + state.celestialRelics * 0.1);
}

export function getEffectiveReservoirCapHours(state: GameState): number {
  let propHours = 0;
  for (const pid of state.unlockedProps) {
    const p = PROP_MAP[pid];
    if (p) propHours += p.offlineHoursBonus;
  }
  return Math.min(24, getReservoirCapHours(state) + propHours);
}

export function getPurchasePlan(
  state: GameState,
  stationId: StationId,
  mode: BuyMode
): { count: number; cost: number; canAfford: boolean; isUnlock: boolean } {
  const def = STATION_MAP[stationId];
  const st = state.stations[stationId];
  if (!st.unlocked) {
    const cost = def.baseCost;
    return {
      count: 1,
      cost,
      canAfford: state.moonDrops >= cost,
      isUnlock: true,
    };
  }
  let count = 1;
  if (mode === 10 || mode === 25) {
    count = mode;
  } else if (mode === 'next') {
    const nextMs = getNextMilestone(st.level);
    count = Math.max(1, nextMs - st.level);
  }
  const cost = getBulkPurchaseCost(def.baseCost, def.growthRate, st.level, count);
  return {
    count,
    cost,
    canAfford: state.moonDrops >= cost,
    isUnlock: false,
  };
}

export function getMaxAffordablePlan(
  state: GameState,
  stationId: StationId
): { count: number; cost: number } {
  const def = STATION_MAP[stationId];
  const st = state.stations[stationId];
  const count = getMaxAffordableCount(
    def.baseCost,
    def.growthRate,
    st.level,
    state.moonDrops,
    100
  );
  if (count <= 0) {
    return {
      count: 1,
      cost: getBulkPurchaseCost(def.baseCost, def.growthRate, st.level, 1),
    };
  }
  return {
    count,
    cost: getBulkPurchaseCost(def.baseCost, def.growthRate, st.level, count),
  };
}

export function evaluateAchievements(
  state: GameState,
  breakdown: ProductionBreakdown
): { state: GameState; unlockedNow: string[] } {
  const unlocked = new Set(state.achievements);
  const newly: string[] = [];

  const award = (id: string, condition: boolean) => {
    if (condition && !unlocked.has(id)) {
      unlocked.add(id);
      newly.push(id);
    }
  };

  const recruitedCount = Object.values(state.critters).filter((c) => c.recruited).length;

  award('first_kettle', state.stations.copper_kettle.unlocked);
  award('harmony_master', breakdown.harmonicMultiplier >= 2.0);
  award('first_lantern', state.prestigeCount >= 1);
  award('season_turner', state.seasonCycleCount >= 1);
  award('critter_friend', recruitedCount >= 5);
  award('almanac_half', state.unlockedTeas.length >= 8);
  award('fever_five', state.feverCount >= 5);
  award('traveler_host', state.travelersServed >= 10);

  if (newly.length === 0) return { state, unlockedNow: [] };
  return {
    state: { ...state, achievements: Array.from(unlocked) },
    unlockedNow: newly,
  };
}

export function pickNextWeather(current: WeatherId): WeatherId {
  const idx = WEATHER_ORDER.indexOf(current);
  return WEATHER_ORDER[(idx + 1) % WEATHER_ORDER.length];
}

export function tickSimulation(
  state: GameState,
  dtSeconds: number,
  now = Date.now()
): {
  state: GameState;
  newTravelerArrived: boolean;
  weatherShifted: boolean;
  unlockedAchievements: string[];
} {
  const clampedDt = Math.max(0, Math.min(dtSeconds, 5));
  const breakdown = getProductionBreakdown(state, now);
  const gained = breakdown.totalPerSecond * clampedDt;

  let next = {
    ...state,
    moonDrops: state.moonDrops + gained,
    runEarnings: state.runEarnings + gained,
    lifetimeEarnings: state.lifetimeEarnings + gained,
  };

  // Clear expired fever
  if (next.feverCount > 0 && now > next.feverExpiresAt) {
    next = { ...next, feverCount: 0 };
  }

  // Rotate weather automatically every 6 minutes
  let weatherShifted = false;
  if (now - next.weatherChangedAt >= WEATHER_ROTATION_MS) {
    next = {
      ...next,
      weatherId: pickNextWeather(next.weatherId),
      weatherChangedAt: now,
    };
    weatherShifted = true;
  }

  // Expire unserved traveler or spawn a new traveler
  let newTravelerArrived = false;
  if (next.activeTraveler && now >= next.activeTraveler.expiresAt) {
    const magnetRank = next.constellationRanks['traveler_magnet'] ?? 0;
    const cooldown = Math.max(30_000, 75_000 * Math.pow(0.85, magnetRank));
    next = {
      ...next,
      activeTraveler: null,
      nextTravelerAt: now + cooldown,
    };
  } else if (!next.activeTraveler && now >= next.nextTravelerAt) {
    const candidatePool = TRAVELERS.filter((t) =>
      next.unlockedTeas.includes(t.favoriteTeaId)
    );
    const pool = candidatePool.length > 0 ? candidatePool : [TRAVELERS[0]];
    const picked = pool[Math.floor((now / 1000 + next.travelersServed) % pool.length)];
    next = {
      ...next,
      activeTraveler: {
        travelerId: picked.id,
        arrivedAt: now,
        expiresAt: now + TRAVELER_VISIT_DURATION_MS,
        served: false,
        favoriteMatched: next.selectedTeaId === picked.favoriteTeaId,
      },
    };
    newTravelerArrived = true;
  }

  // Refresh 6h Cozy Market if epoch moved
  const currentEpoch = Math.floor(now / MARKET_EPOCH_MS);
  if (currentEpoch > next.marketEpoch) {
    next = {
      ...next,
      marketEpoch: currentEpoch,
      marketOffers: createDailyMarketOffers(
        currentEpoch,
        next.unlockedHats,
        next.unlockedProps
      ),
    };
  }

  const ach = evaluateAchievements(next, breakdown);
  next = ach.state;

  // Tame Firefly Guide auto-catches drifting Moon-Motes when unlocked
  const autoFireflyRank = next.constellationRanks['auto_firefly'] ?? 0;
  if (autoFireflyRank > 0) {
    const intervalMs = Math.max(6_000, 18_000 - (autoFireflyRank - 1) * 3_500);
    const lastAuto = next.lastAutoMoteAt ?? now;
    if (now - lastAuto >= intervalMs) {
      const catchRes = tapMote(next, autoFireflyRank >= 3 && next.motesTapped % 4 === 0, now);
      next = { ...catchRes.state, lastAutoMoteAt: now };
    }
  }

  return {
    state: next,
    newTravelerArrived,
    weatherShifted,
    unlockedAchievements: ach.unlockedNow,
  };
}

export function getMoteSpawnIntervalSeconds(state: GameState): number {
  let bonus = 0;
  for (const pid of state.unlockedProps) {
    const prop = PROP_MAP[pid];
    if (prop) bonus += prop.moteRateBonus;
  }
  return Math.max(3.2, 7.2 / (1 + bonus));
}

export function consultSkyChimes(state: GameState, now = Date.now()): { state: GameState; shifted: boolean } {
  const last = state.lastSkyChimeAt ?? 0;
  if (now - last < 90_000) {
    return { state, shifted: false };
  }
  return {
    shifted: true,
    state: {
      ...state,
      weatherId: pickNextWeather(state.weatherId),
      weatherChangedAt: now,
      lastSkyChimeAt: now,
    },
  };
}

export function buyStation(
  state: GameState,
  stationId: StationId,
  modeOverride?: BuyMode
): {
  state: GameState;
  bought: number;
  hitMilestone: boolean;
  unlockedNewStation: boolean;
} {
  const mode = modeOverride ?? state.settings.buyMode;
  const plan = getPurchasePlan(state, stationId, mode);
  if (!plan.canAfford) {
    return {
      state,
      bought: 0,
      hitMilestone: false,
      unlockedNewStation: false,
    };
  }
  const prev = state.stations[stationId];
  const nextLevel = prev.unlocked ? prev.level + plan.count : 1;
  const prevMult = prev.unlocked ? getMilestoneMultiplier(prev.level) : 1;
  const nextMult = getMilestoneMultiplier(nextLevel);

  const nextState: GameState = {
    ...state,
    moonDrops: state.moonDrops - plan.cost,
    stations: {
      ...state.stations,
      [stationId]: {
        unlocked: true,
        level: nextLevel,
      },
    },
  };

  return {
    state: nextState,
    bought: plan.count,
    hitMilestone: nextMult > prevMult,
    unlockedNewStation: plan.isUnlock,
  };
}

export function tapMote(
  state: GameState,
  isGolden: boolean,
  now = Date.now()
): {
  state: GameState;
  dropsGained: number;
  charmsGained: number;
  newFeverCount: number;
} {
  const breakdown = getProductionBreakdown(state, now);
  const feverEchoRank = state.constellationRanks['fever_echo'] ?? 0;
  const newFeverCount = Math.min(
    5,
    (now <= state.feverExpiresAt ? state.feverCount : 0) + 1
  );
  const feverDurationMs = 20_000 + feverEchoRank * 3_000;

  const baseClick = Math.max(8, breakdown.totalPerSecond * (isGolden ? 20 : 7));
  const dropsGained = Math.ceil(baseClick);
  const charmsGained = isGolden ? (state.motesTapped % 2 === 0 ? 2 : 1) : 0;

  const next: GameState = {
    ...state,
    moonDrops: state.moonDrops + dropsGained,
    runEarnings: state.runEarnings + dropsGained,
    lifetimeEarnings: state.lifetimeEarnings + dropsGained,
    dewCharms: state.dewCharms + charmsGained,
    feverCount: newFeverCount,
    feverExpiresAt: now + feverDurationMs,
    motesTapped: state.motesTapped + 1,
  };
  return { state: next, dropsGained, charmsGained, newFeverCount };
}

export function petCritter(
  state: GameState,
  critterId: string,
  now = Date.now()
): { state: GameState; petted: boolean; dropsGained: number; charmDropped: boolean } {
  const cState = state.critters[critterId];
  if (!cState || !cState.recruited) {
    return { state, petted: false, dropsGained: 0, charmDropped: false };
  }
  if (now - cState.lastPetAt < 18_000) {
    return { state, petted: false, dropsGained: 0, charmDropped: false };
  }
  const breakdown = getProductionBreakdown(state, now);
  const dropsGained = Math.max(6, Math.ceil(breakdown.totalPerSecond * 4.5));
  const charmDropped = (state.crittersPetted + 1) % 6 === 0;

  const next: GameState = {
    ...state,
    moonDrops: state.moonDrops + dropsGained,
    runEarnings: state.runEarnings + dropsGained,
    lifetimeEarnings: state.lifetimeEarnings + dropsGained,
    dewCharms: state.dewCharms + (charmDropped ? 1 : 0),
    crittersPetted: state.crittersPetted + 1,
    critters: {
      ...state.critters,
      [critterId]: {
        ...cState,
        affection: cState.affection + 1,
        lastPetAt: now,
      },
    },
  };
  return { state: next, petted: true, dropsGained, charmDropped };
}

export function serveActiveTraveler(
  state: GameState,
  now = Date.now()
): {
  state: GameState;
  served: boolean;
  dropsGained: number;
  charmsGained: number;
  newPostcard: boolean;
  favoriteMatched: boolean;
} {
  if (!state.activeTraveler || state.activeTraveler.served) {
    return {
      state,
      served: false,
      dropsGained: 0,
      charmsGained: 0,
      newPostcard: false,
      favoriteMatched: false,
    };
  }
  const tDef = TRAVELERS.find((t) => t.id === state.activeTraveler?.travelerId);
  if (!tDef) {
    return {
      state,
      served: false,
      dropsGained: 0,
      charmsGained: 0,
      newPostcard: false,
      favoriteMatched: false,
    };
  }

  const breakdown = getProductionBreakdown(state, now);
  const magnetRank = state.constellationRanks['traveler_magnet'] ?? 0;
  const favoriteMatched = state.selectedTeaId === tDef.favoriteTeaId;
  const tipBonus = 1 + magnetRank * 0.35;
  const dropsGained = Math.max(
    45,
    Math.ceil(
      breakdown.totalPerSecond *
        tDef.tipMultiplier *
        (favoriteMatched ? 1.85 : 1.0) *
        tipBonus
    )
  );
  const charmsGained = tDef.charmReward + (favoriteMatched ? 1 : 0);
  const prevVisits = state.collectedPostcards[tDef.id] ?? 0;
  const cooldown = Math.max(30_000, 72_000 * Math.pow(0.85, magnetRank));

  const next: GameState = {
    ...state,
    moonDrops: state.moonDrops + dropsGained,
    runEarnings: state.runEarnings + dropsGained,
    lifetimeEarnings: state.lifetimeEarnings + dropsGained,
    dewCharms: state.dewCharms + charmsGained,
    travelersServed: state.travelersServed + 1,
    collectedPostcards: {
      ...state.collectedPostcards,
      [tDef.id]: prevVisits + 1,
    },
    activeTraveler: null,
    nextTravelerAt: now + cooldown,
  };

  return {
    state: next,
    served: true,
    dropsGained,
    charmsGained,
    newPostcard: prevVisits === 0,
    favoriteMatched,
  };
}

export function recruitCritter(state: GameState, critterId: string): GameState {
  const def = CRITTER_MAP[critterId];
  const cur = state.critters[critterId];
  if (!def || !cur || cur.recruited) return state;
  if (
    state.moonDrops < def.recruitCostDrops ||
    state.dewCharms < def.recruitCostCharms
  ) {
    return state;
  }

  // Auto-assign to matching unlocked station if free, else leave unassigned
  const preferredStation =
    STATIONS.find(
      (s) => s.stage === def.affinityStage && state.stations[s.id].unlocked
    )?.id ?? null;

  return {
    ...state,
    moonDrops: state.moonDrops - def.recruitCostDrops,
    dewCharms: state.dewCharms - def.recruitCostCharms,
    critters: {
      ...state.critters,
      [critterId]: {
        ...cur,
        recruited: true,
        assignedStation: preferredStation,
      },
    },
  };
}

export function assignCritter(
  state: GameState,
  critterId: string,
  stationId: StationId | null
): GameState {
  const cur = state.critters[critterId];
  if (!cur || !cur.recruited) return state;
  if (stationId && !state.stations[stationId].unlocked) return state;
  return {
    ...state,
    critters: {
      ...state.critters,
      [critterId]: {
        ...cur,
        assignedStation: stationId,
      },
    },
  };
}

export function buyHat(state: GameState, hatId: string): GameState {
  const hat = HAT_MAP[hatId];
  if (!hat || state.unlockedHats.includes(hatId)) return state;
  if (hat.exclusivePack) return state;
  if (state.dewCharms < hat.costCharms) return state;
  return {
    ...state,
    dewCharms: state.dewCharms - hat.costCharms,
    unlockedHats: [...state.unlockedHats, hatId],
  };
}

export function equipHat(
  state: GameState,
  critterId: string,
  hatId: string | null
): GameState {
  const cur = state.critters[critterId];
  if (!cur || !cur.recruited) return state;
  if (hatId && !state.unlockedHats.includes(hatId)) return state;
  return {
    ...state,
    critters: {
      ...state.critters,
      [critterId]: {
        ...cur,
        equippedHatId: hatId,
      },
    },
  };
}

export function unlockOrSelectTea(state: GameState, teaId: string): GameState {
  const tea = TEA_MAP[teaId];
  if (!tea) return state;
  if (state.unlockedTeas.includes(teaId)) {
    return { ...state, selectedTeaId: teaId };
  }
  if (state.moonDrops < tea.unlockCostDrops) return state;
  return {
    ...state,
    moonDrops: state.moonDrops - tea.unlockCostDrops,
    unlockedTeas: [...state.unlockedTeas, teaId],
    selectedTeaId: teaId,
  };
}

export function buyProp(state: GameState, propId: string): GameState {
  const prop = PROP_MAP[propId];
  if (!prop || state.unlockedProps.includes(propId)) return state;
  if (state.dewCharms < prop.costCharms) return state;
  return {
    ...state,
    dewCharms: state.dewCharms - prop.costCharms,
    unlockedProps: [...state.unlockedProps, propId],
  };
}

export function upgradeReservoir(state: GameState): GameState {
  const cap = getReservoirCapHours(state);
  if (cap >= 24) return state;
  const cost = getReservoirUpgradeCost(state.reservoirLevel);
  if (state.moonDrops < cost) return state;
  return {
    ...state,
    moonDrops: state.moonDrops - cost,
    reservoirLevel: state.reservoirLevel + 1,
  };
}

export function buyConstellationNode(state: GameState, nodeId: string): GameState {
  const node = CONSTELLATION_MAP[nodeId];
  if (!node) return state;
  if (node.requiresId && (state.constellationRanks[node.requiresId] ?? 0) <= 0) {
    return state;
  }
  const rank = state.constellationRanks[nodeId] ?? 0;
  if (rank >= node.maxRank) return state;
  const cost = getConstellationCost(node, rank);
  if (state.starlightSeeds < cost) return state;
  return {
    ...state,
    starlightSeeds: state.starlightSeeds - cost,
    constellationRanks: {
      ...state.constellationRanks,
      [nodeId]: rank + 1,
    },
  };
}

export function performLanternRelease(
  state: GameState,
  now = Date.now()
): { state: GameState; seedsGained: number } {
  const pending = computePendingSeeds(state, getSeedGainMultiplier(state));
  if (pending <= 0) return { state, seedsGained: 0 };

  const drizzleRank = state.constellationRanks['starting_drizzle'] ?? 0;
  const startingDrops = drizzleRank > 0 ? 200 * Math.pow(5, drizzleRank) : 25;

  const resetStations = {} as GameState['stations'];
  for (const s of STATIONS) {
    resetStations[s.id] = {
      level: s.id === 'dewmoss_basin' ? 1 : 0,
      unlocked: s.id === 'dewmoss_basin',
    };
  }

  return {
    seedsGained: pending,
    state: {
      ...state,
      moonDrops: startingDrops,
      priorPrestigeEarnings: state.priorPrestigeEarnings + state.runEarnings,
      runEarnings: 0,
      starlightSeeds: state.starlightSeeds + pending,
      totalSeedsEarned: state.totalSeedsEarned + pending,
      prestigeCount: state.prestigeCount + 1,
      dewCharms: state.dewCharms + 3,
      stations: resetStations,
      activeTraveler: null,
      nextTravelerAt: now + 18_000,
      feverCount: 0,
      feverExpiresAt: 0,
    },
  };
}

export function performSeasonalCycle(
  state: GameState,
  now = Date.now()
): { state: GameState; relicsGained: number } {
  const relicsGained = computeSeasonRelicReward(state);
  if (relicsGained <= 0) return { state, relicsGained: 0 };

  const nextSeasonIdx = (SEASON_ORDER.indexOf(state.seasonId) + 1) % SEASON_ORDER.length;
  const resetStations = {} as GameState['stations'];
  for (const s of STATIONS) {
    resetStations[s.id] = {
      level: s.id === 'dewmoss_basin' ? 1 : 0,
      unlocked: s.id === 'dewmoss_basin',
    };
  }

  return {
    relicsGained,
    state: {
      ...state,
      seasonId: SEASON_ORDER[nextSeasonIdx],
      seasonCycleCount: state.seasonCycleCount + 1,
      celestialRelics: state.celestialRelics + relicsGained,
      moonDrops: 120,
      runEarnings: 0,
      priorPrestigeEarnings: 0,
      starlightSeeds: 5 * (state.seasonCycleCount + 1), // cozy seasonal head-start!
      totalSeedsEarned: 0,
      constellationRanks: {},
      dewCharms: state.dewCharms + 12,
      stations: resetStations,
      activeTraveler: null,
      nextTravelerAt: now + 15_000,
    },
  };
}

export function activateLanternSurge(state: GameState, now = Date.now()): GameState {
  const base = Math.max(now, state.lanternSurgeExpiresAt);
  return {
    ...state,
    lanternSurgeExpiresAt: base + 20 * 60 * 1000,
  };
}

export function claimDailyGift(state: GameState, now = Date.now()): GameState {
  const dayEpoch = Math.floor(now / (24 * 60 * 60 * 1000));
  if (state.freeDailyGiftClaimedEpoch >= dayEpoch) return state;
  return {
    ...state,
    freeDailyGiftClaimedEpoch: dayEpoch,
    dewCharms: state.dewCharms + 4,
  };
}

export function purchaseMarketOffer(
  state: GameState,
  offerId: string,
  now = Date.now()
): { state: GameState; bought: boolean; message: string } {
  const offer = state.marketOffers.find((o) => o.offerId === offerId);
  if (!offer || offer.purchased || state.dewCharms < offer.costCharms) {
    return { state, bought: false, message: 'Not enough Dew-Charms' };
  }

  let next: GameState = {
    ...state,
    dewCharms: state.dewCharms - offer.costCharms,
    marketOffers: state.marketOffers.map((o) =>
      o.offerId === offerId ? { ...o, purchased: true } : o
    ),
  };

  if (offer.kind === 'hat' && !next.unlockedHats.includes(offer.targetId)) {
    next = { ...next, unlockedHats: [...next.unlockedHats, offer.targetId] };
    return { state: next, bought: true, message: `Added ${offer.title} to your wardrobe!` };
  }
  if (offer.kind === 'prop' && !next.unlockedProps.includes(offer.targetId)) {
    next = { ...next, unlockedProps: [...next.unlockedProps, offer.targetId] };
    return { state: next, bought: true, message: `Placed ${offer.title} in the clearing!` };
  }
  if (offer.kind === 'elixir_rush') {
    const breakdown = getProductionBreakdown(next, now);
    const seconds =
      offer.targetId === 'instant_2h' ? 7200 : offer.targetId === 'instant_1h' ? 3600 : 2700;
    const bonus = Math.max(150, Math.ceil(breakdown.totalPerSecond * seconds * 0.5));
    next = {
      ...next,
      moonDrops: next.moonDrops + bonus,
      runEarnings: next.runEarnings + bonus,
      lifetimeEarnings: next.lifetimeEarnings + bonus,
    };
    return { state: next, bought: true, message: `${offer.title} poured!` };
  }
  return { state: next, bought: true, message: 'Purchased!' };
}

export function applySupporterOrBundleGrant(
  state: GameState,
  sku: 'supporterPass' | 'starterSatchel' | 'tailorTrunk',
  now = Date.now()
): GameState {
  if (sku === 'supporterPass') {
    if (state.iap.supporterPass) return state;
    return {
      ...state,
      iap: { ...state.iap, supporterPass: true },
      dewCharms: state.dewCharms + 20,
    };
  }
  if (sku === 'starterSatchel') {
    if (state.iap.starterSatchel) return state;
    const breakdown = getProductionBreakdown(state, now);
    const twoHours = Math.max(2500, Math.ceil(breakdown.totalPerSecond * 7200));
    const hats = state.unlockedHats.includes('golden_acorn_beret')
      ? state.unlockedHats
      : [...state.unlockedHats, 'golden_acorn_beret'];
    return {
      ...state,
      iap: { ...state.iap, starterSatchel: true },
      dewCharms: state.dewCharms + 120,
      moonDrops: state.moonDrops + twoHours,
      runEarnings: state.runEarnings + twoHours,
      lifetimeEarnings: state.lifetimeEarnings + twoHours,
      unlockedHats: hats,
    };
  }
  if (state.iap.tailorTrunk) return state;
  const newHats = new Set([
    ...state.unlockedHats,
    'wizard_hat',
    'firefly_crown',
    'honey_apron',
  ]);
  return {
    ...state,
    iap: { ...state.iap, tailorTrunk: true },
    dewCharms: state.dewCharms + 220,
    unlockedHats: Array.from(newHats),
  };
}

export function applyOfflineProgress(
  state: GameState,
  rawElapsedSeconds: number,
  now = Date.now()
): { state: GameState; summary: OfflineSummary | null } {
  if (rawElapsedSeconds < 90) {
    return { state, summary: null };
  }
  const capHours = getEffectiveReservoirCapHours(state);
  const capSeconds = capHours * 3600;
  const cappedSeconds = Math.min(rawElapsedSeconds, capSeconds);
  const wasCapped = rawElapsedSeconds > capSeconds;

  const breakdown = getProductionBreakdown(state, now);
  const offlineRateFactor = Math.min(0.95, 0.72 + state.reservoirLevel * 0.04);
  const dropsEarned = Math.max(
    10,
    Math.ceil(breakdown.totalPerSecond * cappedSeconds * offlineRateFactor)
  );

  const travelersVisited = Math.min(8, Math.floor(cappedSeconds / 480));
  const collected = { ...state.collectedPostcards };
  const newPostcards: string[] = [];
  let charmsFound = 0;

  if (travelersVisited > 0) {
    const eligible = TRAVELERS.filter((t) =>
      state.unlockedTeas.includes(t.favoriteTeaId)
    );
    const pool = eligible.length > 0 ? eligible : [TRAVELERS[0]];
    for (let i = 0; i < travelersVisited; i++) {
      const pick = pool[(state.travelersServed + i) % pool.length];
      if (!collected[pick.id]) {
        newPostcards.push(pick.id);
      }
      collected[pick.id] = (collected[pick.id] ?? 0) + 1;
      charmsFound += 1;
    }
  }

  const next: GameState = {
    ...state,
    moonDrops: state.moonDrops + dropsEarned,
    runEarnings: state.runEarnings + dropsEarned,
    lifetimeEarnings: state.lifetimeEarnings + dropsEarned,
    dewCharms: state.dewCharms + charmsFound,
    collectedPostcards: collected,
    travelersServed: state.travelersServed + travelersVisited,
  };

  return {
    state: next,
    summary: {
      elapsedSeconds: rawElapsedSeconds,
      cappedSeconds,
      capHours,
      wasCapped,
      dropsEarned,
      travelersVisited,
      newPostcards,
      charmsFound,
    },
  };
}

export function getAchievementDefs() {
  return ACHIEVEMENTS;
}
