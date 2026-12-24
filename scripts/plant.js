// Puts known mistakes into a French translation, to measure how many the checks find. For testing only.
export function random(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const NUMBER = { deux: 'cinq', trois: 'sept', quatre: 'neuf', cinq: 'deux', six: 'onze', sept: 'trois', huit: 'quatre', neuf: 'six', dix: 'quinze', onze: 'huit', douze: 'dix', quinze: 'vingt', vingt: 'trente', trente: 'quarante', quarante: 'soixante', cinquante: 'vingt', soixante: 'trente', cent: 'mille', mille: 'cent' };
const FLIP = Object.fromEntries('gauche/droite haut/bas jour/nuit noir/blanc noire/blanche chaud/froid chaude/froide matin/soir premier/dernier première/dernière grand/petit grande/petite grands/petits grandes/petites jeune/vieux avant/après plus/moins toujours/jamais mort/vie nord/sud est/ouest ouvrit/ferma ouverte/fermée ouvert/fermé entra/sortit heureux/malheureux heureuse/malheureuse bon/mauvais bonne/mauvaise frère/sœur père/mère homme/femme hommes/femmes garçon/fille près/loin début/fin fort/faible forte/faible riche/pauvre beau/laid belle/laide vite/lentement tout/rien ami/ennemi amis/ennemis'.split(' ').flatMap((p) => { const [a, b] = p.split('/'); return [[a, b], [b, a]]; }));
const W = '\\p{L}';
const swapWord = (s, table, r, skip = () => false) => {
  const hits = [...s.matchAll(new RegExp(`(?<![${W}'’-])[${W}]+(?![${W}-])`, 'gu'))].filter((m) => table[m[0]] && !skip(m[0]));
  if (!hits.length) return null;
  const m = hits[Math.floor(r() * hits.length)];
  return s.slice(0, m.index) + table[m[0]] + s.slice(m.index + m[0].length);
};

export const KINDS = {
  'sentence left out': 'drop', 'paragraph left out': 'dropPara', 'half a sentence left out': 'cut', 'sentence added': 'add', 'sentence said twice': 'twice', 'whole sentence wrong': 'wrong', 'left in English': 'stay',
  'number changed': 'number', 'name changed': 'name', '"not" lost': 'not', 'he turned into she': 'person', 'opposite word': 'flip', 'one noun swapped': 'noun',
};

/** target: split() shape. sourceOf(chapter, para, sentence): the original of a line, or null. Returns { book, planted: [{ kind, chapter, para, was, now }] }. */
export function plant(target, { seed = 1, per = 12, names = [], nouns = [], sourceOf, outside = [] }) {
  const r = random(seed); const book = structuredClone(target); const planted = [];
  const places = target.flatMap((c, i) => c.paras.flatMap((p, j) => p.map((s, k) => [i, j, k]))).filter(([i, j, k]) => target[i].paras[j][k].length > 25);
  for (let i = places.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [places[i], places[j]] = [places[j], places[i]]; }
  const taken = new Set(); // one mistake to a paragraph and none next door, so each is judged alone
  const table = Object.fromEntries(names.map((n) => [n, null])); const nounTable = Object.fromEntries(nouns.map((n) => [n, null]));
  const other = (list, w) => { for (;;) { const x = list[Math.floor(r() * list.length)]; if (x !== w) return x; } };
  const make = {
    drop: (s, p) => (p.length > 1 ? '' : null),
    dropPara: (s, p) => (p.join('').length > 60 ? null : null),
    cut: (s) => { const at = [...s.matchAll(/[,;] /g)].map((m) => m.index).filter((x) => x > s.length * 0.3 && x < s.length * 0.7); return s.length > 90 && at.length ? `${s.slice(0, at[0])}.` : null; },
    add: (s) => (outside.length ? `${s} ${outside[Math.floor(r() * outside.length)]}` : null),
    twice: (s) => (s.length > 40 ? `${s} ${s}` : null),
    wrong: (s) => { const [i, j, k] = places[Math.floor(r() * places.length)]; const t = target[i].paras[j][k]; return t !== s && t.length > 40 ? t : null; },
    stay: (s, p, at) => sourceOf(...at) || null,
    number: (s) => swapWord(s, NUMBER, r) ?? (/\d\d/.test(s) ? s.replace(/\d(?=\d)/, (d) => (Number(d) + 3) % 9 + 1) : null),
    name: (s) => { for (const n of names) table[n] = other(names, n); return swapWord(s, table, r); },
    not: (s) => (/(?<!\p{L})(?:ne |n['’])\p{L}+ (?:pas|jamais|plus)(?!\p{L})/u.test(s) ? s.replace(/(?<!\p{L})ne (\p{L}+) (?:pas|jamais|plus)(?!\p{L})/u, '$1').replace(/(?<!\p{L})n['’](\p{L}+) (?:pas|jamais|plus)(?!\p{L})/u, '$1') : null),
    person: (s) => { const t = s.replace(/(?<!\p{L})[Ii]l(?=\s\p{L})(?! y | faisait| pleuvait| faut| fallait| était (?:im)?possible| semblait)/u, (m) => (m === 'Il' ? 'Elle' : 'elle')); return t === s ? null : t; },
    flip: (s) => swapWord(s, FLIP, r),
    noun: (s) => { for (const n of nouns) nounTable[n] = other(nouns, n); return swapWord(s, nounTable, r); },
  };
  for (const [kind, how] of Object.entries(KINDS)) {
    let left = per;
    for (const [i, j, k] of places) {
      if (!left) break;
      if ([-1, 0, 1].some((d) => taken.has(`${i}.${j + d}`))) continue;
      const p = target[i].paras[j]; const s = p[k];
      if (how === 'dropPara') { if (j === 0 || p.join(' ').length < 60) continue; book[i].paras[j] = []; planted.push({ kind, chapter: i, para: j, was: p.join(' '), now: '' }); }
      else { const now = make[how](s, p, [i, j, k]); if (now === null || now === s) continue; book[i].paras[j][k] = now; planted.push({ kind, chapter: i, para: j, sentence: k, was: s, now }); }
      taken.add(`${i}.${j}`); left--;
    }
  }
  for (const c of book) c.paras = c.paras.map((p) => p.filter(Boolean));
  return { book, planted };
}
