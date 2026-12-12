// Email for sign-in codes. Two ways, both free:
//   brevo  Brevo's HTTPS email API (300 emails a day free). Works on free hosts such as Railway
//          and Render, which block outgoing SMTP ports.
//            BREVO_API_KEY=xkeysib-...       (Brevo > SMTP & API > API keys)
//   smtp   any SMTP server (nodemailer), e.g. Gmail with an app password. Not on the free plans
//          of Railway or Render (SMTP ports blocked there); fine on a computer or a paid host.
//            SMTP_URL=smtps://you%40gmail.com:APP_PASSWORD@smtp.gmail.com:465
//            or SMTP_HOST, SMTP_PORT (587; 465 = TLS from the start), SMTP_USER, SMTP_PASS
// Both need MAIL_FROM: "Khutbah <you@example.org>" or just the address (a sender the provider
// has verified); MAIL_FROM_NAME sets the name when MAIL_FROM is only an address.
// Codes are never logged: errors are logged with the code blanked out.
import nodemailer from 'nodemailer';

const BREVO_URL = () => process.env.BREVO_API_URL || 'https://api.brevo.com/v3/smtp/email';
const LOCAL_HOST = /^(localhost|127\.\d+\.\d+\.\d+|::1)$/i;

export const brevoConfigured = () => !!(process.env.BREVO_API_KEY && process.env.MAIL_FROM);
export const smtpConfigured = () => !!((process.env.SMTP_URL || process.env.SMTP_HOST) && process.env.MAIL_FROM);

/** MAIL_FROM as {name, email}: "Name <a@b.org>" or "a@b.org" (+ MAIL_FROM_NAME). */
function sender() {
  const from = String(process.env.MAIL_FROM ?? '').trim();
  const m = from.match(/^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/);
  if (m) return { name: m[1] || process.env.MAIL_FROM_NAME || 'Khutbah', email: m[2].trim() };
  return { name: process.env.MAIL_FROM_NAME || 'Khutbah', email: from };
}

let transport = null;
let transportKey = '';

function smtpTransport() {
  const { SMTP_URL, SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS } = process.env;
  const key = [SMTP_URL, SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS].join('\0');
  if (transport && key === transportKey) return transport;
  let host;
  let options;
  if (SMTP_URL) {
    host = new URL(SMTP_URL).hostname;
    options = { url: SMTP_URL };
  } else {
    host = SMTP_HOST;
    const port = Number(SMTP_PORT || 587);
    options = { host, port, secure: port === 465, ...(SMTP_USER ? { auth: { user: SMTP_USER, pass: SMTP_PASS ?? '' } } : {}) };
  }
  // Passwords and codes never travel unencrypted: plain smtp:// must upgrade with STARTTLS
  // (only a server on this computer, such as the tests' stand-in, may skip it).
  const tls = LOCAL_HOST.test(host ?? '') ? { ignoreTLS: true } : { requireTLS: true };
  transport = nodemailer.createTransport({ ...options, connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 20_000, ...tls });
  transportKey = key;
  return transport;
}

const escapeHtml = (s) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function codeEmail(code, minutes) {
  const subject = `Your Khutbah sign-in code: ${code}`;
  const text = [`Your sign-in code for Khutbah is ${code}`, '', `It works for ${minutes} minutes. If you didn't ask for it, you can ignore this email.`].join('\n');
  const html = `<div style="font-family:system-ui,sans-serif;font-size:16px;line-height:1.5;color:#1f2937">
<p>Your sign-in code for Khutbah is</p>
<p style="font-size:28px;font-weight:700;letter-spacing:4px;margin:8px 0">${escapeHtml(code)}</p>
<p style="color:#6b7280;font-size:14px">It works for ${minutes} minutes. If you didn't ask for it, you can ignore this email.</p>
</div>`;
  return { subject, text, html };
}

async function sendBrevo(to, { subject, text, html }) {
  const r = await fetch(BREVO_URL(), {
    method: 'POST',
    headers: { 'api-key': process.env.BREVO_API_KEY, 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({ sender: sender(), to: [{ email: to }], subject, textContent: text, htmlContent: html }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!r.ok) throw new Error(`Brevo answered ${r.status}: ${(await r.text().catch(() => '')).slice(0, 300)}`);
}

async function sendSmtp(to, { subject, text, html }) {
  const { name, email } = sender();
  await smtpTransport().sendMail({ from: { name, address: email }, to, subject, text, html });
}

/** Sends a sign-in code by 'brevo' or 'smtp'. Throws (with the code blanked out) when it can't. */
export async function sendCodeEmail(via, to, code, minutes) {
  const mail = codeEmail(code, minutes);
  try {
    await (via === 'brevo' ? sendBrevo(to, mail) : sendSmtp(to, mail));
  } catch (e) {
    throw new Error(String(e?.message ?? e).replaceAll(code, '******'));
  }
}
