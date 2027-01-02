// The evaluation itself is tested here, so that its numbers can be trusted.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { rates, range, atTop, add, fromSample, signTest } from '../scripts/metrics.js';
import { plant, LANGUAGES, FITTED, UNSEEN, HARMLESS } from '../scripts/plant.js';
import { lay, follow, prepare, signs, mistakes, chapters } from '../scripts/trial.js';
import { fit, examples } from '../scripts/fit.js';
import { draw, count, HEAD } from '../scripts/human.js';
import { toXlsx, fromXlsx } from '../src/workbook.js';

const near = (x, y) => assert.ok(Math.abs(x - y) < 0.001, `${x} is not ${y}`);
const fixture = (name) => JSON.parse(readFileSync(new URL(`./fixtures/evaluation/${name}`, import.meta.url)));
/** A French book of four chapters, each paragraph different. Every sentence names its own place, so a wrong one shows. */
const WORDS = 'maison jardin cheval lettre rivière montagne fenêtre chapeau voiture lumière'.split(' ');
const french = () => Array.from({ length: 4 }, (_, i) => ({ title: `Chapitre ${i + 1}`, paras: Array.from({ length: 30 }, (_, j) => [
  `Ce matin Paul ne voyait pas la ${WORDS[(i + j) % 10]} numéro ${i}${j} de Marie.`, `Il resta presque deux heures près de la ${WORDS[(i * 3 + j) % 10]} blanche ; elle était toujours ouverte.`, `La ${WORDS[j % 10]} du jour ${i}${j} est grande.`, `Le soir tomba sur la ${WORDS[(j + 4) % 10]}.`,
]) }));

/** The book as its own translation and its own reading back, so that nothing is wrong with it but what a test puts in. */
const own = () => { const chapters = french().map((c) => ({ title: c.title, paras: c.paras.map((p) => p.join(' ')) })); return prepare({ chapters }, { chapters }, { from: 'en', to: 'fr', engine: { name: 'same', translate: async (x) => x } }); };

test('the rates are worked out from the counts', () => {
  const r = rates({ planted: 20, found: 15, listed: 50, right: 10, clean: 400, alarms: 40 });
  near(r.recall, 0.75); near(r.missRate, 0.25); near(r.precision, 0.2); near(r.f1, 2 * 0.2 * 0.75 / 0.95); near(r.alarmRate, 0.1);
  // Wilson range for 15 of 20, as published tables give it.
  near(r.recallRange[0], 0.531); near(r.recallRange[1], 0.888);
  assert.deepEqual(range(0, 0), null); near(range(0, 10)[1], 0.278);
  const none = rates({ planted: 0, found: 0, listed: 0, right: 0, clean: 0, alarms: 0 }); assert.equal(none.recall, null); assert.equal(none.f1, null);
  assert.equal(atTop([true, false, true, true], 4), 0.75); assert.equal(atTop([true], 10), null, 'a list shorter than ten has no first ten');
  assert.deepEqual(add({ a: 1, b: { c: 2 } }, { a: 3, b: { d: 4 } }), { a: 4, b: { c: 2, d: 4 } });
  near(signTest(10, 0), 0.002); near(signTest(0, 10), 0.002); near(signTest(16, 18), 0.864); assert.equal(signTest(5, 5), 1); assert.equal(signTest(0, 0), 1);
});

test('mistakes are planted one to a paragraph, at the places they are said to be', () => {
  const target = french(); const kinds = { ...FITTED, ...UNSEEN }; const given = { seed: 3, per: 2, kinds, names: ['Paul', 'Marie'], sourceOf: () => 'This is the line in English.', outside: ['Une phrase qui vient de tout à fait ailleurs.'] };
  const { book, planted } = plant(target, given);
  assert.deepEqual(plant(target, given).planted, planted, 'the same seed gives the same mistakes'); assert.notDeepEqual(plant(target, { ...given, seed: 4 }).planted, planted);
  const seen = {}; for (const p of planted) seen[p.kind] = (seen[p.kind] ?? 0) + 1;
  const { 'half a sentence left out': cut, ...rest } = seen; assert.equal(cut, undefined, 'no sentence here is long enough to be halved'); assert.deepEqual(Object.values(rest), Object.keys(rest).map(() => 2)); assert.equal(Object.keys(rest).length, Object.keys(kinds).length - 1);
  const paras = planted.flatMap((p) => [...new Set(p.at.map((x) => x.split('.').slice(0, 2).join('.')))]); assert.equal(new Set(paras).size, paras.length);
  const now = new Map(book.flatMap((c) => c.paras.flat()).map((x) => [x.place, x.text])); const touched = new Set(planted.flatMap((p) => p.at));
  for (const [i, c] of target.entries()) for (const [j, p] of c.paras.entries()) for (const [k, s] of p.entries()) if (!touched.has(`${i}.${j}.${k}`)) assert.equal(now.get(`${i}.${j}.${k}`), s, 'every other line is as it was');
  for (const p of planted) assert.equal(p.at.map((x) => now.get(x)).filter(Boolean).join(' '), p.now);
  const one = (kind) => planted.find((p) => p.kind === kind); assert.equal(one('sentence left out').now, ''); assert.match(one('"not" lost').now, /Paul voyait la /); assert.match(one('two names exchanged').now, /matin Marie .* de Paul\.$/); assert.doesNotMatch(one('"almost" or "perhaps" lost').now, /presque/);
});

