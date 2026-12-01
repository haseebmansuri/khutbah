// The server's Arabic normaliser (translation-memory keys and transcript search).
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { normalizeArabic, textKey } from '../arabic.mjs';

test('harakat and letter variants are removed, letters are kept', () => {
  const plain = 'ان الله مع الصابرين';
  assert.equal(normalizeArabic('إِنَّ اللَّهَ مَعَ الصَّابِرِينَ'), plain);
  assert.equal(normalizeArabic(plain), plain);
  assert.equal(normalizeArabic('ٱلْحَمْدُ لِلَّهِ'), 'الحمد لله');
  assert.equal(normalizeArabic('رحمة'), 'رحمه');
  assert.equal(normalizeArabic('!!'), '');
});

test('different sentences get different memory keys', () => {
  const a = textKey('بسم الله الرحمن الرحيم', 'Arabic');
  const b = textKey('الحمد لله رب العالمين', 'Arabic');
  assert.ok(a && b);
  assert.notEqual(a, b);
});
