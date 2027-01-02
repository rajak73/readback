// Makes web/example.json again with the program as it is now: node scripts/example.js. The two texts are taken from the example itself.
import { readFile, writeFile } from 'node:fs/promises';
import { review } from '../src/run.js';
import { localEngine } from '../src/engine-local.js';

const FILE = new URL('../web/example.json', import.meta.url);
const old = JSON.parse(await readFile(FILE, 'utf8'));
/** One of the two books, put together from the lines of the report. */
const book = (field) => ({ title: old.about.title, chapters: old.chapters.map((title, c) => {
  const paras = []; for (const r of old.rows) if (r.c === c && r[field]) paras[r.p] = paras[r.p] ? `${paras[r.p]} ${r[field]}` : r[field];
  return { title, paras: paras.filter(Boolean) };
}) });
const engine = await localEngine({ say: (t) => console.error(t) });
try {
  const data = await review(book('a'), book('b'), { from: old.about.from, to: old.about.to, engine });
  await writeFile(FILE, JSON.stringify(data)); console.log(`${data.list.length} spots in ${data.about.lines} lines, before ${old.list.length} in ${old.about.lines}.`);
} finally { await engine.close(); }
