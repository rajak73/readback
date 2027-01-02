// The whole job: translate if needed, read the translation back, match, check, and put the results in one object for the report.
import { split, align } from './align.js';
import { examine, nameTable, namesIn } from './checks.js';
import { sentences } from './words.js';

const flat = (book) => book.flatMap((c) => c.paras.flat());
const story = (book) => { const c = book.chapters.filter((x) => !x.front); return { ...book, chapters: c.length ? c : book.chapters }; };

/** Runs a translator over texts, using and filling a store so that a stopped job can go on where it was. */
export async function withStore(texts, store, tag, work, signal) {
  const need = [...new Set(texts.filter((t) => !store.get(`${tag}\n${t}`)))];
  const step = 400;
  for (let i = 0; i < need.length; i += step) {
    signal?.throwIfAborted();
    const part = need.slice(i, i + step); const got = await work(part, i, need.length);
    part.forEach((t, k) => { if (got[k]) store.set(`${tag}\n${t}`, got[k]); });
    await store.save?.();
  }
  signal?.throwIfAborted();
  return texts.map((t) => store.get(`${tag}\n${t}`) ?? '');
}

export async function translateBook(book, { engine, from, to, glossary, style, store = new Map(), onProgress, signal }) {
  signal?.throwIfAborted();
  const titled = book.chapters.filter((c) => !c.front);
  const paras = [...book.chapters.flatMap((c) => c.paras), ...titled.map((c) => c.title)]; let out;
  if (engine.paragraphs) {
    glossary ??= await engine.words([...namesIn(paras).values()].sort((x, y) => y.times - x.times).slice(0, 150).map((n) => n.word), { from, to });
    const tag = `${engine.name}|${from}|${to}|${style ?? ''}|${JSON.stringify(glossary)}`;
    out = await withStore(paras, store, tag, (part, at, all) => engine.paragraphs(part, { from, to, glossary, style, onProgress: (n) => onProgress?.('Translating', at + n, all) }), signal);
  } else {
    const lines = paras.map(sentences); const got = await withStore(lines.flat(), store, `${engine.name}|${from}|${to}`, (part, at, all) => engine.translate(part, { from, to, signal, onProgress: (n) => onProgress?.('Translating', at + n, all) }), signal);
    let i = 0; out = lines.map((l) => l.map(() => got[i++]).join(' '));
  }
  let i = 0;
  const texts = book.chapters.map((c) => c.paras.map(() => out[i++]).filter(Boolean));
  const titles = new Map(titled.map((c) => [c, out[i++] || c.title]));
  return { book: { title: book.title, chapters: book.chapters.map((c, k) => ({ ...c, title: titles.get(c) ?? c.title, paras: texts[k] })).filter((c) => c.paras.length) }, glossary: glossary ?? [] };
}

/** Reads the translation back, matches the two books and examines every row. review() makes its list from what this returns. */
export async function examineBooks(source, target, { from, to, engine, glossary = [], store = new Map(), onProgress, signal } = {}) {
  signal?.throwIfAborted();
  const a = split(story(source)); const b = split(story(target)); let back;
  if (engine) {
    const lines = flat(b); const got = await withStore(lines, store, `${engine.name}|${to}|${from}`, (part, at, all) => engine.translate(part, { from: to, to: from, signal, onProgress: (n) => onProgress?.('Reading back', at + n, all) }), signal);
    let i = 0; back = b.map((c) => ({ paras: c.paras.map((p) => p.map(() => got[i++])) }));
  }
  onProgress?.('Matching', 0, 1);
  const matched = align(a, b, back, onProgress); let notReadBack = 0;
  // The reader may give no answer for a line. What that line says is then unknown, not wrong.
  for (const r of matched.rows) if (r.back && r.b.some((s, i) => !r.back[i] && /[\p{L}\d]/u.test(s))) { r.back = undefined; notReadBack++; }
  return { found: examine(matched, { english: from === 'en', glossary }), a, b, notReadBack };
}

