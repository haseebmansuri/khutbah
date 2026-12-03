// Opens every screen in English, Hindi and Urdu at phone size and reports page crashes,
// console errors and failed requests (the deep-link 404.html fallback is expected and skipped).
//   node chrome/error-sweep.mjs [base=https://haseebmansuri.github.io/khutbah]
import { chromium } from 'playwright-core';

const BASE = (process.argv[2] ?? 'https://haseebmansuri.github.io/khutbah').replace(/\/$/, '');
const ROUTES = ['/', '/jumuah', '/quran', '/duas', '/learn', '/settings', '/join', '/reminders', '/qibla', '/tasbih', '/tasbih?d=salawat-ummi', '/dhikr', '/you', '/heart', '/heart?mood=grieving', '/bayans', '/welcome', '/calendar', '/calendar/ashura', '/calendar/ramadan', '/quran/1', '/quran/2?ayah=255', '/hadith/nawawi', '/hadith/nawawi/1', '/duas/morning-evening', '/learn/pillars', '/learn/names', '/library/sad', '/recorded/sincerity-of-intention', '/live/DEMO01', '/listen', '/tv/DEMO01', '/masjids', '/masjids/osm-w323895529', '/mosque', '/console', '/poster/DEMO01', '/khutbahs', '/credits', '/nope'];
const LANGS = ['en', 'hi', 'ur'];
const browser = await chromium.launch({ channel: 'chrome', headless: true });
let problems = 0;
for (const lang of LANGS) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  // The masjid page's OpenStreetMap frame is someone else's server: when it is slow its tiles keep the
  // network busy and "networkidle" never comes. This sweep is about our errors, so it gets an empty page.
  await ctx.route(/openstreetmap\.org\/export\/embed/, (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>map</title>' }));
  await ctx.addInitScript((l) => localStorage.setItem('khutbah.settings.v1', JSON.stringify({ onboarded: true, language: l, place: { name: 'Mumbai', lat: 19.076, lng: 72.8777, tz: 'Asia/Kolkata' } })), lang);
  for (const route of ROUTES) {
    const page = await ctx.newPage();
    const errs = [];
    page.on('pageerror', (e) => errs.push(`crash: ${e.message}`));
    page.on('console', (m) => m.type() === 'error' && !/status of 404/.test(m.text()) && errs.push(`console: ${m.text().slice(0, 160)}`));
    page.on('requestfailed', (r) => !/telemetry|:4000|favicon/.test(r.url()) && errs.push(`request failed: ${r.url().slice(0, 120)} ${r.failure()?.errorText}`));
    page.on('response', (r) => r.status() >= 400 && r.url() !== page.url() && !r.url().endsWith(route) && !/favicon/.test(r.url()) && errs.push(`HTTP ${r.status()}: ${r.url().slice(0, 120)}`));
    await page.goto(BASE + route, { waitUntil: 'networkidle', timeout: 45000 }).catch((e) => errs.push(`load: ${e.message.slice(0, 100)}`));
    await page.waitForTimeout(800);
    const boundary = await page.getByText('Something went wrong').count();
    if (boundary) errs.push('error screen shown');
    if (errs.length) problems += errs.length;
    console.log(`${errs.length ? 'FAIL' : 'ok  '} ${lang} ${route}${errs.length ? '\n     ' + [...new Set(errs)].join('\n     ') : ''}`);
    await page.close();
  }
  await ctx.close();
}
await browser.close();
console.log(problems ? `\n${problems} problems` : '\n0 errors on every screen');
process.exit(problems ? 1 : 0);
