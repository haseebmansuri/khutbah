import Constants from 'expo-constants';
import { Platform } from 'react-native';

const PORT = 4000;

// EXPO_PUBLIC_API_URL wins. Otherwise reuse the host the Expo dev server runs
// on, so a phone running Expo Go on the same Wi-Fi finds the demo server.
function resolveApiUrl(): string {
  if (process.env.EXPO_PUBLIC_API_URL) return process.env.EXPO_PUBLIC_API_URL.replace(/\/$/, '');
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    return `${window.location.protocol}//${window.location.hostname}:${PORT}`;
  }
  const host = Constants.expoConfig?.hostUri?.split(':')[0];
  return `http://${host ?? 'localhost'}:${PORT}`;
}

export const API_URL = resolveApiUrl();
export const WS_URL = API_URL.replace(/^http/, 'ws');
