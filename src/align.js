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
  const weight = (k) => (k > n / 20 && n > 60 ? 0.15 : Math.log(1 + n / k));
  for (const [r, k] of seen) seen.set(r, weight(k));
  return (r) => seen.get(r) ?? weight(1);
}

const REACH = 4; // no move joins more than four units
const put = (map, key, value) => { const list = map.get(key); if (list) list.push(value); else map.set(key, [value]); };
const sums = (units) => { const out = [0]; for (const u of units) out.push(out.at(-1) + u.size); return out; };

/**
 * Tells how alike a few neighbours of `as` and a few of `bs` are. The matcher asks about the same two units up to twenty times,
 * so the words they share are looked up once: take(i) does it for one unit of `as`, and the last few are kept.
 * The units are given by where they end and how many they are: (5, 2, 7, 1) compares as[3] and as[4] with bs[6]. How alike they are is the middle of the two shares.
 */
function comparer(as, bs, know) {
  const back = Boolean(bs[0]?.backRoots); const learned = Boolean(know.ab); const m = bs.length;
  const field = back || learned ? 'roots' : 'near'; const fieldB = back ? 'backRoots' : field;
  const weigh = field === 'near' ? know.wna : know.wa; const weighB = back ? know.wa : learned ? know.wb : know.wnb;
  // Without a translation back, words of the two languages are compared by how they start.
  const start = (r) => (back ? r : r.slice(0, 4));
  const seenIn = new Map(); const rootIn = new Map(); // word -> the units of bs that have it
  const metBy = new Map(); const metByLink = new Map(); // word of as -> the words of bs it meets, as places in one long list
  const first = [0]; const heavy = [];
  bs.forEach((b, j) => {
    for (const r of back ? b.backRoots : b.near) put(seenIn, r, j);
    if (know.ab) for (const r of b.roots) put(rootIn, r, j);
    for (const r of b[fieldB]) { put(metBy, start(r), heavy.length); if (!back) for (const l of know.ba?.get(r) ?? []) put(metByLink, l.b, heavy.length); heavy.push(weighB(r)); }
    first.push(heavy.length);
  });
  const mine = []; const there = []; const here = []; // for the last units of as: their weights, which bs meet each word, which words of bs they meet

  function take(i) {
    const a = as[i]; const list = [...a[field]]; const met = new Uint8Array(list.length * m); const meets = new Uint8Array(heavy.length);
    list.forEach((r, k) => {
      for (const j of seenIn.get(start(r)) ?? []) met[k * m + j] = 1;
      for (const l of know.ab?.get(r) ?? []) for (const j of rootIn.get(l.b) ?? []) met[k * m + j] = 1;
    });
    for (const r of back ? a.roots : a.near) for (const p of metBy.get(r) ?? []) meets[p] = 1;
    for (const r of a.roots) for (const p of metByLink.get(r) ?? []) meets[p] = 1;
    mine[i % REACH] = Float64Array.from(list, weigh); there[i % REACH] = met; here[i % REACH] = meets;
  }
  /** The share of the words of as that bs have too. */
  function shareA(i, x, j, y) {
    let all = 0; let hit = 0;
    for (let u = i - x; u < i; u++) {
      const own = mine[u % REACH]; const met = there[u % REACH];
      for (let k = 0, at = j - y; k < own.length; k++, at += m) {
        all += own[k];
        for (let q = 0; q < y; q++) if (met[at + q]) { hit += own[k]; break; }
      }
    }
    return all ? hit / all : 0;
  }
  /** The share of the words of bs that as have too. */
  function shareB(i, x, j, y) {
    let all = 0; let hit = 0;
    for (let p = first[j - y]; p < first[j]; p++) {
      all += heavy[p];
      for (let u = i - x; u < i; u++) if (here[u % REACH][p]) { hit += heavy[p]; break; }
    }
    return all ? hit / all : 0;
  }
  /** How many of the units have next to nothing on the other side. */
  function strangers(i, x, j, y) {
    let n = 0; if (!back && !learned) return n;
    if (x > 1) for (let u = i - x; u < i; u++) if (as[u].roots.size > 2 && shareA(u + 1, 1, j, y) < 0.2) n++;
    if (y > 1) for (let v = j - y; v < j; v++) if (bs[v].roots.size > 2 && shareB(i, x, v + 1, 1) < 0.2) n++;
    return n;
  }
  return { take, shareA, shareB, strangers };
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
  const near = comparer(as, bs, know); const sizeA = sums(as); const sizeB = sums(bs);
  const band = Math.max(40, Math.abs(n - m) + 30, Math.round(Math.max(n, m) * 0.12));
  for (let i = 0; i <= n; i++) {
    if (i) near.take(i - 1);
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
          const la = sizeA[i] - sizeA[i - x]; const lb = sizeB[j] - sizeB[j - y];
          const gap = (lb - la * ratio) / Math.sqrt(7 * (la * ratio + lb) / 2 + 40);
          const long = Math.min(6, gap * gap / 2);
          if (long >= 6 && x + y > 2) continue;
          const worth = (alike) => (alike - even) * 4.5 * Math.log2(1 + Math.min(la, lb) / 12) - long - cost;
          // Most ways can be dropped early: not even a perfect likeness, or a perfect other half of it, would make them the best here.
          if (before + worth(1) <= best[at]) continue;
          const half = near.shareA(i, x, j, y);
          if (before + worth((half + 1) / 2) <= best[at]) continue;
          s = (half + near.shareB(i, x, j, y)) / 2;
          value = worth(s);
        }
        // Joining two lines is wrong when nothing of one of them is on the other side: then it was left out or put in.
        if (x + y > 2 && x && y && before + value > best[at]) value -= 1.8 * near.strangers(i, x, j, y);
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
    know.ab = learn(pairs);
    // With a translation back only the checks after the last pass use the other direction.
    if (!back || pass === passes) know.ba = learn(pairs.map(([x, y]) => [y, x]));
  }
  return { rows: result.rows, chapters: result.chapters, links: know.ab, backLinks: know.ba, ratio, weigh: know.wa, weighTarget: know.wb };
}
const content = (units, weigh) => [...new Set(units.flatMap((u) => [...u.roots]))].filter((r) => weigh(r) > 0.2);

function pathThrough(A, B, know, ratio, onChapter) {
  const chaptersA = A.map((c) => merge(c.flat())); const chaptersB = B.map((c) => merge(c.flat()));
  const near = comparer(chaptersA, chaptersB, know);
  const alike = chaptersA.map((_, i) => { near.take(i); return chaptersB.map((_, j) => (near.shareA(i + 1, 1, j + 1, 1) + near.shareB(i + 1, 1, j + 1, 1)) / 2); });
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