test('harmless changes keep every word of the book', () => {
  const target = french(); const { book, planted } = plant(target, { per: 3, kinds: HARMLESS }); assert.equal(planted.length, 12);
  const letters = (texts) => texts.join(' ').toLowerCase().replace(/[^\p{L}\d]+/gu, ' ').trim();
  assert.equal(letters(book.flatMap((c) => c.paras.flat()).map((x) => x.text)), letters(target.flatMap((c) => c.paras.flat())));
  assert.equal(book.flatMap((c) => c.paras).length, 120, 'three paragraphs were joined to others and three were parted');
});

test('a language without word lists still gets the mistakes that need none', () => {
  const kinds = new Set(plant(french(), { per: 1, to: 'pt', kinds: { ...FITTED, ...UNSEEN }, names: ['Paul', 'Marie'] }).planted.map((p) => p.kind));
  for (const k of ['sentence left out', 'paragraph left out', 'name changed', 'two paragraphs in the wrong order']) assert.ok(kinds.has(k), k); assert.ok(!kinds.has('opposite word') && !kinds.has('"not" lost'));
  assert.deepEqual(LANGUAGES, ['fr', 'de', 'es', 'it']);
});

test('each row is traced back to the lines it holds', () => {
  const at = (texts) => texts.map((text, k) => ({ text, place: `0.0.${k}` })); const book = lay([{ title: 'I', paras: [at(['Un chat dort.', 'Le chien part. Il court.', 'Fin.'])] }]);
  assert.deepEqual(book.lines, ['Un chat dort.', 'Le chien part.', 'Il court.', 'Fin.']); assert.deepEqual([...book.at], [['0.0.0', [0]], ['0.0.1', [1, 2]], ['0.0.2', [3]]]);
  assert.deepEqual(follow(['Un chat dort.', '', 'Le chien part. Il court.', 'Fin.'], book.lines), [[0], [], [1, 2], [3]]);
  assert.throws(() => follow(['Un chat dort.'], book.lines), /leave out/); assert.throws(() => follow(['Un chien.'], book.lines), /do not follow/);
});

test('a run on a book gives counts that add up', async () => {
  const book = await own();
  const r = await mistakes(book, 1, { kinds: { 'sentence left out': 'drop', 'whole sentence wrong': 'wrong' }, per: 4 });
  assert.equal(r.counts.planted, 8); assert.equal(r.counts.found, Object.values(r.kinds).reduce((n, k) => n + k.found, 0)); assert.equal(r.kinds['sentence left out'].found, 4);
  assert.ok(r.counts.right <= r.counts.listed && r.hits.length === r.counts.listed && r.counts.alarms <= r.counts.clean && r.counts.clean < r.lines);
});

test('broken chapters are counted by the lines that keep their match', async () => {
  const r = await chapters(await own()); assert.deepEqual(Object.keys(r), ['a preface added', 'a chapter left out', 'a chapter made into two', 'two chapters in the wrong order']);
  for (const k of ['a preface added', 'a chapter left out', 'a chapter made into two']) assert.equal(r[k].kept, r[k].lines, k);
  assert.equal(r['a chapter left out'].lines, 360); assert.equal(r['a chapter left out'].broken, 120); assert.equal(r['a chapter left out'].listed, 120);
  const moved = r['two chapters in the wrong order']; assert.ok(moved.kept < 480, 'the program cannot follow a chapter that has moved'); assert.ok(moved.broken && moved.listed === moved.broken, 'but it lists every line of it');
});

