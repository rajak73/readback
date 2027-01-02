// Measures the checks on books with known mistakes planted in their translations. docs/EVALUATION.md explains the method and the numbers.
//   node scripts/evaluate.js                                the development books, which the weights may be fitted on
//   node scripts/evaluate.js --held-out                     the books kept aside for the numbers that are published
//   node scripts/evaluate.js --cases                        the hand-written cases. Needs no download. --read has the engine read them again
//   node scripts/evaluate.js book.txt translation.txt --to fr   a pair of your own
// --only a,b: some of the books. --seeds 5: how many times each book is spoiled anew. --plain: without the reading back. --out file.json: keep the counts.
import { readFile, writeFile, mkdir, rename } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { cpus } from 'node:os';
import { readBook } from '../src/book.js';
import { translateBook, withStore, LIST } from '../src/run.js';
import { localEngine, FOLDER } from '../src/engine-local.js';
import { prepare, newLines, mistakes, chapters } from './trial.js';
import { add, rates, atTop } from './metrics.js';
import { FITTED, UNSEEN } from './plant.js';
import { cases, readCases } from './cases.js';

const HOME = join(FOLDER, 'evaluation');
const TOPS = [10, 25, 50, 100];
const percent = (x) => (x === null ? 'n/a' : `${(x * 100).toFixed(x < 0.1 ? 1 : 0)}%`);
const note = (t) => console.error(t);

/** The text of a Project Gutenberg book, without the notices around it. It is downloaded once, and refused if it is not the text the numbers were made with. */
export async function gutenberg({ gutenberg: id, sha256, heading, end }) {
  const file = join(HOME, `pg${id}.txt`); let raw = await readFile(file, 'utf8').catch(() => null);
  if (raw === null) {
    note(`Downloading book ${id} from Project Gutenberg`);
    const r = await fetch(`https://www.gutenberg.org/cache/epub/${id}/pg${id}.txt`); if (!r.ok) throw new Error(`Project Gutenberg answered ${r.status} for book ${id}.`);
    raw = await r.text(); await mkdir(HOME, { recursive: true }); await writeFile(file, raw);
  }
  const text = between(raw); const sum = createHash('sha256').update(text).digest('hex');
  if (sum !== sha256) throw new Error(`The text of book ${id} has changed since the numbers were made (${sum}). Look at the change, then update books.json.`);
  const cut = end ? text.search(new RegExp(end, 'm')) : -1; const story = cut < 0 ? text : text.slice(0, cut);
  return read(heading ? story.replace(new RegExp(heading, 'gm'), '# $&') : story, `pg${id}.txt`);
}
/** Only the part between the notices is compared, since Project Gutenberg rewrites the notices from time to time. */
export const between = (raw) => raw.replace(/\r\n?/g, '\n').replace(/^[^]*?\n\*\*\* ?START OF[^\n]*\n/, '').replace(/\n(?:\*\*\* ?END OF|End of (?:the )?Project Gutenberg)[^]*$/, '\n');

/** What comes before the first chapter, and lists of contents, are left out on both sides. */
async function read(text, name) {
  const { chapters: all } = await readBook(Buffer.from(text), name);
  return { title: name, chapters: all.filter((c) => !c.front && c.paras.length > 3) };
}

/** Readings of the Gutenberg books are kept in a file, since reading a novel back takes minutes. Those of your own book are not: nothing of it is written. */
async function openStore(name) {
  if (name === 'own') return new Map();
  const file = join(HOME, `${name}.json`); const store = new Map(JSON.parse(await readFile(file, 'utf8').catch(() => '[]')));
  store.save = async () => { await mkdir(HOME, { recursive: true }); await writeFile(`${file}.part`, JSON.stringify([...store])); await rename(`${file}.part`, file); };
  return store;
}

/** The free engine, started when a line has to be read and stopped with rest(), since it takes a gigabyte. Counts what it read. */
function freeEngine() {
  let awake; const spent = { lines: 0, ms: 0 };
  return {
    name: 'Firefox translation models, on this computer', rough: true, spent,
    async translate(texts, how) {
      awake ??= await localEngine({ say: note }); const start = performance.now(); const out = await awake.translate(texts, how);
      spent.lines += texts.length; spent.ms += performance.now() - start; return out;
    },
    async rest() { await awake?.close(); awake = undefined; },
  };
}

async function evaluateBook({ id, source, target, to, engine, seeds }) {
  const store = await openStore(id); const all = Array.from({ length: seeds }, (_, i) => i + 1); let sum; const hits = []; let ms = 0;
  if (!target) ({ book: target } = await translateBook(source, { engine, from: 'en', to, store }));
  note(`${id}: reading and matching`);
  const book = await prepare(source, target, { from: 'en', to, engine, store }); const { clean } = book;
  // The same key as review() uses, so that it finds every line read.
  if (engine) { await withStore(all.flatMap((seed) => newLines(book, seed)), store, `${engine.name}|${to}|en`, (part) => engine.translate(part, { from: to, to: 'en' })); await engine.rest(); }
  for (const seed of all) {
    note(`${id}: run ${seed} of ${seeds}`);
    const { hits: h, ms: t, lines, ...rest } = await mistakes(book, seed); hits.push(h); ms += t; sum = add(sum, rest);
  }
  note(`${id}: chapters`);
  return { to, lines: clean.data.rows.length, listedClean: clean.listed.size, seeds, ...sum, hits, chapters: await chapters(book), msToCheck: ms / seeds };
}

