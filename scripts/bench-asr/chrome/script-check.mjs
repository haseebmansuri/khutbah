// "Prepared khutbah text" end to end in its own Chrome: the imam pastes a khutbah on the console, a fake
// browser recogniser says Chrome's real live sentences of the juma recording, and a listener's phone
// must show the prepared words (not the recogniser's), never a paragraph the imam skipped, and his
// own added sentence as heard. The prepared text is Whisper's transcript of the same recording, with a
// paragraph from another khutbah in the middle that the imam never says.
// Needs: the app (Expo dev server or a static build), the khutbah server on :4000, ADMIN_TOKEN in app/.env.
//   node chrome/script-check.mjs [base=http://localhost:8081]
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';

const BASE = (process.argv[2] ?? 'http://localhost:8081').replace(/\/$/, '');
const TOKEN = process.env.ADMIN_TOKEN || (readFileSync(new URL('../../../app/.env', import.meta.url), 'utf8').match(/^ADMIN_TOKEN=(.*)$/m)?.[1] ?? '').trim();
const read = (f) => JSON.parse(readFileSync(new URL(`../out/${f}`, import.meta.url), 'utf8'));
let failed = 0;
const ok = (cond, name, detail = '') => {
  if (!cond) failed++;
  console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${detail !== '' ? ` (${detail})` : ''}`);
};

/** Whisper's segments as ~15-word sentences. */
function sentencesOf(file) {
  const out = [];
  let cur = [];
  for (const s of read(`whisper.${file}.json`).segments) {
    cur.push(s.text.trim());
    if (cur.join(' ').split(/\s+/).length >= 13) (out.push(cur.join(' ') + '.'), (cur = []));
  }
  if (cur.length) out.push(cur.join(' ') + '.');
  return out;
}
const prepared = sentencesOf('juma');
const skipped = sentencesOf('eid').slice(10, 14);
const mid = Math.floor(prepared.length / 2);
const SCRIPT = [...prepared.slice(0, mid), ...skipped, ...prepared.slice(mid)].join('\n\n');
// Chrome's live sentences, with one sentence of the imam's own (not in the text) a third of the way in.
const ASIDE = 'وأنا أقول لكم يا إخوتي إن هذا الأمر مهم جدا في حياتنا اليومية';
const heard = read('chrome.juma.json').events.filter((e) => e.type === 'line').map((e) => e.text);
heard.splice(Math.floor(heard.length / 3), 0, ASIDE);

const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });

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

const ANDROID = 'Mozilla/5.0 (Linux; Android 14; SM-A156E) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
async function open({ size = { width: 390, height: 844 }, mobile = true, init = [], token = false, userAgent } = {}) {
  const ctx = await browser.newContext({ viewport: size, isMobile: mobile, hasTouch: mobile, permissions: ['microphone'], ...(userAgent ? { userAgent } : {}) });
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
// Compare as the eye reads: no harakat, one alef, no punctuation.
const norm = (s) => s.replace(/[ً-ٰٟۖ-ۭـ]/g, '').replace(/[آأإٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/[^ء-ي\s]/g, ' ').replace(/\s+/g, ' ').trim();
const shows = (page, sentence) => text(page).then((t) => norm(t).includes(norm(sentence)));

// CONSOLE_PHONE=1: the imam's console on an Android phone (Chrome), as used in the masjid.
const imam = await open(process.env.CONSOLE_PHONE ? { userAgent: ANDROID, init: [fakeRecognition], token: true } : { size: { width: 1440, height: 900 }, mobile: false, init: [fakeRecognition], token: true });
await imam.page.goto(`${BASE}/console`, { timeout: 300_000 });
await imam.page.getByRole('button', { name: /Start live khutbah/ }).waitFor({ timeout: 30_000 });
const field = imam.page.getByLabel(/Prepared khutbah text/);
ok((await field.count()) > 0, 'console: has the prepared text field');
await field.fill(SCRIPT);
await imam.page.getByText(/sentences\. Listeners get these exact words/).waitFor({ timeout: 5000 }).catch(() => {});
ok(/sentences\. Listeners get these exact words/.test(await text(imam.page)), 'console: counts the prepared sentences');
const instant = imam.page.getByRole('button', { name: 'Instant only' });
if (await instant.count()) await instant.click();
const notListed = imam.page.getByRole('button', { name: 'Not in the directory (test)' });
if (await notListed.count()) await notListed.click();
const nameField = imam.page.getByLabel('Masjid name');
if (await nameField.count()) await nameField.fill('Prepared Text Test Masjid');
await imam.page.getByRole('button', { name: /Start live khutbah/ }).click();
await imam.page.getByText('LISTENERS JOIN WITH').waitFor({ timeout: 15_000 });
const code = (await text(imam.page)).match(/Code\s*\n?\s*([A-Z2-9]{6})/)?.[1];
ok(!!code, 'console: live', code);
ok(/Following the prepared text/.test(await text(imam.page)), 'console: says it follows the prepared text');

const phone = await open();
// SLOW_API=ms: the phone's server requests answer that much later (a database waking up, weak mobile
// data). Before 16 Dec a first answer over 2.5 s made the phone think there was no server at all.
const SLOW = Number(process.env.SLOW_API || 0);
if (SLOW) await phone.page.route(/\/api\//, async (route) => { await new Promise((r) => setTimeout(r, SLOW)); await route.continue(); });
await phone.page.goto(`${BASE}/live/${code}`, { timeout: 120_000 });
await phone.page.getByRole('tablist', { name: 'Translation language' }).waitFor({ timeout: 15_000 });
await imam.page.waitForTimeout(1500);

// As Chrome does: each event carries every result of the session so far; the newest one is first
// heard as words still coming (a partial), then final.
const acc = [];
for (const line of heard) {
  const half = line.split(' ').slice(0, Math.ceil(line.split(' ').length / 2)).join(' ');
  await imam.page.evaluate((list) => window.__emit(list), [...acc, [half, false]]);
  await imam.page.waitForTimeout(120);
  acc.push([line, true]);
  await imam.page.evaluate((list) => window.__emit(list), acc);
  await imam.page.waitForTimeout(250);
}
await imam.page.waitForTimeout(4000);

const shown = [];
for (const s of prepared) if (await shows(phone.page, s.replace(/\.$/, ''))) shown.push(s);
ok(shown.length >= prepared.length * 0.8, 'phone: shows the prepared sentences word for word', `${shown.length} of ${prepared.length}`);
const leaked = [];
for (const s of skipped) if (await shows(phone.page, s.replace(/\.$/, '').split(' ').slice(0, 6).join(' '))) leaked.push(s);
ok(!leaked.length, 'phone: never shows the paragraph the imam skipped', leaked.length ? leaked[0].slice(0, 40) : '');
ok(await shows(phone.page, ASIDE), 'phone: the imam’s own sentence shows as heard');
// Chrome's own spelling of a sentence the text has differently must not show: the text replaced it.
const chromeOnly = heard.find((h) => h !== ASIDE && h.split(' ').length >= 8 && !prepared.some((p) => norm(p).includes(norm(h))));
ok(!chromeOnly || !(await shows(phone.page, chromeOnly)), 'phone: the recogniser’s spelling was replaced by the text', chromeOnly?.slice(0, 40));
ok(/sentence \d+ of \d+|all of it said/.test(await text(imam.page)), 'console: shows where the imam is in the text');
ok(!imam.errors.length && !phone.errors.length, 'no page errors', [...imam.errors, ...phone.errors].join(' | '));
await phone.page.screenshot({ path: new URL('../out/script-phone.png', import.meta.url).pathname.slice(1) });
await imam.page.screenshot({ path: new URL('../out/script-console.png', import.meta.url).pathname.slice(1) });

await imam.page.getByRole('button', { name: 'End khutbah' }).click();
await imam.page.getByText(/sentences arrived|Sending the last sentences/).waitFor({ timeout: 60_000 }).catch(() => {});
ok(/sentences arrived|Sending the last/.test(await text(imam.page)), 'console: ends cleanly');

// The text is kept for the next khutbah on this computer.
await imam.page.getByRole('button', { name: 'Start another khutbah' }).click().catch(() => {});
await imam.page.getByLabel(/Prepared khutbah text/).waitFor({ timeout: 10_000 }).catch(() => {});
ok(((await imam.page.getByLabel(/Prepared khutbah text/).inputValue().catch(() => '')) || '').length > 100, 'console: keeps the text for next time');

await browser.close();
console.log(failed ? `${failed} FAILED` : 'all passed');
process.exit(failed ? 1 : 0);
