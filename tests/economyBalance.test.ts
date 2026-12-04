import { describe, expect, it } from 'vitest';
import { STATIONS } from '../src/engine/catalog';
import {
  computePendingSeeds,
  computeSeasonRelicReward,
  getBulkPurchaseCost,
  getMilestoneMultiplier,
  PRESTIGE_BASE_CONSTANT,
} from '../src/engine/formulas';
import {
  assignCritter,
  buyConstellationNode,
  buyStation,
  createInitialState,
  getProductionBreakdown,
  getSeedGainMultiplier,
  performLanternRelease,
  performSeasonalCycle,
  recruitCritter,
  serveActiveTraveler,
  tapMote,
  tickSimulation,
  unlockOrSelectTea,
} from '../src/engine/simulation';

describe('Moss & Kettle Economy & Compulsion Curves', () => {
  it('computes exact geometric bulk costs without drift', () => {
    const c1 = getBulkPurchaseCost(10, 1.085, 0, 1);
    const c2 = getBulkPurchaseCost(10, 1.085, 1, 1);
    const sum2 = getBulkPurchaseCost(10, 1.085, 0, 2);
    expect(c1).toBe(10);
    expect(c2).toBe(11);
    // Analytical sum is slightly tighter than summing two ceiled ints
    expect(sum2).toBeGreaterThanOrEqual(20);
    expect(sum2).toBeLessThanOrEqual(c1 + c2);
  });

  it('rewards smart Harmonic Flow + Weather Tea pairing dramatically over naive single-station spam', () => {
    const now = 1_700_000_000_000;
    let smart = createInitialState(now);
    smart.moonDrops = 500_000;
    smart = buyStation(smart, 'dewmoss_basin', 25).state;
    smart = buyStation(smart, 'copper_kettle', 1).state;
    smart = buyStation(smart, 'copper_kettle', 10).state;
    smart = buyStation(smart, 'starlight_bench', 1).state;
    smart = unlockOrSelectTea(smart, 'birch_ginger_chai');

    let naive = createInitialState(now);
    naive.moonDrops = 500_000;
    naive = buyStation(naive, 'dewmoss_basin', 25).state;
    naive = buyStation(naive, 'dewmoss_basin', 25).state;

    const smartProd = getProductionBreakdown(smart, now);
    const naiveProd = getProductionBreakdown(naive, now);

    expect(smartProd.harmonicMultiplier).toBeGreaterThan(1.3);
    expect(smartProd.weatherTeaMultiplier).toBeGreaterThan(2.0);
    expect(smartProd.totalPerSecond).toBeGreaterThan(naiveProd.totalPerSecond * 2);
  });

  it('reaches first Sky-Lantern prestige seed within ~25-45 minutes of active cozy play', () => {
    let now = 1_700_000_000_000;
    let state = createInitialState(now);

    // Simulate 42 minutes in 10s chunks of typical cozy play:
    // tapping periodic motes, serving travelers, recruiting critters, buying affordable upgrades
    const totalSteps = (42 * 60) / 10;
    for (let step = 0; step < totalSteps; step++) {
      // Tick two 5s steps (clamped max dt inside tickSimulation is 5s)
      for (let sub = 0; sub < 2; sub++) {
        now += 5_000;
        state = tickSimulation(state, 5, now).state;
      }

      // Tap a drifting mote roughly every ~30s
      if (step % 3 === 0) {
        state = tapMote(state, step % 15 === 0, now).state;
      }

      // Serve visiting traveler
      if (state.activeTraveler) {
        state = serveActiveTraveler(state, now).state;
      }

      // Recruit affordable critters and unlock matching tea
      for (const cId of ['miso_frog', 'bramble_owl', 'clover_hedgehog', 'taro_panda']) {
        if (!state.critters[cId].recruited) {
          state = recruitCritter(state, cId);
        }
      }
      if (!state.unlockedTeas.includes('birch_ginger_chai') && state.moonDrops >= 1200) {
        state = unlockOrSelectTea(state, 'birch_ginger_chai');
      }

      // Buy best affordable station upgrade (prioritizing new floors then balance)
      for (let sIdx = STATIONS.length - 1; sIdx >= 0; sIdx--) {
        const st = STATIONS[sIdx];
        const res = buyStation(state, st.id, 1);
        if (res.bought > 0) {
          state = res.state;
        }
      }
    }

    const pending = computePendingSeeds(state, getSeedGainMultiplier(state));
    expect(state.lifetimeEarnings).toBeGreaterThan(PRESTIGE_BASE_CONSTANT);
    expect(pending).toBeGreaterThanOrEqual(2);
    expect(pending).toBeLessThan(45); // Tuned: 2-45 seeds in first 42m active session
    expect(state.stations.starlight_bench.unlocked).toBe(true);
    expect(state.stations.lantern_perch.unlocked).toBe(false); // Top floor saved for post-prestige thrill!
  });

  it('awards milestone multipliers properly and scales Tier 1 -> Tier 2 prestige cleanly', () => {
    expect(getMilestoneMultiplier(24)).toBe(1);
    expect(getMilestoneMultiplier(25)).toBe(2);
    expect(getMilestoneMultiplier(100)).toBe(20); // 2 * 2 * 2 * 2.5

    let now = 1_700_000_000_000;
    let state = createInitialState(now);
    state.runEarnings = 500_000_000;
    state = recruitCritter({ ...state, moonDrops: 500 }, 'miso_frog');
    state = assignCritter(state, 'miso_frog', 'dewmoss_basin');

    const release = performLanternRelease(state, now);
    expect(release.seedsGained).toBeGreaterThan(1);
    expect(release.state.prestigeCount).toBe(1);
    expect(release.state.critters['miso_frog'].recruited).toBe(true);
    expect(release.state.stations.dewmoss_basin.level).toBe(1);

    // Spend seeds on Constellation Star
    const afterStar = buyConstellationNode(release.state, 'quickening_dew');
    expect(afterStar.constellationRanks['quickening_dew']).toBe(1);

    // Tier 2 Seasonal Cycle check
    const endgame = {
      ...afterStar,
      totalSeedsEarned: 55,
      stations: {
        ...afterStar.stations,
        briarwick_counter: { unlocked: true, level: 5 },
      },
    };
    const relics = computeSeasonRelicReward(endgame);
    expect(relics).toBeGreaterThanOrEqual(1);
    const cycled = performSeasonalCycle(endgame, now);
    expect(cycled.state.seasonId).toBe('frost_fern');
    expect(cycled.state.celestialRelics).toBe(relics);
    expect(cycled.state.starlightSeeds).toBe(5); // seasonal head-start
  });
});
