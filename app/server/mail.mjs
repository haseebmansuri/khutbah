// Email for sign-in codes, over any SMTP server (nodemailer). Free choices: Brevo's relay
// (300 emails a day) or a Gmail account with an app password. Settings (app/.env or the host's):
//   SMTP_URL=smtp://LOGIN:SMTP_KEY@smtp-relay.brevo.com:2525   (or smtps://...:465)
//   or SMTP_HOST, SMTP_PORT (587; 465 = TLS from the start), SMTP_USER, SMTP_PASS
//   MAIL_FROM="Khutbah <you@example.org>"   (an address the provider lets you send from)
// Logins and passwords in SMTP_URL must be URL-encoded (@ -> %40). Codes are never logged.
import nodemailer from 'nodemailer';

const LOCAL_HOST = /^(localhost|127\.\d+\.\d+\.\d+|::1)$/i;

/** Whether email can be sent: an SMTP server and a sender address are set. */
export const mailConfigured = () => !!((process.env.SMTP_URL || process.env.SMTP_HOST) && process.env.MAIL_FROM);

let transport = null;
let transportKey = '';

function getTransport() {
  const { SMTP_URL, SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS } = process.env;
  const key = [SMTP_URL, SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS].join('\0');
  if (transport && key === transportKey) return transport;
  const timeouts = { connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 20_000 };
  let host;
  let options;
  if (SMTP_URL) {
    const u = new URL(SMTP_URL);
    host = u.hostname;
    options = { url: SMTP_URL };
  } else {
    host = SMTP_HOST;
    const port = Number(SMTP_PORT || 587);
    options = { host, port, secure: port === 465, ...(SMTP_USER ? { auth: { user: SMTP_USER, pass: SMTP_PASS ?? '' } } : {}) };
  }
  // Passwords and codes never travel unencrypted: plain smtp:// must upgrade with STARTTLS
  // (only a server on this computer, such as the tests' stand-in, may skip it).
  const tls = LOCAL_HOST.test(host ?? '') ? { ignoreTLS: true } : { requireTLS: true };
  transport = nodemailer.createTransport({ ...options, ...timeouts, ...tls });
  transportKey = key;
  return transport;
}

const escapeHtml = (s) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Sends a sign-in code. Throws when the SMTP server refuses or can't be reached. */
export async function sendCodeEmail(to, code, minutes) {
  const text = [
    `Your sign-in code for Khutbah is ${code}`,
    '',
    `It works for ${minutes} minutes. If you didn't ask for it, you can ignore this email.`,
  ].join('\n');
  const html = `<div style="font-family:system-ui,sans-serif;font-size:16px;line-height:1.5;color:#1f2937">
<p>Your sign-in code for Khutbah is</p>
<p style="font-size:28px;font-weight:700;letter-spacing:4px;margin:8px 0">${escapeHtml(code)}</p>
<p style="color:#6b7280;font-size:14px">It works for ${minutes} minutes. If you didn't ask for it, you can ignore this email.</p>
</div>`;
  await getTransport().sendMail({ from: process.env.MAIL_FROM, to, subject: `Your Khutbah sign-in code: ${code}`, text, html });
}
