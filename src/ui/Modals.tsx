import { useState } from 'react';
import {
  CloudDownload,
  CloudUpload,
  Copy,
  Flame,
  Leaf,
  Sparkles,
  Tv,
  Upload,
} from 'lucide-react';
import { getTravelerThumbUrl } from '../diorama/painterlyCanvas';
import { SEASON_ORDER, SEASONS, TEAS, TRAVELERS } from '../engine/catalog';
import {
  computePendingSeeds,
  computeSeasonRelicReward,
  formatDuration,
  formatNumber,
} from '../engine/formulas';
import { exportLanternCode, importLanternCode } from '../engine/saveManager';
import { getSeedGainMultiplier } from '../engine/simulation';
import type { GameState, OfflineSummary, SettingsState } from '../engine/types';
import { CozyDialog } from './CozyDialog';
import { PainterlyThumb } from './PainterlyThumb';

interface OfflineModalProps {
  summary: OfflineSummary | null;
  supporterPass: boolean;
  onClaimNormal: () => void;
  onClaimDouble: () => void;
}

export function OfflineModal({
  summary,
  supporterPass,
  onClaimNormal,
  onClaimDouble,
}: OfflineModalProps) {
  return (
    <CozyDialog
      open={Boolean(summary)}
      title="While the Lanterns Burned..."
      onClose={onClaimNormal}
    >
      {summary && (
        <>
          <p className="card-sub">
            You were away for{' '}
            <strong style={{ color: 'var(--ink-parchment)' }}>
              {formatDuration(summary.elapsedSeconds)}
            </strong>{' '}
            (Moon-Reservoir stored {formatDuration(summary.cappedSeconds)} of{' '}
            {summary.capHours}h capacity{summary.wasCapped ? ' — Reservoir Full!' : ''}).
          </p>

          <div className="cozy-card highlight">
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span className="card-sub">Moon-Drops Brewed</span>
              <strong className="tabular" style={{ color: 'var(--accent-dew)' }}>
                +{formatNumber(summary.dropsEarned)}
              </strong>
            </div>
            {summary.travelersVisited > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span className="card-sub">Night Travelers Served</span>
                <strong className="tabular" style={{ color: 'var(--accent-amber)' }}>
                  {summary.travelersVisited} (+{summary.charmsFound} Charms)
                </strong>
              </div>
            )}
            {summary.newPostcards.length > 0 && (
              <p className="card-sub" style={{ color: 'var(--accent-plum)' }}>
                New Postcards collected in your Almanac!
              </p>
            )}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <button type="button" className="btn-amber" onClick={onClaimDouble}>
              <Tv size={16} aria-hidden="true" />
              <span className="tabular">
                {supporterPass
                  ? `Supporter 2x Collect (+${formatNumber(summary.dropsEarned * 2)})`
                  : `Double Harvest (+${formatNumber(summary.dropsEarned * 2)})`}
              </span>
            </button>
            <button type="button" onClick={onClaimNormal}>
              <span className="tabular">Collect +{formatNumber(summary.dropsEarned)}</span>
            </button>
          </div>
        </>
      )}
    </CozyDialog>
  );
}

interface TravelerModalProps {
  state: GameState;
  open: boolean;
  onClose: () => void;
  onServe: () => void;
}

export function TravelerModal({ state, open, onClose, onServe }: TravelerModalProps) {
  const active = state.activeTraveler;
  const traveler = active
    ? TRAVELERS.find((t) => t.id === active.travelerId)
    : undefined;
  const favTea = traveler
    ? TEAS.find((t) => t.id === traveler.favoriteTeaId)
    : undefined;
  const matched = Boolean(traveler && state.selectedTeaId === traveler.favoriteTeaId);

  return (
    <CozyDialog
      open={open && Boolean(traveler)}
      title={traveler ? `${traveler.name}, ${traveler.title}` : 'Night Traveler'}
      onClose={onClose}
    >
      {traveler && (
        <>
          <div className="cozy-card highlight">
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <PainterlyThumb
                src={getTravelerThumbUrl(traveler)}
                alt={`${traveler.name} portrait`}
                size={54}
              />
              <div style={{ minInlineSize: 0 }}>
                <p style={{ fontStyle: 'italic', color: 'var(--ink-parchment)' }}>
                  &ldquo;{traveler.postcardNote}&rdquo;
                </p>
                <p className="card-sub" style={{ marginTop: 4 }}>
                  Craving:{' '}
                  <strong style={{ color: 'var(--accent-amber)' }}>
                    {favTea?.name ?? 'Warm House Tea'}
                  </strong>
                  {matched ? ' — Serving their favorite! (+85% tip)' : ''}
                </p>
              </div>
            </div>
          </div>

          <button type="button" className="btn-primary" onClick={onServe}>
            <Sparkles size={16} aria-hidden="true" />
            <span>Serve Warm Mug (+{traveler.charmReward + (matched ? 1 : 0)} Charms)</span>
          </button>
        </>
      )}
    </CozyDialog>
  );
}

