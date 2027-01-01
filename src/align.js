// Matches chapters, paragraphs and sentences of a book with those of its translation.
import { words, root, fold, sentences } from './words.js';
import { learn } from './lexicon.js';

/** Turns a text into the sets the matcher compares. `back` is the translation turned back into the author's language. */
export function unit(text, back) {
  const list = words(text);
  const u = { text, size: Math.max(1, text.replace(/\s/g, '').length), roots: new Set(), near: new Set() };
  for (const { w } of list) { u.roots.add(root(w)); u.near.add(nearKey(w)); }
  if (back !== undefined) { u.back = back; u.backRoots = new Set(words(back).map((x) => root(x.w))); }
  return u;
}
// Names, numbers and shared roots ("microscope", "microscopio") start alike in many languages.
const nearKey = (w) => { const f = fold(w); return f.length > 4 ? f.slice(0, 4) : f; };

export function weights(units, field = 'roots') {
  const seen = new Map();
  for (const u of units) for (const r of u[field] ?? []) seen.set(r, (seen.get(r) ?? 0) + 1);
  const n = units.length + 1;
  // A word found in more than one sentence in twenty says little about which sentence this is.
  return (r) => { const k = seen.get(r) ?? 1; return k > n / 20 && n > 60 ? 0.15 : Math.log(1 + n / k); };
}

function share(from, field, hits, weigh) {
  let all = 0; let hit = 0;
  for (const u of from) for (const r of u[field]) { const w = weigh(r); all += w; if (hits(r)) hit += w; }
  return all ? hit / all : 0;
}

function likeness(as, bs, know) {
  const has = (list, field, r) => list.some((u) => u[field].has(r));
  const linked = (links, r, list) => links?.get(r)?.some((l) => has(list, 'roots', l.b));
  if (bs[0].backRoots) {
    const there = share(as, 'roots', (r) => has(bs, 'backRoots', r) || linked(know.ab, r, bs), know.wa);
    const here = share(bs, 'backRoots', (r) => has(as, 'roots', r), know.wa);
    return (there + here) / 2;
  }
  if (know.ab) {
    const there = share(as, 'roots', (r) => has(bs, 'near', r.slice(0, 4)) || linked(know.ab, r, bs), know.wa);
    const here = share(bs, 'roots', (r) => has(as, 'near', r.slice(0, 4)) || linked(know.ba, r, as), know.wb);
    return (there + here) / 2;
  }
  return (share(as, 'near', (r) => has(bs, 'near', r), know.wna) + share(bs, 'near', (r) => has(as, 'near', r), know.wnb)) / 2;
}

function strangers(as, bs, know) {
  const back = Boolean(bs[0].backRoots); let n = 0;
  if (as.length > 1) for (const a of as) if (a.roots.size > 2 && share([a], 'roots', (r) => bs.some((b) => (back ? b.backRoots.has(r) : b.near.has(r.slice(0, 4))) || know.ab?.get(r)?.some((l) => b.roots.has(l.b))), know.wa) < 0.2) n++;
  if (bs.length > 1) for (const b of bs) if (b.roots.size > 2 && (back ? share([b], 'backRoots', (r) => as.some((a) => a.roots.has(r)), know.wa) : share([b], 'roots', (r) => as.some((a) => a.near.has(r.slice(0, 4)) || know.ba?.get(r)?.some((l) => a.roots.has(l.b))), know.wb)) < 0.2) n++;
  return back || know.ab ? n : 0;
}

const MOVES = [[1, 1, 0], [1, 0, 0], [0, 1, 0], [2, 1, 1.6], [1, 2, 1.6], [2, 2, 4.5], [3, 1, 3], [1, 3, 3], [4, 1, 4.5], [1, 4, 4.5]];

// Two chapters are never joined with two others: that only hides which belongs to which.
const CHAPTER_MOVES = MOVES.filter(([x, y]) => x < 2 || y < 2);

