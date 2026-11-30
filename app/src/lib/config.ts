import Constants from 'expo-constants';
import { Platform } from 'react-native';

const PORT = 4000;

// Hosts that can have the demo server beside them: this computer, the local
// network, or a *.local name. A page from anywhere else (the published web app
// on GitHub Pages) has no server, so asking would only wait and fail.
const LOCAL_HOST = /^(localhost|127(\.\d+){3}|\[::1\]|10(\.\d+){3}|192\.168(\.\d+){2}|172\.(1[6-9]|2\d|3[01])(\.\d+){2}|[\w-]+\.local)$/i;

// EXPO_PUBLIC_API_URL wins. Otherwise reuse the host the Expo dev server runs
// on, so a phone running Expo Go on the same Wi-Fi finds the demo server.
// '' means there is no server to ask.
function resolveApiUrl(): string {
  if (process.env.EXPO_PUBLIC_API_URL) return process.env.EXPO_PUBLIC_API_URL.replace(/\/$/, '');
  if (Platform.OS === 'web') {
    if (typeof window === 'undefined') return '';
    const { protocol, hostname } = window.location;
    return LOCAL_HOST.test(hostname) ? `${protocol}//${hostname}:${PORT}` : '';
  }
  // A release build has no dev server host, and no server unless one is configured.
  const host = Constants.expoConfig?.hostUri?.split(':')[0];
  return host ? `http://${host}:${PORT}` : '';
}

/** The khutbah server, or '' when there is none (the published web app). */
export const API_URL = resolveApiUrl();
/** False when there is no server: callers skip the request instead of waiting for it to fail. */
export const HAS_SERVER = API_URL !== '';
export const WS_URL = API_URL.replace(/^http/, 'ws');