interface PrestigeModalProps {
  state: GameState;
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
}

export function PrestigeModal({
  state,
  open,
  onClose,
  onConfirm,
}: PrestigeModalProps) {
  const seeds = computePendingSeeds(state, getSeedGainMultiplier(state));
  return (
    <CozyDialog open={open} title="Sky-Lantern Release" onClose={onClose}>
      <p className="card-sub">
        Send your glowing lanterns drifting above the canopy to bloom a higher branch.
      </p>
      <div className="cozy-card highlight">
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          <span className="card-sub">Starlight Seeds Earned</span>
          <strong className="tabular" style={{ color: 'var(--accent-plum)' }}>
            +{seeds} Seeds
          </strong>
        </div>
        <p className="card-sub" style={{ marginTop: 4 }}>
          <strong>Resets:</strong> Station levels &amp; current Moon-Drops.
          <br />
          <strong>Keeps Forever:</strong> Critters, Hats, Clearing Props, Almanac Teas,
          Postcards, Dew-Charms &amp; Constellation Stars.
        </p>
      </div>
      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
        <button type="button" onClick={onClose} autoFocus>
          Not Yet
        </button>
        <button
          type="button"
          className="btn-plum"
          disabled={seeds <= 0}
          onClick={onConfirm}
        >
          <Flame size={15} aria-hidden="true" />
          <span>Release Lanterns</span>
        </button>
      </div>
    </CozyDialog>
  );
}

interface SeasonModalProps {
  state: GameState;
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
}

export function SeasonModal({ state, open, onClose, onConfirm }: SeasonModalProps) {
  const relics = computeSeasonRelicReward(state);
  const nextSeasonId =
    SEASON_ORDER[(SEASON_ORDER.indexOf(state.seasonId) + 1) % SEASON_ORDER.length];
  const nextSeason = SEASONS[nextSeasonId];

  return (
    <CozyDialog open={open} title="Turn the Forest Season" onClose={onClose}>
      <p className="card-sub">
        Usher in <strong style={{ color: 'var(--accent-amber)' }}>{nextSeason.name}</strong>{' '}
        — transforming the clearing sky and harvesting Celestial Relics.
      </p>
      <div className="cozy-card highlight">
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          <span className="card-sub">Celestial Relics Earned</span>
          <strong className="tabular" style={{ color: 'var(--accent-amber)' }}>
            +{relics} Relics (1.35x each)
          </strong>
        </div>
        <p className="card-sub" style={{ marginTop: 4 }}>
          Resets Stations &amp; Constellation Stars with a{' '}
          <strong>+{5 * (state.seasonCycleCount + 1)} Seed</strong> head-start. Keeps
          Critters, Hats, Props, Almanac, and Charms.
        </p>
      </div>
      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
        <button type="button" onClick={onClose} autoFocus>
          Stay Here
        </button>
        <button
          type="button"
          className="btn-amber"
          disabled={relics <= 0}
          onClick={onConfirm}
        >
          <Leaf size={15} aria-hidden="true" />
          <span>Begin {nextSeason.name}</span>
        </button>
      </div>
    </CozyDialog>
  );
}

interface SettingsModalProps {
  state: GameState;
  open: boolean;
  isNative: boolean;
  onClose: () => void;
  onUpdateSettings: (partial: Partial<SettingsState>) => void;
  onImportState: (imported: GameState) => void;
  onCloudSave: () => void;
  onCloudLoad: () => void;
  onNotify: (msg: string) => void;
}

