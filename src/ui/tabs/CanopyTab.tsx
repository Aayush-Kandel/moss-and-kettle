import { useState } from 'react';
import { Flame, Leaf, ShieldCheck, Sparkles, Star } from 'lucide-react';
import { CONSTELLATION_NODES, SEASONS } from '../../engine/catalog';
import {
  computePendingSeeds,
  computeSeasonRelicReward,
  formatNumber,
  getConstellationCost,
  PRESTIGE_BASE_CONSTANT,
} from '../../engine/formulas';
import { getSeedGainMultiplier } from '../../engine/simulation';
import type { GameState } from '../../engine/types';

interface CanopyTabProps {
  state: GameState;
  onOpenPrestigeModal: () => void;
  onOpenSeasonModal: () => void;
  onBuyConstellation: (nodeId: string) => void;
  onBuySku: (sku: 'supporterPass' | 'starterSatchel' | 'tailorTrunk') => void;
  onRestorePurchases: () => void;
}

export function CanopyTab({
  state,
  onOpenPrestigeModal,
  onOpenSeasonModal,
  onBuyConstellation,
  onBuySku,
  onRestorePurchases,
}: CanopyTabProps) {
  const [selectedNodeId, setSelectedNodeId] = useState<string>('quickening_dew');

  const seedMult = getSeedGainMultiplier(state);
  const pendingSeeds = computePendingSeeds(state, seedMult);
  const seasonRelics = computeSeasonRelicReward(state);
  const currentSeason = SEASONS[state.seasonId];

  const effectiveEarnings = state.runEarnings + state.priorPrestigeEarnings;
  const firstResetProgress = Math.min(
    100,
    (effectiveEarnings / PRESTIGE_BASE_CONSTANT) * 100
  );

  const selectedNode =
    CONSTELLATION_NODES.find((n) => n.id === selectedNodeId) ?? CONSTELLATION_NODES[0];
  const selRank = state.constellationRanks[selectedNode.id] ?? 0;
  const selCost = getConstellationCost(selectedNode, selRank);
  const selPrereqMet =
    !selectedNode.requiresId ||
    (state.constellationRanks[selectedNode.requiresId] ?? 0) > 0;

  return (
    <>
      {/* Tier 1 Prestige: Sky-Lantern Release */}
      <div className="cozy-card highlight">
        <div className="card-header">
          <div>
            <div className="card-title">Sky-Lantern Release</div>
            <p className="card-sub">
              Release lanterns to climb a higher branch. Keeps all Critters, Hats, Props &
              Almanac.
            </p>
          </div>
          <button
            type="button"
            className="btn-plum"
            disabled={pendingSeeds <= 0}
            onClick={onOpenPrestigeModal}
          >
            <Flame size={15} aria-hidden="true" />
            <span className="tabular">
              {pendingSeeds > 0 ? `+${pendingSeeds} Seeds` : 'Brewing...'}
            </span>
          </button>
        </div>

        <div className="progress-track" aria-hidden="true">
          <div
            className="progress-fill"
            style={{
              inlineSize: `${pendingSeeds > 0 ? 100 : firstResetProgress}%`,
              background: 'var(--accent-plum)',
            }}
          />
        </div>
        <div className="card-sub tabular" style={{ fontSize: '0.75rem' }}>
          {pendingSeeds > 0
            ? `Ready! Releasing now awards +${pendingSeeds} Starlight Seeds (+${
                pendingSeeds * 10
              }% passive boost).`
            : `First Seed unlocks at ${formatNumber(PRESTIGE_BASE_CONSTANT)} cumulative drops (${firstResetProgress.toFixed(
                0
              )}%).`}
        </div>
      </div>

      {/* Constellation Skill Tree */}
      <div className="cozy-card">
        <div className="card-header">
          <div>
            <div className="card-title">Canopy Constellation</div>
            <p className="card-sub">
              Spend Starlight Seeds ({formatNumber(state.starlightSeeds)} available)
            </p>
          </div>
        </div>

        <div className="constellation-sky" role="group" aria-label="Constellation skill tree">
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}
            aria-hidden="true"
          >
            {CONSTELLATION_NODES.map((n) => {
              if (!n.requiresId) return null;
              const parent = CONSTELLATION_NODES.find((p) => p.id === n.requiresId);
              if (!parent) return null;
              const lit = (state.constellationRanks[n.id] ?? 0) > 0;
              return (
                <line
                  key={`${parent.id}-${n.id}`}
                  x1={parent.pos.x}
                  y1={parent.pos.y}
                  x2={n.pos.x}
                  y2={n.pos.y}
                  stroke={lit ? '#c4a5e8' : '#33426e'}
                  strokeWidth={lit ? 1.2 : 0.7}
                />
              );
            })}
          </svg>

          {CONSTELLATION_NODES.map((node) => {
            const rank = state.constellationRanks[node.id] ?? 0;
            const isLit = rank > 0;
            const isSelected = node.id === selectedNode.id;
            return (
              <button
                key={node.id}
                type="button"
                className={`star-node-btn ${isLit ? 'lit' : ''}`}
                aria-label={`${node.name} rank ${rank} of ${node.maxRank}`}
                onClick={() => setSelectedNodeId(node.id)}
                style={{
                  left: `${node.pos.x}%`,
                  top: `${node.pos.y}%`,
                  outline: isSelected ? '2px solid var(--accent-amber)' : undefined,
                }}
              >
                <Star size={14} aria-hidden="true" />
                <span className="tabular">{rank}</span>
              </button>
            );
          })}
        </div>

        <div className="card-header" style={{ paddingTop: 4 }}>
          <div>
            <div className="card-title" style={{ fontSize: '0.96rem' }}>
              {selectedNode.name} ({selRank}/{selectedNode.maxRank})
            </div>
            <p className="card-sub">{selectedNode.description}</p>
            {!selPrereqMet && (
              <p className="card-sub" style={{ color: 'var(--accent-amber)' }}>
                Requires prior connected star rank 1+
              </p>
            )}
          </div>
          <button
            type="button"
            className="btn-plum"
            disabled={
              !selPrereqMet ||
              selRank >= selectedNode.maxRank ||
              state.starlightSeeds < selCost
            }
            onClick={() => onBuyConstellation(selectedNode.id)}
          >
            <Sparkles size={14} aria-hidden="true" />
            <span className="tabular">
              {selRank >= selectedNode.maxRank ? 'Maxed' : `${selCost} Seeds`}
            </span>
          </button>
        </div>
      </div>

      {/* Tier 2 Prestige: Seasonal Biome Cycle */}
      <div className="cozy-card">
        <div className="card-header">
          <div>
            <div className="card-title">
              <Leaf size={15} aria-hidden="true" style={{ marginRight: 6, verticalAlign: 'middle' }} />
              {currentSeason.name}
            </div>
            <p className="card-sub">
              {currentSeason.subtitle} • {state.celestialRelics} Celestial Relics (×
              {Math.pow(1.35, state.celestialRelics).toFixed(2)})
            </p>
          </div>
          <button
            type="button"
            className="btn-amber"
            disabled={seasonRelics <= 0}
            onClick={onOpenSeasonModal}
          >
            <span className="tabular">
              {seasonRelics > 0 ? `Turn Season (+${seasonRelics} Relics)` : '40 Seeds & Counter'}
            </span>
          </button>
        </div>
      </div>

      {/* Ethical Supporter Shop */}
      <div className="cozy-card">
        <div className="card-header">
          <div>
            <div className="card-title">Ethical Forest Guild Shop</div>
            <p className="card-sub">
              Zero forced ads ever. 100% of game content is earnable free.
            </p>
          </div>
          <button type="button" onClick={onRestorePurchases}>
            <ShieldCheck size={14} aria-hidden="true" />
            <span>Restore</span>
          </button>
        </div>

        <div className="ledger-list">
          <div className="ledger-row">
            <div className="card-header">
              <div>
                <div className="card-title" style={{ fontSize: '0.94rem' }}>
                  Moss &amp; Kettle Supporter Pass
                </div>
                <p className="card-sub">
                  Skip all rewarded ad waits forever (instant 2x Harvest, Surge &amp; Charms) + 15% glow
                  + 20 Charms.
                </p>
              </div>
              <button
                type="button"
                className="btn-amber"
                disabled={state.iap.supporterPass}
                onClick={() => onBuySku('supporterPass')}
              >
                <span>{state.iap.supporterPass ? 'Owned' : '$3.99'}</span>
              </button>
            </div>
          </div>

          <div className="ledger-row">
            <div className="card-header">
              <div>
                <div className="card-title" style={{ fontSize: '0.92rem' }}>
                  Starter Satchel
                </div>
                <p className="card-sub">120 Charms + Gilded Acorn Crown + 2h Instant Brew.</p>
              </div>
              <button
                type="button"
                className="btn-primary"
                disabled={state.iap.starterSatchel}
                onClick={() => onBuySku('starterSatchel')}
              >
                <span>{state.iap.starterSatchel ? 'Owned' : '$1.99'}</span>
              </button>
            </div>
          </div>

          <div className="ledger-row">
            <div className="card-header">
              <div>
                <div className="card-title" style={{ fontSize: '0.92rem' }}>
                  Tailor&apos;s Trunk
                </div>
                <p className="card-sub">220 Charms + Witch Hat, Firefly Crown &amp; Apron.</p>
              </div>
              <button
                type="button"
                className="btn-plum"
                disabled={state.iap.tailorTrunk}
                onClick={() => onBuySku('tailorTrunk')}
              >
                <span>{state.iap.tailorTrunk ? 'Owned' : '$2.99'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
