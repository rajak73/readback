// Measures the checks on books with known mistakes planted in their translations. docs/EVALUATION.md explains the method and the numbers.
//   node scripts/evaluate.js                                the development books, which the weights may be fitted on
//   node scripts/evaluate.js --held-out                     the books kept aside for the numbers that are published
//   node scripts/evaluate.js --cases                        the hand-written cases. Needs no download. --read has the engine read them again
//   node scripts/evaluate.js --from de                      books whose original is not English. They are never added to the others
//   node scripts/evaluate.js book.txt translation.txt --to fr   a pair of your own. --from de if it is not from English
//   node scripts/evaluate.js --fit                          fits the weights on the development books, and tests each book with what the others gave. Changes no file
//   node scripts/evaluate.js --fit --keep                   the same, but only for signs that have no weight yet
// --only a,b: some of the books. --seeds 5: how many times each book is spoiled anew. --plain: without the reading back. --out file.json: keep the counts.
import { readFile, writeFile, mkdir, rename } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { cpus } from 'node:os';
import { readBook } from '../src/book.js';
import { translateBook, withStore, LIST } from '../src/run.js';
import { localEngine, FOLDER } from '../src/engine-local.js';
import { WEIGHTS } from '../src/weights.js';
import { prepare, newLines, signs, mistakes, chapters } from './trial.js';
import { add, rates, atTop, signTest } from './metrics.js';
import { FITTED, UNSEEN, HARMLESS } from './plant.js';
import { fit, examples } from './fit.js';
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

const upTo = (n) => Array.from({ length: n }, (_, i) => i + 1);

/** A book ready for its runs, with every line read back that any of them will need. */
async function open({ id, source, target, from = 'en', to, engine, translator = engine, seeds }) {
  const store = await openStore(id);
  if (!target) ({ book: target } = await translateBook(source, { engine: translator, from, to, store }));
  note(`${id}: reading and matching`);
  const book = await prepare(source, target, { from, to, engine, store });
  // The same key as review() uses, so that it finds every line read.
  if (engine) { await withStore(upTo(seeds).flatMap((seed) => newLines(book, seed)), store, `${engine.name}|${to}|${from}`, (part) => engine.translate(part, { from: to, to: from })); await engine.rest(); }
  return book;
}

/** Spoils the book once for each seed, and adds up what is found. */
async function spoilAll(id, book, seeds) {
  let sum; const hits = []; const marks = []; let time = 0;
  for (const seed of upTo(seeds)) {
    note(`${id}: run ${seed} of ${seeds}`);
    const { hits: h, marks: m, ms, lines, ...rest } = await mistakes(book, seed); hits.push(h); marks.push(...m); time += ms; sum = add(sum, rest);
  }
  return { ...sum, hits, marks, msToCheck: time / seeds };
}

async function evaluateBook({ id, to, seeds, ...rest }) {
  const book = await open({ id, to, seeds, ...rest }); const { clean } = book; const { marks, msToCheck, ...sum } = await spoilAll(id, book, seeds);
  note(`${id}: chapters`);
  return { to, lines: clean.data.rows.length, listedClean: clean.listed.size, seeds, ...sum, chapters: await chapters(book), msToCheck };
}

