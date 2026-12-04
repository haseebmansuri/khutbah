// Listen screen behaviour check, in its own Chrome. A fake speech recogniser (injected in
// place of the browser's) makes the listener's logic testable word by word: repeated
// finals, short fragments, a stalled recogniser, and the microphone on phones. The sample
// khutbah checks read-aloud, leaving mid-khutbah, early stop, pauses, diagnostics, fonts,
// the Both/Arabic/Translation switch, text size and Copy; starts that throw on the way back
// from the background; and a live khutbah paused then stopped, saved once.
//   node chrome/listen-check.mjs [base=http://localhost:8081]   (the Expo dev server)
//   add "quick" to skip the 25-second stall test
import { chromium } from 'playwright-core';

const BASE = (process.argv[2] ?? 'http://localhost:8081').replace(/\/$/, '');
const QUICK = process.argv.includes('quick');
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Mobile Safari/537.36';
let failed = 0;
// A crash (a timeout, a missing element) is reported the same way.
for (const ev of ['uncaughtException', 'unhandledRejection'])
  process.on(ev, (e) => {
    if (process.env.GITHUB_ACTIONS) console.log(`::error title=listen-check.mjs crashed::${String(e?.message ?? e).split('\n')[0]}`);
    console.error(e);
    process.exit(1);
  });
