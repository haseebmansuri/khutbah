// Screenshots of the live khutbah screens on a phone, a laptop and a TV, while the sample plays:
// Listen with my phone (sample), the live broadcast and the TV page of the demo broadcast.
//   node chrome/layout-shots.mjs [base=http://localhost:8081] [label]
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { OUT } from '../files.mjs';

const BASE = (process.argv[2] ?? 'http://localhost:8081').replace(/\/$/, '');
const LABEL = process.argv[3] ?? 'now';
const DIR = join(OUT, 'layout');
mkdirSync(DIR, { recursive: true });
const SIZES = { phone: { width: 390, height: 844 }, laptop: { width: 1440, height: 900 }, tv: { width: 1920, height: 1080 } };

const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
const errors = [];
for (const [name, viewport] of Object.entries(SIZES)) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(`${name}: ${e.message}`));
  // Listen with my phone, playing the sample.
  await page.goto(`${BASE}/listen`);
  await page.getByRole('tab', { name: 'Try a sample' }).click();
  await page.getByRole('button', { name: 'Start listening' }).click();
  await page.waitForTimeout(11000);
  await page.screenshot({ path: join(DIR, `${LABEL}.listen.${name}.png`) });
  // Full screen (TV): only the khutbah and translation.
  const fullScreen = page.getByRole('button', { name: /^Full screen/ });
  if (!(await fullScreen.count())) await page.getByRole('button', { name: 'More options' }).click();
  if (await fullScreen.count()) {
    await fullScreen.click();
    await page.waitForTimeout(2500);
    await page.screenshot({ path: join(DIR, `${LABEL}.listen-full.${name}.png`) });
    await page.getByRole('button', { name: 'Exit full screen' }).click();
  }
  // The broadcast a phone follows, and the TV page.
  await page.goto(`${BASE}/live/DEMO01`);
  await page.waitForTimeout(16000);
  await page.screenshot({ path: join(DIR, `${LABEL}.live.${name}.png`) });
  if (name !== 'phone') {
    await page.goto(`${BASE}/tv/DEMO01`);
    await page.waitForTimeout(16000);
    await page.screenshot({ path: join(DIR, `${LABEL}.tv.${name}.png`) });
  }
  await ctx.close();
}
await browser.close();
console.log(errors.length ? errors.join('\n') : 'no page errors', '\nshots in', DIR);