/** Fits the weights on all but one of the works and measures that one with them, for each work in turn. Then fits them on all. */
async function fitWeights(books, mode, seeds, keep) {
  const now = { ...WEIGHTS[mode] }; const fitted = (list) => fit(list.map((x) => x.examples), { keep: keep ? now : {} }); const use = (w) => { for (const k of Object.keys(WEIGHTS[mode])) delete WEIGHTS[mode][k]; Object.assign(WEIGHTS[mode], w); };
  for (const b of books) { note(`${b.id}: signs`); b.examples = []; for (const seed of upTo(seeds)) { const { rows, marks } = await signs(b.book, seed); b.examples.push(...examples(rows, marks)); } }
  const before = []; const after = [];
  for (const b of books) {
    before.push(await spoilAll(b.id, b.book, seeds));
    use(fitted(books.filter((x) => x.work !== b.work))); after.push(await spoilAll(b.id, b.book, seeds)); use(now);
    console.log(`${b.id.padEnd(30)} ${ofAll(before.at(-1).counts)}, with weights from the other works ${ofAll(after.at(-1).counts)}`);
  }
  show('With the present weights', pool(before)); show('Each book with weights from the other works', pool(after)); console.log('');
  const was = before.flatMap((r) => r.marks); const is = after.flatMap((r) => r.marks);
  for (const [name, kinds] of Object.entries({ 'Kinds the weights are fitted on': FITTED, 'Kinds never used for fitting': UNSEEN, 'Harmless changes': HARMLESS })) {
    const of = was.flatMap((m, i) => (m.kind in kinds ? [is[i].listed - m.listed] : [])); const more = of.filter((x) => x > 0).length; const fewer = of.filter((x) => x < 0).length;
    console.log(`${name}: ${more} listed that were not, ${fewer} no longer listed, p = ${signTest(more, fewer).toFixed(3)}`);
  }
  console.log(`\nFitted on all of them, "${mode}":\n${JSON.stringify(fitted(books), null, 2)}`);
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
  for (const [grade, g] of Object.entries(r.grades)) line(`places with a ${grade} sign that hold a mistake`, `${g.right} of ${g.listed}${g.listed ? ` = ${percent(g.right / g.listed)}` : ''}`);
  for (const [kind, k] of Object.entries(r.kinds)) line(`- ${kind}`, `${k.found} of ${k.planted}`);
  for (const [kind, k] of Object.entries(r.harmless)) line(`+ ${kind}`, `${k.listed} of ${k.changed} listed, ${k.listedBefore} before the change`);
  for (const [kind, k] of Object.entries(r.chapters ?? {})) console.log(`  # ${chapterLine(kind, k)}`);
}
const pool = (list) => ({ ...list.map(({ counts, grades, kinds, harmless: h, text }) => ({ counts, grades, kinds, harmless: h, text })).reduce(add), hits: list.flatMap((r) => r.hits) });

async function main() {
  const { values: o, positionals: files } = parseArgs({ allowPositionals: true, options: { 'held-out': { type: 'boolean' }, cases: { type: 'boolean' }, read: { type: 'boolean' }, plain: { type: 'boolean' }, fit: { type: 'boolean' }, keep: { type: 'boolean' }, only: { type: 'string' }, seeds: { type: 'string', default: '5' }, to: { type: 'string' }, from: { type: 'string', default: 'en' }, out: { type: 'string' } } });
  if (o.cases) { if (o.read) await readCases(note); await showCases(await cases()); return; }
  if (files.length && (files.length !== 2 || !o.to)) throw new Error('Give a book, its translation, and the language of the translation, as in: book.txt traduction.txt --to fr');
  const { books } = JSON.parse(await readFile(new URL('../test/fixtures/evaluation/books.json', import.meta.url), 'utf8')); const split = o['held-out'] ? 'held-out' : 'development';
  const wanted = files.length ? [{ id: 'own', from: o.from, to: o.to, files }] : books.filter((b) => b.split === split && (b.from ?? 'en') === o.from && (!o.only || o.only.split(',').includes(b.id)));
  if (!wanted.length) throw new Error(`There is no such book among the ${split} ones from "${o.from}".`);
  if (o.fit && (split !== 'development' || files.length)) throw new Error('The weights are fitted on the development books only.');
  // The fit without readings needs every development book, those the engine translated too.
  const translator = o.plain && !o.fit ? null : freeEngine(); const engine = o.plain ? null : translator; const results = {}; const ready = []; const seeds = Number(o.seeds);
  try {
    for (const b of wanted) {
      const [source, target] = b.files ? await Promise.all(b.files.map(async (f) => read(await readFile(f), f))) : [await gutenberg(b.original), b.translation.machine ? null : await gutenberg(b.translation)];
      if (!target && !translator) { note(`${b.id}: left out, since a machine translation needs the engine.`); continue; }
      if (o.fit) { ready.push({ id: b.id, work: b.work, book: await open({ id: b.id, source, target, from: b.from, to: b.to, engine, translator, seeds }) }); continue; }
      results[b.id] = await evaluateBook({ id: b.id, source, target, from: b.from, to: b.to, engine, seeds }); show(`${b.id} (${o.from} to ${b.to}), ${results[b.id].lines} lines, ${seeds} times`, results[b.id]);
    }
  } finally { await translator?.rest(); }
  if (o.fit) { await fitWeights(ready, engine ? 'read' : 'plain', seeds, o.keep); return; }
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
