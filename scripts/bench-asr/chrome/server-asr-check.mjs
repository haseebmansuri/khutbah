// End-to-end check of live recognition on the server: the imam's console on an Android phone streams its
// microphone to the khutbah server, the server's recogniser writes the words, and a listener's phone shows them.
//   node chrome/server-asr-check.mjs [base=http://localhost:8081]
// With the server's ASR_PROVIDER=mock the "words" are كلمة1 كلمة2 … (one per second of audio): this checks
// the plumbing. With a real provider and AUDIO=masjid2 (or juma, masjid1 …) the console's microphone plays
// that recording in real time and the script saves what the listener's phone showed, for scoring.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, webkit } from 'playwright-core';
import { HERE, OUT } from '../files.mjs';

const BASE = (process.argv[2] ?? 'http://localhost:8081').replace(/\/$/, '');
const TOKEN = process.env.ADMIN_TOKEN || (readFileSync(new URL('../../../app/.env', import.meta.url), 'utf8').match(/^ADMIN_TOKEN=(.*)$/m)?.[1] ?? '').trim();
const AUDIO = process.env.AUDIO ?? '';
// EXPECT=fallback: the server's recogniser is broken on purpose (a wrong key), so the console must switch
// to the device's own recogniser by itself, say so, and listeners must still get the words (needs AUDIO).
const FALLBACK = process.env.EXPECT === 'fallback';
// SCRIPT=juma: paste the prepared text (Whisper's transcript of that recording, as in script-check) so the
// console follows it with the server's recogniser; listeners must get the prepared sentences word for word.
const SCRIPT_ID = process.env.SCRIPT ?? '';
function sentencesOf(file) {
  const out = [];
  let cur = [];
  for (const s of JSON.parse(readFileSync(join(OUT, `whisper.${file}.json`), 'utf8')).segments) {
    cur.push(s.text.trim());
    if (cur.join(' ').split(/\s+/).length >= 13) (out.push(cur.join(' ') + '.'), (cur = []));
  }
  if (cur.length) out.push(cur.join(' ') + '.');
  return out;
}
const PREPARED = SCRIPT_ID ? sentencesOf(SCRIPT_ID) : [];
const SECONDS = Number(process.env.SECONDS ?? (AUDIO ? 0 : 14));
// IPHONE=1: the console runs in WebKit (Safari's engine) as an iPhone, the closest to an iPhone console
// this computer can run; the listener stays in Chrome.
const IPHONE = !!process.env.IPHONE;
// INTERRUPT=1: what an iPhone does mid-khutbah. At 20 s the audio is paused (a call, Siri: the AudioContext is
// suspended); at 45 s the microphone is cut (screen locked: the track ends). Words must keep coming after both.
const INTERRUPT = !!process.env.INTERRUPT;
const IPHONE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; SM-A156E) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';

