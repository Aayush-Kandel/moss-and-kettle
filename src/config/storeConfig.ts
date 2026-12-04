export const APP_CONFIG = {
  appId: 'com.mossandkettle.game',
  appName: 'Moss & Kettle',
  version: '1.0.0',
  /**
   * Flip `useTestAds` to `false` and fill `prodAdMobAppId` / `prodRewardedAdUnitId`
   * once your Google AdMob app and rewarded ad unit are approved in Play Console.
   */
  useTestAds: true,
  adMob: {
    testAppId: 'ca-app-pub-3940256099942544~3347511713',
    testRewardedUnitId: 'ca-app-pub-3940256099942544/5224354917',
    prodAppId: 'ca-app-pub-XXXXXXXXXXXXXXXX~YYYYYYYYYY',
    prodRewardedUnitId: 'ca-app-pub-XXXXXXXXXXXXXXXX/ZZZZZZZZZZ',
  },
  skus: {
    supporterPass: 'ad_free_supporter',
    starterSatchel: 'cozy_starter_pack',
    tailorTrunk: 'seasonal_hat_trunk',
  },
  gpgsSnapshotName: 'moss_and_kettle_primary_save_v1',
  /**
   * Map local achievement IDs to Google Play Games Services achievement IDs
   * once created in Google Play Console -> Play Games Services -> Achievements.
   */
  gpgsAchievements: {
    first_kettle: 'CgkI_PLACEHOLDER_FIRST_KETTLE',
    harmony_master: 'CgkI_PLACEHOLDER_HARMONY_MASTER',
    first_lantern: 'CgkI_PLACEHOLDER_FIRST_LANTERN',
    season_turner: 'CgkI_PLACEHOLDER_SEASON_TURNER',
    critter_friend: 'CgkI_PLACEHOLDER_CRITTER_FRIEND',
    almanac_half: 'CgkI_PLACEHOLDER_ALMANAC_HALF',
    fever_five: 'CgkI_PLACEHOLDER_FEVER_FIVE',
    traveler_host: 'CgkI_PLACEHOLDER_TRAVELER_HOST',
  },
} as const;

export function getActiveRewardedUnitId(): string {
  return APP_CONFIG.useTestAds
    ? APP_CONFIG.adMob.testRewardedUnitId
    : APP_CONFIG.adMob.prodRewardedUnitId;
}