test('no work is used both for fitting and for the published numbers', () => {
  const { books } = fixture('books.json'); const of = (split) => new Set(books.filter((b) => b.split === split).map((b) => b.work)); const [dev, held] = [of('development'), of('held-out')];
  assert.ok(dev.has('The War of the Worlds'), 'the weights were fitted on it'); assert.ok(held.size); for (const work of held) assert.ok(!dev.has(work), work);
  assert.equal(new Set(books.map((b) => b.id)).size, books.length);
  for (const b of books) { assert.ok(['development', 'held-out'].includes(b.split)); assert.ok(LANGUAGES.includes(b.to)); assert.ok(b.from === undefined || (LANGUAGES.includes(b.from) && b.from !== b.to)); for (const t of [b.original, b.translation]) assert.ok(t.machine || /^[0-9a-f]{64}$/.test(t.sha256) && Number.isInteger(t.gutenberg), b.id); }
});

test('a reader is not told which lines were on the list, and the answers are counted right', async () => {
  const rows = Array.from({ length: 50 }, (_, i) => ({ c: 0, a: `Line "${i}", with a comma`, b: i === 3 ? '=1+1' : `Ligne ${i}\nsuite` })); const data = { rows, chapters: ['I'], list: [{ rows: [3, 4] }, { rows: [10] }, { rows: [20] }] };
  const { sheet, key } = draw(data, 10); assert.equal(sheet.length, 15); assert.deepEqual([key.on, key.off, key.listed.filter(Boolean).length], [4, 46, 4]); assert.doesNotMatch(JSON.stringify(sheet), /list|doubt|check/i);
  const [back] = await fromXlsx(toXlsx(sheet, { name: 'Lines', open: HEAD.slice(4), choose: HEAD[4] })); assert.deepEqual(back.map((r) => [...r, '', ''].slice(0, 6)), sheet.map((r) => r.map(String)));
  // Wrong: two of the four on the list, and one of the ten others. One line is left without an answer.
  let on = 0; let off = 0; for (const r of back.slice(1)) r[4] = key.listed[Number(r[0]) - 1] ? (on++ < 2 ? 'No' : 'yes') : (off++ === 0 ? 'no' : off === 10 ? 'not sure' : 'Yes');
  const c = count(back, key); assert.deepEqual([c.on.read, c.on.wrong, c.off.read, c.off.wrong, c.blank], [4, 2, 9, 1, 1]); near(c.precision, 0.5); near(c.recall, 2 / (2 + 46 / 9)); assert.ok(c.recallRange[0] < c.recall && c.recall < c.recallRange[1]);
  assert.equal(fromSample({ on: { lines: 4, read: 4, wrong: 2 }, off: { lines: 46, read: 0, wrong: 0 } }).recall, null, 'without the other lines nothing is known of what was missed');
});

test('the answers are counted from the folder, as a workbook or as CSV', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'readback-')); const script = fileURLToPath(new URL('../scripts/human.js', import.meta.url)); const run = () => spawnSync(process.execPath, [script, 'count', folder], { encoding: 'utf8' });
  try {
    await writeFile(join(folder, 'key.json'), JSON.stringify({ on: 2, off: 2, listed: [true, false] })); assert.match(run().stderr, /sheet\.xlsx/);
    // The reader has put a title above the headings.
    const rows = [['Read by a friend', '', '', '', '', ''], HEAD, [1, 'I', 'a', 'b', 'no', ''], [2, 'I', 'c', 'd', 'yes', '']]; await writeFile(join(folder, 'sheet.xlsx'), toXlsx(rows, { name: 'Lines', open: [], choose: '' }));
    assert.match(run().stdout, /Read: 1 lines from the list, 1 others\. Without an answer: 0\.\nWrong among those on the list: 100%/);
    await writeFile(join(folder, 'sheet.csv'), `${HEAD.join(';')}\n1;I;a;b;yes;\n2;I;c;d;;\n`); assert.match(run().stdout, /Read: 1 lines from the list, 0 others\. Without an answer: 1\.\nWrong among those on the list: 0%/);
    await writeFile(join(folder, 'sheet.csv'), 'Name,Price\n'); assert.match(run().stderr, /no row that starts with “Line”/);
  } finally { await rm(folder, { recursive: true }); }
});