/** Compares two books. engine: reads the translation back. judge: an AI model that also reads each pair. Both may be left out. */
export async function review(source, target, { judge, ...options } = {}) {
  const { from, to, engine, onProgress } = options; const { found, a, b, notReadBack } = await examineBooks(source, target, options);
  let judged = 0; let unread = 0;
  if (judge) {
    const pairs = found.rows.filter((r) => r.a.length && r.b.length);
    const { problems, unread: none } = await judge.judge(pairs.map((r) => [r.a.join(' '), r.b.join(' ')]), { from, to, onProgress: (n, all) => onProgress?.('Checking the meaning', n, all) });
    const lead = (r, kind, say) => { r.reasons = [{ kind, say }, ...r.reasons.filter((x) => x.kind !== 'meaning')]; };
    problems.forEach((p, i) => { if (p) { lead(pairs[i], 'model', p); pairs[i].chance = 1 - (1 - pairs[i].chance) * 0.04; } });
    const silent = 'The AI model gave no answer for this line.';
    for (const i of none) { lead(pairs[i], 'unread', silent); pairs[i].chance = Math.max(pairs[i].chance, 0.5); }
    judged = pairs.length - none.length; unread = none.length;
  }
  return pack(found, a, { title: source.title, from, to, reader: engine?.name, rough: engine?.rough, judge: judge?.name, judged, unread, notReadBack, chaptersB: b.length });
}

/** The share of lines put on the list, and how strong the signs must be. Once a model has read every line, weak signs are left out. */
export const LIST = { share: 0.08, floor: 0.03, read: 0.5 };
/** Scores above these are a strong or a moderate sign, and the rest a weak one. docs/EVALUATION.md tells how often each holds a mistake. */
export const GRADES = { strong: 0.6, moderate: 0.3 };

function pack(found, a, about) {
  const spots = [];
  found.rows.forEach((r, i) => {
    const last = spots.at(-1); const side = !r.b.length ? 'missing' : !r.a.length ? 'added' : '';
    // Lines left out one after another are one thing to look at.
    if (side && last?.side === side && last.rows.at(-1) === i - 1 && found.rows[i - 1].chapter === r.chapter) { last.rows.push(i); last.chance = Math.max(last.chance, r.chance); } else spots.push({ rows: [i], side, chance: r.chance });
  });
  const read = about.judge && about.judged > 0;
  // What a model found and what breaks the author's own word list is always listed. Only the guesses made here are kept few.
  const told = (s) => s.rows.some((i) => found.rows[i].reasons.some((x) => x.kind === 'model' || x.kind === 'term'));
  // A model reads pairs, so it said nothing about a line that has no translation at all.
  const least = (s) => (read && s.side !== 'missing' ? LIST.read : LIST.floor);
  const guessed = (s) => s.chance >= least(s) && s.rows.some((i) => found.rows[i].reasons.length);
  let room = Math.max(20, Math.round(spots.length * LIST.share));
  const gradeOf = (s) => (told(s) || s.chance > GRADES.strong ? 'strong' : s.chance > GRADES.moderate ? 'moderate' : 'weak');
  const kindsOf = (s) => [...new Set(s.rows.flatMap((i) => found.rows[i].reasons.map((x) => x.kind)))];
  const listed = spots.filter((s) => told(s) || guessed(s)).sort((x, y) => y.chance - x.chance).filter((s) => told(s) || room-- > 0);
  return {
    about: { ...about, lines: found.rows.length, words: flat(a).join(' ').split(/\s+/).length },
    chapters: a.map((c) => c.title),
    rows: found.rows.map((r) => ({ c: r.chapter, p: r.para, a: r.a.join(' '), b: r.b.join(' '), k: r.back?.join(' ') ?? '', lost: r.lost, extra: r.extra, why: r.reasons.map((x) => x.say) })),
    list: listed.map((s) => ({ rows: s.rows, side: s.side, grade: gradeOf(s), kinds: kindsOf(s) })),
    names: nameTable(found).slice(0, 80),
    unknown: [...new Set(found.rows.flatMap((r) => r.unknown ?? []))].slice(0, 200),
  };
}
