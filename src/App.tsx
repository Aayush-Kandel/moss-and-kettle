import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  ChevronDown,
  ChevronUp,
  CloudRain,
  Coffee,
  Droplets,
  Flame,
  Flower2,
  Settings,
  Sparkles,
  Trees,
  Users,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { audioEngine } from './audio/CozyAudioEngine';
import { DioramaScene } from './diorama/DioramaScene';
import { APP_CONFIG } from './config/storeConfig';
import { STATIONS, WEATHER_MODES } from './engine/catalog';
import {
  computePendingSeeds,
  formatDuration,
  formatNumber,
} from './engine/formulas';
import {
  computeSafeElapsedSeconds,
  parseSaveEnvelope,
  readLocalSave,
  serializeSaveEnvelope,
  writeLocalSave,
} from './engine/saveManager';
import {
  activateLanternSurge,
  applyOfflineProgress,
  applySupporterOrBundleGrant,
  assignCritter,
  buyConstellationNode,
  buyHat,
  buyProp,
  buyStation,
  claimDailyGift,
  consultSkyChimes,
  createInitialState,
  equipHat,
  getProductionBreakdown,
  getSeedGainMultiplier,
  performLanternRelease,
  performSeasonalCycle,
  petCritter,
  purchaseMarketOffer,
  recruitCritter,
  serveActiveTraveler,
  tapMote,
  tickSimulation,
  unlockOrSelectTea,
  upgradeReservoir,
} from './engine/simulation';
import type {
  BuyMode,
  GameState,
  OfflineSummary,
  SettingsState,
  StationId,
} from './engine/types';
import { nativeBridge } from './platform/nativeBridge';
import {
  OfflineModal,
  PrestigeModal,
  SeasonModal,
  SettingsModal,
  TravelerModal,
} from './ui/Modals';
import { AlmanacTab } from './ui/tabs/AlmanacTab';
import { BrewTab } from './ui/tabs/BrewTab';
import { CanopyTab } from './ui/tabs/CanopyTab';
import { CrittersTab } from './ui/tabs/CrittersTab';
import { MenuTab } from './ui/tabs/MenuTab';

type NavTab = 'brew' | 'menu' | 'critters' | 'almanac' | 'canopy';

const TIER_PILLS = [
  { tier: 3, label: 'Pavilion' },
  { tier: 2, label: 'Loft' },
  { tier: 1, label: 'Hearth' },
  { tier: 0, label: 'Roots' },
];

