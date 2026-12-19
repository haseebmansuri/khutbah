// Builds PROMPT_LOG.md: every prompt given to Claude Code on this project, when it was given,
// what it did, what was there before and what is there now, and the commits it produced.
//
//   node scripts/prompt-log/build.mjs            write PROMPT_LOG.md
//   node scripts/prompt-log/build.mjs --draft    list prompts and their commits, to write notes
//
// Sources: Claude Code's conversation files (CLAUDE_TRANSCRIPTS or the default folder below),
// git history, and notes.json (the hand-written "did / before / now" per prompt, keyed by the
// prompt's UTC time to the second). Keys, tokens, passwords and email addresses are blanked out.
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '../..');
const home = process.env.USERPROFILE || process.env.HOME || '';
const transcripts = process.env.CLAUDE_TRANSCRIPTS
  || path.join(home, '.claude/projects/c--Users-exill-hj1bg-OneDrive---Exillar-Documents-Khutbah-app');
const draft = process.argv.includes('--draft');

// ---- secrets out --------------------------------------------------------------------------
const SECRET = [
  /postgres(?:ql)?:\/\/\S+/g, /\b[\w-]+\.neon\.tech\S*/g,
  /KGAT_[A-Za-z0-9]+/g, /\bhf_[A-Za-z0-9]{20,}/g, /xkeysib-[A-Za-z0-9-]+/g, /xsmtpsib-[A-Za-z0-9-]+/g,
  /sk-ant-[A-Za-z0-9_-]+/g, /\bgh[pousr]_[A-Za-z0-9]{20,}/g, /\bnpg_[A-Za-z0-9]+/g,
  /eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g,
  /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi,
  /\b[A-Za-z0-9+/_-]{40,}={0,2}/g, /([?&](?:sk|token|key)=)[^\s&]+/g,
  // Shorter API keys (Speechmatics: 32 letters and digits): 20+ characters mixing capitals, small letters and digits.
  /\b(?=[A-Za-z0-9]*\d)(?=[A-Za-z0-9]*[A-Z])(?=[A-Za-z0-9]*[a-z])[A-Za-z0-9]{20,}\b/g,
];
const redact = (s) => {
  for (const re of SECRET) s = s.replace(re, (m, keep) => (typeof keep === 'string' ? keep : '') + '[secret removed]');
  return s.replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '[email removed]');
};