const sumOf = (kinds, names) => Object.keys(names).map((k) => kinds[k]).filter(Boolean).reduce(add, { planted: 0, found: 0 });
const ofAll = ({ planted, found }) => { const r = rates({ planted, found, listed: 0, right: 0, clean: 0, alarms: 0 }); return `${found} of ${planted}${r.recall === null ? '' : ` = ${percent(r.recall)} (${r.recallRange.map(percent).join(' to ')})`}`; };

/** Prints the counts of one book, or of several added up. */
function show(title, r) {
  const m = rates(r.counts); const line = (name, value) => console.log(`  ${name.padEnd(44)} ${value}`);
  console.log(`\n${title}`);
  line('mistakes found', ofAll(r.counts)); line('  of the kinds the weights were fitted on', ofAll(sumOf(r.kinds, FITTED))); line('  of kinds never used for fitting', ofAll(sumOf(r.kinds, UNSEEN)));
  line('places on the list with such a mistake', `${r.counts.right} of ${r.counts.listed} = ${percent(m.precision)}`); line('F1', m.f1?.toFixed(2) ?? 'n/a');
  line('other lines that were listed', `${r.counts.alarms} of ${r.counts.clean} = ${percent(m.alarmRate)}`);
  line('share of the text on the list', percent(r.text.listed / r.text.all));
  for (const top of TOPS) { const all = r.hits.map((h) => atTop(h, top)).filter((x) => x !== null); if (all.length) line(`right among the first ${top}`, percent(all.reduce((x, y) => x + y, 0) / all.length)); }
  for (const [kind, k] of Object.entries(r.kinds)) line(`- ${kind}`, `${k.found} of ${k.planted}`);
  for (const [kind, k] of Object.entries(r.harmless)) line(`+ ${kind}`, `${k.listed} of ${k.changed} listed, ${k.listedBefore} before the change`);
  for (const [kind, k] of Object.entries(r.chapters ?? {})) console.log(`  # ${chapterLine(kind, k)}`);
}
const pool = (list) => ({ ...list.map(({ counts, kinds, harmless: h, text }) => ({ counts, kinds, harmless: h, text })).reduce(add), hits: list.flatMap((r) => r.hits) });

async function main() {
  const { values: o, positionals: files } = parseArgs({ allowPositionals: true, options: { 'held-out': { type: 'boolean' }, cases: { type: 'boolean' }, read: { type: 'boolean' }, plain: { type: 'boolean' }, only: { type: 'string' }, seeds: { type: 'string', default: '5' }, to: { type: 'string' }, out: { type: 'string' } } });
  if (o.cases) { if (o.read) await readCases(note); await showCases(await cases()); return; }
  if (files.length && (files.length !== 2 || !o.to)) throw new Error('Give an English book, its translation, and the language of the translation, as in: book.txt traduction.txt --to fr');
  const { books } = JSON.parse(await readFile(new URL('../test/fixtures/evaluation/books.json', import.meta.url), 'utf8')); const split = o['held-out'] ? 'held-out' : 'development';
  const wanted = files.length ? [{ id: 'own', to: o.to, files }] : books.filter((b) => b.split === split && (!o.only || o.only.split(',').includes(b.id)));
  if (!wanted.length) throw new Error(`There is no such book among the ${split} ones.`);
  const engine = o.plain ? null : freeEngine(); const results = {};
  try {
    for (const b of wanted) {
      const [source, target] = b.files ? await Promise.all(b.files.map(async (f) => read(await readFile(f), f))) : [await gutenberg(b.original), b.translation.machine ? null : await gutenberg(b.translation)];
      if (!target && !engine) { note(`${b.id}: left out, since a machine translation needs the engine.`); continue; }
      results[b.id] = await evaluateBook({ id: b.id, source, target, to: b.to, engine, seeds: Number(o.seeds) }); show(`${b.id} (en to ${b.to}), ${results[b.id].lines} lines, ${o.seeds} times`, results[b.id]);
    }
  } finally { await engine?.rest(); }
  const all = Object.values(results);
  if (all.length > 1) show(`All ${all.length} together`, pool(all));
  const run = { split: files.length ? 'own' : split, readingBack: Boolean(engine), share: LIST.share, node: process.version, cpu: cpus()[0]?.model, peakMemoryMB: Math.round(process.resourceUsage().maxRSS / 1024), engine: engine?.spent };
  console.log(`\nChecking took ${all.map((r) => (r.msToCheck / 1000).toFixed(1)).join(', ')} s a book, once read back. Memory at its highest: ${run.peakMemoryMB} MB.`);
  if (engine?.spent.lines) console.log(`Read ${engine.spent.lines} lines in ${Math.round(engine.spent.ms / 1000)} s.`);
  if (o.out) await writeFile(o.out, `${JSON.stringify({ run, results }, null, 1)}\n`);
}

async function showCases(r) {
  for (const [kind, k] of Object.entries(r.kinds)) console.log(`${kind.padEnd(34)} ${'wrong' in k ? `${k.found} of ${k.wrong} wrong ones listed, ` : ''}${k.alarms} of ${k.right} right ones listed`);
  for (const [kind, k] of Object.entries(await chapters(r.book))) console.log(chapterLine(kind, k));
  console.log(`\nWith every line right, ${r.listed} of ${r.lines} lines are on the list. Wrong, and not listed:`);
  for (const c of r.missed) console.log(`- ${c.en} / ${c.wrong}`);
}
const chapterLine = (kind, k) => `${kind.padEnd(34)} ${percent(k.kept / k.lines)} of lines matched as before${k.broken ? `, ${k.listed} of ${k.broken} broken lines listed` : ''}`;

main().catch((e) => { console.error(e.message); process.exitCode = 1; });