export function SettingsModal({
  state,
  open,
  isNative,
  onClose,
  onUpdateSettings,
  onImportState,
  onCloudSave,
  onCloudLoad,
  onNotify,
}: SettingsModalProps) {
  const [importText, setImportText] = useState('');

  const handleCopyCode = async () => {
    const code = exportLanternCode(state);
    try {
      await navigator.clipboard.writeText(code);
      onNotify('Save Lantern Code copied to clipboard!');
    } catch {
      setImportText(code);
      onNotify('Code shown below — copy it manually.');
    }
  };

  const handleImport = () => {
    const parsed = importLanternCode(importText);
    if (!parsed) {
      onNotify('Invalid or corrupted Lantern Code.');
      return;
    }
    onImportState(parsed);
    setImportText('');
    onClose();
  };

  return (
    <CozyDialog open={open} title="Sanctuary Settings & Saves" onClose={onClose}>
      <div className="cozy-card">
        <div className="card-title" style={{ fontSize: '0.94rem' }}>
          Audio &amp; Sensory Comfort
        </div>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: '0.82rem' }}>
          <span>Kalimba Music ({Math.round(state.settings.musicVolume * 100)}%)</span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={state.settings.musicVolume}
            onChange={(e) =>
              onUpdateSettings({ musicVolume: parseFloat(e.target.value) })
            }
          />
        </label>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: '0.82rem' }}>
          <span>Forest Rain ASMR ({Math.round(state.settings.ambienceVolume * 100)}%)</span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={state.settings.ambienceVolume}
            onChange={(e) =>
              onUpdateSettings({ ambienceVolume: parseFloat(e.target.value) })
            }
          />
        </label>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: '0.82rem' }}>
          <span>Chime &amp; Tap SFX ({Math.round(state.settings.sfxVolume * 100)}%)</span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={state.settings.sfxVolume}
            onChange={(e) =>
              onUpdateSettings({ sfxVolume: parseFloat(e.target.value) })
            }
          />
        </label>

        <div className="grid-2" style={{ marginTop: 4 }}>
          <button
            type="button"
            className={state.settings.hapticsEnabled ? 'btn-primary' : ''}
            onClick={() =>
              onUpdateSettings({ hapticsEnabled: !state.settings.hapticsEnabled })
            }
          >
            Haptics: {state.settings.hapticsEnabled ? 'On' : 'Off'}
          </button>
          <button
            type="button"
            className={state.settings.reducedMotion ? 'btn-primary' : ''}
            onClick={() =>
              onUpdateSettings({ reducedMotion: !state.settings.reducedMotion })
            }
          >
            Calm Motion: {state.settings.reducedMotion ? 'On' : 'Off'}
          </button>
        </div>
      </div>

      <div className="cozy-card">
        <div className="card-title" style={{ fontSize: '0.94rem' }}>
          Cloud Backup &amp; Lantern Save Code
        </div>
        {isNative && (
          <div className="grid-2">
            <button type="button" className="btn-primary" onClick={onCloudSave}>
              <CloudUpload size={15} aria-hidden="true" />
              <span>Save to Play Cloud</span>
            </button>
            <button type="button" onClick={onCloudLoad}>
              <CloudDownload size={15} aria-hidden="true" />
              <span>Load Play Cloud</span>
            </button>
          </div>
        )}

        <button type="button" onClick={handleCopyCode}>
          <Copy size={15} aria-hidden="true" />
          <span>Copy Export Save Code</span>
        </button>

        <textarea
          rows={3}
          placeholder="Paste MK1:... Save Lantern Code here to restore..."
          value={importText}
          onChange={(e) => setImportText(e.target.value)}
          aria-label="Import Save Lantern Code"
          style={{
            width: '100%',
            borderRadius: 10,
            padding: 8,
            background: 'var(--bg-canopy-deep)',
            color: 'var(--ink-parchment)',
            border: '1px solid var(--border-lichen)',
            fontFamily: 'monospace',
            fontSize: '0.76rem',
          }}
        />
        <button
          type="button"
          className="btn-amber"
          disabled={!importText.trim()}
          onClick={handleImport}
        >
          <Upload size={15} aria-hidden="true" />
          <span>Restore From Code</span>
        </button>
      </div>
    </CozyDialog>
  );
}
