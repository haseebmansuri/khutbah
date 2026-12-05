// Arabic khutbah texts from khutabaa.com (ملتقى الخطباء), through its sitemap (robots.txt allows all).
// Each page's khutbah body (from "الخطبة الأولى" to the attachments) goes to data/khutabaa/khutbahs.jsonl.
//   node collect-khutabaa.mjs [limit]
import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DATA, htmlText, politeText } from './polite.mjs';

const OUT = join(DATA, 'khutabaa');
mkdirSync(OUT, { recursive: true });
const FILE = join(OUT, 'khutbahs.jsonl');
const LIMIT = Number(process.argv[2] ?? Infinity);
const done = new Set(existsSync(FILE) ? readFileSync(FILE, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l).url) : []);

const map = await politeText('https://khutabaa.com/sitemap.xml');
const urls = [...map.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]).filter((u) => /\/article\//.test(u));
let n = 0;
for (const url of urls) {
  if (n >= LIMIT) break;
  if (done.has(url)) continue;
  const html = await politeText(url);
  n++;
  if (!html) continue;
  const t = htmlText(html);
  const start = t.search(/الخطبة الأولى|الخطبة الاولى/);
  const end = t.search(/\n\s*المرفقات\s*\n|\n\s*التعليقات\s*\n/);
  if (start < 0) continue;
  const text = t.slice(start, end > start ? end : undefined).trim();
  const title = (/<title>([^<]+)<\/title>/.exec(html)?.[1] ?? '').replace(/\s*-\s*ملتقى الخطباء\s*$/, '').trim();
  const date = /\b(\d{4}-\d\d-\d\d)\s*-\s*\d{4}\/\d\d\/\d\d/.exec(t)?.[1] ?? null;
  appendFileSync(FILE, JSON.stringify({ url, title, date, text }) + '\n');
  if (n % 100 === 0) console.log(`${n} pages, last: ${title}`);
}
console.log(`done: ${n} pages fetched this run; ${urls.length} in the sitemap`);