// ---- prompts ------------------------------------------------------------------------------
async function readPrompts() {
  const out = [];
  for (const f of fs.readdirSync(transcripts).filter((f) => f.endsWith('.jsonl'))) {
    const rl = readline.createInterface({ input: fs.createReadStream(path.join(transcripts, f)) });
    for await (const line of rl) {
      let j;
      try { j = JSON.parse(line); } catch { continue; }
      if (j.type !== 'user' || j.isMeta || j.isCompactSummary || j.isSidechain) continue;
      const c = j.message?.content;
      let text = '';
      let shots = 0;
      if (typeof c === 'string') text = c;
      else if (Array.isArray(c)) {
        if (c.some((b) => b.type === 'tool_result')) continue;
        text = c.filter((b) => b.type === 'text').map((b) => b.text).join('\n');
        shots = c.filter((b) => b.type === 'image').length;
      }
      text = text.replace(/<system-reminder>[\s\S]*?<\/system-reminder>/g, '')
        .replace(/<ide_[a-z_]+>[\s\S]*?<\/ide_[a-z_]+>/g, '').trim();
      if (!text && !shots) continue;
      if (/^(<command-|<local-command|\[Request interrupted|<task-notification|This session is being continued|Usage credits are required)/.test(text)) continue;
      out.push({ session: f.slice(0, 8), ts: j.timestamp, text, shots });
    }
  }
  out.sort((a, b) => a.ts.localeCompare(b.ts));
  // The same prompt sent twice within 15 minutes (a retry) is one prompt.
  return out.filter((p, i) => !(i && out[i - 1].text === p.text && Date.parse(p.ts) - Date.parse(out[i - 1].ts) < 15 * 60e3));
}

// ---- commits ------------------------------------------------------------------------------
function readCommits() {
  const raw = execFileSync('git', ['log', '--all', '--since=2026-11-27', '--reverse', '--numstat',
    '--pretty=format:@@%h|%aI|%P|%s'], { cwd: repo, encoding: 'utf8', maxBuffer: 64e6 });
  const commits = [];
  for (const line of raw.split('\n')) {
    if (line.startsWith('@@')) {
      const [hash, date, parents, ...subject] = line.slice(2).split('|');
      commits.push({ hash, date, merge: parents.trim().includes(' '), subject: subject.join('|'), files: [] });
    } else if (line.trim() && commits.length) {
      const [add, del, file] = line.split('\t');
      commits.at(-1).files.push({ add, del, file });
    }
  }
  return commits;
}

// ---- formatting ---------------------------------------------------------------------------
const IST = 5.5 * 3600e3;
const ist = (iso) => new Date(Date.parse(iso) + IST).toISOString().replace('T', ' ').slice(0, 16);
const dayName = (iso) => new Date(Date.parse(iso) + IST).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

function showPrompt(p) {
  let t = redact(p.text);
  const pasted = /<pasted_content[^>]*>([\s\S]*?)(?:<\/pasted_content[^>]*>|$)/g;
  t = t.replace(pasted, (_, body) => {
    body = body.trim();
    return body.length > 700
      ? `[pasted text, ${body.length.toLocaleString('en')} characters; it starts:]\n${body.slice(0, 700)} …`
      : `[pasted text:]\n${body}`;
  });
  if (p.shots) t += `${t ? '\n' : ''}[${p.shots} screenshot${p.shots > 1 ? 's' : ''} attached]`;
  return t.split('\n').map((l) => `> ${l}`).join('\n');
}

const sessionNames = {};
const prompts = await readPrompts();
const commits = readCommits();
const notes = JSON.parse(fs.readFileSync(path.join(here, 'notes.json'), 'utf8'));
for (const p of prompts) if (!(p.session in sessionNames)) sessionNames[p.session] = Object.keys(sessionNames).length + 1;

// Commits made after a prompt and before the next one belong to it.
prompts.forEach((p, i) => {
  const from = Date.parse(p.ts);
  const to = i + 1 < prompts.length ? Date.parse(prompts[i + 1].ts) : Infinity;
  p.commits = commits.filter((c) => Date.parse(c.date) >= from && Date.parse(c.date) < to);
  p.key = p.ts.slice(0, 19);
});

if (draft) {
  prompts.forEach((p, i) => console.log(`${i + 1} ${p.key} s${sessionNames[p.session]} ${notes[p.key] ? 'NOTE' : '----'} ${JSON.stringify(redact(p.text).slice(0, 90))} ${p.commits.map((c) => c.hash).join(',')}`));
  const before = commits.filter((c) => Date.parse(c.date) < Date.parse(prompts[0].ts));
  if (before.length) console.log('before first prompt:', before.map((c) => c.hash).join(','));
  process.exit(0);
}

let md = `# Prompt log

Every prompt given to Claude Code on this project, oldest first: when it was given (India time,
IST), the prompt itself, what it did, what was there **before** and what is there **now**, and the
commits it produced.

- Built by \`node scripts/prompt-log/build.mjs\` from Claude Code's conversation files and git.
  The "did / before / now" notes are in \`scripts/prompt-log/notes.json\`.
- Keys, tokens, passwords and email addresses in prompts are replaced by "[secret removed]" /
  "[email removed]". Long pasted texts are shortened to their start.
- A commit belongs to the prompt it was made after (and before the next prompt).
- "Session" is one Claude Code conversation.

`;

// "Where we are now": the state to pick up from, kept in notes.json under _status.
const st = notes._status;
if (st) {
  md += `## Where we are now (updated ${st.updated})\n\n`;
  for (const [title, items] of [['Live now', st.live], ['Last thing we did', st.last], ['Waiting for you', st.waiting], ['Next steps', st.next]]) {
    if (items?.length) md += `**${title}**\n\n${items.map((x) => `- ${x}`).join('\n')}\n\n`;
  }
}

// Summary table
md += '## At a glance\n\n| # | When (IST) | Prompt | Result | Commits |\n|---|---|---|---|---|\n';
prompts.forEach((p, i) => {
  const n = notes[p.key];
  const short = redact(p.text.replace(/<pasted_content[^>]*>[\s\S]*?(?:<\/pasted_content[^>]*>|$)/g, '[pasted text]'))
    .replace(/\s+/g, ' ').trim().slice(0, 70) || '[screenshot]';
  md += `| [${i + 1}](#p${i + 1}) | ${ist(p.ts)} | ${short.replace(/\|/g, '/')}${short.length >= 70 ? '…' : ''} | ${(n?.short || n?.did || '').replace(/\|/g, '/')} | ${p.commits.filter((c) => !c.merge).length || ''} |\n`;
});
md += '\n';

let lastDay = '';
let lastSession = '';
prompts.forEach((p, i) => {
  const day = dayName(p.ts);
  if (day !== lastDay) { md += `## ${day}\n\n`; lastDay = day; }
  if (p.session !== lastSession) {
    md += `*Session ${sessionNames[p.session]} (conversation ${p.session}…)*\n\n`;
    lastSession = p.session;
  }
  const n = notes[p.key] || {};
  md += `<a id="p${i + 1}"></a>\n### ${i + 1}. ${ist(p.ts)} IST\n\n${showPrompt(p)}\n\n`;
  md += `**What it did:** ${n.did || (p.commits.length ? 'See the commits below.' : 'Answered in the chat; no code changed.')}\n\n`;
  if (n.before) md += `**Before:** ${n.before}\n\n`;
  if (n.now) md += `**Now:** ${n.now}\n\n`;
  const real = p.commits.filter((c) => !c.merge);
  if (real.length) {
    md += '**Commits:**\n\n';
    for (const c of real) {
      const add = c.files.reduce((s, f) => s + (+f.add || 0), 0);
      const del = c.files.reduce((s, f) => s + (+f.del || 0), 0);
      md += `- \`${c.hash}\` ${ist(c.date)}: ${c.subject} (${c.files.length} file${c.files.length === 1 ? '' : 's'}, +${add} −${del})\n`;
      const shown = c.files.slice(0, 12);
      for (const f of shown) md += `  - \`${f.file}\` ${f.add === '-' ? '(binary)' : `+${f.add} −${f.del}`}\n`;
      if (c.files.length > shown.length) md += `  - … and ${c.files.length - shown.length} more files\n`;
    }
    md += '\n';
  }
});

fs.writeFileSync(path.join(repo, 'PROMPT_LOG.md'), md);
console.log(`PROMPT_LOG.md: ${prompts.length} prompts, ${prompts.reduce((s, p) => s + p.commits.filter((c) => !c.merge).length, 0)} commits, ${prompts.filter((p) => notes[p.key]).length} with notes`);
