// Builds the spelling-restoration lexicon the app loads next to the model:
//   node build-lexicon.mjs   ->  app/public/data/models/tashkeel-lex.json
// Source: the Qur'an (Simple) and hadith text in app/public/data (see lexicon.mjs).
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildLexicon, corpus } from './lexicon.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const lex = buildLexicon(corpus(ROOT));
const out = join(ROOT, 'app/public/data/models/tashkeel-lex.json');
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify(lex));
console.log(`${out}: ${Object.keys(lex.w).length} words, ${Object.keys(lex.b).length} + ${Object.keys(lex.n).length} in context`);
