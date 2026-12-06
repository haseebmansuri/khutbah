// Mosque broadcast end to end, in its own Chrome: the mosque dashboard (profile, directory link,
// timings), the imam console (fake recogniser), a listener's phone and the TV screen at once,
// pause, end and the saved notes; then the directory, the poster, the khutbah library and credits;
// then a mosque account: sign in by code, ask to manage a masjid, approval, publish, committee.
// Needs the app (Expo dev server or a static build) and the demo server on :4000 started with
// sign-in codes shown (npm run server:dev), and ADMIN_TOKEN in app/.env (the operator's sign-in).
//   node chrome/broadcast-check.mjs [base=http://localhost:8081]
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';

const BASE = (process.argv[2] ?? 'http://localhost:8081').replace(/\/$/, '');
const TOKEN = (readFileSync(new URL('../../../app/.env', import.meta.url), 'utf8').match(/^ADMIN_TOKEN=(.*)$/m)?.[1] ?? '').trim();
let failed = 0;
// A crash (a timeout, a missing element) is reported the same way.
for (const ev of ['uncaughtException', 'unhandledRejection'])
  process.on(ev, (e) => {
    if (process.env.GITHUB_ACTIONS) console.log(`::error title=broadcast-check.mjs crashed::${String(e?.message ?? e).split('\n')[0]}`);
    console.error(e);
    process.exit(1);
  });
