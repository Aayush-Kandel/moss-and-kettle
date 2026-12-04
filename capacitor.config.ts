import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.mossandkettle.game',
  appName: 'Moss & Kettle',
  webDir: 'dist',
  android: {
    backgroundColor: '#0C1713',
    allowMixedContent: false,
    webContentsDebuggingEnabled: false,
  },
  plugins: {
    SplashScreen: {
      launchAutoHide: true,
    },
  },
};

export default config;