/** Best path through two lists of units. At the likeness `even`, a match neither gains nor loses. Returns [{ a: [indexes], b: [indexes], like }]. */
export function match(as, bs, know, ratio, { even = 0.22, moves = MOVES } = {}) {
  const n = as.length; const m = bs.length; const wide = m + 1;
  // The tables below grow with n times m. Past this size they would fill the memory of a small computer.
  if (n * m > 1e8) throw new Error('One chapter has too many paragraphs to compare in one piece. Mark the chapters with headings and try again.');
  const best = new Float64Array((n + 1) * wide).fill(-Infinity); const from = new Int8Array((n + 1) * wide); const like = new Float32Array((n + 1) * wide);
  best[0] = 0;
  const band = Math.max(40, Math.abs(n - m) + 30, Math.round(Math.max(n, m) * 0.12));
  for (let i = 0; i <= n; i++) {
    const middle = Math.round(i * m / Math.max(1, n));
    for (let j = Math.max(0, middle - band); j <= Math.min(m, middle + band); j++) {
      const at = i * wide + j;
      for (let k = 0; k < moves.length; k++) {
        const [x, y, cost] = moves[k];
        if (x > i || y > j) continue;
        const before = best[at - x * wide - y];
        if (before === -Infinity) continue;
        let value; let s = 0;
        if (!x || !y) value = -(2.2 + 0.35 * Math.log((x ? as[i - 1].size : bs[j - 1].size)));
        else {
          const A = as.slice(i - x, i); const B = bs.slice(j - y, j);
          const la = A.reduce((t, u) => t + u.size, 0); const lb = B.reduce((t, u) => t + u.size, 0);
          const gap = (lb - la * ratio) / Math.sqrt(7 * (la * ratio + lb) / 2 + 40);
          const long = Math.min(6, gap * gap / 2);
          if (long >= 6 && x + y > 2) continue;
          s = likeness(A, B, know);
          value = (s - even) * 4.5 * Math.log2(1 + Math.min(la, lb) / 12) - long - cost;
        }
        // Joining two lines is wrong when nothing of one of them is on the other side: then it was left out or put in.
        if (x + y > 2 && x && y && before + value > best[at]) value -= 1.8 * strangers(as.slice(i - x, i), bs.slice(j - y, j), know);
        if (before + value > best[at]) { best[at] = before + value; from[at] = k; like[at] = s; }
      }
    }
  }
  const beads = [];
  for (let i = n, j = m; i || j;) {
    const at = i * wide + j; const [x, y] = moves[from[at]];
    if (best[at] === -Infinity) throw new Error('The two texts could not be matched.');
    beads.push({ a: Array.from({ length: x }, (_, k) => i - x + k), b: Array.from({ length: y }, (_, k) => j - y + k), like: like[at] });
    i -= x; j -= y;
  }
  return beads.reverse();
}

const merge = (units) => {
  const u = { text: units.map((x) => x.text).join(' '), size: units.reduce((n, x) => n + x.size, 0), roots: new Set(), near: new Set() };
  for (const x of units) { for (const r of x.roots) u.roots.add(r); for (const r of x.near) u.near.add(r); }
  if (units[0]?.backRoots) { u.backRoots = new Set(units.flatMap((x) => [...x.backRoots])); u.back = units.map((x) => x.back).join(' '); }
  return u;
};

/** Splits a book into sentences: [{ title, front, paras: [[sentence]] }]. */
export const split = (book) => book.chapters.map((c) => ({ title: c.title, front: c.front, paras: c.paras.map(sentences) }));

/**
 * source, target: from split(). back: the same shape as target, in the author's language, or nothing.
 * Returns { rows, links, chapters }. Each row is one matched spot: { chapter, para, a: [sentence], b: [sentence], back, like }.
 */