export function App() {
  const [state, setState] = useState<GameState>(() => {
    const existing = readLocalSave();
    return existing ?? createInitialState();
  });
  const [now, setNow] = useState(() => Date.now());
  const [activeTab, setActiveTab] = useState<NavTab>('brew');
  const [drawerOpen, setDrawerOpen] = useState(true);
  const [activeTierFocus, setActiveTierFocus] = useState(0);
  const [offlineSummary, setOfflineSummary] = useState<OfflineSummary | null>(null);
  const [pendingOfflineState, setPendingOfflineState] = useState<GameState | null>(null);
  const [travelerModalOpen, setTravelerModalOpen] = useState(false);
  const [prestigeModalOpen, setPrestigeModalOpen] = useState(false);
  const [seasonModalOpen, setSeasonModalOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const stageHostRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<DioramaScene | null>(null);
  const stateRef = useRef<GameState>(state);
  stateRef.current = state;

  const toastTimerRef = useRef<number | null>(null);
  const notify = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  const persistNow = useCallback(async (targetState: GameState) => {
    const mono = await nativeBridge.getMonotonicElapsedMs();
    const encoded = writeLocalSave(targetState, Date.now(), mono ?? 0);
    await nativeBridge.backupSaveToPreferences(encoded);
  }, []);

  // Reconcile offline progress on initial mount & app resume
  const processOfflineResume = useCallback(
    async (baseState: GameState) => {
      const currentWall = Date.now();
      const mono = await nativeBridge.getMonotonicElapsedMs();
      const safeSec = computeSafeElapsedSeconds(
        baseState.lastSavedAt,
        currentWall,
        baseState.lastMonotonicMs,
        mono
      );
      const { state: updated, summary } = applyOfflineProgress(
        baseState,
        safeSec,
        currentWall
      );
      if (summary) {
        setPendingOfflineState(updated);
        setOfflineSummary(summary);
      } else {
        setState(updated);
      }
    },
    []
  );

  // Initial mount: recover from native Preferences if localStorage was wiped, check offline, init PixiJS
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      let bootState = stateRef.current;
      if (!readLocalSave()) {
        const prefRaw = await nativeBridge.readSaveFromPreferences();
        const recovered = parseSaveEnvelope(prefRaw);
        if (recovered && !cancelled) {
          bootState = recovered;
          setState(recovered);
        }
      }
      if (!cancelled) {
        await processOfflineResume(bootState);
        window.setTimeout(() => {
          void nativeBridge.initAdMobIfNeeded();
          void nativeBridge.signInPlayGames();
        }, 2500);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [processOfflineResume]);

  // Mount PixiJS DioramaScene once
  useEffect(() => {
    const host = stageHostRef.current;
    if (!host) return;

    const scene = new DioramaScene(host, {
      onTapMote: (isGolden, sx, sy) => {
        audioEngine.unlock();
        const cur = stateRef.current;
        const res = tapMote(cur, isGolden, Date.now());
        setState(res.state);
        audioEngine.playMoteChime(res.newFeverCount, isGolden);
        void nativeBridge.triggerHaptic(
          isGolden ? 'medium' : 'light',
          cur.settings.hapticsEnabled
        );
        scene.showDropPopup(sx, sy, res.dropsGained, isGolden);
        if (res.charmsGained > 0) {
          notify(`Golden Firefly! +${res.charmsGained} Dew-Charms`);
        }
      },
      onPetCritter: (critterId, sx, sy) => {
        audioEngine.unlock();
        const cur = stateRef.current;
        const res = petCritter(cur, critterId, Date.now());
        if (!res.petted) return;
        setState(res.state);
        audioEngine.playCritterChirp();
        void nativeBridge.triggerHaptic('light', cur.settings.hapticsEnabled);
        scene.showDropPopup(sx, sy, res.dropsGained, false);
        if (res.charmDropped) {
          notify('Cozy bond reward! +1 Dew-Charm');
        }
      },
      onSelectStation: (stationId) => {
        audioEngine.unlock();
        const stDef = STATIONS.find((s) => s.id === stationId);
        if (stDef) setActiveTierFocus(stDef.tierIndex);
        setActiveTab('brew');
        setDrawerOpen(true);
      },
      onTapTraveler: () => {
        audioEngine.unlock();
        setTravelerModalOpen(true);
      },
    });

    sceneRef.current = scene;
    void scene.init(stateRef.current).then(() => {
      scene.focusTier(0, true);
    });

    return () => {
      scene.destroy();
      sceneRef.current = null;
    };
  }, [notify]);

  // Keep PixiJS scene & audio engine synced only when structural properties change (avoid 60Hz/5Hz overhead)
  const structuralSyncKey = useMemo(() => {
    const propsKey = state.unlockedProps.join(',');
    const stationsKey = Object.entries(state.stations)
      .map(([k, v]) => `${k}:${v.unlocked ? 1 : 0}:${Math.floor(v.level / 25)}`)
      .join('|');
    const crittersKey = Object.entries(state.critters)
      .filter(([, v]) => v.recruited)
      .map(([k, v]) => `${k}:${v.assignedStation ?? ''}:${v.equippedHatId ?? ''}`)
      .join('|');
    return `${state.seasonId}|${state.weatherId}|${state.activeTraveler?.travelerId ?? ''}|${propsKey}|${stationsKey}|${crittersKey}|${state.settings.reducedMotion}`;
  }, [state]);

  useEffect(() => {
    sceneRef.current?.syncState(stateRef.current);
  }, [structuralSyncKey]);

  useEffect(() => {
    sceneRef.current?.setDrawerOpen(drawerOpen, activeTierFocus);
  }, [drawerOpen]);

  useEffect(() => {
    audioEngine.updateSettings(state.settings);
  }, [state.settings]);

  useEffect(() => {
    audioEngine.setWorldMood(state.weatherId, state.feverCount);
  }, [state.weatherId, state.feverCount]);

  // Main 350ms simulation loop + 10s autosave
  useEffect(() => {
    let lastTick = Date.now();
    let saveAccum = 0;

    const id = window.setInterval(() => {
      const current = Date.now();
      const dt = (current - lastTick) / 1000;
      lastTick = current;
      setNow(current);

      const res = tickSimulation(stateRef.current, dt, current);
      if (res.newTravelerArrived) {
        audioEngine.playTravelerBell();
        notify('A Night Traveler arrived at Briarwick Counter!');
      }
      if (res.weatherShifted) {
        notify(`Sky shifted to ${WEATHER_MODES[res.state.weatherId].name}`);
      }
      for (const achId of res.unlockedAchievements) {
        void nativeBridge.unlockPlayAchievement(achId);
        notify('Trophy Unlocked in Almanac!');
      }
      setState(res.state);

      saveAccum += dt;
      if (saveAccum >= 10) {
        saveAccum = 0;
        void persistNow(res.state);
      }
    }, 350);

    return () => window.clearInterval(id);
  }, [notify, persistNow]);

  // Native Android lifecycle & back button
  useEffect(() => {
    return nativeBridge.subscribeLifecycle(
      () => {
        audioEngine.setBackgroundPaused(true);
        void persistNow(stateRef.current);
      },
      () => {
        audioEngine.setBackgroundPaused(false);
        void processOfflineResume(stateRef.current);
      },
      () => {
        if (settingsOpen) setSettingsOpen(false);
        else if (travelerModalOpen) setTravelerModalOpen(false);
        else if (prestigeModalOpen) setPrestigeModalOpen(false);
        else if (seasonModalOpen) setSeasonModalOpen(false);
        else if (drawerOpen) setDrawerOpen(false);
      }
    );
  }, [
    drawerOpen,
    persistNow,
    prestigeModalOpen,
    processOfflineResume,
    seasonModalOpen,
    settingsOpen,
    travelerModalOpen,
  ]);

  const breakdown = useMemo(() => getProductionBreakdown(state, now), [state, now]);
  const pendingSeeds = useMemo(
    () => computePendingSeeds(state, getSeedGainMultiplier(state)),
    [state]
  );

  const surgeRemainingSec = Math.max(
    0,
    Math.ceil((state.lanternSurgeExpiresAt - now) / 1000)
  );
  const isMuted =
    state.settings.musicVolume <= 0.01 &&
    state.settings.ambienceVolume <= 0.01 &&
    state.settings.sfxVolume <= 0.01;

  const handleToggleMute = () => {
    audioEngine.unlock();
    if (isMuted) {
      setState((s) => ({
        ...s,
        settings: { ...s.settings, musicVolume: 0.55, ambienceVolume: 0.7, sfxVolume: 0.75 },
      }));
    } else {
      setState((s) => ({
        ...s,
        settings: { ...s.settings, musicVolume: 0, ambienceVolume: 0, sfxVolume: 0 },
      }));
    }
  };

  const handleBuyStation = (id: StationId) => {
    audioEngine.unlock();
    const res = buyStation(state, id);
    if (res.bought <= 0) return;
    setState(res.state);
    sceneRef.current?.pulseStation(id);
    if (res.hitMilestone || res.unlockedNewStation) {
      audioEngine.playMilestoneSparkle();
      void nativeBridge.triggerHaptic('medium', state.settings.hapticsEnabled);
    } else {
      audioEngine.playUpgradeWood();
      void nativeBridge.triggerHaptic('light', state.settings.hapticsEnabled);
    }
    if (res.unlockedNewStation) {
      const def = STATIONS.find((s) => s.id === id);
      if (def) {
        setActiveTierFocus(def.tierIndex);
        sceneRef.current?.focusTier(def.tierIndex, drawerOpen);
      }
    }
  };

  const handleTriggerSurge = async () => {
    audioEngine.unlock();
    if (state.iap.supporterPass) {
      setState((s) => activateLanternSurge(s, Date.now()));
      audioEngine.playMilestoneSparkle();
      notify('Supporter Surge activated: 2.5x production for 20m!');
      return;
    }
    const res = await nativeBridge.showRewardedAd();
    if (res.rewarded) {
      setState((s) => activateLanternSurge(s, Date.now()));
      audioEngine.playMilestoneSparkle();
      notify('Lantern Surge active: 2.5x production for 20m!');
    } else if (res.reason) {
      notify(res.reason);
    }
  };

  const handleWatchCharmAd = async () => {
    audioEngine.unlock();
    if (state.iap.supporterPass) {
      setState((s) => ({ ...s, dewCharms: s.dewCharms + 5 }));
      audioEngine.playMilestoneSparkle();
      notify('Supporter bonus: +5 Dew-Charms!');
      return;
    }
    const res = await nativeBridge.showRewardedAd();
    if (res.rewarded) {
      setState((s) => ({ ...s, dewCharms: s.dewCharms + 5 }));
      audioEngine.playMilestoneSparkle();
      notify('+5 Dew-Charms collected!');
    } else if (res.reason) {
      notify(res.reason);
    }
  };

  const handleServeTraveler = () => {
    audioEngine.unlock();
    const res = serveActiveTraveler(state, Date.now());
    if (!res.served) return;
    setState(res.state);
    setTravelerModalOpen(false);
    audioEngine.playMilestoneSparkle();
    void nativeBridge.triggerHaptic('success', state.settings.hapticsEnabled);
    notify(
      `Served traveler! +${formatNumber(res.dropsGained)} Drops & +${res.charmsGained} Charms`
    );
  };

  const handleConfirmPrestige = () => {
    audioEngine.unlock();
    const res = performLanternRelease(state, Date.now());
    if (res.seedsGained <= 0) return;
    setState(res.state);
    setPrestigeModalOpen(false);
    setDrawerOpen(false);
    sceneRef.current?.triggerLanternCeremony();
    audioEngine.playLanternAscension();
    void nativeBridge.triggerHaptic('success', state.settings.hapticsEnabled);
    void persistNow(res.state);
    notify(`Sky-Lanterns soared! +${res.seedsGained} Starlight Seeds`);
  };

  const handleConfirmSeason = () => {
    audioEngine.unlock();
    const res = performSeasonalCycle(state, Date.now());
    if (res.relicsGained <= 0) return;
    setState(res.state);
    setSeasonModalOpen(false);
    sceneRef.current?.triggerLanternCeremony();
    audioEngine.playLanternAscension();
    void nativeBridge.triggerHaptic('success', state.settings.hapticsEnabled);
    void persistNow(res.state);
    notify(`New Season turned! +${res.relicsGained} Celestial Relics`);
  };

  const handleBuySku = async (
    skuKey: 'supporterPass' | 'starterSatchel' | 'tailorTrunk'
  ) => {
    audioEngine.unlock();
    const skuId = APP_CONFIG.skus[skuKey];
    const res = await nativeBridge.purchaseSku(skuId);
    if (res.purchased) {
      setState((s) => applySupporterOrBundleGrant(s, skuKey, Date.now()));
      audioEngine.playMilestoneSparkle();
    }
    notify(res.message);
  };

  const handleRestorePurchases = async () => {
    const owned = await nativeBridge.restorePurchases();
    let updated = state;
    if (owned.includes(APP_CONFIG.skus.supporterPass)) {
      updated = applySupporterOrBundleGrant(updated, 'supporterPass');
    }
    if (owned.includes(APP_CONFIG.skus.starterSatchel)) {
      updated = applySupporterOrBundleGrant(updated, 'starterSatchel');
    }
    if (owned.includes(APP_CONFIG.skus.tailorTrunk)) {
      updated = applySupporterOrBundleGrant(updated, 'tailorTrunk');
    }
    setState(updated);
    notify(owned.length > 0 ? 'Purchases restored!' : 'No prior Play purchases found.');
  };

  const handleUpdateSettings = (partial: Partial<SettingsState>) => {
    setState((s) => ({
      ...s,
      settings: { ...s.settings, ...partial },
    }));
  };

  const weatherInfo = WEATHER_MODES[state.weatherId];
  const anyUpgradeAffordable = STATIONS.some((s) => {
    const st = state.stations[s.id];
    return !st.unlocked && state.moonDrops >= s.baseCost;
  });

  return (
    <div className="app-shell" onPointerDown={() => audioEngine.unlock()}>
      {/* Live PixiJS Painterly World-Tree Diorama */}
      <div
        ref={stageHostRef}
        className="diorama-stage"
        aria-label="Moonlit Forest World-Tree interactive diorama"
      />

      {toast && (
        <div className="toast-banner" role="status" aria-live="polite">
          {toast}
        </div>
      )}

      {/* Top Safe-Area HUD */}
      <header className="top-hud">
        <div className="currency-bar">
          <div className="currency-group">
            <div className="currency-pill">
              <Droplets size={18} style={{ color: 'var(--accent-dew)' }} aria-hidden="true" />
              <div>
                <div className="currency-value tabular">{formatNumber(state.moonDrops)}</div>
                <div className="currency-sub tabular">
                  {formatNumber(breakdown.totalPerSecond)}/s
                </div>
              </div>
            </div>

            <div className="currency-pill">
              <Sparkles size={16} style={{ color: 'var(--accent-plum)' }} aria-hidden="true" />
              <div>
                <div className="currency-value tabular">
                  {formatNumber(state.starlightSeeds)}
                </div>
                <div className="currency-sub">Seeds</div>
              </div>
            </div>

            <div className="currency-pill">
              <Flower2 size={16} style={{ color: 'var(--accent-amber)' }} aria-hidden="true" />
              <div>
                <div className="currency-value tabular">{formatNumber(state.dewCharms)}</div>
                <div className="currency-sub">Charms</div>
              </div>
            </div>
          </div>

          <div className="hud-actions">
            <button
              type="button"
              className="icon-btn"
              aria-label={isMuted ? 'Unmute audio' : 'Mute audio'}
              onClick={handleToggleMute}
            >
              {isMuted ? (
                <VolumeX size={18} aria-hidden="true" />
              ) : (
                <Volume2 size={18} aria-hidden="true" />
              )}
            </button>
            <button
              type="button"
              className="icon-btn"
              aria-label="Settings and Saves"
              onClick={() => setSettingsOpen(true)}
            >
              <Settings size={18} aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="mood-ribbon">
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="mood-chip"
              style={{ minBlockSize: 34, minInlineSize: 0 }}
              onClick={() => {
                setActiveTab('menu');
                setDrawerOpen(true);
              }}
            >
              <CloudRain size={14} style={{ color: 'var(--accent-dew)' }} aria-hidden="true" />
              <span>{weatherInfo.name}</span>
            </button>

            <button
              type="button"
              className={`mood-chip ${
                breakdown.harmonicMultiplier >= 1.5 ? 'active-glow' : ''
              }`}
              style={{ minBlockSize: 34, minInlineSize: 0 }}
              onClick={() => {
                setActiveTab('menu');
                setDrawerOpen(true);
              }}
            >
              <span>Harmony {breakdown.harmonicMultiplier.toFixed(2)}x</span>
            </button>

            {state.feverCount > 0 && now <= state.feverExpiresAt && (
              <div className="mood-chip active-glow tabular">
                <Zap size={13} aria-hidden="true" />
                <span>
                  Fever {state.feverCount}x ({breakdown.feverMultiplier.toFixed(1)}x)
                </span>
              </div>
            )}
          </div>

          <button
            type="button"
            className={`floating-cta ${surgeRemainingSec > 0 ? 'dew' : 'amber'}`}
            style={{ minBlockSize: 34, padding: '4px 11px', fontSize: '0.76rem' }}
            onClick={handleTriggerSurge}
          >
            <Sparkles size={13} aria-hidden="true" />
            <span className="tabular">
              {surgeRemainingSec > 0
                ? `2.5x (${formatDuration(surgeRemainingSec)})`
                : state.iap.supporterPass
                ? 'Free 2.5x'
                : '2.5x Surge'}
            </span>
          </button>
        </div>
      </header>

      {/* Stage Floating Controls (Right-Edge Tier Jumper & Quick Events) */}
      <div className="stage-overlay-row">
        <div className="stage-cta-row">
          {state.activeTraveler && (
            <button
              type="button"
              className="floating-cta amber"
              onClick={() => setTravelerModalOpen(true)}
            >
              <Coffee size={14} aria-hidden="true" />
              <span>Serve Traveler!</span>
            </button>
          )}
          {pendingSeeds > 0 && (
            <button
              type="button"
              className="floating-cta plum"
              onClick={() => setPrestigeModalOpen(true)}
            >
              <Flame size={14} aria-hidden="true" />
              <span className="tabular">Release +{pendingSeeds}</span>
            </button>
          )}
        </div>

        <div className="stage-overlay-col" style={{ alignItems: 'flex-end' }}>
          <nav className="tier-rail" aria-label="Jump to World-Tree floor">
            {TIER_PILLS.map((p) => (
              <button
                key={p.tier}
                type="button"
                className={`tier-dot-btn ${activeTierFocus === p.tier ? 'active' : ''}`}
                onClick={() => {
                  setActiveTierFocus(p.tier);
                  sceneRef.current?.focusTier(p.tier, drawerOpen);
                }}
              >
                {p.label}
              </button>
            ))}
          </nav>
        </div>
      </div>

      {/* Collapsible Bottom Thumb Drawer & 5-Tab Bar */}
      <section className="bottom-dock" aria-label="Apothecary Controls">
        <div className="drawer-handle-row">
          <button
            type="button"
            className="drawer-peek-btn"
            aria-expanded={drawerOpen}
            onClick={() => setDrawerOpen((v) => !v)}
          >
            {drawerOpen ? (
              <>
                <ChevronDown size={16} aria-hidden="true" />
                <span>Hide Drawer to Watch Clearing</span>
              </>
            ) : (
              <>
                <ChevronUp size={16} aria-hidden="true" />
                <span>Open Apothecary Controls</span>
              </>
            )}
          </button>
        </div>

        <div className={`drawer-body ${drawerOpen ? '' : 'collapsed'}`}>
          {activeTab === 'brew' && (
            <BrewTab
              state={state}
              breakdown={breakdown}
              onChangeBuyMode={(buyMode: BuyMode) =>
                handleUpdateSettings({ buyMode })
              }
              onBuyStation={handleBuyStation}
              onFocusTier={(tier) => {
                setActiveTierFocus(tier);
                sceneRef.current?.focusTier(tier, drawerOpen);
              }}
            />
          )}

          {activeTab === 'menu' && (
            <MenuTab
              state={state}
              breakdown={breakdown}
              now={now}
              onSelectTea={(teaId) => {
                audioEngine.playUpgradeWood();
                setState((s) => unlockOrSelectTea(s, teaId));
              }}
              onUpgradeReservoir={() => {
                audioEngine.playMilestoneSparkle();
                setState((s) => upgradeReservoir(s));
              }}
              onConsultSkyChimes={() => {
                const res = consultSkyChimes(state, Date.now());
                if (res.shifted) {
                  setState(res.state);
                  audioEngine.playTravelerBell();
                  notify(`Sky shifted to ${WEATHER_MODES[res.state.weatherId].name}`);
                }
              }}
            />
          )}

          {activeTab === 'critters' && (
            <CrittersTab
              state={state}
              now={now}
              onRecruit={(id) => {
                audioEngine.playMilestoneSparkle();
                setState((s) => recruitCritter(s, id));
              }}
              onAssign={(cid, sid) => {
                audioEngine.playUpgradeWood();
                setState((s) => assignCritter(s, cid, sid));
              }}
              onEquipHat={(cid, hid) => {
                audioEngine.playUpgradeWood();
                setState((s) => equipHat(s, cid, hid));
              }}
              onPet={(cid) => {
                const res = petCritter(state, cid, Date.now());
                if (res.petted) {
                  setState(res.state);
                  audioEngine.playCritterChirp();
                  notify(`Petted friend! +${formatNumber(res.dropsGained)} Drops`);
                }
              }}
            />
          )}

          {activeTab === 'almanac' && (
            <AlmanacTab
              state={state}
              now={now}
              onClaimDailyGift={() => {
                audioEngine.playMilestoneSparkle();
                setState((s) => claimDailyGift(s, Date.now()));
                notify('+4 Dew-Charms tucked into your satchel!');
              }}
              onWatchCharmAd={handleWatchCharmAd}
              onBuyMarketOffer={(oid) => {
                const res = purchaseMarketOffer(state, oid, Date.now());
                if (res.bought) {
                  setState(res.state);
                  audioEngine.playMilestoneSparkle();
                }
                notify(res.message);
              }}
              onBuyProp={(pid) => {
                audioEngine.playMilestoneSparkle();
                setState((s) => buyProp(s, pid));
                notify('Placed cozy prop in your clearing!');
              }}
              onBuyHat={(hid) => {
                audioEngine.playMilestoneSparkle();
                setState((s) => buyHat(s, hid));
                notify('Added new hat to Critter Wardrobe!');
              }}
            />
          )}

          {activeTab === 'canopy' && (
            <CanopyTab
              state={state}
              onOpenPrestigeModal={() => setPrestigeModalOpen(true)}
              onOpenSeasonModal={() => setSeasonModalOpen(true)}
              onBuyConstellation={(nid) => {
                audioEngine.playMilestoneSparkle();
                setState((s) => buyConstellationNode(s, nid));
              }}
              onBuySku={handleBuySku}
              onRestorePurchases={handleRestorePurchases}
            />
          )}
        </div>

        <nav className="bottom-nav" aria-label="Main sections">
          {(
            [
              ['brew', 'Brew', Trees, anyUpgradeAffordable],
              ['menu', 'Menu', Coffee, breakdown.bottleneckStage !== null],
              ['critters', 'Critters', Users, false],
              ['almanac', 'Almanac', BookOpen, false],
              ['canopy', 'Canopy', Sparkles, pendingSeeds > 0],
            ] as const
          ).map(([id, label, Icon, hasBadge]) => (
            <button
              key={id}
              type="button"
              className={`nav-tab ${activeTab === id ? 'active' : ''}`}
              onClick={() => {
                setActiveTab(id);
                setDrawerOpen(true);
              }}
            >
              {hasBadge && <span className="nav-badge" aria-hidden="true" />}
              <Icon size={20} aria-hidden="true" />
              <span>{label}</span>
            </button>
          ))}
        </nav>
      </section>

      {/* Modals */}
      <OfflineModal
        summary={offlineSummary}
        supporterPass={state.iap.supporterPass}
        onClaimNormal={() => {
          if (pendingOfflineState) setState(pendingOfflineState);
          setPendingOfflineState(null);
          setOfflineSummary(null);
        }}
        onClaimDouble={async () => {
          if (!offlineSummary || !pendingOfflineState) return;
          if (!pendingOfflineState.iap.supporterPass) {
            const ad = await nativeBridge.showRewardedAd();
            if (!ad.rewarded) {
              notify(ad.reason ?? 'Ad unavailable — collecting regular brew.');
              setState(pendingOfflineState);
              setPendingOfflineState(null);
              setOfflineSummary(null);
              return;
            }
          }
          const extra = offlineSummary.dropsEarned;
          setState({
            ...pendingOfflineState,
            moonDrops: pendingOfflineState.moonDrops + extra,
            runEarnings: pendingOfflineState.runEarnings + extra,
            lifetimeEarnings: pendingOfflineState.lifetimeEarnings + extra,
          });
          audioEngine.playMilestoneSparkle();
          notify(`2x Offline Harvest collected! +${formatNumber(extra * 2)}`);
          setPendingOfflineState(null);
          setOfflineSummary(null);
        }}
      />

      <TravelerModal
        state={state}
        open={travelerModalOpen}
        onClose={() => setTravelerModalOpen(false)}
        onServe={handleServeTraveler}
      />

      <PrestigeModal
        state={state}
        open={prestigeModalOpen}
        onClose={() => setPrestigeModalOpen(false)}
        onConfirm={handleConfirmPrestige}
      />

      <SeasonModal
        state={state}
        open={seasonModalOpen}
        onClose={() => setSeasonModalOpen(false)}
        onConfirm={handleConfirmSeason}
      />

      <SettingsModal
        state={state}
        open={settingsOpen}
        isNative={nativeBridge.isNative()}
        onClose={() => setSettingsOpen(false)}
        onUpdateSettings={handleUpdateSettings}
        onImportState={(imported) => {
          setState(imported);
          void persistNow(imported);
          notify('Forest Save restored!');
        }}
        onCloudSave={async () => {
          const encoded = serializeSaveEnvelope(state);
          const ok = await nativeBridge.uploadCloudSnapshot(
            encoded,
            `Canopy Prestige ${state.prestigeCount} • ${formatNumber(state.lifetimeEarnings)} Drops`
          );
          notify(
            ok
              ? 'Saved snapshot to Google Play Cloud!'
              : 'Play Games sign-in required in Play Console release.'
          );
        }}
        onCloudLoad={async () => {
          const raw = await nativeBridge.downloadCloudSnapshot();
          const parsed = parseSaveEnvelope(raw);
          if (parsed) {
            setState(parsed);
            void persistNow(parsed);
            notify('Loaded save from Google Play Cloud!');
          } else {
            notify('No Play Cloud snapshot found yet.');
          }
        }}
        onNotify={notify}
      />
    </div>
  );
}
export default App;
