import seed from '@/data/masjids-gujarat.json';

import type { MosqueProfile } from './mosque';
import type { ActiveSession } from './mosque';

// The masjid directory, India first (Gujarat: Ahmedabad and Surat). Names and locations come from
// OpenStreetMap (ODbL, kept as its own layer: scripts/fetch_masjids.mjs); prayer and Jumu'ah times
// come only from the masjid itself (the mosque dashboard), never guessed.

export type Masjid = {
  id: string;
  name: string;
  localName?: string;
  nameUr?: string;
  nameGu?: string;
  city: string;
  address?: string;
  lat: number;
  lng: number;
  denomination?: string;
  wheelchair?: string;
  website?: string;
  /** The OpenStreetMap object this entry comes from. */
  osm?: string;
};

export const DIRECTORY = seed as { attribution: string; copyright: string; licence: string; fetched: string; masjids: Masjid[] };
export const MASJIDS: Masjid[] = DIRECTORY.masjids;
export const CITIES = [...new Set(MASJIDS.map((m) => m.city))];

export const findMasjid = (id: string) => MASJIDS.find((m) => m.id === id);

/** Great-circle distance in km. */
export function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const r = (d: number) => (d * Math.PI) / 180;
  const h = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lng - a.lng) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}
export const formatKm = (km: number) => (km < 1 ? `${Math.round(km * 1000)} m` : `${km < 10 ? km.toFixed(1) : Math.round(km)} km`);

const fold = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '');

/** Masjids matching the search and city, nearest first when the listener's place is known. */
export function searchMasjids(query: string, city: string | null, near?: { lat: number; lng: number } | null) {
  const q = fold(query.trim());
  const list = MASJIDS.filter((m) => (!city || m.city === city) && (!q || [m.name, m.localName, m.nameUr, m.nameGu, m.address, m.city].some((x) => x && fold(x).includes(q))));
  if (near) return list.map((m) => ({ m, km: distanceKm(near, m) })).sort((a, b) => a.km - b.km);
  return list.map((m) => ({ m, km: undefined as number | undefined }));
}

/** The live khutbah of a masjid right now, if any. */
export const liveAt = (m: Masjid, live: ActiveSession[]) =>
  live.filter((s) => s.masjidId === m.id).sort((a, b) => b.startedAt - a.startedAt)[0];

/** Timings the masjid published (or, not yet published, saved in the dashboard on this device). */
export const timingsFor = (m: Masjid, profile: MosqueProfile | null, published: Record<string, MosqueProfile> = {}) =>
  published[m.id] ?? (profile?.masjidId === m.id ? profile : null);

/** Links that open the place in a map app (links only: nothing from the map providers is stored). */
export const mapLinks = (m: Masjid) => ({
  osm: `https://www.openstreetmap.org/?mlat=${m.lat}&mlon=${m.lng}#map=18/${m.lat}/${m.lng}`,
  directions: `https://www.google.com/maps/dir/?api=1&destination=${m.lat},${m.lng}`,
  embed: `https://www.openstreetmap.org/export/embed.html?bbox=${m.lng - 0.004},${m.lat - 0.0025},${m.lng + 0.004},${m.lat + 0.0025}&layer=mapnik&marker=${m.lat},${m.lng}`,
});