let failed = 0;
const ok = (cond, name, detail = '') => {
  if (!cond) failed++;
  console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${detail !== '' ? ` (${detail})` : ''}`);
};

const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'] });

const safari = IPHONE ? await webkit.launch({ headless: true }) : null;

async function open({ userAgent, token = false, audio = '', engine = browser } = {}) {
  const ctx = await engine.newContext({ viewport: { width: 390, height: 844 }, isMobile: engine === browser, hasTouch: true, ...(engine === browser ? { permissions: ['microphone'] } : {}), ...(userAgent ? { userAgent } : {}) });
  await ctx.addInitScript(
    ([tok]) => {
      if (!localStorage.getItem('khutbah.settings.v1')) localStorage.setItem('khutbah.settings.v1', JSON.stringify({ onboarded: true, language: 'en', place: { name: 'Ahmedabad', lat: 23.0225, lng: 72.5714, tz: 'Asia/Kolkata' } }));
      if (tok) localStorage.setItem('khutbah.admin.v1', tok);
    },
    [token ? TOKEN : ''],
  );
  if (audio) {
    // The browser serves the recording (a live https site can't fetch from this computer).
    await ctx.route(/\/__test-audio\//, (r) => r.fulfill({ path: join(HERE, 'audio', `${audio}.48k.wav`), contentType: 'audio/wav' }));
    await ctx.addInitScript((src) => {
      // The microphone is the recording, played once in real time from the first getUserMedia call.
      let stream = null;
      const recording = async () => {
        if (stream) return stream;
        const ac = new AudioContext();
        const buf = await ac.decodeAudioData(await (await fetch(src)).arrayBuffer());
        const node = ac.createBufferSource();
        node.buffer = buf;
        const dest = ac.createMediaStreamDestination();
        node.connect(dest);
        await ac.resume();
        node.start();
        window.__audio = { ctx: ac, start: ac.currentTime, duration: buf.duration };
        stream = dest.stream;
        return stream;
      };
      // Every user gets its own copy, so one stopping its microphone doesn't silence the next.
      window.__given = [];
      navigator.mediaDevices.getUserMedia = async () => {
        const copy = (await recording()).clone();
        window.__given.push(...copy.getAudioTracks());
        return copy;
      };
      // The browser's own recogniser (after a fallback to it) hears the recording too, as in e2e-listen.
      for (const R of [window.SpeechRecognition, window.webkitSpeechRecognition].filter(Boolean)) {
        const orig = R.prototype.start;
        R.prototype.start = function () {
          return orig.call(this, stream ? stream.clone().getAudioTracks()[0] : undefined);
        };
      }
    }, `${new URL(BASE).origin}/__test-audio/${audio}.wav`);
  }
  if (INTERRUPT) await ctx.addInitScript(() => {
    // Keep every AudioContext, so the test can pause them the way iOS does.
    const Orig = window.AudioContext;
    window.__ctxs = [];
    window.AudioContext = class extends Orig {
      constructor(...a) {
        super(...a);
        window.__ctxs.push(this);
      }
    };
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('dialog', (d) => d.accept());
  return { page, errors };
}
const text = (page) => page.evaluate(() => document.body.innerText.replace(/[⁦-⁩]/g, ''));

const imam = await open({ userAgent: IPHONE ? IPHONE_UA : ANDROID, token: true, audio: AUDIO, engine: safari ?? browser });
if (IPHONE) console.log('console: WebKit (Safari engine) as an iPhone');
await imam.page.goto(`${BASE}/console`, { timeout: 300_000 });
await imam.page.getByRole('button', { name: /Start live khutbah/ }).waitFor({ timeout: 60_000 });
await imam.page.getByText(/written live by the khutbah server/).waitFor({ timeout: 15_000 }).catch(() => {});
ok(/written live by the khutbah server/.test(await text(imam.page)), 'console: the server writes the words');
const notListed = imam.page.getByRole('button', { name: 'Not in the directory (test)' });
if (await notListed.count()) await notListed.click();
const nameField = imam.page.getByLabel('Masjid name');
if (await nameField.count()) await nameField.fill('Server Recogniser Test Masjid');
const clear = imam.page.getByText('Clear the text');
if (await clear.count()) await clear.click();
if (PREPARED.length) await imam.page.getByLabel(/Prepared khutbah text/).fill(PREPARED.join('\n\n'));

// The listener joins first, so nothing is missed.
const phone = await open();
await imam.page.getByRole('button', { name: /Start live khutbah/ }).click();
await imam.page.getByText('LISTENERS JOIN WITH').waitFor({ timeout: 20_000 });
const code = (await text(imam.page)).match(/Code\s*\n?\s*([A-Z2-9]{6})/)?.[1];
ok(!!code, 'console: live', code);
await phone.page.goto(`${BASE}/live/${code}`, { timeout: 120_000 });
await phone.page.getByRole('tablist', { name: 'Translation language' }).waitFor({ timeout: 20_000 });

const t0 = Date.now();
const duration = AUDIO ? await imam.page.waitForFunction(() => window.__audio?.duration, null, { timeout: 60_000 }).then((h) => h.jsonValue()) : SECONDS;
const until = t0 + (SECONDS || duration + 8) * 1000;
const counts = {};
let paused = false, cut = false;
while (Date.now() < until) {
  await imam.page.waitForTimeout(5000);
  const s = Math.round((Date.now() - t0) / 1000);
  const words = (await phone.page.evaluate(() => document.body.innerText.match(/[؀-ۿ]+/g)?.length ?? 0));
  counts[s] = words;
  console.log(`  ${s}s: listener phone shows ${words} Arabic words`);
  if (INTERRUPT && !paused && s >= 20) {
    paused = true;
    // Only the microphone's 16 kHz context: the test's own player keeps playing, as the imam keeps talking.
    const n = await imam.page.evaluate(() => window.__ctxs.filter((c) => c.audioWorklet && c.sampleRate === 16000).map((c) => c.suspend()).length);
    console.log(`  -> paused ${n} microphone audio context(s), as iOS does for a call`);
  }
  if (INTERRUPT && !cut && s >= 45) {
    cut = true;
    // End the microphone tracks the app holds (the copies it was given), as iOS does on lock.
    const n = await imam.page.evaluate(() => (window.__given ?? []).filter((t) => t.readyState === 'live').map((t) => (t.stop(), t.dispatchEvent(new Event('ended')))).length);
    console.log(`  -> cut ${n} microphone track(s), as iOS does when the screen locks`);
  }
}
if (INTERRUPT) {
  const at = (t) => counts[Object.keys(counts).map(Number).filter((k) => k <= t).at(-1)] ?? 0;
  const end = at(1e9);
  ok(at(40) > at(25) + 5, 'after the pause (call): words still come', `${at(25)} → ${at(40)}`);
  ok(end > at(50) + 5, 'after the microphone was cut (lock): words come again', `${at(50)} → ${end}`);
}
const consoleText = await text(imam.page);
if (FALLBACK) ok(/device’s own recogniser is writing the words/.test(consoleText), 'console: says the device’s recogniser took over');
ok(!/Restart microphone|couldn’t|could not/i.test(consoleText), 'console: microphone kept running', consoleText.match(/.*(Restart microphone|could(n’t| not)).*/i)?.[0] ?? '');
await imam.page.getByRole('button', { name: 'End khutbah' }).click();
await imam.page.getByText(/sentences arrived|Sending the last sentences/).waitFor({ timeout: 60_000 }).catch(() => {});
await phone.page.waitForTimeout(4000);
const shown = await text(phone.page);
const arabic = (shown.match(/[؀-ۿ][؀-ۿ\s،.؟]*/g) ?? []).join(' ').replace(/\s+/g, ' ').trim();
// Every sentence is translated for listeners (English is the listener's language here).
const english = (shown.match(/\b[A-Za-z]{3,}\b/g) ?? []).length;
ok(english > 20, 'listener phone: translations arrive', `${english} English words`);
if (PREPARED.length) {
  const strip = (t) => t.replace(/[\u064B-\u065F\u0670\u06D6-\u06ED.،؟!]/g, '').replace(/\s+/g, ' ').trim();
  const page = strip(shown);
  const reached = PREPARED.filter((p) => page.includes(strip(p)));
  const upTo = Math.round(PREPARED.length * Math.min(1, (SECONDS || duration) / duration));
  ok(reached.length >= upTo * 0.6, 'listener phone: prepared sentences word for word', `${reached.length} of the ${upTo} reached`);
}
if (AUDIO) {
  const file = join(OUT, `server-asr.${AUDIO}.json`);
  writeFileSync(file, JSON.stringify({ base: BASE, audio: AUDIO, seconds: duration, at: new Date().toISOString(), arabic }, null, 1));
  console.log(`saved what the phone showed: ${file}`);
  const played = Math.min(duration, SECONDS || duration);
  ok(arabic.split(' ').length > played * 0.5, 'listener phone: words all the way through', `${arabic.split(' ').length} words in ${Math.round(played)} s`);
} else {
  ok(/كلمة1\b[\s\S]*كلمة5\b/.test(shown), 'listener phone: the server’s words arrive, in order', arabic.slice(0, 80));
  ok(/كلمة1[0-9]/.test(shown), 'listener phone: words keep coming without stopping', arabic.slice(-40));
}
ok(/sentences arrived|Sending the last/.test(await text(imam.page)), 'console: ends cleanly');
ok(!imam.errors.length && !phone.errors.length, 'no page errors', [...imam.errors, ...phone.errors].join(' | '));
await phone.page.screenshot({ path: join(OUT, 'server-asr-phone.png') });
await browser.close();
await safari?.close();
console.log(failed ? `${failed} FAILED` : 'all passed');
process.exit(failed ? 1 : 0);
