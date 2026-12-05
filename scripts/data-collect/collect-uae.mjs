// UAE Awqaf Friday khutbahs (Arabic, English, Urdu) from sermons.islamic.network, through its public
// sitemap and sermon pages (its robots.txt blocks /api/, so the API is not used). Downloads the
// PDF/DOC editions and extracts their text with pdftotext.
//   node collect-uae.mjs index      -> data/uae/index.json (every sermon and its files)
//   node collect-uae.mjs files      -> data/uae/<date>.<lang>.txt
//   node collect-uae.mjs audio      -> data/uae/audio/<date>.mp3 (Arabic audio, where the Arabic text exists)
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DATA, politeGet, politeText } from './polite.mjs';

const OUT = join(DATA, 'uae');
mkdirSync(OUT, { recursive: true });
const step = process.argv[2] ?? 'index';

if (step === 'index') {
  const map = await politeText('https://sermons.islamic.network/sitemap.xml');
  const pages = [...map.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]).filter((u) => /\/uae-awqaf\/\d{4}\/\d\d\/\d\d-/.test(u));
  const index = [];
  for (const [i, page] of pages.entries()) {
    const html = await politeText(page);
    if (!html) continue;
    const files = [...new Set(html.match(/https?:[^"' ]+\.(pdf|docx?|mp3)/g) ?? [])];
    const date = /\/(\d{4})\/(\d\d)\/(\d\d)-/.exec(page).slice(1).join('-');
    const editions = files.map((url) => ({ url, lang: /\d{4}-\d\d-\d\d-([a-z]{2})-/.exec(url)?.[1] ?? '?', format: url.split('.').pop() }));
    index.push({ page, date, editions });
    if (i % 25 === 0) console.log(`${i + 1}/${pages.length} ${date} ${editions.map((e) => e.lang + '.' + e.format).join(' ')}`);
  }
  writeFileSync(join(OUT, 'index.json'), JSON.stringify(index, null, 1));
  const has = (l, f) => index.filter((s) => s.editions.some((e) => e.lang === l && f.includes(e.format))).length;
  console.log(`sermons ${index.length}; text: ar ${has('ar', ['pdf', 'doc', 'docx'])}, en ${has('en', ['pdf', 'doc', 'docx'])}, ur ${has('ur', ['pdf', 'doc', 'docx'])}; audio ar ${has('ar', ['mp3'])}`);
}

if (step === 'files') {
  const index = JSON.parse(readFileSync(join(OUT, 'index.json'), 'utf8'));
  let n = 0;
  // Only khutbahs with the Arabic text: those give Arabic-English-Urdu pairs.
  for (const s of index.filter((x) => x.editions.some((e) => e.lang === 'ar' && e.format === 'pdf'))) {
    for (const lang of ['ar', 'en', 'ur']) {
      const txt = join(OUT, `${s.date}.${lang}.txt`);
      if (existsSync(txt)) continue;
      const ed = s.editions.find((e) => e.lang === lang && e.format === 'pdf');
      if (!ed) continue;
      const r = await politeGet(ed.url);
      if (r.status !== 200) continue;
      const pdf = join(OUT, `${s.date}.${lang}.pdf`);
      writeFileSync(pdf, r.body);
      try {
        execFileSync('pdftotext', ['-enc', 'UTF-8', pdf, txt]);
        n++;
      } catch (e) {
        console.log('pdftotext failed', pdf, String(e).slice(0, 100));
      }
    }
  }
  console.log(`extracted ${n} files`);
}

// The imam's Arabic audio, for khutbahs whose Arabic text we have: a speech test set and training data.
if (step === 'audio') {
  const index = JSON.parse(readFileSync(join(OUT, 'index.json'), 'utf8'));
  mkdirSync(join(OUT, 'audio'), { recursive: true });
  let n = 0;
  for (const s of index) {
    const ed = s.editions.find((e) => e.lang === 'ar' && e.format === 'mp3');
    const mp3 = join(OUT, 'audio', `${s.date}.mp3`);
    if (!ed || !existsSync(join(OUT, `${s.date}.ar.txt`)) || existsSync(mp3)) continue;
    const r = await politeGet(ed.url, { cache: false, timeoutMs: 300_000 });
    if (r.status !== 200) {
      console.log('failed', s.date, r.status);
      continue;
    }
    writeFileSync(mp3, r.body);
    n++;
    if (n % 10 === 0) console.log(`${n} downloaded (${s.date})`);
  }
  console.log(`audio: ${n} new files`);
}
