// Heart check-in, tasbih library and counts, Qur'an reading options, Sunnah readings,
// Juz and Saved tabs, and the Friday checklist, in a fresh Chrome at phone size.
//   node chrome/wellbeing-check.mjs [base=http://localhost:8081] [shots-dir]
// Friday features are checked on a Friday and their absence on a Thursday (fixed clock).
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright-core';

const BASE = (process.argv[2] ?? 'http://localhost:8081').replace(/\/$/, '');
const SHOTS = process.argv[3];
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
let failed = 0;
for (const ev of ['uncaughtException', 'unhandledRejection'])
  process.on(ev, (e) => {
    console.error(e);
    process.exit(1);
  });
const ok = (cond, name, detail = '') => {
  if (!cond) failed++;
  console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${detail !== '' ? ` (${detail})` : ''}`);
};
const shot = async (page, name) => SHOTS && page.screenshot({ path: join(SHOTS, `${name}.png`) });
// Numbers inside translated text are wrapped in direction marks (⁦…⁩), so "of 80" matches "of ⁦80⁩".
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const exact = (s) => (/\d/.test(s) ? new RegExp(`^${esc(s).replace(/\d+/g, (d) => `[\\u2066-\\u2069]?${d}[\\u2066-\\u2069]?`)}$`) : s);
const seen = (page, text, timeout = 8000) =>
  page
    .getByText(typeof text === 'string' ? exact(text) : text, { exact: typeof text === 'string' && !/\d/.test(text) })
    .first()
    .waitFor({ timeout })
    .then(() => true, () => false);

const FRIDAY = new Date('2026-12-04T10:00:00');
const THURSDAY = new Date('2026-12-03T10:00:00');

const browser = await chromium.launch({ channel: 'chrome', headless: true });
async function open(now) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await ctx.addInitScript(() => localStorage.setItem('khutbah.settings.v1', JSON.stringify({ onboarded: true })));
  const page = await ctx.newPage();
  await page.clock.setFixedTime(now);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  return { ctx, page, errors };
}

// ---- Home and the heart check-in (Friday) -------------------------------------
{
  const { ctx, page, errors } = await open(FRIDAY);
  await page.goto(`${BASE}/`);
  ok(await seen(page, 'How is your heart today?'), 'home shows the heart card');
  ok(await seen(page, 'Your Friday, step by step'), 'friday checklist on a Friday');
  await shot(page, '01-home-friday');

  await page.getByRole('checkbox', { name: 'Ghusl before Jumuʿah' }).click();
  ok((await page.getByRole('checkbox', { name: 'Ghusl before Jumuʿah' }).getAttribute('aria-checked')) === 'true', 'friday item ticks');

  await page.getByRole('button', { name: 'Anxious', exact: true }).click();
  ok(await seen(page, 'How strong is it?'), 'feeling opens the strength step');
  await page.getByRole('button', { name: /Quite a lot/ }).click();
  ok(await seen(page, 'For an anxious heart'), 'moment for the feeling');
  for (const k of ['A DUA FOR THIS', 'FROM THE SUNNAH', 'ONE SMALL STEP', 'BREATHE WITH DHIKR', 'WRITE IT DOWN']) ok(await seen(page, k, 12000), `moment card: ${k.toLowerCase()}`);
  ok(!(await seen(page, 'YOU DO NOT HAVE TO CARRY THIS ALONE', 500)), 'no support card for anxious at medium strength');
  await page.waitForTimeout(400);
  await shot(page, '02-heart-moment');

  await page.getByRole('button', { name: 'I’ll do this' }).click();
  ok(await seen(page, 'In shāʾ Allāh'), 'step commitment');
  await page.getByLabel('Write what is on your heart').fill('Exams next week');
  await page.getByRole('button', { name: 'Keep it private' }).click();
  ok(await seen(page, /Kept, only on this phone/), 'journal line kept');
  await page.getByRole('button', { name: 'Lighter' }).click();
  ok(await seen(page, /Alḥamdulillāh. Come back/), 'check-in reply');

  await page.getByRole('button', { name: 'Begin' }).click();
  ok(await seen(page, /Breathe in · 1 of 3/), 'breathing starts');

  await page.getByRole('button', { name: 'Close' }).click();
  // Values inside translated text are wrapped in direction marks (⁦…⁩).
  ok(await seen(page, /Today you named: \W*Anxious/), 'home remembers today’s feeling');
  await page.getByRole('tab', { name: 'You' }).click();
  ok(await seen(page, 'Your sky'), 'You tab opens');
  ok(await seen(page, 'Exams next week'), 'private note listed on You');
  await page.getByRole('tab', { name: 'Today' }).click();

  await page.getByRole('button', { name: 'More feelings →' }).click();
  await seen(page, 'Name the feeling. Naming it is the first step to easing it.');
  const feelings = ['Anxious', 'Afraid', 'Overwhelmed', 'Angry', 'Sad', 'Grieving', 'Lonely', 'Tired', 'Guilty', 'Far from Allah', 'Unsure', 'Grateful', 'Hopeful', 'At peace'];
  const shown = [];
  // Chips are hidden until their entrance animation starts; wait for the last family.
  await page.getByRole('button', { name: 'At peace', exact: true }).waitFor();
  for (const f of feelings) if ((await page.getByRole('button', { name: f, exact: true }).count()) > 0) shown.push(f);
  ok(shown.length === 14, 'fourteen feelings in the picker', shown.length);
  await shot(page, '03-heart-picker');
  await page.getByRole('button', { name: 'Grieving', exact: true }).click();
  await page.getByRole('button', { name: /It feels like too much/ }).click();
  ok(await seen(page, 'Let’s slow down first. Nothing needs solving right now.'), 'too much: slows down');
  ok(await seen(page, 'YOU DO NOT HAVE TO CARRY THIS ALONE', 12000), 'too much: support card');
  ok(await page.getByRole('button', { name: /Call Tele MANAS/ }).first().isVisible(), 'helpline button');
  ok(errors.length === 0, 'no page errors (home, heart)', errors.join(' | '));
  await ctx.close();
}

// ---- Thursday: no Friday card --------------------------------------------------
{
  const { ctx, page, errors } = await open(THURSDAY);
  await page.goto(`${BASE}/`);
  ok(await seen(page, 'How is your heart today?'), 'thursday home loads');
  ok(!(await seen(page, 'Your Friday, step by step', 1500)), 'no friday checklist on Thursday');
  const tabs = [];
  for (const name of ['Today', 'Live', 'Qur’an', 'Dhikr', 'You']) if ((await page.getByRole('tab', { name, exact: true }).count()) === 1) tabs.push(name);
  ok(tabs.length === 5, 'five tabs: Today, Live, Qur’an, Dhikr, You', tabs.join(', '));
  await page.getByRole('tab', { name: 'Dhikr', exact: true }).click();
  await page.waitForURL(/\/dhikr/);
  ok(await seen(page, 'After every salah'), 'Dhikr tab opens the tasbih');
  await page.getByRole('tab', { name: 'You', exact: true }).click();
  await page.getByRole('tab', { name: 'Night', exact: true }).click();
  await page.waitForTimeout(500);
  const bg = await page.evaluate(() => [...document.querySelectorAll('[role="tablist"]')].map((e) => getComputedStyle(e).backgroundColor).join(' '));
  ok(/17, 28, 24/.test(bg), 'You > Theme > Night turns the app to night colours', bg);
  await page.getByRole('tab', { name: 'Day', exact: true }).click();
  ok(errors.length === 0, 'no page errors (thursday)', errors.join(' | '));
  await ctx.close();
}

// ---- Tasbih ---------------------------------------------------------------------
{
  const { ctx, page, errors } = await open(THURSDAY);
  await page.goto(`${BASE}/tasbih`);
  ok(await seen(page, 'After every salah'), 'tasbih opens on after salah');
  ok(await seen(page, /Counts follow the sunnah/) && !(await page.getByRole('button', { name: '11 times' }).count()), 'sequence counts are locked');
  const ring = page.getByRole('button', { name: /^Count / });
  for (let i = 0; i < 33; i++) await ring.click();
  ok((await page.getByLabel('Done: SubḥānAllāh 33').count()) === 1, 'after 33 the sequence moves to the next line');
  ok((await ring.getAttribute('aria-label'))?.includes('Alḥamdulillāh'), 'second line is Alḥamdulillāh', await ring.getAttribute('aria-label'));
  await shot(page, '04-tasbih-sequence');

  await page.getByRole('button', { name: 'Change dhikr' }).click();
  ok(await seen(page, 'Choose a dhikr'), 'library opens');
  await page.getByRole('tab', { name: 'Jumuʿah' }).click();
  await shot(page, '05-tasbih-library-friday');
  await page.getByRole('button', { name: /Salawat on the Prophet ﷺ/ }).click();
  ok(await seen(page, 'of 80'), 'salawat opens with 80');
  await page.getByRole('button', { name: 'Why this dhikr' }).click();
  ok(await seen(page, /graded weak by many scholars/), 'weak narration is stated');

  await page.getByRole('button', { name: '11 times' }).click();
  ok(await seen(page, 'of 11'), 'count 11 chosen');
  for (let i = 0; i < 11; i++) await ring.click();
  ok(await seen(page, 'Done. Tap to begin again'), 'count 11 completes');
  await page.getByRole('button', { name: 'No limit' }).click();
  for (let i = 0; i < 35; i++) await ring.click();
  ok(await seen(page, 'Round 2'), 'no limit wraps into round 2');
  await page.getByRole('button', { name: 'Choose your own count' }).click();
  await page.getByLabel('Your own count').fill('15');
  await page.getByLabel('Your own count').press('Enter');
  ok(await seen(page, 'of 15'), 'own count 15');
  await page.getByRole('button', { name: '1000 times' }).click();
  ok(await seen(page, 'Round 1 of 31'), '1000 shows rounds of 33');
  await shot(page, '06-tasbih-counts');

  await page.goto(`${BASE}/tasbih?d=bedtime`);
  ok(await seen(page, 'Tasbih of Fāṭimah'), 'link opens a chosen dhikr');
  ok(errors.length === 0, 'no page errors (tasbih)', errors.join(' | '));
  await ctx.close();
}

// ---- Qur'an tab and reader --------------------------------------------------------
{
  const { ctx, page, errors } = await open(FRIDAY);
  await page.goto(`${BASE}/quran`);
  ok(await seen(page, 'FROM THE SUNNAH'), 'sunnah readings shown');
  ok(await seen(page, 'TODAY · JUMUʿAH'), 'Al-Kahf first on Friday');
  await shot(page, '07-quran-tab');
  await page.getByText('Juz', { exact: true }).click();
  ok(await seen(page, 'Juz 30'), 'juz list');
  await page.getByText(exact('Juz 30')).click();
  await page.waitForURL(/quran\/78/);
  ok(/quran\/78/.test(page.url()), 'juz 30 opens An-Naba');
  await page.goto(`${BASE}/quran`);
  await page.getByText('Saved', { exact: true }).click();
  ok(await seen(page, /Nothing saved yet/), 'saved tab empty state');

  await page.goto(`${BASE}/quran/1`);
  await page.getByRole('button', { name: 'Bookmark 1:2' }).click();
  await page.getByRole('button', { name: 'Reading options' }).click();
  ok(await seen(page, 'Read your way'), 'reading options open');
  await page.getByText('Arabic only', { exact: true }).click();
  await page.getByRole('switch', { name: 'Memorise' }).click();
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  ok(await seen(page, /Recite it, then tap to check/), 'memorise hides the ayah');
  ok(!(await seen(page, /All praise is due to Allah|All praise is for Allah|Praise be to Allah/, 800)), 'arabic only hides the translation');
  await shot(page, '08-reader-memorise');
  await page.getByRole('button', { name: 'Reveal this ayah' }).first().click();
  await page.getByRole('button', { name: 'Reading options' }).click();
  await page.getByText('Translation only', { exact: true }).click();
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  ok(!(await seen(page, /Recite it, then tap to check/, 800)), 'translation only turns memorise off');
  await page.goto(`${BASE}/quran`);
  await page.getByText(/^Saved/).click();
  ok(await seen(page, /ayah \W*2\W* · 1:2/), 'saved tab lists the bookmark');
  ok(errors.length === 0, 'no page errors (quran)', errors.join(' | '));
  await ctx.close();
}

await browser.close();
console.log(failed ? `\n${failed} check(s) failed` : '\nAll checks passed');
process.exit(failed ? 1 : 0);
