import type { CapacitorConfig } from '@capacitor/cli';

// The app bundles dist/ into the APK. API calls (login, generate) need the
// server at a public address; a phone cannot reach localhost on your computer.
const config: CapacitorConfig = {
  appId: 'com.brin.app',
  appName: 'Brin',
  webDir: 'dist',
};

export default config;
