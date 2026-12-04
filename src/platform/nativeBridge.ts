import { Capacitor, registerPlugin } from '@capacitor/core';
import { App } from '@capacitor/app';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { Preferences } from '@capacitor/preferences';
import {
  AdMob,
  AdmobConsentStatus,
  RewardAdPluginEvents,
} from '@capacitor-community/admob';
import { APP_CONFIG, getActiveRewardedUnitId } from '../config/storeConfig';

interface MossClockPlugin {
  getElapsedRealtimeMs(): Promise<{ elapsedMs: number }>;
}

interface BillingProductInfo {
  productId: string;
  title: string;
  price: string;
  owned: boolean;
}

interface MossBillingPlugin {
  queryProducts(opts: { productIds: string[] }): Promise<{ products: BillingProductInfo[] }>;
  purchaseProduct(opts: { productId: string }): Promise<{ purchased: boolean; productId: string }>;
  restorePurchases(): Promise<{ ownedProductIds: string[] }>;
}

interface MossGamesPlugin {
  signIn(): Promise<{ signedIn: boolean; playerName?: string }>;
  saveSnapshot(opts: { name: string; data: string; description: string }): Promise<{ saved: boolean }>;
  loadSnapshot(opts: { name: string }): Promise<{ data: string | null }>;
  unlockAchievement(opts: { achievementId: string }): Promise<{ unlocked: boolean }>;
}

const MossClock = registerPlugin<MossClockPlugin>('MossClock');
const MossBilling = registerPlugin<MossBillingPlugin>('MossBilling');
const MossGames = registerPlugin<MossGamesPlugin>('MossGames');

const PREF_SAVE_KEY = 'moss_kettle_pref_backup_v1';

class NativePlatformBridge {
  private adMobReady = false;
  private adMobInitializing: Promise<boolean> | null = null;

  public isNative(): boolean {
    return Capacitor.isNativePlatform();
  }

  public async getMonotonicElapsedMs(): Promise<number | null> {
    if (!this.isNative()) return null;
    try {
      const res = await MossClock.getElapsedRealtimeMs();
      return typeof res.elapsedMs === 'number' ? res.elapsedMs : null;
    } catch {
      return null;
    }
  }

  public async backupSaveToPreferences(encodedSave: string): Promise<void> {
    try {
      await Preferences.set({ key: PREF_SAVE_KEY, value: encodedSave });
    } catch {
      // Ignore on web/quota issues
    }
  }

  public async readSaveFromPreferences(): Promise<string | null> {
    try {
      const { value } = await Preferences.get({ key: PREF_SAVE_KEY });
      return value ?? null;
    } catch {
      return null;
    }
  }

  public async triggerHaptic(
    kind: 'light' | 'medium' | 'success',
    enabled: boolean
  ): Promise<void> {
    if (!enabled) return;
    if (!this.isNative()) {
      if ('vibrate' in navigator && kind !== 'light') {
        navigator.vibrate(kind === 'success' ? [12, 30, 18] : 10);
      }
      return;
    }
    try {
      if (kind === 'success') {
        await Haptics.notification({ type: NotificationType.Success });
      } else {
        await Haptics.impact({
          style: kind === 'medium' ? ImpactStyle.Medium : ImpactStyle.Light,
        });
      }
    } catch {
      // Ignore on unsupported devices
    }
  }

  public async initAdMobIfNeeded(): Promise<boolean> {
    if (!this.isNative()) return false;
    if (this.adMobReady) return true;
    if (this.adMobInitializing) return this.adMobInitializing;

    this.adMobInitializing = (async () => {
      try {
        let consent = await AdMob.requestConsentInfo();
        if (
          consent.isConsentFormAvailable &&
          consent.status === AdmobConsentStatus.REQUIRED
        ) {
          consent = await AdMob.showConsentForm();
        }
        if (!consent.canRequestAds) {
          return false;
        }
        await AdMob.initialize({
          initializeForTesting: APP_CONFIG.useTestAds,
        });
        this.adMobReady = true;
        return true;
      } catch {
        return false;
      } finally {
        this.adMobInitializing = null;
      }
    })();

    return this.adMobInitializing;
  }

