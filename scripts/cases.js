// The hand-written cases: each line stands once rightly and once wrongly translated among lines of the example book.
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { sentences } from '../src/words.js';
import { localEngine, FOLDER } from '../src/engine-local.js';
import { prepare } from './trial.js';
import { add } from './metrics.js';

const FILE = new URL('../test/fixtures/evaluation/cases.json', import.meta.url); const EXAMPLE = new URL('../web/example.json', import.meta.url);
const GROUPS = 3; // so that only a third of the wrong lines stand in the book at a time, and the list has room for them

/** The chapters of the example as paragraphs of lines, without the lines on its list: some of those hold mistakes put in to show what the program does. */
async function carrier() {
  const { rows, list } = JSON.parse(await readFile(EXAMPLE, 'utf8')); const out = new Set(list.flatMap((s) => s.rows)); const readings = new Map(); const book = [];
  rows.forEach((r, i) => {
    if (out.has(i) || sentences(r.a).length !== 1 || sentences(r.b).length !== 1) return;
    readings.set(r.b, r.k); ((book[r.c] ??= [])[r.p] ??= []).push({ en: r.a, fr: r.b });
  });
  return { book: book.map((c) => c.filter(Boolean)), readings };
}

/** Puts the cases between the paragraphs, evenly through the book. Returns both books and the place of each case. */
function mix(book, list, wrong) {
  const step = Math.floor(book.flat().length / (list.length + 1)); let seen = 0; const at = [];
  const both = book.map((chapter, i) => {
    const paras = [];
    for (const p of chapter) {
      paras.push({ en: p.map((x) => x.en).join(' '), fr: p.map((x) => x.fr).join(' ') });
      const c = ++seen % step ? undefined : list[at.length]; if (!c) continue;
      paras.push({ en: c.en, fr: wrong(at.length) ? c.wrong : c.right }); at.push([i, paras.length - 1]);
    }
    return paras;
  });
  const side = (name) => ({ title: name, chapters: both.map((p, i) => ({ title: `Chapter ${i + 1}`, paras: p.map((x) => x[name]) })) });
  return { source: side('en'), target: side('fr'), at };
}

export async function cases() {
  const saved = JSON.parse(await readFile(FILE, 'utf8')); const { book, readings } = await carrier();
  for (const [fr, back] of Object.entries(saved.readings)) readings.set(fr, back);
  const engine = { name: 'saved readings', translate: async (texts) => texts.map((t) => { if (!readings.has(t)) throw new Error(`There is no saved reading of “${t}”. Run: node scripts/evaluate.js --cases --read`); return readings.get(t); }) };
  const run = async (wrong) => {
    const { source, target, at } = mix(book, saved.cases, wrong); const b = await prepare(source, target, { from: 'en', to: 'fr', engine }); const { data, listed, rowOfA, rowOfB, text } = b.clean;
    const rowsOf = ([i, j]) => { const mine = (map, rows) => [...map].filter(([place]) => place.startsWith(`${i}.${j}.`)).flatMap(([, list]) => list.map((n) => rows[n])); return [...mine(b.original.at, rowOfA), ...mine(text.at, rowOfB)]; };
    return { b, data, listed, hit: saved.cases.map((c, n) => rowsOf(at[n]).some((x) => listed.has(x))) };
  };
  const right = await run(() => false); const kinds = {}; const missed = [];
  const count = (kind, x) => { kinds[kind] = add(kinds[kind], x); };
  saved.cases.forEach((c, n) => count(c.kind, { right: 1, alarms: Number(right.hit[n]) }));
  for (let g = 0; g < GROUPS; g++) {
    const wrong = (n) => saved.cases[n].wrong !== undefined && n % GROUPS === g; const { hit } = await run(wrong);
    saved.cases.forEach((c, n) => { if (!wrong(n)) return; count(c.kind, { wrong: 1, found: Number(hit[n]) }); if (!hit[n]) missed.push(c); });
  }
  return { kinds, missed, lines: right.data.rows.length, listed: right.listed.size, book: right.b };
}

/** Has the free engine read the French of the cases, and saves what it says. */
export async function readCases(say) {
  const saved = JSON.parse(await readFile(FILE, 'utf8')); const all = [...new Set(saved.cases.flatMap((c) => [c.right, c.wrong ?? '']).flatMap(sentences))];
  const engine = await localEngine({ say });
  try { const got = await engine.translate(all, { from: 'fr', to: 'en' }); saved.readings = Object.fromEntries(all.map((s, i) => [s, got[i]])); } finally { await engine.close(); }
  saved.engine = `${engine.name}, model ${(await readFile(join(FOLDER, 'fr-en', 'ready'), 'utf8')).trim()}`;
  await writeFile(FILE, `${JSON.stringify(saved, null, 1)}\n`);
}
