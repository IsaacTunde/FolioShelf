import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.folioshelf.library',
  appName: 'FolioShelf',
  webDir: 'dist',
  android: {
    allowMixedContent: true,
    backgroundColor: '#18100b',
  },
  server: {
    androidScheme: 'https',
  },
};

export default config;
