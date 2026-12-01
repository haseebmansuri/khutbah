import Constants from 'expo-constants';
import { Platform } from 'react-native';

// Links that are shared outside the app: a QR code on a mosque poster or TV, a link in WhatsApp.
// On the web they point at this same site (its sub-path on GitHub Pages included); in the phone
// app they use the app's own scheme.

const base = () => ((Constants.expoConfig?.experiments as { baseUrl?: string } | undefined)?.baseUrl ?? '').replace(/\/$/, '');

/** A full link to a route of this app, e.g. appLink('/live/ABC123'). */
export function appLink(route: string): string {
  if (Platform.OS === 'web' && typeof location !== 'undefined') return `${location.origin}${base()}${route}`;
  return `khutbah://${route.replace(/^\//, '')}`;
}

/** Where a listener joins a mosque's live khutbah. */
export const joinLink = (code: string) => appLink(`/live/${code}`);
