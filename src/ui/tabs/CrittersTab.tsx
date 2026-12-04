import { Heart, Shirt, Sparkles } from 'lucide-react';
import { getCritterThumbUrl } from '../../diorama/painterlyCanvas';
import { CRITTERS, HATS, STATIONS, WEATHER_MODES } from '../../engine/catalog';
import { formatNumber } from '../../engine/formulas';
import type { GameState, StationId } from '../../engine/types';
import { PainterlyThumb } from '../PainterlyThumb';

interface CrittersTabProps {
  state: GameState;
  now: number;
  onRecruit: (critterId: string) => void;
  onAssign: (critterId: string, stationId: StationId | null) => void;
  onEquipHat: (critterId: string, hatId: string | null) => void;
  onPet: (critterId: string) => void;
}

export function CrittersTab({
  state,
  now,
  onRecruit,
  onAssign,
  onEquipHat,
  onPet,
}: CrittersTabProps) {
  const unlockedStations = STATIONS.filter((s) => state.stations[s.id]?.unlocked);
  const ownedHats = HATS.filter((h) => state.unlockedHats.includes(h.id));

  return (
    <>
      <p className="card-sub">
        Assign critters to stations matching their{' '}
        <strong style={{ color: 'var(--accent-amber)' }}>Stage Affinity</strong> and dress
        them in hats for permanent clearing bonuses.
      </p>

      <div className="ledger-list">
        {CRITTERS.map((def) => {
        const cState = state.critters[def.id];
        const recruited = cState?.recruited ?? false;
        const canAfford =
          state.moonDrops >= def.recruitCostDrops &&
          state.dewCharms >= def.recruitCostCharms;
        const petReady = recruited && now - (cState?.lastPetAt ?? 0) >= 18_000;

        return (
          <div
            key={def.id}
            className={`ledger-row ${recruited ? 'highlight' : ''}`}
          >
            <div className="card-header">
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, minInlineSize: 0 }}>
                <PainterlyThumb
                  src={getCritterThumbUrl(def)}
                  locked={!recruited}
                  size={48}
                />
                <div style={{ minInlineSize: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <span className="card-title">{def.name}</span>
                    <span className="card-sub">{def.title}</span>
                  </div>
                  <p className="card-sub" style={{ marginTop: 2 }}>
                    Affinity: <strong style={{ color: 'var(--accent-dew)' }}>{def.affinityStage}</strong>{' '}
                    (+{Math.round(def.stageBonus * 100)}%) •{' '}
                    {WEATHER_MODES[def.affinityWeather].name} (+
                    {Math.round(def.weatherBonus * 100)}%)
                  </p>
                  <p className="card-sub" style={{ fontStyle: 'italic', marginTop: 2 }}>
                    {def.bio}
                  </p>
                </div>
              </div>

              {!recruited ? (
                <button
                  type="button"
                  className="btn-amber"
                  disabled={!canAfford}
                  onClick={() => onRecruit(def.id)}
                >
                  <Sparkles size={14} aria-hidden="true" />
                  <span className="tabular">
                    {def.recruitCostCharms > 0
                      ? `${def.recruitCostCharms} Charms`
                      : formatNumber(def.recruitCostDrops)}
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!petReady}
                  onClick={() => onPet(def.id)}
                  aria-label={`Pet ${def.name}`}
                >
                  <Heart
                    size={15}
                    aria-hidden="true"
                    style={{ color: petReady ? 'var(--accent-rose)' : undefined }}
                  />
                  <span>{petReady ? `Pet (${cState.affection})` : 'Happy'}</span>
                </button>
              )}
            </div>

            {recruited && (
              <div className="grid-2" style={{ marginTop: 4 }}>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: '0.75rem', color: 'var(--ink-lichen)' }}>
                  Station Assignment
                  <select
                    className="journal-select"
                    value={cState.assignedStation ?? ''}
                    onChange={(e) =>
                      onAssign(
                        def.id,
                        e.target.value ? (e.target.value as StationId) : null
                      )
                    }
                  >
                    <option value="">Resting on Porch</option>
                    {unlockedStations.map((st) => (
                      <option key={st.id} value={st.id}>
                        {st.name}
                        {st.stage === def.affinityStage ? ' ★ Match' : ''}
                      </option>
                    ))}
                  </select>
                </label>

                <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: '0.75rem', color: 'var(--ink-lichen)' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <Shirt size={13} aria-hidden="true" /> Wardrobe Hat
                  </span>
                  <select
                    className="journal-select"
                    value={cState.equippedHatId ?? ''}
                    onChange={(e) =>
                      onEquipHat(def.id, e.target.value ? e.target.value : null)
                    }
                  >
                    <option value="">No Hat</option>
                    {ownedHats.map((h) => (
                      <option key={h.id} value={h.id}>
                        {h.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            )}
          </div>
        );
      })}
      </div>
    </>
  );
}
