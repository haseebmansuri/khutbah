// Polite fetching for the accuracy datasets (DECISIONS D-1): obeys robots.txt, waits between
// requests to the same host, caches every page on disk, and logs every source to sources.jsonl
// (URL, date, status) so each dataset can be traced back. No YouTube.
import { createHash } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
export const DATA = process.env.COLLECT_DIR ?? join(HERE, 'data');
const CACHE = join(DATA, 'cache');
mkdirSync(CACHE, { recursive: true });
const AGENT = 'KhutbahAccuracyResearch/0.1';
const GAP_MS = Number(process.env.COLLECT_GAP_MS ?? 1500);
const BLOCKED = /(^|\.)(youtube\.com|youtu\.be|googlevideo\.com)$/i;

const robots = new Map();
const lastHit = new Map();

/** The Disallow/Allow rules for our agent (or *) from a robots.txt. */
export function parseRobots(text) {
  const groups = [];
  let cur = null;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/#.*/, '').trim();
    const m = line.match(/^([A-Za-z-]+)\s*:\s*(.*)$/);
    if (!m) continue;
    const [, k, v] = m;
    const key = k.toLowerCase();
    if (key === 'user-agent') {
      if (!cur || cur.rules.length) groups.push((cur = { agents: [], rules: [] }));
      cur.agents.push(v.toLowerCase());
    } else if (cur && (key === 'disallow' || key === 'allow')) cur.rules.push({ allow: key === 'allow', path: v });
    else if (cur && key === 'crawl-delay') cur.delay = Number(v) * 1000;
  }
  const mine = groups.find((g) => g.agents.some((a) => a !== '*' && AGENT.toLowerCase().includes(a))) ?? groups.find((g) => g.agents.includes('*'));
  return mine ?? { rules: [] };
}

/** Longest matching rule wins (Google's reading); * and $ are supported. */
export function allowedBy(group, path) {
  let best = null;
  for (const r of group.rules) {
    if (!r.path) continue;
    const re = new RegExp('^' + r.path.replace(/[.+?^${}()|[\]\\]/g, (c) => (c === '$' ? '$' : '\\' + c)).replace(/\*/g, '.*').replace(/\\\$$/, '$'));
    if (re.test(path) && (!best || r.path.length > best.path.length || (r.path.length === best.path.length && r.allow))) best = r;
  }
  return !best || best.allow;
}

async function rulesFor(origin) {
  if (!robots.has(origin)) {
    let group = { rules: [] };
    try {
      const r = await fetch(origin + '/robots.txt', { headers: { 'user-agent': AGENT }, signal: AbortSignal.timeout(15_000) });
      if (r.ok) group = parseRobots(await r.text());
      // A missing robots.txt allows everything; a server error is read as "stay out".
      else if (r.status >= 500) group = { rules: [{ allow: false, path: '/' }] };
    } catch {
      group = { rules: [{ allow: false, path: '/' }] };
    }
    robots.set(origin, group);
  }
  return robots.get(origin);
}

const key = (url) => createHash('sha1').update(url).digest('hex');

/**
 * Fetches a URL politely. Returns { status, body (Buffer), type, cached } or { status: 'robots' | 'blocked' }.
 * cache: false for big files the caller stores itself (audio), so they are not kept twice.
 */
export async function politeGet(url, { binary = false, cache = true, timeoutMs = 30_000 } = {}) {
  const u = new URL(url);
  if (BLOCKED.test(u.hostname)) return { status: 'blocked' };
  const file = join(CACHE, key(url));
  if (existsSync(file)) {
    const meta = JSON.parse(readFileSync(file + '.json', 'utf8'));
    return { ...meta, body: readFileSync(file), cached: true };
  }
  const group = await rulesFor(u.origin);
  if (!allowedBy(group, u.pathname + u.search)) {
    log({ url, status: 'robots' });
    return { status: 'robots' };
  }
  const gap = Math.max(GAP_MS, group.delay ?? 0);
  const wait = (lastHit.get(u.host) ?? 0) + gap - Date.now();
  if (wait > 0) await new Promise((ok) => setTimeout(ok, wait));
  lastHit.set(u.host, Date.now());
  let r;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      r = await fetch(url, { headers: { 'user-agent': AGENT, 'accept-language': 'ar,en;q=0.8' }, signal: AbortSignal.timeout(timeoutMs), redirect: 'follow' });
      if (r.status !== 429 && r.status < 500) break;
    } catch {
      r = null;
    }
    await new Promise((ok) => setTimeout(ok, 5000 * (attempt + 1)));
  }
  if (!r) {
    log({ url, status: 'error' });
    return { status: 'error' };
  }
  const body = Buffer.from(await r.arrayBuffer());
  const meta = { status: r.status, type: r.headers.get('content-type') ?? '', url: r.url };
  if (r.ok && cache) {
    writeFileSync(file, body);
    writeFileSync(file + '.json', JSON.stringify(meta));
  }
  log({ url, status: r.status, bytes: body.length });
  return { ...meta, body, cached: false };
}

export async function politeText(url) {
  const r = await politeGet(url);
  if (!r.body || r.status !== 200) return null;
  const charset = /charset=([\w-]+)/i.exec(r.type ?? '')?.[1] ?? /<meta[^>]+charset=["']?([\w-]+)/i.exec(r.body.subarray(0, 2000).toString('latin1'))?.[1] ?? 'utf-8';
  try {
    return new TextDecoder(charset.toLowerCase()).decode(r.body);
  } catch {
    return r.body.toString('utf8');
  }
}

function log(entry) {
  appendFileSync(join(DATA, 'sources.jsonl'), JSON.stringify({ at: new Date().toISOString(), ...entry }) + '\n');
}

/** Plain text from HTML: scripts, styles and tags removed, entities decoded, whitespace folded. */
export function htmlText(html) {
  return html
    .replace(/<(script|style|noscript)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<br\s*\/?>|<\/(p|div|li|h\d|tr)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&amp;/g, '&')
    .replace(/[ \t ]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n')
    .trim();
}