const ok = (cond, name, detail = '') => {
  if (!cond) failed++;
  // On GitHub, a failed check is also an annotation, readable without signing in.
  if (!cond && process.env.GITHUB_ACTIONS) console.log(`::error title=listen-check.mjs::${name}${detail !== '' ? ` (${String(detail).replace(/\r?\n/g, ' ')})` : ''}`);
  console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${detail !== '' ? ` (${detail})` : ''}`);
};

const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'] });

/** A stand-in for webkitSpeechRecognition that the test drives with emit(). */
function fakeRecognition() {
  window.__recs = [];
  window.__streams = [];
  window.__spoken = [];
  class FakeRec {
    constructor() {
      this.lang = '';
      window.__recs.push(this);
    }
    start() {
      // window.__failStarts: the next n starts throw, as Chrome can on the way back from the background.
      if (window.__failStarts > 0) {
        window.__failStarts--;
        throw new DOMException('recognition has already started', 'InvalidStateError');
      }
      this.started = true;
    }
    stop() {
      this.stopped = true;
      setTimeout(() => this.onend?.(), 10);
    }
    abort() {
      this.aborted = true;
      setTimeout(() => {
        this.onerror?.({ error: 'aborted' });
        this.onend?.();
      }, 10);
    }
  }
  /** Recognisers that were started and have not ended: never more than one. */
  window.__live = () => window.__recs.filter((r) => r.started && !r.stopped && !r.aborted && !r.ended).length;
  // The test hides and shows the page with window.__vis.
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => window.__vis ?? 'visible' });
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => (window.__vis ?? 'visible') === 'hidden' });
  window.webkitSpeechRecognition = FakeRec;
  window.SpeechRecognition = FakeRec;
  /** Sends results to the newest recogniser: [[text, isFinal], ...] from index 0. */
  window.__emit = (list) => {
    const r = window.__recs.at(-1);
    const results = list.map(([t, f]) => Object.assign([{ transcript: t }], { isFinal: f }));
    r.onresult?.({ resultIndex: 0, results });
  };
  const gum = navigator.mediaDevices?.getUserMedia?.bind(navigator.mediaDevices);
  if (gum)
    navigator.mediaDevices.getUserMedia = async (c) => {
      const s = await gum(c);
      window.__streams.push(s);
      return s;
    };
}
function recordSpeech() {
  window.__spoken = [];
  const synth = window.speechSynthesis;
  if (synth) synth.speak = (u) => window.__spoken.push(u.text);
  // A browser with no voices installed (as on CI's Linux): read aloud must still speak.
  if (synth) synth.getVoices = () => [];
}

async function open({ ua, settings = {}, init = [] } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, ...(ua ? { userAgent: ua } : {}), permissions: ['microphone', 'clipboard-read', 'clipboard-write'] });
  await ctx.addInitScript((s) => {
    if (!localStorage.getItem('khutbah.settings.v1')) localStorage.setItem('khutbah.settings.v1', JSON.stringify({ onboarded: true, language: 'en', ...s }));
  }, settings);
  for (const f of init) await ctx.addInitScript(f);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('dialog', (d) => d.accept());
  return { ctx, page, errors };
}
const arabicParagraph = (page) =>
  page.evaluate(() => {
    // The khutbah sentence by sentence: every outermost right-to-left Arabic block, in order.
    const rtl = [...document.querySelectorAll('div')].filter((d) => getComputedStyle(d).direction === 'rtl' && /[؀-ۿ]/.test(d.textContent) && !d.closest('[role="tablist"]'));
    const outer = rtl.filter((d) => !rtl.some((o) => o !== d && o.contains(d)));
    return outer.map((d) => d.textContent.trim()).join(' ');
  });
// The live footer keeps read aloud, Show and Stop & save under "More options" (the prototype's calm footer).
const more = async (page) => {
  if (!(await page.getByRole('button', { name: 'Stop and save' }).count())) await page.getByRole('button', { name: 'More options' }).click();
};
const stopAndSave = async (page) => {
  await more(page);
  await page.getByRole('button', { name: 'Stop and save' }).click();
};
const saved = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('khutbah.saved.v1') || '[]'));

// ---- Microphone on an Android phone, with the fake recogniser
{
  const { ctx, page, errors } = await open({ ua: ANDROID, init: [fakeRecognition] });
  await page.goto(`${BASE}/listen`);
  await page.getByRole('button', { name: 'Start listening' }).click();
  await page.waitForTimeout(1200);
  const streams = await page.evaluate(() => window.__streams.map((s) => s.getTracks().map((t) => t.readyState).join(',')));
  ok(streams.length > 0 && streams.every((s) => s.split(',').every((x) => x === 'ended')), 'phone: the permission stream is closed (the recogniser has the mic to itself)', streams.join(' | '));
  ok(await page.getByText(/Waiting for words/).isVisible(), 'phone: "Waiting for words" instead of a loudness meter');
  ok(!(await page.getByText('Hearing sound').count()) && !(await page.getByText(/^Quiet/).count()), 'phone: no loudness meter');

  // Repeated finals, as some recognisers send them: each word once.
  await page.evaluate(() => window.__emit([['ان الحمد لله نحمده ونستعينه', true]]));
  await page.evaluate(() => window.__emit([['ان الحمد لله نحمده ونستعينه', true], ['ان الحمد لله نحمده ونستعينه ونستغفره ونعوذ بالله', true]]));
  ok(await page.getByLabel('Hearing words').isVisible(), 'phone: "Hearing words" lights up (the wave moves)');
  await page.waitForTimeout(1600);
  const para = await arabicParagraph(page);
  const n = (para.match(/نحمده/g) ?? []).length;
  ok(n === 1, 'a final sent again with new words on the end is not repeated', para.slice(0, 120));

  // A short fragment waits 2.5 s for more words; a long sentence closes after 1 s.
  await page.evaluate(() => window.__emit([['الله اكبر', false]]));
  await page.waitForTimeout(1500);
  let p = await arabicParagraph(page);
  ok(!/اكبر[.۔]/.test(p), 'a 2-word fragment is still open after 1.5 s', p.slice(-40));
  await page.evaluate(() => window.__emit([['الله اكبر ولله الحمد', false]]));
  await page.waitForTimeout(1500);
  p = await arabicParagraph(page);
  ok(/الحمد[.۔]?\s*$/.test(p.replace(/…\s*$/, '').trim()) && /اكبر ولله الحمد/.test(p), 'more words joined the fragment, then the sentence closed', p.slice(-50));

  if (!QUICK) {
    // A recogniser that goes silent without ending: restarted after 20 s on a phone.
    const before = await page.evaluate(() => window.__recs.length);
    await page.waitForTimeout(23000);
    const after = await page.evaluate(() => window.__recs.length);
    ok(after > before, 'phone: a stalled recogniser is restarted', `${before} -> ${after} recognisers`);
  }
  ok(errors.length === 0, 'no page errors', errors.join(' | '));
  await ctx.close();
}

// ---- Sample khutbah: read aloud speaks every translated sentence, fonts, view switch, text size, copy
{
  const { ctx, page, errors } = await open({ init: [recordSpeech] });
  await page.goto(`${BASE}/listen`);
  await page.getByRole('tab', { name: 'Try a sample' }).click();
  await page.getByRole('button', { name: 'Start listening' }).click();
  await more(page);
  await page.getByRole('switch', { name: 'Read the translation aloud' }).click();
  // Fonts: the imam's words are in Amiri (not the body font), inside the paragraph.
  await page.waitForTimeout(5000);
  const fontsUsed = await page.evaluate(() => {
    const spans = [...document.querySelectorAll('span, div')].filter((e) => /[؀-ۿ]{3}/.test(e.textContent) && !e.children.length && !e.closest('[role="tablist"]'));
    return [...new Set(spans.map((e) => getComputedStyle(e).fontFamily.split(',')[0].replace(/"/g, '')))];
  });
  ok(fontsUsed.length > 0 && fontsUsed.every((f) => /Amiri/.test(f)), 'the Arabic words render in Amiri / Amiri Quran', fontsUsed.join(', '));

  // Translation only, then both; text size up.
  await page.getByRole('button', { name: 'Show Translation' }).click();
  await page.waitForTimeout(300);
  ok(!(await arabicParagraph(page)) && /[A-Za-z]{4}/.test(await page.evaluate(() => document.body.innerText)), 'Show: Translation hides the Arabic words', (await arabicParagraph(page)).slice(0, 60));
  await page.getByRole('button', { name: 'Show both paragraphs' }).click();
  const sizeOf = () => page.evaluate(() => JSON.parse(localStorage.getItem('khutbah.settings.v1')).textSize ?? 'M');
  const s0 = await sizeOf();
  await page.getByRole('button', { name: 'Bigger text' }).click();
  await page.waitForTimeout(200);
  ok((await sizeOf()) !== s0, 'A+ makes the text bigger (and remembers it)', `${s0} -> ${await sizeOf()}`);
  await page.getByRole('button', { name: 'Smaller text' }).click();

  await page.getByText('Khutbah saved', { exact: false }).waitFor({ timeout: 40000 });
  const spoken = await page.evaluate(() => window.__spoken);
  ok(spoken.some((x) => /All praise is for Allah/.test(x)) && spoken.some((x) => /I say these words of mine/.test(x)) && spoken.length >= 6, 'read aloud speaks the imam’s sentences too, not only verses', `${spoken.length} spoken`);

  await page.getByRole('button', { name: 'Copy text' }).click();
  await page.waitForTimeout(300);
  const clip = await page.evaluate(() => navigator.clipboard.readText().catch((e) => `ERR ${e.message}`));
  const plain = clip.replace(/[ً-ْٰ]/g, '');
  ok(/الحمد لله/.test(plain) && /All praise is for Allah/.test(clip) && /Qur’an quoted:/.test(clip), 'Copy text copies both paragraphs and the verses', clip.slice(0, 80).replace(/\n/g, ' / '));
  ok(await page.getByText(/^Copied\./).isVisible(), 'Copy shows "Copied"');
  ok(errors.length === 0, 'no page errors', errors.join(' | '));
  await ctx.close();
}

// ---- Harakat on the imam's own words (opt-in): vowels added, letters unchanged, verses still verified
{
  const { ctx, page, errors } = await open({ settings: { harakat: true } });
  await page.goto(`${BASE}/listen`);
  await page.getByRole('tab', { name: 'Try a sample' }).click();
  ok(await page.getByText(/Harakat on the imam’s own words/).first().isVisible(), 'harakat: the setting is on the start screen');
  await page.getByRole('button', { name: 'Start listening' }).click();
  await page.getByText('Khutbah saved', { exact: false }).waitFor({ timeout: 60000 });
  await page.waitForTimeout(1500);
  const para = await arabicParagraph(page);
  const strip = (x) => x.replace(/[ؐ-ًؚ-ٰٟۖ-ۭـ]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');
  // The imam's own sentence (no verse, no formula) from the sample.
  // Sentences end with "." or, after a verse, with its ayah marker.
  const own = para.split(/[.۔]\s*|۝[٠-٩]+\s*/).find((x) => strip(x).includes('عباد الله اوصيكم')) ?? '';
  const marks = (own.match(/[ً-ْ]/g) ?? []).length;
  ok(marks >= 10, 'harakat: the imam’s own sentence is vowelled', own.slice(0, 60));
  ok(strip(own).replace(/\s+/g, ' ').trim() === 'عباد الله اوصيكم ونفسي بتقوي الله في السر والعلن', 'harakat: the same words and letters as heard', strip(own));
  // (the ayah marker ۝ is in the range strip() removes, so only its number is left)
  ok(strip(para).includes('وانتم مسلمون ١٠٢') && para.includes('ٱ'), 'harakat: the recited verse is still the verified Uthmani text');
  ok(/إِنَّ الْحَمْدَ لِلَّهِ/.test(para), 'harakat: a known formula uses the verified vowelled text');
  ok(await page.getByText(/added automatically and can be wrong/).first().isVisible(), 'harakat: labelled as automatic');
  ok(errors.length === 0, 'no page errors', errors.join(' | '));
  await ctx.close();
}

// ---- Leaving mid-khutbah keeps what was heard
{
  const { ctx, page } = await open();
  await page.goto(`${BASE}/`);
  await page.getByRole('button', { name: /Listen with my phone/ }).first().click();
  await page.getByRole('tab', { name: 'Try a sample' }).click();
  await page.getByRole('button', { name: 'Start listening' }).click();
  await page.waitForTimeout(9000);
  await page.goBack();
  await page.waitForTimeout(1500);
  const list = await saved(page);
  ok(list.length === 1 && list[0].lines.length >= 2, 'going back mid-khutbah saves it', `${list.length} saved, ${list[0]?.lines.length ?? 0} lines`);
  await ctx.close();
}

// ---- Stop early: the words on screen are saved; nothing heard says so
{
  const { ctx, page } = await open();
  await page.goto(`${BASE}/listen`);
  await page.getByRole('tab', { name: 'Try a sample' }).click();
  await page.getByRole('button', { name: 'Start listening' }).click();
  await page.waitForTimeout(2500);
  await stopAndSave(page);
  await page.getByText('Khutbah saved', { exact: false }).waitFor({ timeout: 15000 }).catch(() => {});
  const list = await saved(page);
  ok(list.length === 1 && /الحمد/.test(list[0]?.lines[0]?.ar ?? ''), 'Stop after 2.5 s saves the words shown', `${list.length} saved: ${list[0]?.lines[0]?.ar ?? ''}`);

  await ctx.close();
}
{
  // The microphone, stopped before the imam said a word.
  const { ctx, page } = await open({ init: [fakeRecognition] });
  await page.goto(`${BASE}/listen`);
  await page.getByRole('button', { name: 'Start listening' }).click();
  await page.waitForTimeout(1000);
  await stopAndSave(page);
  await page.waitForTimeout(500);
  ok(await page.getByText('Nothing was heard yet, so nothing was saved.').isVisible(), 'Stop before any word says nothing was saved');
  ok((await saved(page)).length === 0, 'and saves nothing');
  await ctx.close();
}

// ---- Pause: same length everywhere; and the session after a pause is still reported
{
  const { ctx, page } = await open();
  const events = [];
  await page.route('**/api/telemetry', async (route) => {
    try {
      for (const e of JSON.parse(route.request().postData() || '{}').events ?? []) events.push(e);
    } catch {}
    await route.fulfill({ status: 202, body: '' });
  });
  await page.goto(`${BASE}/listen`);
  await page.getByRole('tab', { name: 'Try a sample' }).click();
  await page.getByRole('button', { name: 'Start listening' }).click();
  await page.waitForTimeout(3000);
  await page.getByRole('button', { name: 'Pause' }).click();
  await page.waitForTimeout(4000);
  await page.getByRole('button', { name: 'Resume' }).click();
  await page.getByText('Khutbah saved', { exact: false }).waitFor({ timeout: 45000 });
  const shown = (await page.getByText(/Khutbah saved · /).textContent()).replace(/.*· /, '');
  const k = (await saved(page))[0];
  const secs = Math.round((k.endedAt - k.startedAt) / 1000);
  const [m, s] = shown.split(':').map(Number);
  ok(Math.abs(m * 60 + s - secs) <= 1, 'the saved length leaves out the pause, like the screen', `screen ${shown}, saved ${secs}s`);
  await page.waitForTimeout(11000); // telemetry flushes every 10 s
  const names = events.map((e) => `${e.name}${e.props?.endedBy ? `:${e.props.endedBy}` : ''}`);
  ok(names.includes('listen.end:sample-end'), 'a session paused and resumed still reports its end', names.filter((x) => x.startsWith('listen')).join(', ') || '(no events: is the API URL set?)');
  await ctx.close();
}

// ---- Back from the background: a start that throws is retried; never two recognisers at once
{
  const { ctx, page, errors } = await open({ ua: ANDROID, init: [fakeRecognition] });
  await page.goto(`${BASE}/listen`);
  await page.getByRole('button', { name: 'Start listening' }).click();
  await page.waitForTimeout(1200);
  await page.evaluate(() => window.__emit([['ان الحمد لله نحمده ونستعينه ونستغفره', true]]));
  await page.waitForTimeout(1500);
  // The phone goes to the background; the browser refuses the microphone and ends the recogniser.
  await page.evaluate(() => {
    window.__vis = 'hidden';
    document.dispatchEvent(new Event('visibilitychange'));
    const r = window.__recs.at(-1);
    r.onerror?.({ error: 'network' });
    r.ended = true;
    r.onend?.();
  });
  await page.waitForTimeout(500);
  const whileHidden = await page.evaluate(() => window.__live());
  ok(whileHidden === 0, 'background: no recogniser is started while the page is hidden', `${whileHidden} running`);
  // Back in front, the first two starts throw.
  await page.evaluate(() => {
    window.__failStarts = 2;
    window.__vis = 'visible';
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.waitForTimeout(3000);
  const st = await page.evaluate(() => ({ live: window.__live(), total: window.__recs.length, left: window.__failStarts }));
  ok(st.left === 0 && st.live === 1, 'back in front: starts that throw are retried until one runs', `${st.total} made, ${st.live} running`);
  await page.evaluate(() => window.__emit([['عباد الله اوصيكم ونفسي بتقوى الله', true]]));
  await page.waitForTimeout(1500);
  // (a known formula is shown vowelled, so compare letters only)
  const plain = (await arabicParagraph(page)).replace(/[\u064B-\u065F\u0670]/g, '').replace(/[\u0622\u0623\u0625]/g, '\u0627');
  ok(/اوصيكم/.test(plain), 'and words are heard again after the retries', plain.slice(-40));
  ok(errors.length === 0, 'no page errors', errors.join(' | '));
  await ctx.close();
}

// ---- Live khutbah: Pause then Stop saves it once
{
  const { ctx, page, errors } = await open();
  await page.goto(`${BASE}/live/DEMO01`);
  // The first finished sentence (with its translation) comes after about 12 s.
  await page.getByText(/all praise is for Allah/).first().waitFor({ timeout: 45000 });
  await page.getByRole('button', { name: 'Pause' }).click();
  await page.waitForTimeout(1500);
  await stopAndSave(page);
  await page.waitForTimeout(2500);
  const list = await saved(page);
  ok(list.length === 1 && list[0]?.source === 'live', 'live: Pause then Stop saves the khutbah once', `${list.length} saved`);
  ok(/\/notes\//.test(page.url()), 'live: Stop opens the saved notes', page.url());
  ok(errors.length === 0, 'no page errors', errors.join(' | '));
  await ctx.close();
}

await browser.close();
console.log(failed ? `\n${failed} FAILED` : '\nall passed');
process.exit(failed ? 1 : 0);