const ok = (cond, name, detail = '') => {
  if (!cond) failed++;
  // On GitHub, a failed check is also an annotation, readable without signing in.
  if (!cond && process.env.GITHUB_ACTIONS) console.log(`::error title=broadcast-check.mjs::${name}${detail !== '' ? ` (${String(detail).replace(/\r?\n/g, ' ')})` : ''}`);
  console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${detail !== '' ? ` (${detail})` : ''}`);
};

const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });

/** A stand-in for the browser's recogniser, driven with window.__emit([[text, isFinal], ...]). */
function fakeRecognition() {
  window.__recs = [];
  class FakeRec {
    constructor() {
      window.__recs.push(this);
    }
    start() {
      this.started = true;
    }
    stop() {
      this.stopped = true;
      setTimeout(() => this.onend?.(), 10);
    }
    abort() {
      this.aborted = true;
      setTimeout(() => this.onend?.(), 10);
    }
  }
  window.webkitSpeechRecognition = FakeRec;
  window.SpeechRecognition = FakeRec;
  window.__emit = (list) => {
    const r = window.__recs.filter((x) => x.started && !x.stopped && !x.aborted).at(-1);
    r?.onresult?.({ resultIndex: 0, results: list.map(([t, f]) => Object.assign([{ transcript: t }], { isFinal: f })) });
  };
}

async function open({ size = { width: 390, height: 844 }, mobile = true, init = [], token = false } = {}) {
  const ctx = await browser.newContext({ viewport: size, isMobile: mobile, hasTouch: mobile, permissions: ['microphone'] });
  await ctx.addInitScript(
    ([tok]) => {
      if (!localStorage.getItem('khutbah.settings.v1')) localStorage.setItem('khutbah.settings.v1', JSON.stringify({ onboarded: true, language: 'en', place: { name: 'Ahmedabad', lat: 23.0225, lng: 72.5714, tz: 'Asia/Kolkata' } }));
      if (tok) localStorage.setItem('khutbah.admin.v1', tok);
    },
    [token ? TOKEN : ''],
  );
  for (const f of init) await ctx.addInitScript(f);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('dialog', (d) => d.accept());
  return { ctx, page, errors };
}
// Page text without the bidi isolation marks the app puts around numbers and names (U+2066-2069).
const text = (page) => page.evaluate(() => document.body.innerText.replace(/[⁦-⁩]/g, ''));
const strip = (s) => s.replace(/[ً-ٰٟۖ-ۭ]/g, '').replace(/[آأإٱ]/g, 'ا');

// ---- 1. Mosque dashboard: profile linked to a directory entry, with a Jumu'ah time
const imam = await open({ size: { width: 1440, height: 900 }, mobile: false, init: [fakeRecognition], token: true });
await imam.page.goto(`${BASE}/mosque`);
await imam.page.getByLabel('Name', { exact: true }).fill('Ahmed Shah Mosque');
await imam.page.getByLabel('Find your masjid in the directory').fill('Ahmed Shah');
await imam.page.getByRole('button', { name: /Ahmed Shah Mosque/ }).first().click();
ok(await imam.page.getByText(/your timings show on its page/).isVisible(), 'dashboard: linked to its directory entry');
await imam.page.getByLabel('Jumu‘ah jama‘at', { exact: true }).fill('25:99');
await imam.page.getByRole('button', { name: /^Save( and publish)?$/ }).click();
ok(await imam.page.getByText('Use 24-hour time, e.g. 13:30.').isVisible(), 'dashboard: a wrong time is refused with a reason');
await imam.page.getByLabel('Jumu‘ah jama‘at', { exact: true }).fill('13:30');
await imam.page.getByLabel('Fajr').fill('05:45');
await imam.page.getByRole('button', { name: /^Save( and publish)?$/ }).click();
await imam.page.getByText(/^Saved, and shown on the masjid’s page/).waitFor({ timeout: 10_000 }).catch(() => {});
ok(await imam.page.getByText(/^Saved, and shown on the masjid’s page/).isVisible(), 'dashboard: saved and published for everyone');
ok(await imam.page.getByText(/Past broadcasts/).isVisible(), 'dashboard: past broadcasts section (signed in)');

// ---- 2. The masjid's page shows the timings
await imam.page.goto(`${BASE}/masjids`);
await imam.page.getByRole('button', { name: /Ahmed Shah Mosque/ }).first().waitFor();
let body = await text(imam.page);
ok(/\d+ masjids/i.test(body) && body.includes('Ahmed Shah Mosque'), 'directory lists the masjids', body.match(/\d+ masjids[^\n]*/i)?.[0]);
ok(body.includes('OpenStreetMap contributors'), 'directory credits OpenStreetMap');
await imam.page.getByLabel('Search').fill('zzzz');
ok(await imam.page.getByText(/No masjid matches/).isVisible(), 'directory: empty search says so');
await imam.page.getByLabel('Search').fill('ahmed shah');
// (the last match is the directory row; a "Live now" row for the same masjid can come first)
await imam.page.getByRole('button', { name: /Ahmed Shah Mosque/ }).last().click();
await imam.page.waitForURL(/\/masjids\/osm-/, { waitUntil: 'commit' });
await imam.page.getByText('Jumu‘ah and jama‘at').waitFor();
const masjidUrl = imam.page.url();
body = await text(imam.page);
ok(body.includes('1:30 pm') && body.includes('5:45 am'), 'masjid page shows the timings the masjid added');
ok((await imam.page.locator('iframe[title^="Map of"]').count()) === 1, 'masjid page shows a map');

// ---- 3. Console: start a broadcast
await imam.page.goto(`${BASE}/console`);
await imam.page.getByRole('button', { name: /Start live khutbah/ }).waitFor();
ok((await imam.page.getByRole('button', { name: /Ahmed Shah Mosque/, pressed: true }).count()) === 1, 'console: masjid chosen from the dashboard');
// This check drives the browser's words directly: no accurate words, even when the recogniser runs (accurate-check.mjs covers them).
if (await imam.page.getByRole('button', { name: 'Instant only' }).count()) await imam.page.getByRole('button', { name: 'Instant only' }).click();
await imam.page.getByRole('button', { name: /Start live khutbah/ }).click();
await imam.page.getByText('LISTENERS JOIN WITH').waitFor({ timeout: 15000 });
const code = (await text(imam.page)).match(/Code\s*\n?\s*([A-Z2-9]{6})/)?.[1];
ok(!!code, 'console: live, with a join code', code);
ok((await imam.page.locator('svg').filter({ has: imam.page.locator('path') }).count()) > 0, 'console: QR code drawn');

// ---- 4. A listener's phone and the TV join
const phone = await open();
await phone.page.goto(`${BASE}/live/${code}`);
await phone.page.getByRole('tablist', { name: 'Translation language' }).waitFor({ timeout: 15000 });
const tv = await open({ size: { width: 1920, height: 1080 }, mobile: false });
// With ?qr=1 the TV page adds the side panel (masjid, QR code); without it, only the khutbah.
await tv.page.goto(`${BASE}/tv/${code}?qr=1`);
await tv.page.getByText('Scan to follow in your language').waitFor({ timeout: 15000 });
await tv.page.goto(`${BASE}/tv/${code}`);
await tv.page.getByText('The khutbah will appear here when the imam begins.').waitFor({ timeout: 15000 });
ok(!(await tv.page.getByText('Scan to follow in your language').count()) && !(await tv.page.getByRole('tab').count()), 'TV: only the khutbah (no QR panel, no buttons)');
await imam.page.waitForTimeout(1200);
ok(/2 listeners/.test(await text(imam.page)), 'console: counts the phone and the TV as listeners', (await text(imam.page)).match(/\d+ listeners?/)?.[0]);

// ---- 5. The imam speaks: a formula, a verse, his own words
await imam.page.evaluate(() => window.__emit([['ان الحمد لله نحمده', false]]));
await phone.page.waitForTimeout(700);
ok(strip(await text(phone.page)).includes('ان الحمد لله نحمده'), 'phone: words appear while the imam is still speaking');
await imam.page.evaluate(() => window.__emit([['ان الحمد لله نحمده ونستعينه ونستغفره', true]]));
await imam.page.waitForTimeout(1800);
await imam.page.evaluate(() => window.__emit([['ان الحمد لله نحمده ونستعينه ونستغفره', true], ['يا ايها الذين امنوا اتقوا الله حق تقاته ولا تموتن الا وانتم مسلمون', true]]));
await imam.page.waitForTimeout(1800);
await imam.page.evaluate(() =>
  window.__emit([
    ['ان الحمد لله نحمده ونستعينه ونستغفره', true],
    ['يا ايها الذين امنوا اتقوا الله حق تقاته ولا تموتن الا وانتم مسلمون', true],
    ['عباد الله اوصيكم ونفسي بتقوى الله في السر والعلن', true],
  ]),
);
await imam.page.waitForTimeout(2500);
body = await text(phone.page);
ok(/إِنَّ الْحَمْدَ لِلَّهِ/.test(body), 'phone: a known formula in its verified vowelled text');
ok(/praise/i.test(body), 'phone: the formula’s checked translation', body.match(/[^\n]*praise[^\n]*/i)?.[0]?.slice(0, 80));
ok(/\(3:102\)/.test(body) && /ٱ/.test(body), 'phone: the recited verse in the Uthmani text with its verified translation (3:102)');
ok(strip(body).includes('عباد الله اوصيكم'), 'phone: the imam’s own sentence');
ok((await phone.page.locator('text=KHUTBAH · ARABIC').count()) === 1 && (await phone.page.getByText(/^TRANSLATION · /).count()) === 1, 'phone: two paragraphs, no cards');
const tvBody = await text(tv.page);
ok(/\(3:102\)/.test(tvBody) && strip(tvBody).includes('عباد الله اوصيكم'), 'TV: shows the Arabic and the translation');
// The remote's right arrow changes the translation (English → Hindi → Urdu).
const before = await text(tv.page);
await tv.page.keyboard.press('ArrowRight');
await tv.page.waitForTimeout(400);
ok((await text(tv.page)) !== before && /[ऀ-ॿ]/.test(await text(tv.page)), 'TV: the right arrow switches the translation (to Hindi)');
await tv.page.keyboard.press('ArrowRight');
await tv.page.waitForTimeout(400);
ok(/\(3:102\)/.test(await text(tv.page)) && /[؀-ۿ]{3,}.*\(3:102\)/s.test(await text(tv.page)), 'TV: and again to Urdu');

// ---- 6. Pause and resume
// Wait for the outcome (up to 5 s) rather than a fixed time: CI machines are slower.
const paused = phone.page.getByText(/The mosque has paused the broadcast/);
await imam.page.getByRole('button', { name: 'Pause' }).click();
await paused.waitFor({ timeout: 5000 }).catch(() => {});
ok(await paused.isVisible(), 'phone: told when the mosque pauses');
await imam.page.getByRole('button', { name: 'Resume' }).click();
await paused.waitFor({ state: 'detached', timeout: 5000 }).catch(() => {});
ok(!(await paused.count()), 'phone: carries on when the mosque resumes');

// ---- 7. The masjid page shows it live; the poster points at the masjid page
await phone.page.goto(masjidUrl);
await phone.page.getByText('LIVE NOW').waitFor({ timeout: 8000 }).catch(() => {});
ok(await phone.page.getByText('LIVE NOW').isVisible(), 'masjid page: shows the live khutbah');
ok((await text(phone.page)).includes('1:30 pm'), 'masjid page on another phone: the timings the masjid published');
await phone.page.getByRole('button', { name: 'Follow the khutbah' }).click();
await phone.page.waitForURL(new RegExp(`/live/${code}`), { waitUntil: 'commit' });
await phone.page.getByRole('tablist', { name: 'Translation language' }).waitFor();
// What was said so far arrives just after the page appears: give it up to 8 s.
let rejoined = '';
for (let t = Date.now(); Date.now() - t < 8000; await phone.page.waitForTimeout(250)) {
  rejoined = strip(await text(phone.page));
  if (rejoined.includes('عباد الله اوصيكم')) break;
}
ok(rejoined.includes('عباد الله اوصيكم'), 'phone: rejoining shows everything said so far');
const poster = await tv.ctx.newPage();
await poster.goto(`${BASE}/poster/${code}`);
await poster.getByText(/Follow the khutbah in your language/).waitFor();
await poster.getByText(/\/masjids\/osm-/).waitFor({ timeout: 8000 }).catch(() => {});
ok((await text(poster)).includes('/masjids/osm-'), 'poster: QR opens the masjid page, so it works every week');

// ---- 8. End: the phone saves the khutbah with its notes
await imam.page.getByRole('button', { name: 'End khutbah' }).click();
await imam.page.getByText(/Khutbah ended ·/).waitFor({ timeout: 8000 });
await phone.page.getByText(/Khutbah ended/).waitFor({ timeout: 8000 });
await phone.page.waitForTimeout(1200);
const saved = await phone.page.evaluate(() => JSON.parse(localStorage.getItem('khutbah.saved.v1') || '[]'));
ok(saved.length === 1 && saved[0].source === 'live' && saved[0].lines.some((l) => l.verses?.some((v) => v.key === '3:102')), 'phone: khutbah saved once, with the verse', `${saved.length} saved`);
ok(await phone.page.getByText(/Qur’an in this khutbah/).isVisible(), 'phone: verses listed after the end');
ok(/Khutbah ended/i.test(await text(tv.page)), 'TV: shows the end');

// ---- 9. Library and credits
await phone.page.goto(`${BASE}/khutbahs`);
await phone.page.getByLabel('Search').fill('praise');
await phone.page.waitForTimeout(400);
ok(/Heard · Ahmed Shah Mosque/.test(await text(phone.page)), 'library: finds the khutbah by a word of its translation');
await phone.page.getByLabel('Search').fill('اوصيكم');
await phone.page.waitForTimeout(400);
ok(/Heard · Ahmed Shah Mosque/.test(await text(phone.page)), 'library: finds it by an Arabic word');
await phone.page.getByText(/From mosque broadcasts/).waitFor({ timeout: 6000 }).catch(() => {});
ok(/From mosque broadcasts/.test(await text(phone.page)), 'library: also finds it in the server’s broadcast transcripts');
await phone.page.getByLabel('Search').fill('qwertyuiop');
ok(await phone.page.getByText(/Nothing matches/).isVisible(), 'library: no match says so');
await phone.page.goto(`${BASE}/credits`);
await phone.page.getByText(/sources are under licence review/).waitFor();
ok((await text(phone.page)).includes('UNDER REVIEW') && (await text(phone.page)).includes('ODbL'), 'credits: sources with their licence status');

// ---- 10. Signed out: the console asks to sign in; a wrong admin token is refused
const stranger = await open({ size: { width: 1280, height: 800 }, mobile: false });
await stranger.page.goto(`${BASE}/console`);
await stranger.page.getByText('Sign in for your masjid').waitFor({ timeout: 8000 }).catch(() => {});
ok(await stranger.page.getByText('Sign in for your masjid').isVisible(), 'console: asks to sign in when not signed in');
await stranger.page.getByRole('button', { name: 'Use the server’s admin token' }).click();
await stranger.page.getByLabel('Admin token').fill('wrong');
await stranger.page.getByRole('button', { name: 'Sign in' }).click();
await stranger.page.getByText('That admin token is not right.').waitFor({ timeout: 5000 }).catch(() => {});
ok(await stranger.page.getByText('That admin token is not right.').isVisible(), 'console: a wrong token is refused');

// ---- 11. A mosque account: sign in by code, ask to manage a masjid, approval, publish, committee
const email = `committee.${Date.now()}@example.org`;
const member = await open({ size: { width: 1280, height: 900 }, mobile: false });
await member.page.goto(`${BASE}/mosque`);
await member.page.getByLabel('Email or mobile number').fill('not an address');
await member.page.getByRole('button', { name: 'Send a sign-in code' }).click();
await member.page.getByText('Enter an email address or a mobile number.').waitFor({ timeout: 5000 }).catch(() => {});
ok(await member.page.getByText('Enter an email address or a mobile number.').isVisible(), 'sign-in: a wrong address is refused with a reason');
await member.page.getByLabel('Email or mobile number').fill(email);
await member.page.getByRole('button', { name: 'Send a sign-in code' }).click();
await member.page.getByText(/your code is \d{6}/).waitFor({ timeout: 8000 }).catch(() => {});
const devCode = (await text(member.page)).match(/your code is (\d{6})/)?.[1];
ok(!!devCode, 'sign-in: a code is sent (shown by the development server)');
await member.page.getByLabel('Code').fill(devCode === '000000' ? '111111' : '000000');
await member.page.getByRole('button', { name: 'Sign in', exact: true }).click();
await member.page.getByText('That code is not right.').waitFor({ timeout: 5000 }).catch(() => {});
ok(await member.page.getByText('That code is not right.').isVisible(), 'sign-in: a wrong code is refused');
await member.page.getByLabel('Code').fill(devCode ?? '');
await member.page.getByRole('button', { name: 'Sign in', exact: true }).click();
await member.page.getByText(/Signed in as/).waitFor({ timeout: 8000 }).catch(() => {});
ok((await text(member.page)).includes(`Signed in as ${email}`), 'sign-in: signed in with the code');
ok(/doesn’t manage a masjid yet/.test(await text(member.page)), 'dashboard: a new account manages no masjid');
await member.page.getByLabel('Find your masjid in the directory').fill('Baba Lului');
await member.page.getByRole('button', { name: /Baba Lului/ }).first().click();
await member.page.getByRole('button', { name: 'Ask to manage this masjid' }).click();
await member.page.getByText(/waiting for approval/).first().waitFor({ timeout: 8000 }).catch(() => {});
ok(/waiting for approval/i.test(await text(member.page)), 'dashboard: the request waits for approval');
await member.page.getByRole('button', { name: 'Save' }).click();
await member.page.getByText(/It is published once you manage this masjid/).waitFor({ timeout: 5000 }).catch(() => {});
ok(await member.page.getByText(/It is published once you manage this masjid/).isVisible(), 'dashboard: not published before approval');

// The operator (signed in with the admin token) approves it.
await imam.page.goto(`${BASE}/mosque`);
await imam.page.getByText('Requests waiting for approval').waitFor({ timeout: 8000 });
await imam.page.getByText(email, { exact: false }).first().waitFor({ timeout: 8000 }).catch(() => {});
const request = imam.page.locator('div').filter({ hasText: 'Manage: Baba Lului' }).filter({ hasText: email }).filter({ has: imam.page.getByRole('button', { name: 'Approve' }) }).last();
ok((await request.count()) > 0, 'operator: the request is in the queue, with who asked');
await request.getByRole('button', { name: 'Approve' }).click();
await imam.page.waitForTimeout(1000);
ok(!(await text(imam.page)).includes(email), 'operator: approved requests leave the queue');

await member.page.reload();
await member.page.getByText(/You are an admin/).waitFor({ timeout: 8000 }).catch(() => {});
ok(await member.page.getByText(/You are an admin/).isVisible(), 'dashboard: the masjid is now theirs');
await member.page.getByLabel('Jumu‘ah jama‘at', { exact: true }).fill('13:45');
await member.page.getByRole('button', { name: 'Save and publish' }).click();
await member.page.getByText(/^Saved, and shown on the masjid’s page/).waitFor({ timeout: 5000 }).catch(() => {});
ok(await member.page.getByText(/^Saved, and shown on the masjid’s page/).isVisible(), 'dashboard: the committee publishes its timings');
await member.page.getByLabel('Add someone: email or mobile number').fill(`helper.${Date.now()}@example.org`);
await member.page.getByRole('button', { name: 'Add to the committee' }).click();
await member.page.getByText(/^Added\./).waitFor({ timeout: 5000 }).catch(() => {});
ok(await member.page.getByText(/^Added\./).isVisible(), 'committee: an admin adds a member');
await member.page.goto(`${BASE}/console`);
await member.page.getByRole('button', { name: /Start live khutbah/ }).waitFor({ timeout: 8000 }).catch(() => {});
ok((await member.page.getByRole('button', { name: /Baba Lului/, pressed: true }).count()) === 1, 'console: offers the masjid the account manages');
await member.page.goto(`${BASE}/mosque`);
await member.page.getByRole('button', { name: 'Sign out' }).click();
await member.page.getByLabel('Email or mobile number').waitFor({ timeout: 5000 }).catch(() => {});
ok(await member.page.getByLabel('Email or mobile number').isVisible(), 'sign-out: back to the sign-in form');

for (const [who, x] of [['imam', imam], ['phone', phone], ['tv', tv], ['stranger', stranger], ['member', member]]) ok(x.errors.length === 0, `${who}: no page errors`, x.errors.join(' | '));
await browser.close();
console.log(failed ? `\n${failed} FAILED` : '\nall passed');
process.exit(failed ? 1 : 0);
