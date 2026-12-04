import { createInitialState, SAVE_VERSION } from './simulation';
import type { GameState } from './types';

const PRIMARY_KEY = 'moss_and_kettle_save_primary_v1';
const BACKUP_KEY = 'moss_and_kettle_save_backup_v1';

interface SaveEnvelope {
  v: number;
  checksum: number;
  state: GameState;
}

function computeChecksum(json: string): number {
  let hash = 2166136261;
  for (let i = 0; i < json.length; i++) {
    hash ^= json.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function migrateState(raw: Partial<GameState>, now = Date.now()): GameState {
  const fresh = createInitialState(now);
  return {
    ...fresh,
    ...raw,
    version: SAVE_VERSION,
    stations: { ...fresh.stations, ...(raw.stations ?? {}) },
    critters: { ...fresh.critters, ...(raw.critters ?? {}) },
    collectedPostcards: { ...(raw.collectedPostcards ?? {}) },
    constellationRanks: { ...(raw.constellationRanks ?? {}) },
    unlockedHats: Array.isArray(raw.unlockedHats) ? raw.unlockedHats : fresh.unlockedHats,
    unlockedTeas: Array.isArray(raw.unlockedTeas) ? raw.unlockedTeas : fresh.unlockedTeas,
    unlockedProps: Array.isArray(raw.unlockedProps) ? raw.unlockedProps : fresh.unlockedProps,
    achievements: Array.isArray(raw.achievements) ? raw.achievements : fresh.achievements,
    marketOffers:
      Array.isArray(raw.marketOffers) && raw.marketOffers.length > 0
        ? raw.marketOffers
        : fresh.marketOffers,
    settings: { ...fresh.settings, ...(raw.settings ?? {}) },
    iap: { ...fresh.iap, ...(raw.iap ?? {}) },
  };
}

export function serializeSaveEnvelope(state: GameState): string {
  const payload = JSON.stringify(state);
  const envelope: SaveEnvelope = {
    v: SAVE_VERSION,
    checksum: computeChecksum(payload),
    state,
  };
  return JSON.stringify(envelope);
}

export function parseSaveEnvelope(rawStr: string | null): GameState | null {
  if (!rawStr) return null;
  try {
    const parsed = JSON.parse(rawStr) as Partial<SaveEnvelope>;
    if (!parsed.state || typeof parsed.checksum !== 'number') return null;
    const serialized = JSON.stringify(parsed.state);
    if (computeChecksum(serialized) !== parsed.checksum) return null;
    return migrateState(parsed.state);
  } catch {
    return null;
  }
}

export function exportLanternCode(state: GameState): string {
  const envelopeStr = serializeSaveEnvelope(state);
  const bytes = new TextEncoder().encode(envelopeStr);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return `MK1:${btoa(bin)}`;
}

export function importLanternCode(code: string): GameState | null {
  try {
    const trimmed = code.trim();
    if (!trimmed.startsWith('MK1:')) return null;
    const bin = atob(trimmed.slice(4));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      bytes[i] = bin.charCodeAt(i);
    }
    const json = new TextDecoder().decode(bytes);
    return parseSaveEnvelope(json);
  } catch {
    return null;
  }
}

/**
 * Computes safe offline delta guarding against device clock rollbacks or wild skips.
 * When native `monotonicDeltaMs` is available (Android SystemClock.elapsedRealtime),
 * any wall-clock jump much larger than monotonic uptime across the same boot is clamped.
 */
export function computeSafeElapsedSeconds(
  savedWallMs: number,
  currentWallMs: number,
  savedMonotonicMs: number,
  currentMonotonicMs: number | null
): number {
  const wallDeltaSec = (currentWallMs - savedWallMs) / 1000;
  if (wallDeltaSec <= 0) return 0;

  if (
    currentMonotonicMs !== null &&
    savedMonotonicMs > 0 &&
    currentMonotonicMs >= savedMonotonicMs
  ) {
    // Device didn't reboot: monotonic delta is exact & tamper-resistant
    const monoDeltaSec = (currentMonotonicMs - savedMonotonicMs) / 1000;
    return Math.max(0, Math.min(wallDeltaSec, monoDeltaSec + 5));
  }

  // After reboot or on Web: cap wall-clock jump reasonably to 7 days max
  return Math.min(wallDeltaSec, 7 * 24 * 3600);
}

export function writeLocalSave(
  state: GameState,
  now = Date.now(),
  monotonicMs = 0
): string {
  const stamped: GameState = {
    ...state,
    lastSavedAt: now,
    lastMonotonicMs: monotonicMs,
  };
  const encoded = serializeSaveEnvelope(stamped);
  try {
    const prev = localStorage.getItem(PRIMARY_KEY);
    if (prev) {
      localStorage.setItem(BACKUP_KEY, prev);
    }
    localStorage.setItem(PRIMARY_KEY, encoded);
  } catch {
    // Ignore storage quota errors in restricted webviews
  }
  return encoded;
}

export function readLocalSave(): GameState | null {
  try {
    const primary = parseSaveEnvelope(localStorage.getItem(PRIMARY_KEY));
    if (primary) return primary;
    return parseSaveEnvelope(localStorage.getItem(BACKUP_KEY));
  } catch {
    return null;
  }
}
