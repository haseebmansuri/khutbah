// Phase D check: replays each recording's timed Whisper transcript through the
// app's endSignal() with the Listen screen's rules (closing words after 2 min,
// then 8 s of silence; or the iqamah) and reports when listening would stop.
//   node end-eval.mjs
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { endSignal, END_SILENCE_MS, MIN_KHUTBAH_MS } from './appmatch.mjs';
import { OUT } from './files.mjs';
for (const id of ['juma', 'eid', 'emotional']) {
  const w = JSON.parse(readFileSync(join(OUT, `whisper.${id}.json`), 'utf8'));
  const segs = w.segments.filter((s) => !/اشتركوا في القناة/.test(s.text)); // the known silence hallucination
  let closingAt = null, stopAt = null, why = '';
  const signals = [];
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i];
    const recent = segs.filter((x) => x.end < s.end && s.end - x.end < 75).map((x) => x.text).join(' ');
    const sig = s.end * 1000 >= MIN_KHUTBAH_MS ? endSignal(s.text, recent) : 'none';
    if (sig !== 'none') signals.push(`${s.end.toFixed(0)}s ${sig}: ${s.text.slice(0, 50)}`);
    if (sig === 'iqamah') { stopAt = s.end; why = 'iqamah'; break; }
    if (sig === 'closing' && closingAt === null) closingAt = s.end;
    const next = segs[i + 1];
    const gap = (next ? next.start : w.duration + 30) - s.end;
    if (closingAt !== null && gap * 1000 > END_SILENCE_MS) { stopAt = s.end + END_SILENCE_MS / 1000; why = next ? `silence before "${next.text.slice(0, 30)}"` : 'silence at the end'; break; }
  }
  console.log(`\n${id}: audio ${w.duration.toFixed(0)}s | closing words at ${closingAt?.toFixed(0) ?? '—'}s | would stop at ${stopAt?.toFixed(0) ?? 'never (Stop button)'}s (${why})`);
  signals.forEach((x) => console.log('   ' + x));
}
