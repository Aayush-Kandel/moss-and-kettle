import { useState } from 'react';
import { Award, Gift, LampDesk, Mail, Shirt, ShoppingBag, Sparkles, Tv } from 'lucide-react';
import {
  getHatThumbUrl,
  getPropThumbUrl,
  getTravelerThumbUrl,
} from '../../diorama/painterlyCanvas';
import { ACHIEVEMENTS, HATS, PROPS, TRAVELERS } from '../../engine/catalog';
import type { GameState } from '../../engine/types';
import { PainterlyThumb } from '../PainterlyThumb';

interface AlmanacTabProps {
  state: GameState;
  now: number;
  onClaimDailyGift: () => void;
  onWatchCharmAd: () => void;
  onBuyMarketOffer: (offerId: string) => void;
  onBuyProp: (propId: string) => void;
  onBuyHat: (hatId: string) => void;
}

type BookSection = 'market' | 'props' | 'hats' | 'postcards' | 'awards';

export function AlmanacTab({
  state,
  now,
  onClaimDailyGift,
  onWatchCharmAd,
  onBuyMarketOffer,
  onBuyProp,
  onBuyHat,
}: AlmanacTabProps) {
  const [section, setSection] = useState<BookSection>('market');

  const dayEpoch = Math.floor(now / (24 * 60 * 60 * 1000));
  const dailyGiftReady = state.freeDailyGiftClaimedEpoch < dayEpoch;
  const discoveryTotal =
    state.unlockedTeas.length +
    Object.keys(state.collectedPostcards).length +
    state.unlockedHats.length;

  return (
    <>
      <div className="segment-row">
        <span className="card-sub">
          Almanac Mastery: <strong style={{ color: 'var(--accent-dew)' }}>+{Math.round(discoveryTotal * 3.5)}%</strong> global output
        </span>
      </div>

      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {(
          [
            ['market', 'Market', ShoppingBag],
            ['props', 'Props', LampDesk],
            ['hats', 'Hats', Shirt],
            ['postcards', 'Postcards', Mail],
            ['awards', 'Trophies', Award],
          ] as const
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            className={`chip-btn ${section === id ? 'active' : ''}`}
            onClick={() => setSection(id)}
          >
            <Icon size={14} aria-hidden="true" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {section === 'market' && (
        <>
          <div className="grid-2">
            <div className="cozy-card highlight">
              <div className="card-title" style={{ fontSize: '0.94rem' }}>
                Daily Dew-Charms
              </div>
              <p className="card-sub">Free pocket pouch from the Forest Guild every day.</p>
              <button
                type="button"
                className="btn-amber"
                disabled={!dailyGiftReady}
                onClick={onClaimDailyGift}
              >
                <Gift size={15} aria-hidden="true" />
                <span>{dailyGiftReady ? 'Claim +4 Charms' : 'Claimed Today'}</span>
              </button>
            </div>

            <div className="cozy-card">
              <div className="card-title" style={{ fontSize: '0.94rem' }}>
                Lantern Reel Bonus
              </div>
              <p className="card-sub">
                {state.iap.supporterPass
                  ? 'Supporter Pass active: instant +5 Charms!'
                  : 'Optional rewarded reel for +5 Dew-Charms.'}
              </p>
              <button type="button" className="btn-primary" onClick={onWatchCharmAd}>
                <Tv size={15} aria-hidden="true" />
                <span>{state.iap.supporterPass ? 'Collect +5 Charms' : 'Watch for +5'}</span>
              </button>
            </div>
          </div>

          <div className="journal-section-title">6-Hour Cozy Market Rotation</div>
          <div className="ledger-list">
            {state.marketOffers.map((offer) => (
              <div key={offer.offerId} className="ledger-row">
                <div className="card-header">
                  <div>
                    <div className="card-title" style={{ fontSize: '0.95rem' }}>
                      {offer.title}
                    </div>
                    <p className="card-sub">Rotating discounted curio</p>
                  </div>
                  <button
                    type="button"
                    className="btn-amber"
                    disabled={offer.purchased || state.dewCharms < offer.costCharms}
                    onClick={() => onBuyMarketOffer(offer.offerId)}
                  >
                    <Sparkles size={14} aria-hidden="true" />
                    <span className="tabular">
                      {offer.purchased ? 'Owned' : `${offer.costCharms} Charms`}
                    </span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {section === 'props' && (
        <div className="ledger-list">
          {PROPS.map((prop) => {
            const owned = state.unlockedProps.includes(prop.id);
            return (
              <div key={prop.id} className={`ledger-row ${owned ? 'highlight' : ''}`}>
                <div className="card-header">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, minInlineSize: 0 }}>
                    <PainterlyThumb src={getPropThumbUrl(prop.id)} locked={!owned} size={44} />
                    <div style={{ minInlineSize: 0 }}>
                      <div className="card-title" style={{ fontSize: '0.95rem' }}>
                        {prop.name}
                      </div>
                      <p className="card-sub">{prop.effectLabel}</p>
                      <p className="card-sub">{prop.description}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    className={owned ? '' : 'btn-primary'}
                    disabled={owned || state.dewCharms < prop.costCharms}
                    onClick={() => onBuyProp(prop.id)}
                  >
                    <span className="tabular">
                      {owned ? 'Placed' : `${prop.costCharms} Charms`}
                    </span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {section === 'hats' && (
        <div className="ledger-list">
          {HATS.map((hat) => {
            const owned = state.unlockedHats.includes(hat.id);
            return (
              <div key={hat.id} className={`ledger-row ${owned ? 'highlight' : ''}`}>
                <div className="card-header">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, minInlineSize: 0 }}>
                    <PainterlyThumb src={getHatThumbUrl(hat)} locked={!owned} size={44} />
                    <div style={{ minInlineSize: 0 }}>
                      <div className="card-title" style={{ fontSize: '0.95rem' }}>
                        {hat.name}
                      </div>
                      <p className="card-sub">
                        +{Math.round(hat.globalMultBonus * 100)}% Cozy Output • {hat.description}
                      </p>
                    </div>
                  </div>
                  {hat.exclusivePack && !owned ? (
                    <span className="mood-chip">Canopy Pack</span>
                  ) : (
                    <button
                      type="button"
                      className={owned ? '' : 'btn-amber'}
                      disabled={owned || state.dewCharms < hat.costCharms}
                      onClick={() => onBuyHat(hat.id)}
                    >
                      <span className="tabular">
                        {owned ? 'In Wardrobe' : `${hat.costCharms} Charms`}
                      </span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {section === 'postcards' && (
        <div className="ledger-list">
          {TRAVELERS.map((t) => {
            const visits = state.collectedPostcards[t.id] ?? 0;
            const discovered = visits > 0;
            return (
              <div key={t.id} className={`ledger-row ${discovered ? 'highlight' : ''}`}>
                <div className="card-header">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, minInlineSize: 0 }}>
                    <PainterlyThumb
                      src={getTravelerThumbUrl(t)}
                      locked={!discovered}
                      size={44}
                    />
                    <div style={{ minInlineSize: 0 }}>
                      <div className="card-title" style={{ fontSize: '0.95rem' }}>
                        {discovered ? `${t.name} — ${t.title}` : 'Unmet Night Traveler'}
                      </div>
                      {discovered ? (
                        <p className="postcard-quote">
                          &ldquo;{t.postcardNote}&rdquo; ({visits}{' '}
                          {visits === 1 ? 'visit' : 'visits'})
                        </p>
                      ) : (
                        <p className="card-sub">
                          Keep different teas steeped at the Briarwick Counter to welcome{' '}
                          {t.species} travelers.
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {section === 'awards' && (
        <div className="ledger-list">
          {ACHIEVEMENTS.map((a) => {
            const done = state.achievements.includes(a.id);
            return (
              <div key={a.id} className={`ledger-row ${done ? 'highlight' : ''}`}>
                <div className="card-header">
                  <div>
                    <div className="card-title" style={{ fontSize: '0.95rem' }}>
                      {a.name}
                    </div>
                    <p className="card-sub">{a.description}</p>
                  </div>
                  <span className={`mood-chip ${done ? 'active-glow' : ''}`}>
                    {done ? 'Unlocked' : 'Locked'}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}
