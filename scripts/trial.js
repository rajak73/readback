// Runs the product on a book with known mistakes in it, and counts what its list holds. It uses review(), the same call the program makes.
import { review, examineBooks } from '../src/run.js';
import { namesIn } from '../src/checks.js';
import { sentences } from '../src/words.js';
import { plant, random, FITTED, UNSEEN, HARMLESS } from './plant.js';
import { add } from './metrics.js';

const DENSITY = 0.03; // mistakes for each line of the book. The same in every book, or precision could not be compared
const TITLES = /^(I|Mr|Mrs|Miss|Sir|God|English|French|London)$/i;
const times = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const push = (map, key, x) => { if (map.has(key)) map.get(key).push(x); else map.set(key, [x]); };

/** Turns a book from readBook() into the shape plant() returns. */
const slots = (book) => book.chapters.map((c, i) => ({ title: c.title, paras: c.paras.map((p, j) => sentences(p).map((text, k) => ({ text, place: `${i}.${j}.${k}` }))) }));

/** The book as review() takes it, its sentences in order, and the numbers of the sentences that stand at each place. */
export function lay(book) {
  const lines = []; const at = new Map();
  const chapters = book.map((c) => ({ title: c.title, paras: c.paras.map((p) => {
    let end = 0; const ends = p.map((x) => (end += x.text.length + 1));
    const whole = p.map((x) => x.text).join(' '); let from = 0;
    for (const s of sentences(whole)) {
      const start = whole.indexOf(s, from); from = start + s.length;
      p.forEach((x, i) => { if (start < ends[i] - 1 && from > (ends[i - 1] ?? 0)) push(at, x.place, lines.length); });
      lines.push(s);
    }
    return whole;
  }) }));
  return { chapters, lines, at };
}

/** Which lines each row holds. The rows keep the order of the book and leave nothing out, so walking along both tells. */
export function follow(texts, lines) {
  let at = 0;
  const held = texts.map((text) => {
    const mine = []; let sofar = '';
    while (sofar !== text) { if (at >= lines.length || sofar.length > text.length) throw new Error('The rows do not follow the book.'); sofar = sofar ? `${sofar} ${lines[at]}` : lines[at]; mine.push(at++); }
    return mine;
  });
  if (at !== lines.length) throw new Error('The rows leave out a part of the book.');
  return held;
}

/** Everything that stays the same between the runs on one book. options: what review() takes. */
export async function prepare(source, target, options) {
  const original = lay(slots(source)); const places = slots(target);
  const run = async (book, look = review) => {
    const text = lay(book); const data = await look({ title: '', chapters: original.chapters }, { title: '', chapters: text.chapters }, options);
    const a = follow(data.rows.map((r) => r.a), original.lines); const b = follow(data.rows.map((r) => r.b), text.lines);
    const rowOfA = a.flatMap((list, row) => list.map(() => row)); const rowOfB = b.flatMap((list, row) => list.map(() => row));
    return { data, a, text, rowOfA, rowOfB, listed: new Set(data.list.flatMap((s) => s.rows)) };
  };
  const clean = await run(places);
  // What the product matched each line with before anything was changed.
  const matched = (r, place) => (r.text.at.get(place) ?? []).flatMap((n) => r.a[r.rowOfB[n]]);
  return { places, run, clean, matched, original, from: options.from, to: options.to };
}

/** The rows a change touched: those with its text, and for a gap those with the lines of the original it belongs to. */
function touched(book, r, p) {
  const rows = new Set(p.at.flatMap((place) => r.text.at.get(place) ?? []).map((n) => r.rowOfB[n]));
  if (p.gap) for (const place of p.at) for (const n of book.matched(book.clean, place)) rows.add(r.rowOfA[n]);
  return rows;
}

function plantIn(book, kinds, seed, per) {
  const target = book.places.map((c) => ({ title: c.title, paras: c.paras.map((p) => p.map((x) => x.text)) })); const lines = target.flatMap((c) => c.paras.flat());
  const names = [...namesIn(book.original.lines, book.from).values()].filter((n) => n.times >= 4 && !n.word.includes('-') && !TITLES.test(n.word)).map((n) => n.word);
  const sourceOf = (...place) => book.matched(book.clean, place.join('.')).map((n) => book.original.lines[n]).join(' ');
  return plant(target, { seed, per, kinds, to: book.to, names, sourceOf, outside: lines.filter((s) => s.length > 40 && s.length < 140) });
}

/** What is put into the book in one run. Each kind gets the same number, so that the mistakes together reach DENSITY. */
function spoil(book, seed, { kinds = { ...FITTED, ...UNSEEN, ...HARMLESS }, per } = {}) {
  const wrong = Object.keys(kinds).filter((k) => !HARMLESS[k]).length;
  return plantIn(book, kinds, seed, per ?? Math.max(1, Math.round(book.clean.data.rows.length * DENSITY / wrong)));
}

