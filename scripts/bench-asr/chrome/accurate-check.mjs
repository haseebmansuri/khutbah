// "Accurate words" end to end in its own Chrome: the console's microphone plays a real masjid
// loudspeaker recording (masjid2), a fake browser recogniser gives the quick draft, and the server's
// recogniser (app/asr/cohere_server.py) must replace that draft for listeners about half a minute later.
// Needs: the app (Expo dev server or a static build), the khutbah server on :4000 with LOCAL_ASR_URL
// set, the recogniser running, ADMIN_TOKEN in app/.env.
//   node chrome/accurate-check.mjs [base=http://localhost:8081]
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const BASE = (process.argv[2] ?? 'http://localhost:8081').replace(/\/$/, '');
const TOKEN = (readFileSync(new URL('../../../app/.env', import.meta.url), 'utf8').match(/^ADMIN_TOKEN=(.*)$/m)?.[1] ?? '').trim();
const WAV = fileURLToPath(new URL('../audio/masjid2.48k.wav', import.meta.url));
let failed = 0;
const ok = (cond, name, detail = '') => {
  if (!cond) failed++;
  console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${detail !== '' ? ` (${detail})` : ''}`);
};

const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${WAV}`, '--autoplay-policy=no-user-gesture-required'],
});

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
  return { page, errors };
}
const text = (page) => page.evaluate(() => document.body.innerText.replace(/[⁦-⁩]/g, ''));
const strip = (s) => s.replace(/[ً-ٰٟۖ-ۭ]/g, '').replace(/[آأإٱ]/g, 'ا');

const imam = await open({ size: { width: 1440, height: 900 }, mobile: false, init: [fakeRecognition], token: true });
await imam.page.goto(`${BASE}/console`);
await imam.page.getByRole('button', { name: /Start live khutbah/ }).waitFor({ timeout: 30_000 });
const accurateChip = imam.page.getByRole('button', { name: /Accurate \(half a minute behind\)/ });
await accurateChip.waitFor({ timeout: 10_000 }).catch(() => {});
ok(await accurateChip.isVisible(), 'console: offers accurate words when the recogniser runs');
await imam.page.screenshot({ path: new URL('../out/accurate-console-setup.png', import.meta.url).pathname.slice(1), fullPage: true });
const notListed = imam.page.getByRole('button', { name: 'Not in the directory (test)' });
if (await notListed.count()) await notListed.click();
const nameField = imam.page.getByLabel('Masjid name');
if (await nameField.count()) await nameField.fill('Accurate Test Masjid');
await imam.page.getByRole('button', { name: /Start live khutbah/ }).click();
await imam.page.getByText('LISTENERS JOIN WITH').waitFor({ timeout: 15_000 });
const code = (await text(imam.page)).match(/Code\s*\n?\s*([A-Z2-9]{6})/)?.[1];
ok(!!code, 'console: live', code);
ok(/Accurate words on/.test(await text(imam.page)), 'console: says accurate words are on');

const phone = await open();
await phone.page.goto(`${BASE}/live/${code}`);
await phone.page.getByRole('tablist', { name: 'Translation language' }).waitFor({ timeout: 15_000 });

// The browser's quick draft: a made-up sentence the real recording does not contain.
const DRAFT = 'هذه مسودة المتصفح السريعة';
await imam.page.waitForTimeout(3000);
await imam.page.evaluate((d) => window.__emit([[d, true]]), DRAFT);
await phone.page.waitForTimeout(1500);
ok(strip(await text(phone.page)).includes(DRAFT), 'phone: the draft shows at once');

// The recogniser's words for the first piece (masjid2 opens with Al-Baqarah 2:2-5).
const t0 = Date.now();
let got = false;
while (Date.now() - t0 < 120_000 && !got) {
  await phone.page.waitForTimeout(3000);
  got = /الكتاب|للمتقين|بالغيب/.test(strip(await text(phone.page)));
}
ok(got, 'phone: accurate words arrive', `${Math.round((Date.now() - t0) / 1000)} s after the draft`);
await phone.page.waitForTimeout(2000);
const after = strip(await text(phone.page));
ok(!after.includes(DRAFT), 'phone: the draft was replaced, not added');
await phone.page.screenshot({ path: new URL('../out/accurate-phone.png', import.meta.url).pathname.slice(1) });
await imam.page.screenshot({ path: new URL('../out/accurate-console-live.png', import.meta.url).pathname.slice(1) });
ok(!imam.errors.length && !phone.errors.length, 'no page errors', [...imam.errors, ...phone.errors].join(' | '));

await imam.page.getByRole('button', { name: 'End khutbah' }).click();
await imam.page.getByText(/sentences arrived|Sending the last sentences/).waitFor({ timeout: 90_000 }).catch(() => {});
ok(/sentences arrived|Sending the last/.test(await text(imam.page)), 'console: ends cleanly');

await browser.close();
console.log(failed ? `${failed} FAILED` : 'all passed');
process.exit(failed ? 1 : 0);
