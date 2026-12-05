// Extracts the Alukah articles (Hugging Face ImruQays/Alukah-Arabic, CSV) into JSONL, marking khutbahs.
//   node alukah-extract.mjs   -> data/alukah/articles.jsonl  { title, author, url, khutbah, text }
import { createReadStream, createWriteStream } from 'node:fs';
import { join } from 'node:path';
import { DATA } from './polite.mjs';

const DIR = join(DATA, 'alukah');
const out = createWriteStream(join(DIR, 'articles.jsonl'));
let total = 0, khutbahs = 0;

async function parse(file) {
  // RFC 4180 CSV, streamed: quoted fields may hold commas, "" and newlines.
  let field = '', row = [], quoted = false, header = null, pendingQuote = false;
  const emit = () => {
    if (!header) header = row;
    else if (row.length >= header.length) {
      const r = Object.fromEntries(header.map((h, i) => [h, row[i]]));
      // U+2028/2029 would split the JSONL line for line readers.
      const text = (r.text ?? '').replace(/[\u2028\u2029]/g, ' ');
      const khutbah = /الخطبة الأولى|الخطبة الاولى|خطبة الجمعة|^خطبة|الخطبة الثانية/.test(text.slice(0, 4000)) || /خطبة/.test(r.article_title ?? '');
      total++;
      if (khutbah) khutbahs++;
      out.write(JSON.stringify({ title: r.article_title, author: r.author_name, url: r.article_link, khutbah, text }) + '\n');
    }
    row = [];
  };
  for await (const chunk of createReadStream(file, { encoding: 'utf8', highWaterMark: 1 << 20 })) {
    for (let i = 0; i < chunk.length; i++) {
      const c = chunk[i];
      if (pendingQuote) {
        pendingQuote = false;
        if (c === '"') {
          field += '"';
          continue;
        }
        quoted = false;
      }
      if (quoted) {
        if (c === '"') pendingQuote = true;
        else field += c;
      } else if (c === '"') quoted = true;
      else if (c === ',') {
        row.push(field);
        field = '';
      } else if (c === '\n') {
        row.push(field.replace(/\r$/, ''));
        field = '';
        emit();
      } else field += c;
    }
  }
  if (field || row.length) {
    row.push(field);
    emit();
  }
}

for (const f of ['alukah_shariah.csv', 'alukah_personal_pages.csv']) await parse(join(DIR, f));
out.end();
console.log(`articles ${total}, of which khutbahs ${khutbahs}`);