test('the fit learns from the kinds it may learn from, and from nothing else', () => {
  const rows = [{ name: 1 }, { short: 1 }, { short: 2 }, { lostZ: 1 }, { lostZ: 2 }, {}].map((features) => ({ features }));
  const marks = [{ kind: 'name changed', rows: [0] }, { kind: 'paragraph left out', rows: [1, 2] }, { kind: 'two names exchanged', rows: [3] }, { kind: 'two sentences joined', rows: [4] }];
  const got = examples(rows, marks); assert.deepEqual(got.map((x) => x.wrong), [1, 1, 1, 0], 'the unseen kind and the row without signs are left out, and the harmless change is a clean row');
  near(got[0].weight, got[1].weight * 2); near(got[1].weight, got[2].weight); assert.equal(got[3].weight, 1);
});

test('the fit finds which signs tell a mistake from a clean line', () => {
  const row = (wrong, signs) => ({ wrong, weight: 1, signs }); const many = (n, f) => Array.from({ length: n }, (_, i) => f(i));
  const list = [...many(40, (i) => row(1, { clear: Number(i < 30), some: Number(i % 2), none: i % 4, against: 0 })), ...many(400, (i) => row(0, { clear: Number(i < 4), some: Number(i % 5 === 0), none: i % 4, against: Number(i % 2) }))];
  const w = fit([list]); assert.ok(w.clear > w.some && w.some > 0.5, JSON.stringify(w)); assert.ok(!(w.none > 0.2)); assert.ok(!('against' in w), 'no weight is below zero'); assert.ok(w.start < 0);
  const tenfold = fit([list.map((r) => ({ ...r, signs: { ...r.signs, clear: r.signs.clear * 10 } }))]); assert.ok(Math.abs(tenfold.clear * 10 - w.clear) < 0.1, 'a weight is for the sign as the program measures it');
  // A long book does not count more than a short one.
  const kept = fit([list], { keep: { start: -4.2, clear: 0.5, unseen: 3 } }); const { some, none, ...same } = kept; assert.deepEqual(same, { start: -4.2, clear: 0.5, unseen: 3 }, 'weights that are kept stay as they were'); assert.ok(some > 0.5, 'and the others are fitted beside them');
  const other = many(440, (i) => row(Number(i < 40), { clear: 0, some: 0, none: 0, against: 0, own: Number(i < 40) })); const once = fit([list, other]); const often = fit([list, [...other, ...other, ...other]]);
  for (const k of Object.keys(once)) assert.ok(Math.abs(once[k] - often[k]) < 0.3 * Math.max(1, once[k]), `${k}: ${once[k]} and ${often[k]}`);
});

test('the signs of a spoiled book come with the rows each mistake touched', async () => {
  const book = await own(); const { rows, marks } = await signs(book, 2, { per: 2 }); const { counts, marks: seen } = await mistakes(book, 2, { per: 2 });
  assert.equal(marks.filter((m) => !(m.kind in HARMLESS)).length, counts.planted); assert.deepEqual(marks.map((m) => m.kind), seen.map((m) => m.kind));
  const of = (kind) => marks.filter((m) => m.kind === kind).flatMap((m) => m.rows).map((i) => rows[i].features); assert.ok(of('sentence left out').some((f) => f.missing)); assert.ok(of('sentence said twice').some((f) => f.repeated)); assert.ok(of('sentence added').some((f) => f.added));
});
test('the page tells the measured share of mistakes for each sign', async () => {
  const { results, withoutReadingBack, notFromEnglish } = fixture('results.json'); const { books } = fixture('books.json');
  const published = books.filter((b) => b.split === 'held-out' && !b.from && !b.translation.machine).map((b) => b.id); assert.equal(published.length, 5);
  const of = (grades) => { const sum = (names) => { const all = grades.flatMap((g) => names.map((n) => g[n])); return Math.round(100 * all.reduce((n, g) => n + g.right, 0) / all.reduce((n, g) => n + g.listed, 0)); }; return { strong: sum(['strong']), other: sum(['moderate', 'weak']) }; };
  const measured = { read: of(published.map((id) => results[id].grades)), plain: of(published.map((id) => withoutReadingBack[id])) };
  const app = readFileSync(new URL('../web/app.js', import.meta.url), 'utf8'); const numbers = (mode) => { const [, strong, other] = app.match(new RegExp(`${mode}: \\{ strong: (\\d+), other: (\\d+) \\}`)); return { strong: Number(strong), other: Number(other) }; };
  assert.deepEqual({ read: numbers('read'), plain: numbers('plain') }, measured);
  const others = books.filter((b) => b.split === 'held-out' && b.from).map((b) => of([notFromEnglish.readBack[b.id].grades]).strong); assert.ok(app.includes(`about ${others.join(' and ')} in 100 of the strong signs`), String(others));
});
