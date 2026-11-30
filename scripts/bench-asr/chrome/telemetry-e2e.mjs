// Diagnostics check: dashboard access control, input validation and escaping,
// then real use of the app in a browser and that the right events arrive.
// Needs the demo server (npm run server, with ADMIN_TOKEN in app/.env) and the
// app on :8081 (npx expo start --web). Adds test events to the local dashboard.
//   node chrome/telemetry-e2e.mjs
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
const TOKEN = readFileSync(new URL('../../../app/.env', import.meta.url), 'utf8').match(/^ADMIN_TOKEN=(.+)$/m)[1].trim();
const API = 'http://localhost:4000';
const ok = (c, m) => { console.log(`${c ? 'PASS' : 'FAIL'}  ${m}`); if (!c) process.exitCode = 1; };
for (let i = 0; i < 30; i++) { try { await fetch(API + '/api/khutbahs'); break; } catch { await new Promise((r) => setTimeout(r, 500)); } }

// 1. Dashboard access control
ok((await fetch(API + '/admin')).status === 401, 'dashboard refuses without the token');
ok((await fetch(API + '/admin?token=wrong')).status === 401, 'dashboard refuses a wrong token');
const dash = await fetch(API + '/admin?token=' + encodeURIComponent(TOKEN));
ok(dash.status === 200 && /HttpOnly/.test(dash.headers.get('set-cookie') ?? ''), 'dashboard opens with the token and sets an HttpOnly cookie');
const before = (await (await fetch(API + '/admin/data.json?token=' + encodeURIComponent(TOKEN))).json()).totals.events ?? 0;

// 2. Input validation and hostile input
const post = (b) => fetch(API + '/api/telemetry', { method: 'POST', headers: { 'content-type': 'text/plain' }, body: typeof b === 'string' ? b : JSON.stringify(b) }).then(async (r) => ({ status: r.status, body: await r.json() }));
ok((await post('not json')).status === 400, 'rejects a body that is not JSON');
ok((await post({ install: 'x', session: 'y', events: [{ name: 'a' }] })).body.kept === 0, 'rejects bad device/session ids');
ok((await post({ install: 'abcdef123', session: 'sess1234', events: [{ name: 'BAD NAME!' }] })).body.kept === 0, 'rejects bad event names');
const xss = await post({ install: 'xsstest01', session: 'xsssess01', ctx: { platform: '<img src=x onerror=alert(1)>' }, events: [{ name: 'error', props: { message: '<script>alert("xss")</script>', stack: '</pre><script>alert(2)</script>', source: 'e2e' } }] });
ok(xss.body.kept === 1, 'accepts a hostile-looking error so it can be shown safely');
const page1 = await (await fetch(API + '/admin?token=' + encodeURIComponent(TOKEN))).text();
ok(!page1.includes('<script>alert') && !page1.includes('<img src=x') && page1.includes('&lt;script&gt;alert'), 'dashboard escapes device-sent text (no script injection)');
ok(/script-src|default-src 'none'/.test((await fetch(API + '/admin?token=' + encodeURIComponent(TOKEN))).headers.get('content-security-policy') ?? ''), 'dashboard sends a strict Content-Security-Policy');
const flood = await post({ install: 'flood0001', session: 'flood0001', events: Array.from({ length: 200 }, () => ({ name: 'x' })) });
let kept = flood.body.kept; for (let i = 0; i < 4; i++) kept += (await post({ install: 'flood0001', session: 'flood0001', events: Array.from({ length: 200 }, () => ({ name: 'x' })) })).body.kept;
ok(kept <= 600, `one device is limited per minute (kept ${kept} of 1000)`);

// 3. Real app use in a browser
const b = await chromium.launch({ channel: 'chrome', headless: true });
const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
await ctx.addInitScript(() => { if (!localStorage.getItem('khutbah.settings.v1')) localStorage.setItem('khutbah.settings.v1', JSON.stringify({ onboarded: true })); });
const page = await ctx.newPage();
await page.goto('http://localhost:8081/');
await page.waitForTimeout(3000);
await page.goto('http://localhost:8081/listen');
await page.waitForTimeout(2500);
await page.getByText('Try a sample').click();
await page.getByLabel('Start listening').click();
await page.getByText('Khutbah saved').waitFor({ timeout: 90000 });
// Turn on "Help improve accuracy" and listen again.
await page.goto('http://localhost:8081/settings');
await page.waitForTimeout(2000);
await page.getByText('Help improve accuracy', { exact: true }).scrollIntoViewIfNeeded();
await page.getByText('Help improve accuracy', { exact: true }).locator('..').getByRole('switch').click();
await page.waitForTimeout(800);
await page.goto('http://localhost:8081/listen');
await page.waitForTimeout(2500);
await page.getByText('Try a sample').click();
await page.getByLabel('Start listening').click();
await page.getByText('Khutbah saved').waitFor({ timeout: 90000 });
// A deliberate error, as a crash in the field would be.
await page.evaluate(() => setTimeout(() => { throw new Error('e2e-deliberate-error'); }, 0));
await page.waitForTimeout(500);
await page.close(); // pagehide -> sendBeacon
await new Promise((r) => setTimeout(r, 2500));
await b.close();

const data = await (await fetch(API + '/admin/data.json?token=' + encodeURIComponent(TOKEN))).json();
const names = Object.fromEntries(data.byName.map((x) => [x.name, x.n]));
console.log('events received (24 h):', JSON.stringify(names));
ok(names['app.open'] >= 1, 'app.open received');
ok(names['screen'] >= 3, 'screen views received');
ok(names['listen.start'] >= 2 && names['listen.end'] >= 2, 'both listening sessions reported (start + end)');
const ends = data.listens.filter((l) => l.source === 'sample').slice(0, 2);
ok(ends.length === 2 && ends.every((l) => l.endedBy === 'sample-end' && l.words > 40 && l.sentences === 6 && l.verses.length >= 4), `session quality recorded (${ends.map((l) => `${l.words} words, ${l.sentences} sentences, verses ${l.verses.join(' ')}, formulas ${l.phrasebook}, ended ${l.endedBy}`).join(' | ')})`);
ok(names['listen.text'] === 1, 'khutbah text sent only for the session with "Help improve accuracy" on');
ok(data.errors.some((e) => /e2e-deliberate-error/.test(e.message)), 'the deliberate error was captured with its stack');
ok(data.totals.events > before, `dashboard totals grew (${before} -> ${data.totals.events})`);
