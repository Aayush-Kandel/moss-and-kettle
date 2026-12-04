import { describe, expect, it } from 'vitest';
import {
  computeSafeElapsedSeconds,
  exportLanternCode,
  importLanternCode,
  parseSaveEnvelope,
  serializeSaveEnvelope,
} from '../src/engine/saveManager';
import {
  applyOfflineProgress,
  createInitialState,
  upgradeReservoir,
} from '../src/engine/simulation';

describe('Save Integrity, Clock Guard & Offline Moon-Reservoir', () => {
  it('round-trips Lantern Save Code with FNV checksum protection', () => {
    const now = 1_700_000_000_000;
    let state = createInitialState(now, 10_000);
    state.moonDrops = 42_500;
    state.dewCharms = 19;

    const code = exportLanternCode(state);
    expect(code.startsWith('MK1:')).toBe(true);

    const restored = importLanternCode(code);
    expect(restored).not.toBeNull();
    expect(restored?.moonDrops).toBe(42_500);
    expect(restored?.dewCharms).toBe(19);

    // Tampering with checksummed JSON fails validation
    const raw = serializeSaveEnvelope(state).replace('42500', '9999999');
    expect(parseSaveEnvelope(raw)).toBeNull();
  });

  it('clamps wall-clock forward jumps using Android monotonic elapsedRealtime', () => {
    const savedWall = 1_700_000_000_000;
    const savedMono = 100_000;
    // User jumped device wall clock ahead by 10 hours, while monotonic uptime only moved 30s
    const currentWall = savedWall + 10 * 3600 * 1000;
    const currentMono = savedMono + 30_000;

    const safeSec = computeSafeElapsedSeconds(
      savedWall,
      currentWall,
      savedMono,
      currentMono
    );
    expect(safeSec).toBeLessThanOrEqual(40);
  });

  it('respects upgradeable Moon-Reservoir offline caps and awards offline postcards', () => {
    const now = 1_700_000_000_000;
    let state = createInitialState(now);
    state.moonDrops = 5_000;
    state = upgradeReservoir(state); // 2h -> 4h cap

    const { state: after, summary } = applyOfflineProgress(
      state,
      10 * 3600,
      now + 10 * 3600 * 1000
    );
    expect(summary).not.toBeNull();
    expect(summary?.capHours).toBe(4);
    expect(summary?.wasCapped).toBe(true);
    expect(summary?.cappedSeconds).toBe(4 * 3600);
    expect(summary?.travelersVisited).toBeGreaterThan(0);
    expect(after.moonDrops).toBeGreaterThan(state.moonDrops);
  });
});
