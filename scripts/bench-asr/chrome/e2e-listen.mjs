// End-to-end check of the real Listen screen with a real khutbah recording.
// Plays audio/<id>.48k.wav into the app's microphone path (getUserMedia and
// SpeechRecognition.start are patched from outside the page; app code is
// unchanged), then samples the screen every few seconds, taps Stop at the end
// and screenshots the after-khutbah view.
//   node chrome/e2e-listen.mjs juma phone      (needs `npx expo start --web` on :8081)
//   node chrome/e2e-listen.mjs emotional wide
// Writes out/e2e.<id>.<size>.json and out/e2e.<id>.<size>.*.png
import { createReadStream, existsSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { AUDIO, OUT } from '../files.mjs';

const [id = 'juma', size = 'phone'] = process.argv.slice(2);
const APP = process.env.APP_URL ?? 'http://localhost:8081';
const VIEW = size === 'phone' ? { width: 390, height: 844 } : { width: 1280, height: 820 };

const server = createServer((req, res) => {
  const file = join(AUDIO, decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/^\/audio\//, ''));
  if (!existsSync(file)) return res.writeHead(404, { 'access-control-allow-origin': '*' }).end();
  res.writeHead(200, { 'content-type': 'audio/wav', 'access-control-allow-origin': '*' });
  createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
// A live https site can't fetch from this computer, so there the browser itself serves the audio.
const remote = !/localhost|127\.0\.0\.1/.test(APP);
const base = remote ? `${APP}/__test-audio` : `http://127.0.0.1:${server.address().port}`;

const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'] });
const ctx = await browser.newContext({ viewport: VIEW, permissions: ['microphone'] });
if (remote) await ctx.route(/\/__test-audio\//, (r) => r.fulfill({ path: join(AUDIO, decodeURIComponent(new URL(r.request().url()).pathname.replace(/^.*\/__test-audio\/audio\//, ''))), contentType: 'audio/wav' }));
await ctx.addInitScript(
  ({ base, id }) => {
    let dest = null;
    const player = async () => {
      if (dest) return dest;
      const ac = new AudioContext();
      const buf = await ac.decodeAudioData(await (await fetch(`${base}/audio/${id}.48k.wav`)).arrayBuffer());
      const src = ac.createBufferSource();
      src.buffer = buf;
      dest = ac.createMediaStreamDestination();
      src.connect(dest);
      await ac.resume();
      src.start();
      // Audio position from the audio clock itself, so a busy page can't skew it.
      window.__audio = { ctx: ac, start: ac.currentTime, duration: buf.duration };
      return dest;
    };
    navigator.mediaDevices.getUserMedia = async () => (await player()).stream;
    for (const R of [window.SpeechRecognition, window.webkitSpeechRecognition].filter(Boolean)) {
      const orig = R.prototype.start;
      R.prototype.start = function () {
        return orig.call(this, dest.stream.getAudioTracks()[0]);
      };
    }
  },
  { base, id },
);
const page = await ctx.newPage();
// NO_SERVER=1: the khutbah server is unreachable, as on the published GitHub Pages app.
if (process.env.NO_SERVER) await page.route((url) => url.port === '4000', (r) => r.abort());
const consoleErrors = [];
page.on('console', (m) => m.type() === 'error' && consoleErrors.push(m.text()));
page.on('pageerror', (e) => consoleErrors.push(String(e)));
await page.goto(`${APP}/listen`);
await page.getByLabel('Start listening').click();

// Reads the screen: the header tag, the khutbah's Arabic and translation (sentence cards), and whether listening is still on.
const read = () =>
  page.evaluate(() => {
    const text = document.body.innerText;
    const lines = text.split('\n').map((l) => l.trim());
    // Arabic: every outermost right-to-left Arabic block outside the language tabs, in order.
    const rtl = [...document.querySelectorAll('div')].filter((d) => getComputedStyle(d).direction === 'rtl' && /[؀-ۿ]/.test(d.textContent) && !d.closest('[role="tablist"]'));
    const arabic = rtl.filter((d) => !rtl.some((o) => o !== d && o.contains(d))).map((d) => d.textContent.trim()).join(' ');
    // Translation: the lines between the language tabs and the footer's A A, without Arabic letters or verse tags.
    const from = lines.indexOf('Roman');
    const to = lines.findIndex((l, i) => i > from && l === 'A');
    const liveTr = from < 0 ? '' : lines.slice(from + 1, to < 0 ? undefined : to).filter((l) => l && !/[؀-ۿ]/.test(l) && !/^(Qur’an · |Verified text$|Jump to live|Only Qur’an verses|A sentence that could not|KHUTBAH · |TRANSLATION · |Waiting for the imam)/.test(l)).join(' ');
    // After the khutbah the screen shows the two paragraphs: the translation is the one under "TRANSLATION · ".
    const ti = lines.findIndex((l) => l.startsWith('TRANSLATION · '));
    const afterTr = ti < 0 ? '' : lines.slice(ti + 1, lines.findIndex((l, i) => i > ti && /^(KHUTBAH · |Qur’an in this khutbah|Listen again|Start again)/.test(l))).filter(Boolean).join(' ');
    const translation = from >= 0 ? liveTr : afterTr;
    return {
      t: window.__audio ? +(window.__audio.ctx.currentTime - window.__audio.start).toFixed(1) : null,
      duration: window.__audio?.duration ?? null,
      header: lines.find((l) => /^(LIVE|SAMPLE|RECONNECTING|PAUSED|ENDING)$/.test(l)) ?? null,
      startButton: !!document.querySelector('[aria-label="Start listening"]'),
      after: /Khutbah saved|Saving…/.test(text),
      endedByItself: /listening stopped by itself/.test(text),
      arabic,
      translation,
      verseCards: (text.match(/^Verified text$/gm) ?? []).length || new Set(translation.match(/\(\d+:\d+\)/g) ?? []).size,
      untranslatedNote: /could not be translated|Only Qur’an verses are translated/.test(text),
      keepsStopping: /keeps stopping/i.test(text),
    };
  });

const samples = [];
const shots = new Set([30, 90]);
let endShot = false;
let duration = Infinity;
while (true) {
  await page.waitForTimeout(5000);
  const s = await read();
  samples.push({ ...s, arabic: undefined, translation: undefined, arabicWords: s.arabic.split(/\s+/).filter(Boolean).length, translationChars: s.translation.length });
  duration = s.duration ?? duration;
  for (const at of [...shots]) if (s.t >= at) {
    shots.delete(at);
    await page.screenshot({ path: join(OUT, `e2e.${id}.${size}.live-${at}s.png`) });
  }
  if (samples.length % 12 === 0) console.log(`${id}: ${s.t}s/${Math.round(duration)}s header="${s.header}" words=${samples.at(-1).arabicWords} verseCards=${s.verseCards} start=${s.startButton}`);
  if (s.after || s.keepsStopping) break; // listening ended by itself
  if (s.t !== null && s.t > duration - 2 && !endShot) {
    endShot = true;
    await page.screenshot({ path: join(OUT, `e2e.${id}.${size}.live-end.png`) });
  }
  if (s.t !== null && s.t > duration + 30) break; // the app did not stop: tap Stop below
}
const live = await read();
const autoStoppedAt = live.after && live.endedByItself ? live.t : null;
const stoppedEarly = live.after && live.t !== null && live.t < duration - 5;
if (!live.after) {
  if (!(await page.getByLabel('Stop and save').count())) await page.getByLabel('More options').click();
  await page.getByLabel('Stop and save').click();
}
await page.waitForTimeout(2500);
await page.screenshot({ path: join(OUT, `e2e.${id}.${size}.after.png`), fullPage: true });
const after = await read();

// Sentences are separated by the stop mark; check for fragments and repeated boundary words.
const sentences = live.arabic.replace(/…/g, '').split(/(?<=[.؟!])\s+/).map((s) => s.replace(/[.؟!]$/, '').trim()).filter(Boolean);
let repeats = 0;
for (let i = 1; i < sentences.length; i++) {
  const a = sentences[i - 1].split(/\s+/), b = sentences[i].split(/\s+/);
  if (a.at(-1) === b[0]) repeats++;
}
const result = {
  id, size, duration, autoStoppedAt, stoppedEarly, endedByItselfNote: after.endedByItself, lastHeader: live.header,
  headersSeen: [...new Set(samples.map((x) => x.header).filter(Boolean))],
  sentences: sentences.length,
  shortSentences: sentences.filter((s) => s.split(/\s+/).length <= 3).length,
  boundaryRepeats: repeats,
  arabicWords: live.arabic.split(/\s+/).filter(Boolean).length,
  verseCardsWhileLive: Math.max(...samples.map((s) => s.verseCards)),
  verseCardsAfter: after.verseCards,
  untranslatedNote: samples.some((s) => s.untranslatedNote),
  translationSentences: live.translation.split(/(?<=[.!?”])\s+/).filter((x) => x.length > 3).length,
  reconnectingSamples: samples.filter((s) => /RECONNECTING/.test(s.header ?? '')).length,
  consoleErrors: consoleErrors.slice(0, 10),
  arabic: live.arabic,
  translation: live.translation,
  samples,
};
writeFileSync(join(OUT, `e2e.${id}.${size}${process.env.NO_SERVER ? '.noserver' : ''}.json`), JSON.stringify(result, null, 1));
console.log(JSON.stringify({ ...result, arabic: result.arabic.slice(0, 300) + '…', translation: result.translation.slice(0, 300) + '…', samples: undefined }, null, 1));
await browser.close();
server.close();
