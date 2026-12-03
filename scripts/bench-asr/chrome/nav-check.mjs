// Navigation, calendar and qibla compass check, in its own Chrome at phone size.
// Run it against a build served like GitHub Pages (under /khutbah/), because that
// is where links once broke:
//   node scripts/deploy-pages.mjs --build
//   PAGES_DIR=C:/dev/khutbah-pages-build node chrome/serve-pages.mjs 8096
//   node chrome/nav-check.mjs [base=http://localhost:8096/khutbah]
// The compass is driven with simulated phone sensor events (Android and iPhone).
import { chromium } from 'playwright-core';

const BASE = (process.argv[2] ?? 'http://localhost:8096/khutbah').replace(/\/$/, '');
const AHMEDABAD = { name: 'Ahmedabad', lat: 23.0225, lng: 72.5714 };
let failed = 0;
// A crash (a timeout, a missing element) is reported the same way.
for (const ev of ['uncaughtException', 'unhandledRejection'])
  process.on(ev, (e) => {
    if (process.env.GITHUB_ACTIONS) console.log(`::error title=nav-check.mjs crashed::${String(e?.message ?? e).split('\n')[0]}`);
    console.error(e);
    process.exit(1);
  });
const ok = (cond, name, detail = '') => {
  if (!cond) failed++;
  // On GitHub, a failed check is also an annotation, readable without signing in.
  if (!cond && process.env.GITHUB_ACTIONS) console.log(`::error title=nav-check.mjs::${name}${detail !== '' ? ` (${String(detail).replace(/\r?\n/g, ' ')})` : ''}`);
  console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${detail ? ` (${detail})` : ''}`);
};
const path = (page) => new URL(page.url()).pathname.replace(/^\/khutbah/, '') || '/';

const browser = await chromium.launch({ channel: 'chrome', headless: true });
async function open(settings = {}, init) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await ctx.addInitScript((s) => localStorage.setItem('khutbah.settings.v1', JSON.stringify({ onboarded: true, ...s })), settings);
  if (init) await ctx.addInitScript(init);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  return { ctx, page, errors };
}
const home = async (page) => {
  await page.goto(`${BASE}/`);
  await page.getByText('How is your heart today?').waitFor();
};
const title = (page) => page.locator('text=/\\d{4} AH$/').first().textContent();

// ---- Home links (they stayed on Home on GitHub Pages before the route rename)
{
  const { ctx, page, errors } = await open();
  await home(page);
  await page.getByRole('link', { name: 'Calendar', exact: true }).first().click();
  await page.waitForURL(/\/calendar$/);
  ok(path(page) === '/calendar', 'Home > Calendar tile opens the calendar', path(page));

  await home(page);
  await page.getByText(/A fitting topic this week/).click();
  await page.waitForURL(/\/calendar\/[\w-]+$/);
  ok(/^\/calendar\/[\w-]+$/.test(path(page)), 'Home > topic of the week opens its page', path(page));
  ok(!(await page.getByText(/not found/i).count()), 'topic page is not "not found"');

  await home(page);
  await page.getByRole('button', { name: 'Calendar', exact: true }).or(page.getByRole('link', { name: 'Calendar', exact: true })).first().click();
  await page.waitForURL(/\/calendar$/);
  ok(path(page) === '/calendar', 'Home > Coming up > Calendar', path(page));

  await home(page);
  await page.getByRole('button', { name: 'All', exact: true }).or(page.getByRole('link', { name: 'All', exact: true })).first().click();
  await page.waitForURL(/\/jumuah$/);
  ok(path(page) === '/jumuah', 'Home > Recent khutbahs > All', path(page));

  await home(page);
  await page.getByRole('tab', { name: /Live/ }).first().click();
  await page.waitForURL(/\/jumuah$/);
  ok(path(page) === '/jumuah', 'Live tab', path(page));
  // A khutbah card reads "<title> / <speaker> · <mosque>".
  await page.getByRole('link').filter({ hasText: ' · ' }).first().click().catch(() => {});
  await page.waitForURL(/\/recorded\/[\w-]+$/, { timeout: 5000 }).catch(() => {});
  ok(/^\/recorded\/[\w-]+$/.test(path(page)), 'a khutbah card opens the khutbah', path(page));

  // A deep link straight to the calendar (the 404.html fallback on Pages).
  await page.goto(`${BASE}/calendar`);
  await page.locator('text=/\\d{4} AH$/').first().waitFor();
  ok(true, 'deep link to /calendar loads');
  ok(errors.length === 0, 'no page errors', errors.join(' | '));
  await ctx.close();
}

// ---- Calendar: month arrows, back to this month, special days
{
  const { ctx, page, errors } = await open();
  await page.goto(`${BASE}/calendar`);
  const first = await title(page);
  await page.getByRole('button', { name: 'Next month' }).click();
  await page.waitForTimeout(300);
  const second = await title(page);
  ok(second !== first && path(page) === '/calendar', 'Next month changes the month and stays on the calendar', `${first} -> ${second}`);
  ok(await page.getByRole('button', { name: 'Back to this month' }).isVisible(), '"Back to this month" shows');
  await page.getByRole('button', { name: 'Previous month' }).click();
  await page.getByRole('button', { name: 'Previous month' }).click();
  await page.waitForTimeout(300);
  const third = await title(page);
  ok(third !== first && third !== second, 'Previous month goes back past this month', third);
  await page.getByRole('button', { name: 'Back to this month' }).click();
  await page.waitForTimeout(300);
  ok((await title(page)) === first, 'Back to this month returns', await title(page));

  // Today is marked, and every month has 29 or 30 days.
  for (let i = 0; i < 12; i++) {
    const days = await page.locator('[aria-label*=" AH"], [aria-label]').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')).filter((l) => /^\d{1,2} [A-Z][^,]+, \w+day/.test(l)));
    const n = new Set(days.map((l) => l.split(',')[0])).size;
    if (n < 29 || n > 30) ok(false, `month ${i} has 29 or 30 days`, `${n} in ${await title(page)}`);
    await page.getByRole('button', { name: 'Next month' }).click();
    await page.waitForTimeout(120);
  }
  ok(true, '12 months walked forward, each with 29 or 30 days');

  // Tap a special day in the grid (walk forward until a month has one).
  await page.goto(`${BASE}/calendar`);
  await page.locator('text=/\\d{4} AH$/').first().waitFor();
  let tapped = false;
  for (let i = 0; i < 12 && !tapped; i++) {
    const special = page.locator('[role=button][aria-label*=": "]').first();
    if (await special.count()) {
      const label = await special.getAttribute('aria-label');
      await special.click();
      await page.waitForURL(/\/calendar\/[\w-]+$/);
      ok(/^\/calendar\/[\w-]+$/.test(path(page)), 'tapping a special day opens it', `${label} -> ${path(page)}`);
      tapped = true;
    } else {
      await page.getByRole('button', { name: 'Next month' }).click();
      await page.waitForTimeout(150);
    }
  }
  ok(tapped, 'found a special day to tap within 12 months');
  await page.goBack();
  await page.locator('text=/\\d{4} AH$/').first().waitFor();
  ok(path(page) === '/calendar', 'back from a day returns to the calendar', path(page));
  ok(errors.length === 0, 'no page errors', errors.join(' | '));
  await ctx.close();
}

// ---- Calendar details: the specific day opens (not the period around it), years on a range, daylight saving
{
  const { ctx, page } = await open();
  await page.goto(`${BASE}/calendar`);
  await page.locator('text=/\\d{4} AH$/').first().waitFor();
  // Walk to Dhul Hijjah and tap the 10th: Eid al-Adha, not "the first ten days".
  for (let i = 0; i < 13 && !/Dhul Hijjah/.test(await title(page)); i++) {
    await page.getByRole('button', { name: 'Next month' }).click();
    await page.waitForTimeout(120);
  }
  await page.locator('[role=button][aria-label^="10 Dhul Hijjah"]').first().click();
  await page.waitForURL(/\/calendar\/[\w-]+$/);
  ok(path(page) === '/calendar/eid-al-adha', '10 Dhul Hijjah in the grid opens Eid al-Adha', path(page));
  await page.goto(`${BASE}/calendar`);
  await page.locator('text=/\\d{4} AH$/').first().waitFor();
  // A month that runs from one year into the next names both years.
  let span = '';
  for (let i = 0; i < 13 && !span; i++) {
    const intro = await page.getByText(/ – /).first().textContent().catch(() => '');
    if (/Dec/.test(intro) && /Jan/.test(intro)) span = intro;
    else {
      await page.getByRole('button', { name: 'Next month' }).click();
      await page.waitForTimeout(120);
    }
  }
  ok(/Dec \d{4} – Jan \d{4}/.test(span), 'a December–January month shows both years', span.replace(/.*· /, ''));
  await ctx.close();
}
{
  // New York, a week after the clocks went forward: Shawwal 1448 still has every day under its weekday.
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: 'America/New_York' });
  await ctx.addInitScript(() => localStorage.setItem('khutbah.settings.v1', JSON.stringify({ onboarded: true })));
  const page = await ctx.newPage();
  await page.clock.setFixedTime(new Date('2027-03-20T12:00:00-04:00'));
  await page.goto(`${BASE}/calendar`);
  await page.locator('text=/\\d{4} AH$/').first().waitFor();
  const labels = await page.locator('[aria-label*="Shawwal, "]').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')));
  const days = new Set(labels.map((l) => l.split(',')[0]));
  ok(days.has('6 Shawwal') && days.size >= 29, 'daylight saving: no day goes missing (6 Shawwal = Sunday 14 March)', `${days.size} days`);
  await ctx.close();
}

// ---- Qibla on Android Chrome: 'deviceorientationabsolute' events
const orient = (page, type, e) =>
  page.evaluate(
    ([type, e]) => {
      const ev = new Event(type);
      Object.assign(ev, { absolute: true, ...e });
      window.dispatchEvent(ev);
    },
    [type, e],
  );
const compass = async (page) => {
  const el = page.locator('[aria-label^="Compass"]').first();
  const label = await el.getAttribute('aria-label');
  const transform = await el.evaluate((n) => n.style.transform || getComputedStyle(n).transform);
  const deg = Number(/rotate\((-?[\d.e-]+)deg\)/.exec(transform)?.[1] ?? NaN);
  const facing = Number(/facing (\d+)/.exec(label)?.[1] ?? NaN);
  return { label, deg, facing };
};
{
  const { ctx, page, errors } = await open({ place: AHMEDABAD });
  await page.goto(`${BASE}/qibla`);
  await page.getByText('from north').waitFor();
  const bearing = Number(/(\d+)° from north/.exec(await page.getByText('from north').textContent())[1]);
  ok(bearing > 255 && bearing < 275, 'qibla bearing from Ahmedabad is about west', `${bearing}°`);

  // Phone flat, turning slowly all the way round: the dial follows every step.
  let prev = null;
  let worstJump = 0;
  let followed = 0;
  for (let a = 0; a <= 720; a += 15) {
    await orient(page, 'deviceorientationabsolute', { alpha: a % 360, beta: 2, gamma: -1 });
    await page.waitForTimeout(40);
    const c = await compass(page);
    if (prev && Number.isFinite(c.deg)) worstJump = Math.max(worstJump, Math.abs(c.deg - prev.deg));
    if (Number.isFinite(c.facing)) followed++;
    prev = c;
  }
  ok(followed > 40, 'the compass is live (heading updates as the phone turns)', `${followed} readings`);
  ok(worstJump < 30, 'the dial turns smoothly, never spinning the long way round', `largest step ${worstJump.toFixed(1)}°`);

  // Hold still at heading 0 (north): 'turn left about 94°'.
  for (let i = 0; i < 25; i++) {
    await orient(page, 'deviceorientationabsolute', { alpha: 0, beta: 3, gamma: 2 });
    await page.waitForTimeout(16);
  }
  await page.waitForTimeout(150);
  let c = await compass(page);
  ok(Math.abs(c.facing) <= 1 || Math.abs(c.facing - 360) <= 1, 'facing north reads 0° with a small tilt', c.label);
  const turn = await page.getByText(/^Turn (left|right)/).textContent();
  ok(/Turn left/.test(turn), 'tells you which way to turn', turn);

  // Turn to face the qibla: heading = 360 - alpha.
  for (let i = 0; i < 30; i++) {
    await orient(page, 'deviceorientationabsolute', { alpha: 360 - bearing, beta: 4, gamma: -3 });
    await page.waitForTimeout(16);
  }
  await page.waitForTimeout(200);
  ok(await page.getByText('You are facing the qibla.').isVisible(), 'facing the qibla says so', (await compass(page)).label);
  ok(errors.length === 0, 'no page errors', errors.join(' | '));
  await ctx.close();
}

// ---- Qibla on a computer: no compass events, so it says so (after 3.5 s)
{
  const { ctx, page } = await open({ place: AHMEDABAD });
  await page.goto(`${BASE}/qibla`);
  await page.getByText('This device has no compass', { exact: false }).waitFor({ timeout: 8000 }).catch(() => {});
  ok(await page.getByText('This device has no compass', { exact: false }).isVisible(), 'a computer with no compass is told so');
  await ctx.close();
}

// ---- Qibla on iPhone Safari: tap to allow, then webkitCompassHeading
{
  const { ctx, page, errors } = await open({ place: AHMEDABAD }, () => {
    delete Window.prototype.ondeviceorientationabsolute;
    delete window.ondeviceorientationabsolute;
    window.DeviceOrientationEvent.requestPermission = () => Promise.resolve('granted');
  });
  await page.goto(`${BASE}/qibla`);
  const btn = page.getByRole('button', { name: 'Turn on the compass' });
  await btn.waitFor({ timeout: 8000 }).catch(() => {});
  ok(await btn.isVisible(), 'iPhone: asks to turn on the compass');
  await btn.click();
  for (let h = 0; h <= 180; h += 10) {
    await orient(page, 'deviceorientation', { alpha: 0, beta: 10, gamma: 0, absolute: false, webkitCompassHeading: h, webkitCompassAccuracy: 10 });
    await page.waitForTimeout(30);
  }
  for (let i = 0; i < 25; i++) {
    await orient(page, 'deviceorientation', { alpha: 0, beta: 10, gamma: 0, absolute: false, webkitCompassHeading: 180, webkitCompassAccuracy: 10 });
    await page.waitForTimeout(16);
  }
  await page.waitForTimeout(150);
  const c = await compass(page);
  ok(Math.abs(c.facing - 180) <= 1, 'iPhone: the compass follows webkitCompassHeading', c.label);
  ok(errors.length === 0, 'no page errors', errors.join(' | '));
  await ctx.close();
}

// ---- Qibla on iPhone when motion access is denied: says so, and offers to try again
{
  const { ctx, page } = await open({ place: AHMEDABAD }, () => {
    delete Window.prototype.ondeviceorientationabsolute;
    delete window.ondeviceorientationabsolute;
    window.DeviceOrientationEvent.requestPermission = () => Promise.resolve('denied');
  });
  await page.goto(`${BASE}/qibla`);
  await page.getByRole('button', { name: 'Turn on the compass' }).click();
  await page.getByText(/Motion access wasn’t allowed/).waitFor({ timeout: 5000 }).catch(() => {});
  ok(await page.getByText(/Motion access wasn’t allowed/).isVisible(), 'iPhone, access denied: explains how to allow it');
  ok(await page.getByRole('button', { name: 'Try again' }).isVisible(), 'iPhone, access denied: offers "Try again"');
  await ctx.close();
}

// ---- Qibla with no place: the location buttons
{
  const { ctx, page } = await open();
  await page.goto(`${BASE}/qibla`);
  await page.getByText('Set your location').waitFor();
  ok(await page.getByRole('button', { name: 'Use my location' }).isVisible(), 'no place: offers "Use my location"');
  await page.getByRole('button', { name: 'Choose my city' }).click();
  await page.waitForURL(/\/settings$/);
  ok(path(page) === '/settings', '"Choose my city" opens Settings', path(page));
  await ctx.close();
}

await browser.close();
console.log(failed ? `\n${failed} FAILED` : '\nall passed');
process.exit(failed ? 1 : 0);