/** The lines of a spoiled book that are not in the book itself, so that they can all be read back in one go. */
export function newLines(book, seed) { const old = new Set(book.clean.text.lines); return lay(spoil(book, seed).book).lines.filter((s) => !old.has(s)); }

/** A spoiled book after the run: what came out, and for each mistake or harmless change its kind and the rows it touched. */
async function spoiled(book, seed, how, look) {
  const { book: text, planted } = spoil(book, seed, how); const start = performance.now(); const r = await book.run(text, look);
  return { r, ms: performance.now() - start, marks: planted.map((p) => ({ kind: p.kind, at: p, rows: [...touched(book, r, p)] })) };
}

/** The rows of a spoiled book with their signs, and which of them each mistake touched: what scripts/fit.js learns from. No list is made. */
export async function signs(book, seed, how) {
  const look = async (...given) => ({ rows: (await examineBooks(...given)).found.rows.map((r) => ({ a: r.a.join(' '), b: r.b.join(' '), features: r.features })), list: [] });
  const { r, marks } = await spoiled(book, seed, how, look); return { rows: r.data.rows, marks };
}

/** Plants mistakes and harmless changes, and counts what is listed. Returns plain counts that add() can sum over several seeds. */
export async function mistakes(book, seed, how) {
  const { r, ms, marks } = await spoiled(book, seed, how);
  const bad = new Set(); const kinds = {}; const harmless = {}; const on = (x, rows) => Number(rows.some((row) => x.listed.has(row)));
  for (const { kind, at, rows } of marks) {
    if (HARMLESS[kind]) { harmless[kind] = add(harmless[kind], { changed: 1, listed: on(r, rows), listedBefore: on(book.clean, [...touched(book, book.clean, at)]) }); continue; }
    for (const row of rows) bad.add(row);
    kinds[kind] = add(kinds[kind], { planted: 1, found: on(r, rows) });
  }
  const hits = r.data.list.map((s) => s.rows.some((x) => bad.has(x))); const size = (x) => x.a.length + x.b.length;
  const sum = Object.values(kinds).reduce(add, { planted: 0, found: 0 });
  const grades = Object.fromEntries(['strong', 'moderate', 'weak'].map((g) => { const of = hits.filter((_, i) => r.data.list[i].grade === g); return [g, { listed: of.length, right: of.filter(Boolean).length }]; }));
  return {
    counts: { ...sum, listed: hits.length, right: hits.filter(Boolean).length, clean: r.data.rows.length - bad.size, alarms: [...r.listed].filter((x) => !bad.has(x)).length },
    grades, kinds, harmless, hits, marks: marks.map(({ kind, rows }) => ({ kind, listed: on(r, rows) })), lines: r.data.rows.length, ms,
    text: { listed: [...r.listed].reduce((n, x) => n + size(r.data.rows[x]), 0), all: r.data.rows.reduce((n, x) => n + size(x), 0) },
  };
}

/**
 * Breaks the order of the chapters. Counts how many lines are still matched with the line they were matched with before,
 * and how many lines of the break itself are on the list: those put in or left out, or else those that lost their match.
 */
export async function chapters(book) {
  const { places } = book; const n = places.length; if (n < 4) return {};
  const middle = Math.floor(n / 2); const r = random(1); const all = places.flatMap((c) => c.paras);
  const preface = { title: 'Preface', paras: times(12, (i) => all[Math.floor(r() * all.length)].map((x) => ({ text: x.text, place: `preface.${i}` }))) };
  const half = Math.floor(places[middle].paras.length / 2); const cut = places[middle];
  const breaks = {
    'a preface added': { book: [preface, ...places], told: (x) => preface.paras.flatMap((p) => p.flatMap((s) => x.text.at.get(s.place) ?? [])).map((l) => x.rowOfB[l]) },
    'a chapter left out': { book: places.toSpliced(middle, 1), told: (x) => cut.paras.flat().flatMap((s) => book.matched(book.clean, s.place)).map((l) => x.rowOfA[l]) },
    'a chapter made into two': { book: places.toSpliced(middle, 1, { ...cut, paras: cut.paras.slice(0, half) }, { title: 'New', paras: cut.paras.slice(half) }) },
    // The program matches forwards only, so one of the two is left without a match. Which one depends on the book.
    'two chapters in the wrong order': { book: places.toSpliced(middle, 2, places[middle + 1], cut) },
  };
  const out = {};
  for (const [kind, { book: broken, told }] of Object.entries(breaks)) {
    const x = await book.run(broken); let lines = 0; let kept = 0; const lost = [];
    for (const c of broken) for (const { place } of c.paras.flat()) {
      const before = new Set(book.matched(book.clean, place)); if (!before.size) continue;
      lines++; if (!book.matched(x, place).some((l) => before.has(l))) lost.push(...(x.text.at.get(place) ?? []).map((l) => x.rowOfB[l]));
      else kept++;
    }
    const rows = [...new Set(told ? told(x) : lost)];
    out[kind] = { lines, kept, broken: rows.length, listed: rows.filter((l) => x.listed.has(l)).length };
  }
  return out;
}
