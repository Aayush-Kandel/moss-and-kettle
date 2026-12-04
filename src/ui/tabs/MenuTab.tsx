import { CloudRain, Compass, Droplets, Sparkles } from 'lucide-react';
import { TEAS, WEATHER_MODES } from '../../engine/catalog';
import {
  formatNumber,
  getReservoirUpgradeCost,
} from '../../engine/formulas';
import { getEffectiveReservoirCapHours } from '../../engine/simulation';
import type { GameState, PipelineStage, ProductionBreakdown } from '../../engine/types';

interface MenuTabProps {
  state: GameState;
  breakdown: ProductionBreakdown;
  now: number;
  onSelectTea: (teaId: string) => void;
  onUpgradeReservoir: () => void;
  onConsultSkyChimes: () => void;
}

const STAGES: { key: PipelineStage; label: string }[] = [
  { key: 'forage', label: 'Forage' },
  { key: 'simmer', label: 'Simmer' },
  { key: 'infuse', label: 'Infuse' },
  { key: 'serve', label: 'Serve' },
];

export function MenuTab({
  state,
  breakdown,
  now,
  onSelectTea,
  onUpgradeReservoir,
  onConsultSkyChimes,
}: MenuTabProps) {
  const weather = WEATHER_MODES[state.weatherId];
  const capHours = getEffectiveReservoirCapHours(state);
  const resCost = getReservoirUpgradeCost(state.reservoirLevel);
  const chimeReadyIn = Math.max(
    0,
    Math.ceil((90_000 - (now - (state.lastSkyChimeAt ?? 0))) / 1000)
  );

  const maxStageVal = Math.max(
    1,
    ...STAGES.map((s) => breakdown.perStage[s.key])
  );

  return (
    <>
      {/* Smart Play #1: Harmonic Flow Pipeline */}
      <div className="cozy-card highlight">
        <div className="card-header">
          <div>
            <div className="card-title">Brewmaster Harmonic Flow</div>
            <p className="card-sub">
              Keep Forage → Simmer → Infuse → Serve balanced for up to{' '}
              <strong style={{ color: 'var(--accent-amber)' }}>
                {(2.5 + (state.constellationRanks['harmonic_mastery'] ?? 0) * 0.6).toFixed(1)}x
              </strong>{' '}
              global output.
            </p>
          </div>
          <span className="mood-chip active-glow tabular">
            {breakdown.harmonicMultiplier.toFixed(2)}x
          </span>
        </div>

        <div className="grid-2">
          {STAGES.map((st) => {
            const val = breakdown.perStage[st.key];
            const pct = val > 0 ? Math.min(100, (val / maxStageVal) * 100) : 0;
            const isBottleneck = breakdown.bottleneckStage === st.key;
            return (
              <div key={st.key} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    fontSize: '0.76rem',
                  }}
                >
                  <span style={{ color: isBottleneck ? 'var(--accent-amber)' : 'var(--ink-parchment)' }}>
                    {st.label} {isBottleneck ? '(Low)' : ''}
                  </span>
                  <span className="tabular card-sub">{formatNumber(val)}</span>
                </div>
                <div className="progress-track">
                  <div
                    className="progress-fill"
                    style={{
                      inlineSize: `${pct}%`,
                      background: isBottleneck
                        ? 'var(--accent-amber)'
                        : 'var(--accent-dew)',
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Tonight's Weather + Moon-Reservoir Offline Silo */}
      <div className="grid-2">
        <div className="cozy-card">
          <div className="card-header">
            <div>
              <div className="card-title" style={{ fontSize: '0.94rem' }}>
                <CloudRain size={15} aria-hidden="true" style={{ verticalAlign: 'middle', marginRight: 5 }} />
                {weather.name}
              </div>
              <p className="card-sub">{weather.description}</p>
            </div>
          </div>
          <button
            type="button"
            disabled={chimeReadyIn > 0}
            onClick={onConsultSkyChimes}
          >
            <Compass size={14} aria-hidden="true" />
            <span>
              {chimeReadyIn > 0 ? `Sky-Chimes (${chimeReadyIn}s)` : 'Ring Sky-Chimes'}
            </span>
          </button>
        </div>

        <div className="cozy-card">
          <div className="card-header">
            <div>
              <div className="card-title" style={{ fontSize: '0.94rem' }}>
                <Droplets size={15} aria-hidden="true" style={{ verticalAlign: 'middle', marginRight: 5 }} />
                Moon-Reservoir: {capHours}h
              </div>
              <p className="card-sub">
                Stores offline drops & postcards while the app is closed.
              </p>
            </div>
          </div>
          <button
            type="button"
            className="btn-primary"
            disabled={capHours >= 24 || state.moonDrops < resCost}
            onClick={onUpgradeReservoir}
          >
            <Sparkles size={14} aria-hidden="true" />
            <span className="tabular">
              {capHours >= 24 ? 'Max 24h' : `+2h (${formatNumber(resCost)})`}
            </span>
          </button>
        </div>
      </div>

      {/* Smart Play #2: Weather-Matched Tea Menu */}
      <div className="journal-section-title">
        House Tea Menu — Pair to{' '}
        <span style={{ color: 'var(--accent-amber)' }}>{weather.name}</span> for peak bonus
      </div>

      <div className="ledger-list">
        {TEAS.map((tea) => {
        const unlocked = state.unlockedTeas.includes(tea.id);
        const selected = state.selectedTeaId === tea.id;
        const matchesWeather = tea.matchingWeather === state.weatherId;

        return (
          <div
            key={tea.id}
            className={`ledger-row ${selected || matchesWeather ? 'highlight' : ''}`}
          >
            <div className="card-header">
              <div style={{ minInlineSize: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  <span
                    style={{
                      inlineSize: 10,
                      blockSize: 10,
                      borderRadius: '50%',
                      background: tea.colorHex,
                      display: 'inline-block',
                    }}
                    aria-hidden="true"
                  />
                  <span className="card-title" style={{ fontSize: '0.94rem' }}>
                    {tea.name}
                  </span>
                  {matchesWeather && (
                    <span className="mood-chip active-glow" style={{ padding: '2px 7px', fontSize: '0.68rem' }}>
                      Matches Sky {tea.counterMultiplier}x
                    </span>
                  )}
                </div>
                <p className="card-sub">
                  {tea.flavorNotes} (Best in {WEATHER_MODES[tea.matchingWeather].name})
                </p>
              </div>

              <button
                type="button"
                className={selected ? 'btn-amber' : unlocked ? 'btn-primary' : ''}
                disabled={!unlocked && state.moonDrops < tea.unlockCostDrops}
                onClick={() => onSelectTea(tea.id)}
              >
                <span className="tabular">
                  {selected
                    ? 'Serving'
                    : unlocked
                    ? 'Serve'
                    : `Steep ${formatNumber(tea.unlockCostDrops)}`}
                </span>
              </button>
            </div>
          </div>
        );
      })}
      </div>
    </>
  );
}
