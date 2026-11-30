// Unit tests for the diacritizer's letter guard (app/src/lib/tashkeel/check.ts)
// and the model-free parts of encode.ts.   node --test check.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { checkWords, sameWord } from '../../app/src/lib/tashkeel/check.ts';
import { encode, decode, restoreSpelling, stripMarks, LETTERS, TAGS } from '../../app/src/lib/tashkeel/encode.ts';

test('same letters with marks added are kept', () => {
  assert.equal(sameWord('محمدا', 'مُحَمَّدًا'), true);
  const r = checkWords('واشهد ان محمدا عبده ورسوله', 'وَأَشْهَدُ أَنَّ مُحَمَّدًا عَبْدُهُ وَرَسُولُهُ');
  assert.equal(r.text, 'وَأَشْهَدُ أَنَّ مُحَمَّدًا عَبْدُهُ وَرَسُولُهُ');
  assert.equal(r.fallbacks, 0);
});

test('allowed restorations: bare alif to hamza/madda/wasla, final ha to ta marbuta, final ya/alif maqsura', () => {
  assert.equal(sameWord('اشهد', 'أَشْهَدُ'), true);
  assert.equal(sameWord('ان', 'إِنَّ'), true);
  assert.equal(sameWord('القران', 'الْقُرْآنِ'), true);
  assert.equal(sameWord('الله', 'ٱللَّهِ'), true);
  assert.equal(sameWord('الصلاه', 'الصَّلَاةِ'), true);
  assert.equal(sameWord('علي', 'عَلَى'), true);
  assert.equal(sameWord('على', 'عَلِي'), true);
});

test('restorations only where allowed', () => {
  assert.equal(sameWord('هذا', 'ةذا'), false, 'ه → ة only at the end');
  assert.equal(sameWord('يوم', 'ىوم'), false, 'ي → ى only at the end');
  assert.equal(sameWord('أن', 'ان'), false, 'hamza is never removed');
  assert.equal(sameWord('بسم', 'بأسم'), false, 'no letter added');
  assert.equal(sameWord('كتب', 'كتاب'), false);
  assert.equal(sameWord('قال', 'قيل'), false, 'no letter swapped');
  assert.equal(sameWord('وعلي', 'وَعَلَيَّ'), true);
});

test('final means the last letter, before trailing punctuation', () => {
  assert.equal(sameWord('الصحابه،', 'الصَّحَابَةِ،'), true);
});

test('a changed word falls back to its plain letters; spacing is the input’s', () => {
  const r = checkWords('بسم  الله الرحمن', 'بِسْمِ  اللَّهِ الرَّحِيمِ');
  assert.equal(r.text, 'بِسْمِ  اللَّهِ الرحمن');
  assert.equal(r.fallbacks, 1);
});

test('different word counts return the input unchanged', () => {
  const r = checkWords('بسم الله', 'بِسْمِ اللَّهِ الرَّحْمَنِ');
  assert.equal(r.text, 'بسم الله');
  assert.equal(r.fallbacks, 2);
});

test('encode: Buckwalter ids, spaces collapse, punctuation and digits stay in the output', () => {
  assert.equal(LETTERS.length, 41);
  assert.equal(TAGS.length, 18);
  const [c] = encode('الحمد لله، 10 مرات');
  assert.deepEqual(c.ids.map((i) => LETTERS[i]).join(''), 'AlHmd llh mrAt');
  // all <NT> tags: the output is the input itself
  const none = { tags: c.ids.map(() => 3), probs: c.ids.map(() => 1) };
  assert.equal(decode([c], [none]), 'الحمد لله، 10 مرات');
});

test('decode writes marks in canonical order and applies the orthographic fixes', () => {
  const T = (t) => TAGS.indexOf(t);
  // من الشيطان: model says sukun on ن → helping fatha (مِنَ الشَّيْطَانِ); إ gets its kasra.
  const [c] = encode('إن من الشيطان');
  // positions: إ ن _ م ن _ ا ل ش ي ط ا ن
  const seq = ['<NT>', '<SF>', '<NT>', 'i', 'o', '<NT>', '<NT>', '<NT>', '<SF>', 'o', 'a', '<NT>', 'i'];
  assert.equal(c.ids.length, seq.length);
  const out = decode([c], [{ tags: seq.map(T), probs: seq.map(() => 1) }]);
  assert.equal(out, 'إِنَّ مِنَ الشَّيْطَانِ');
  assert.equal(stripMarks(out), 'إن من الشيطان');
});

test('restoreSpelling changes only bare alif / final ha / final ya, from the lexicon', () => {
  const lex = { v: 1, w: { 'اشهد': 'أشهد', 'ان': 'أن', 'الصلاه': 'الصلاة', 'بسم': 'بأسم' }, b: {}, n: { 'ان|الله': ['إن', 80] }, h: [] };
  assert.equal(restoreSpelling('واشهد ان', lex), 'واشهد أن');
  assert.equal(restoreSpelling('اشهد ان الله', lex), 'أشهد إن الله');
  assert.equal(restoreSpelling('اقيموا الصلاه', lex), 'اقيموا الصلاة');
  assert.equal(restoreSpelling('بسم', lex), 'بسم', 'a lexicon entry that adds a letter is ignored');
});

test('encode splits long text at spaces into chunks that cover every letter once', () => {
  const text = Array.from({ length: 150 }, (_, i) => ['الحمد', 'لله', 'رب', 'العالمين'][i % 4]).join(' ') + ' ' + 'ب'.repeat(450);
  const chunks = encode(text);
  assert.ok(chunks.length >= 3);
  const seen = new Set();
  for (const c of chunks) {
    assert.ok(c.ids.length <= 401);
    c.pos.forEach((p) => { if (p >= 0) { assert.ok(!seen.has(p)); seen.add(p); } });
  }
  assert.equal(seen.size, [...text].filter((ch) => ch !== ' ').length);
});
