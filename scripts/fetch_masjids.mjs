// Builds the masjid directory seed (Gujarat first: Ahmedabad and Surat) from OpenStreetMap.
//   node scripts/fetch_masjids.mjs        -> app/src/data/masjids-gujarat.json (bundled: small)
// Data © OpenStreetMap contributors, ODbL 1.0 (https://www.openstreetmap.org/copyright).
// The file stays a separate, attributed ODbL layer (DECISIONS P-7): mosque-submitted timings are
// kept apart from it. Only named places of worship tagged religion=muslim are kept; no personal data.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'app', 'src', 'data', 'masjids-gujarat.json');
const CITIES = [
  { city: 'Ahmedabad', bbox: [22.9, 72.45, 23.15, 72.7] },
  { city: 'Surat', bbox: [21.05, 72.7, 21.3, 72.95] },
];
const ENDPOINT = 'https://overpass-api.de/api/interpreter';

async function fetchCity({ city, bbox }) {
  const q = `[out:json][timeout:120];nwr["amenity"="place_of_worship"]["religion"="muslim"](${bbox.join(',')});out center tags;`;
  const res = await fetch(ENDPOINT, { method: 'POST', body: new URLSearchParams({ data: q }), headers: { 'user-agent': 'khutbah-app-directory-seed/1.0' } });
  if (!res.ok) throw new Error(`${city}: HTTP ${res.status}`);
  const { elements } = await res.json();
  return elements
    .map((e) => {
      const tags = e.tags ?? {};
      const name = tags['name:en'] || tags.name;
      const lat = e.lat ?? e.center?.lat;
      const lng = e.lon ?? e.center?.lon;
      if (!name || lat == null || lng == null) return null;
      const address = [tags['addr:housenumber'], tags['addr:street'], tags['addr:suburb'] || tags['addr:neighbourhood']].filter(Boolean).join(', ');
      return {
        id: `osm-${e.type[0]}${e.id}`,
        name,
        ...(tags.name && tags.name !== name ? { localName: tags.name } : {}),
        ...(tags['name:ur'] ? { nameUr: tags['name:ur'] } : {}),
        ...(tags['name:gu'] ? { nameGu: tags['name:gu'] } : {}),
        city,
        ...(address ? { address } : {}),
        lat: Math.round(lat * 1e6) / 1e6,
        lng: Math.round(lng * 1e6) / 1e6,
        ...(tags.denomination ? { denomination: tags.denomination } : {}),
        ...(tags.wheelchair ? { wheelchair: tags.wheelchair } : {}),
        ...(tags.website ? { website: tags.website } : {}),
        osm: `https://www.openstreetmap.org/${e.type}/${e.id}`,
      };
    })
    .filter(Boolean);
}

const masjids = [];
for (const c of CITIES) {
  const list = await fetchCity(c);
  console.log(`${c.city}: ${list.length} named masjids`);
  masjids.push(...list);
  await new Promise((r) => setTimeout(r, 2000)); // be gentle with the public Overpass server
}
masjids.sort((a, b) => a.city.localeCompare(b.city) || a.name.localeCompare(b.name));
mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(
  OUT,
  JSON.stringify({
    source: 'OpenStreetMap',
    licence: 'ODbL 1.0',
    attribution: '© OpenStreetMap contributors',
    copyright: 'https://www.openstreetmap.org/copyright',
    fetched: new Date().toISOString().slice(0, 10),
    note: 'Names and locations only. Prayer and Jumu‘ah times come from mosques, not from OpenStreetMap.',
    masjids,
  }),
);
console.log(`wrote ${masjids.length} masjids to ${OUT}`);
