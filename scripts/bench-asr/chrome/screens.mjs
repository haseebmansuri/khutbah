// Responsive check: opens every screen at several window sizes, screenshots it,
// and reports anything that sticks out past the window (horizontal overflow)
// and fixed bars pushed off the bottom. Runs the Listen screen's sample
// khutbah to check the live and after-khutbah layouts too.
//   node chrome/screens.mjs [baseUrl=http://localhost:8081] [only=route-substring]
// Writes out/screens/<size>/<name>.png and out/screens/report.json
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { OUT } from '../files.mjs';

const BASE = process.argv[2] ?? 'http://localhost:8081';
const ONLY = process.argv[3];
const SIZES = { 'phone-360': [360, 740], 'phone-390': [390, 844], 'tablet-768': [768, 1024], 'laptop-1024': [1024, 768], 'short-1530x733': [1530, 733], 'desktop-1440': [1440, 900] };
const ROUTES = [
  ['home', '/'],
  ['khutbah-tab', '/jumuah'],
  ['quran-tab', '/quran'],
  ['duas-tab', '/duas'],
  ['learn-tab', '/learn'],
  ['settings', '/settings'],
  ['join', '/join'],
  ['reminders', '/reminders'],
  ['qibla', '/qibla'],
  ['tasbih', '/tasbih'],
  ['heart', '/heart'],
  ['dhikr-tab', '/dhikr'],
  ['you-tab', '/you'],
  ['bayans', '/bayans'],
  ['welcome', '/welcome'],
  ['quran-reader', '/quran/25'],
  ['hadith-book', '/hadith/nawawi'],
  ['hadith-section', '/hadith/nawawi/1'],
  ['calendar', '/calendar'],
  ['calendar-day', '/calendar/ashura'],
  ['dua', '/duas/morning-evening'],
  ['learn-page', '/learn/pillars'],
  ['library', '/library/sad'],
  ['recorded-khutbah', '/recorded/sincerity-of-intention'],
  ['live', '/live/DEMO01'],
  ['tv', '/tv/DEMO01'],
  ['masjids', '/masjids'],
  ['masjid', '/masjids/osm-w323895529'],
  ['mosque-dashboard', '/mosque'],
  ['console', '/console'],
  ['poster', '/poster/DEMO01'],
  ['khutbah-library', '/khutbahs'],
  ['credits', '/credits'],
  ['listen-idle', '/listen'],
  ['listen-live', '/listen', 'live'],
  ['listen-after', '/listen', 'after'],
  ['notes', '/listen', 'notes'],
].filter(([n]) => !ONLY || n.includes(ONLY));

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const report = [];
for (const [size, [w, h]] of Object.entries(SIZES)) {
  mkdirSync(join(OUT, 'screens', size), { recursive: true });
  const ctx = await browser.newContext({ viewport: { width: w, height: h } });
  // Skip the first-run welcome redirect.
  await ctx.addInitScript(() => localStorage.setItem('khutbah.settings.v1', JSON.stringify({ onboarded: true })));
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
  for (const [name, path, mode] of ROUTES) {
    errors.length = 0;
    await page.goto(BASE + path, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(2500);
    if (mode) {
      await page.getByText('Try a sample').click();
      await page.getByLabel('Start listening').click();
      if (mode === 'live') await page.waitForTimeout(9000);
      else await page.getByText('Khutbah saved').waitFor({ timeout: 90000 });
      if (mode === 'notes') {
        await page.getByText('See notes & lessons').click();
        await page.waitForTimeout(4000);
      }
      await page.waitForTimeout(1200);
    }
    await page.screenshot({ path: join(OUT, 'screens', size, `${name}.png`) });
    const check = await page.evaluate(() => {
      const W = innerWidth, H = innerHeight;
      const clipped = (el) => {
        for (let p = el.parentElement; p; p = p.parentElement) {
          const cs = getComputedStyle(p);
          if (/(auto|scroll|hidden)/.test(cs.overflowX) && p.getBoundingClientRect().right <= W + 1) return true;
        }
        return false;
      };
      const out = [];
      for (const el of document.querySelectorAll('body *')) {
        const r = el.getBoundingClientRect();
        if (!r.width || !r.height || el.closest('svg')) continue;
        if ((r.right > W + 1 || r.left < -1) && !clipped(el)) out.push({ tag: el.tagName.toLowerCase(), text: (el.innerText || el.getAttribute('aria-label') || '').trim().slice(0, 40), left: Math.round(r.left), right: Math.round(r.right) });
      }
      // Buttons that are fixed at the bottom must be fully on screen.
      const offBottom = [...document.querySelectorAll('[aria-label="Stop and save"],[aria-label="Pause"],[aria-label="Resume"]')].filter((el) => el.getBoundingClientRect().bottom > H + 1).map((el) => el.getAttribute('aria-label'));
      return { pageScrollsSideways: document.documentElement.scrollWidth > W + 1, overflow: out.slice(0, 6), overflowCount: out.length, offBottom };
    });
    const row = { size, name, ...check, errors: [...errors] };
    report.push(row);
    const flag = check.pageScrollsSideways || check.overflowCount || check.offBottom.length || errors.length;
    console.log(`${flag ? 'FIX ' : 'ok  '} ${size.padEnd(15)} ${name.padEnd(17)}${check.overflowCount ? ` overflow=${check.overflowCount} ${JSON.stringify(check.overflow[0])}` : ''}${check.offBottom.length ? ` offBottom=${check.offBottom}` : ''}${errors.length ? ` errors=${errors[0]}` : ''}`);
  }
  await ctx.close();
}
writeFileSync(join(OUT, 'screens', 'report.json'), JSON.stringify(report, null, 1));
const bad = report.filter((r) => r.pageScrollsSideways || r.overflowCount || r.offBottom.length || r.errors.length);
console.log(`\n${report.length - bad.length}/${report.length} screens clean`);
await browser.close();
