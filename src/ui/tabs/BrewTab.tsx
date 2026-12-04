import { Sparkles, Eye } from 'lucide-react';
import { getStationThumbUrl } from '../../diorama/painterlyCanvas';
import { STATIONS } from '../../engine/catalog';
import {
  formatNumber,
  getMilestoneMultiplier,
  getNextMilestone,
  getVisualTier,
  MILESTONE_THRESHOLDS,
} from '../../engine/formulas';
import { getPurchasePlan } from '../../engine/simulation';
import type {
  BuyMode,
  GameState,
  PipelineStage,
  ProductionBreakdown,
  StationId,
} from '../../engine/types';
import { PainterlyThumb } from '../PainterlyThumb';

interface BrewTabProps {
  state: GameState;
  breakdown: ProductionBreakdown;
  onChangeBuyMode: (mode: BuyMode) => void;
  onBuyStation: (id: StationId) => void;
  onFocusTier: (tierIndex: number) => void;
}

const STAGE_LABEL: Record<PipelineStage, string> = {
  forage: 'Forage',
  simmer: 'Simmer',
  infuse: 'Infuse',
  serve: 'Serve',
};

const BUY_MODES: { mode: BuyMode; label: string }[] = [
  { mode: 1, label: 'x1' },
  { mode: 10, label: 'x10' },
  { mode: 25, label: 'x25' },
  { mode: 'next', label: 'Next' },
];

export function BrewTab({
  state,
  breakdown,
  onChangeBuyMode,
  onBuyStation,
  onFocusTier,
}: BrewTabProps) {
  let seenFirstLocked = false;

  return (
    <>
      <div className="segment-row">
        <span className="card-sub">
          Tap a station or <strong style={{ color: 'var(--ink-parchment)' }}>Buy</strong> to scale its milestone tier
        </span>
        <div className="buy-toggle-group" role="group" aria-label="Purchase quantity">
          {BUY_MODES.map(({ mode, label }) => (
            <button
              key={String(mode)}
              type="button"
              className={`chip-btn ${state.settings.buyMode === mode ? 'active' : ''}`}
              onClick={() => onChangeBuyMode(mode)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="ledger-list">
        {STATIONS.map((def) => {
        const st = state.stations[def.id];
        if (!st.unlocked && seenFirstLocked) {
          return null; // Progressive disclosure: show next upcoming station teaser only
        }
        if (!st.unlocked) {
          seenFirstLocked = true;
        }

        const plan = getPurchasePlan(state, def.id, state.settings.buyMode);
        const nextMs = getNextMilestone(st.level);
        const prevMs =
          [...MILESTONE_THRESHOLDS].reverse().find((t) => t <= st.level) ?? 0;
        const msSpan = Math.max(1, nextMs - prevMs);
        const msPct = st.unlocked
          ? Math.min(100, ((st.level - prevMs) / msSpan) * 100)
          : Math.min(100, (state.moonDrops / def.baseCost) * 100);

        const stationShare =
          breakdown.totalPerSecond > 0
            ? (breakdown.perStation[def.id] /
                Math.max(
                  1,
                  Object.values(breakdown.perStation).reduce((a, b) => a + b, 0)
                )) *
              breakdown.totalPerSecond
            : 0;

        return (
          <div
            key={def.id}
            className={`ledger-row ${
              breakdown.bottleneckStage === def.stage && st.unlocked ? 'highlight' : ''
            }`}
          >
            <div className="card-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, minInlineSize: 0 }}>
                <PainterlyThumb
                  src={getStationThumbUrl(def.id, getVisualTier(st.level))}
                  locked={!st.unlocked}
                  size={44}
                />
                <div style={{ minInlineSize: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <span className="card-title">{def.name}</span>
                    <span
                      className="mood-chip"
                      style={{ padding: '2px 8px', fontSize: '0.7rem' }}
                    >
                      {STAGE_LABEL[def.stage]}
                    </span>
                    {st.unlocked && (
                      <span className="card-sub tabular">Lv {st.level}</span>
                    )}
                  </div>
                  <p className="card-sub" style={{ marginTop: 2 }}>
                    {st.unlocked
                      ? `${formatNumber(stationShare)}/s • Milestone ×${getMilestoneMultiplier(
                          st.level
                        ).toFixed(1)}`
                      : def.flavor}
                  </p>
                </div>
              </div>

              <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                <button
                  type="button"
                  className="icon-btn"
                  aria-label={`View ${def.name} in diorama`}
                  onClick={() => onFocusTier(def.tierIndex)}
                  title="Focus in World-Tree"
                >
                  <Eye size={16} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className={plan.isUnlock ? 'btn-amber' : 'btn-primary'}
                  disabled={!plan.canAfford}
                  onClick={() => onBuyStation(def.id)}
                  style={{ minInlineSize: 108 }}
                >
                  <Sparkles size={14} aria-hidden="true" />
                  <span className="tabular">
                    {plan.isUnlock
                      ? `Open ${formatNumber(plan.cost)}`
                      : `+${plan.count} (${formatNumber(plan.cost)})`}
                  </span>
                </button>
              </div>
            </div>

            <div className="progress-track" aria-hidden="true">
              <div className="progress-fill" style={{ inlineSize: `${msPct}%` }} />
            </div>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                fontSize: '0.73rem',
                color: 'var(--ink-lichen)',
              }}
            >
              <span>
                {st.unlocked
                  ? `Next milestone Lv ${nextMs} (${nextMs % 100 === 0 ? '2.5x' : '2x'})`
                  : `Next Floor Unlock • Save ${formatNumber(def.baseCost)} Moon-Drops`}
              </span>
              {breakdown.bottleneckStage === def.stage && st.unlocked && (
                <span style={{ color: 'var(--accent-amber)', fontWeight: 700 }}>
                  Harmony Boost Needed
                </span>
              )}
            </div>
          </div>
        );
      })}
      </div>
    </>
  );
}