export function align(source, target, back, onProgress) {
  const build = (book, backs) => book.map((c, i) => c.paras.map((p, j) => p.map((s, k) => unit(s, backs?.[i].paras[j][k]))));
  const A = build(source).map((c) => c.filter((p) => p.length)); const B = build(target, back).map((c) => c.filter((p) => p.length));
  const flatA = A.flat(2); const flatB = B.flat(2);
  const ratio = flatB.reduce((n, u) => n + u.size, 0) / Math.max(1, flatA.reduce((n, u) => n + u.size, 0));
  const know = { wa: weights(flatA), wb: weights(flatB), wna: weights(flatA, 'near'), wnb: weights(flatB, 'near') };
  let result;
  // Without a translation back, the first pass goes by names, numbers and look-alike words, learns word partners from what it matched, and goes again.
  const passes = back ? 2 : 3;
  for (let pass = 1; pass <= passes; pass++) {
    result = pathThrough(A, B, know, ratio, (chapter, total) => onProgress?.(`Matching (pass ${pass} of ${passes})`, chapter, total));
    const pairs = result.rows.filter((r) => r.ai.length && r.bi.length && (r.like > 0.12 || r.ai.length + r.bi.length === 2)).map((r) => [content(r.ai, know.wa), content(r.bi, know.wb)]).filter(([x, y]) => x.length && y.length && x.length < 90 && y.length < 90);
    know.ab = learn(pairs); know.ba = learn(pairs.map(([x, y]) => [y, x]));
  }
  return { rows: result.rows, chapters: result.chapters, links: know.ab, backLinks: know.ba, ratio, weigh: know.wa, weighTarget: know.wb };
}
const content = (units, weigh) => [...new Set(units.flatMap((u) => [...u.roots]))].filter((r) => weigh(r) > 0.2);

function pathThrough(A, B, know, ratio, onChapter) {
  const chaptersA = A.map((c) => merge(c.flat())); const chaptersB = B.map((c) => merge(c.flat()));
  const alike = chaptersA.map((a) => chaptersB.map((b) => likeness([a], [b], know)));
  // Two books can have as many chapters and still not the same ones, so each must also be most like the one in its own place.
  const same = A.length === B.length && alike.every((row, i) => row[i] >= Math.max(...row));
  // Any two chapters of one book share many words, so a true pair is one that is more alike than most.
  const even = alike.flat().reduce((t, x) => t + x, 0) / Math.max(1, A.length * B.length);
  const pairsOfChapters = same ? A.map((_, i) => ({ a: [i], b: [i] })) : match(chaptersA, chaptersB, know, ratio, { even, moves: CHAPTER_MOVES });
  const rows = [];
  for (const [i, { a, b }] of pairsOfChapters.entries()) {
    onChapter(i + 1, pairsOfChapters.length);
    const pa = a.flatMap((i) => A[i].map((s, j) => ({ s, chapter: i, para: j }))); const pb = b.flatMap((i) => B[i].map((s, j) => ({ s, chapter: i, para: j })));
    for (const p of match(pa.map((x) => merge(x.s)), pb.map((x) => merge(x.s)), know, ratio)) {
      const sa = p.a.flatMap((i) => pa[i].s.map((u) => ({ u, chapter: pa[i].chapter, para: pa[i].para }))); const sb = p.b.flatMap((i) => pb[i].s.map((u) => ({ u, chapter: pb[i].chapter, para: pb[i].para })));
      for (const q of match(sa.map((x) => x.u), sb.map((x) => x.u), know, ratio)) {
        const x = q.a.map((i) => sa[i]); const y = q.b.map((i) => sb[i]);
        const place = x[0] ?? sa[0] ?? { chapter: a[0] ?? 0, para: rows.at(-1)?.para ?? 0 };
        rows.push({ chapter: place.chapter, para: place.para, ai: x.map((v) => v.u), bi: y.map((v) => v.u), a: x.map((v) => v.u.text), b: y.map((v) => v.u.text), back: y[0]?.u.back === undefined ? undefined : y.map((v) => v.u.back), whole: !p.a.length || !p.b.length, like: q.like });
      }
    }
  }
  return { rows, chapters: pairsOfChapters };
}
