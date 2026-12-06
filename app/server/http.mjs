// Small HTTP helpers shared by every route: JSON responses with CORS and safe headers, request
// bodies with a size limit, per-IP rate limits, errors with a status, and one log line per request.
import { PROD } from './mode.mjs';

/** CORS_ORIGINS="https://a.example,https://b.example". Unset: any origin in development, none in production. */
function allowedOrigin(req) {
  const origin = req?.headers?.origin;
  const list = (process.env.CORS_ORIGINS ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  if (!list.length) return PROD ? null : '*';
  return origin && list.includes(origin) ? origin : null;
}

export function corsHeaders(req) {
  const origin = allowedOrigin(req);
  return origin ? { 'access-control-allow-origin': origin, vary: 'Origin' } : {};
}

export function json(res, status, body) {
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'x-content-type-options': 'nosniff',
    'cache-control': 'no-store',
    ...corsHeaders(res.req),
  });
  res.end(JSON.stringify(body));
}

export function preflight(req, res) {
  res.writeHead(204, {
    ...corsHeaders(req),
    'access-control-allow-methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'access-control-allow-headers': 'content-type, authorization, x-admin-token',
    'access-control-max-age': '600',
  });
  res.end();
}

/** An error the client caused: thrown by handlers, turned into {error} with this status. */
export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
export const fail = (status, message) => {
  throw new HttpError(status, message);
};

/** Reads a JSON request body (up to `max` bytes, 1 MB by default). */
export function body(req, max = 1e6) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > max) {
        // Answer 413 and ignore the rest (destroying the socket would leave the client with no answer).
        req.removeAllListeners('data');
        req.resume();
        reject(new HttpError(413, 'request too large'));
      } else chunks.push(c);
    });
    req.on('end', () => {
      try {
        const v = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
        resolve(v && typeof v === 'object' ? v : {});
      } catch {
        reject(new HttpError(400, 'body must be JSON'));
      }
    });
    req.on('error', reject);
  });
}

/** The request body as bytes (audio), up to `max` bytes. */
export function rawBody(req, max = 2e6) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > max) {
        req.removeAllListeners('data');
        req.resume();
        reject(new HttpError(413, 'request too large'));
      } else chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

/**
 * The caller's IP: the socket's, or, behind TRUST_PROXY=N proxies (usually 1: the host's), the
 * address the nearest of them saw. Each proxy appends to X-Forwarded-For, so that is the N-th
 * entry from the right; anything to its left was written by the client and can be faked.
 */
export function clientIp(req) {
  const hops = Number(process.env.TRUST_PROXY ?? 0);
  if (hops > 0) {
    const fwd = String(req.headers['x-forwarded-for'] ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (fwd.length) return fwd[Math.max(0, fwd.length - hops)];
  }
  return req.socket?.remoteAddress ?? '?';
}

const buckets = new Map();
/**
 * Fixed-window rate limit: at most `max` calls per `windowMs` for this key in this group.
 * Throws 429 when over. Memory only (one backend instance; DECISIONS P-2: no Redis yet).
 */
export function limit(group, key, max, windowMs) {
  if (process.env.RATE_LIMITS === 'off') return;
  const now = Date.now();
  const id = `${group}:${key}`;
  let b = buckets.get(id);
  if (!b || now - b.start > windowMs) buckets.set(id, (b = { start: now, n: 0 }));
  if (++b.n > max) throw new HttpError(429, 'too many requests: wait a little and try again');
}
setInterval(() => {
  const now = Date.now();
  for (const [k, b] of buckets) if (now - b.start > 3600_000) buckets.delete(k);
}, 600_000).unref?.();

/** One JSON line per request (LOG=off silences it). Paths only: no query strings, bodies or IPs. */
export function logRequest(req, status, ms) {
  if (process.env.LOG === 'off') return;
  const path = (req.url ?? '').split('?')[0];
  if (path === '/healthz') return;
  console.log(JSON.stringify({ t: new Date().toISOString(), level: status >= 500 ? 'error' : 'info', method: req.method, path, status, ms }));
}

export function logError(msg, err) {
  console.error(JSON.stringify({ t: new Date().toISOString(), level: 'error', msg, error: err?.message ?? String(err) }));
}

/** A string field, trimmed and cut to `max`; '' when missing or not a string. */
export const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
