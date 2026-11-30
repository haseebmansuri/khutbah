// The vowelled formula text must be exactly the words the imam said: same letters, nothing added.
//   node vowel-check.mjs
import { normalizeArabic, phrasebookMatch } from './appmatch.mjs';
const strip = (s) => normalizeArabic(s.replace(/[ؐ-ًؚ-ٰٟۖ-ۭـ]/g, ''));
let failed = 0;
const cases = [
  // [heard, should the vowelled text be used?]
  ['ونعوذ بالله من شرور انفسنا ومن سيئات اعمالنا', true],
  ['نعوذ بالله من شرور انفسنا ومن سيئات اعمالنا', false], // the formula has ونعوذ: don't add the و
  ['ان الحمد لله نحمده ونستعينه ونستغفره', true],
  ['الحمد لله نحمده ونستعينه ونستغفره', false], // ان was not said
  ['اقول قولي هذا واستغفر الله لي ولكم', true],
];
for (const [heard, want] of cases) {
  const m = phrasebookMatch(heard);
  const used = !!m?.ar;
  const same = !m?.ar || strip(m.ar) === normalizeArabic(heard);
  const ok = used === want && same;
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${heard} -> ${m?.ar ?? '(heard text kept)'}${m ? '' : ' [no formula]'}`);
}
console.log(failed ? `${failed} FAILED` : 'all passed');
process.exit(failed ? 1 : 0);