  public async showRewardedAd(): Promise<{
    rewarded: boolean;
    reason?: string;
  }> {
    if (!this.isNative()) {
      // Browser/desktop preview simulation so testers can preview rewarded flows cleanly
      await new Promise((r) => setTimeout(r, 450));
      return { rewarded: true };
    }

    const ok = await this.initAdMobIfNeeded();
    if (!ok) {
      return { rewarded: false, reason: 'Ad consent or initialization unavailable offline.' };
    }

    let earned = false;
    const handle = await AdMob.addListener(RewardAdPluginEvents.Rewarded, () => {
      earned = true;
    });

    try {
      await AdMob.prepareRewardVideoAd({
        adId: getActiveRewardedUnitId(),
        isTesting: APP_CONFIG.useTestAds,
        immersiveMode: true,
      });
      const item = await AdMob.showRewardVideoAd();
      return { rewarded: earned || Boolean(item && item.amount >= 0) };
    } catch {
      return {
        rewarded: false,
        reason: 'Lantern reel unavailable right now (check connection).',
      };
    } finally {
      await handle.remove();
    }
  }

  public async purchaseSku(
    productId: string
  ): Promise<{ purchased: boolean; message: string }> {
    if (!this.isNative()) {
      // Sandbox simulation in web build
      return { purchased: true, message: 'Unlocked in local sandbox preview.' };
    }
    try {
      const res = await MossBilling.purchaseProduct({ productId });
      return {
        purchased: res.purchased,
        message: res.purchased ? 'Thank you for supporting Moss & Kettle!' : 'Purchase canceled.',
      };
    } catch (err) {
      return {
        purchased: false,
        message: err instanceof Error ? err.message : 'Google Play Billing unavailable.',
      };
    }
  }

  public async restorePurchases(): Promise<string[]> {
    if (!this.isNative()) return [];
    try {
      const res = await MossBilling.restorePurchases();
      return res.ownedProductIds ?? [];
    } catch {
      return [];
    }
  }

  public async signInPlayGames(): Promise<{ signedIn: boolean; playerName?: string }> {
    if (!this.isNative()) return { signedIn: false };
    try {
      return await MossGames.signIn();
    } catch {
      return { signedIn: false };
    }
  }

  public async uploadCloudSnapshot(encodedSave: string, summary: string): Promise<boolean> {
    if (!this.isNative()) return false;
    try {
      const res = await MossGames.saveSnapshot({
        name: APP_CONFIG.gpgsSnapshotName,
        data: encodedSave,
        description: summary,
      });
      return res.saved;
    } catch {
      return false;
    }
  }

  public async downloadCloudSnapshot(): Promise<string | null> {
    if (!this.isNative()) return null;
    try {
      const res = await MossGames.loadSnapshot({
        name: APP_CONFIG.gpgsSnapshotName,
      });
      return res.data ?? null;
    } catch {
      return null;
    }
  }

  public async unlockPlayAchievement(localId: string): Promise<void> {
    if (!this.isNative()) return;
    const playId =
      APP_CONFIG.gpgsAchievements[
        localId as keyof typeof APP_CONFIG.gpgsAchievements
      ];
    if (!playId || playId.includes('PLACEHOLDER')) return;
    try {
      await MossGames.unlockAchievement({ achievementId: playId });
    } catch {
      // Non-fatal
    }
  }

  public subscribeLifecycle(
    onBackground: () => void,
    onForeground: () => void,
    onBackButton: () => void
  ): () => void {
    const stateHandle = App.addListener('appStateChange', ({ isActive }) => {
      if (isActive) onForeground();
      else onBackground();
    });
    const backHandle = App.addListener('backButton', () => {
      onBackButton();
    });

    const onVisibility = () => {
      if (document.hidden) onBackground();
      else onForeground();
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      void stateHandle.then((h) => h.remove());
      void backHandle.then((h) => h.remove());
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }
}

export const nativeBridge = new NativePlatformBridge();
