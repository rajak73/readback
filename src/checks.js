// Looks at each matched line and gathers signs that the translation says something else.
import { words, root, fold, numbers } from './words.js';
import { WEIGHTS } from './weights.js';

const set = (s) => new Set(s.split(' '));
const ORDER = ['missing', 'added', 'repeated', 'untranslated', 'name', 'number', 'term', 'opposite', 'not', 'person', 'question', 'meaning'];
const NOT = set('not never no none nothing nobody nowhere neither nor cannot without');
const isNot = (w) => NOT.has(w) || /n['’]t$/.test(w);
const HE = set('he'); const SHE = set('she'); // "his" and "her" are one word in French, so only the doer is compared
const OPPOSITES = 'left/right up/down above/below|under|beneath|underneath before/after|behind|afterwards open|opened/closed|shut|close day|daylight/night morning/evening first/last early/late|later high|higher/low|lower long|longer/short|shorter big|large|great|tall|larger|bigger/small|little|smaller young|younger/old|elder|older hot|warm|heat/cold|cool|chill black|dark/white|light|bright north|northern|northward/south|southern|southward east|eastern|eastward/west|western|westward more/less|fewer most/least many/few always/never alive|living|live/dead love|loved/hate|hated friend|friends/enemy|enemies|foe inside|within|indoors/outside|outdoors near|close|nearer/far|distant|farther|further full/empty strong|stronger/weak|weaker|feeble rich/poor good|better/bad|evil|worse happy|joyful|glad/sad|unhappy easy/difficult|hard fast|quick|quickly|rapid|rapidly|swift|swiftly/slow|slowly begin|began|beginning|start|started/end|ended|finish|finished|stop|stopped man|men|gentleman/woman|women|lady boy|boys/girl|girls brother|brothers/sister|sisters father/mother husband/wife son/daughter king/queen uncle/aunt win|won/lose|lost buy|bought/sell|sold remember|remembered/forget|forgot|forgotten true/false|untrue same/different everything|all|everybody|everyone/nothing|none|nobody everywhere/nowhere yes/no laugh|laughed|laughing/cry|cried|weep|wept|crying summer/winter spring/autumn life/death war/peace beautiful|pretty|handsome/ugly thick/thin|slender deep/shallow wide|broad/narrow loud|loudly/quiet|quietly|soft|softly heavy/light accepted|accept/refused|refuse|declined|rejected right/wrong guilty/innocent noon/midnight'.split(' ').map((p) => p.split('/').map((s) => s.split('|')));
const SIDE = new Map();
OPPOSITES.forEach(([x, y], i) => { for (const w of x) SIDE.set(w, [...(SIDE.get(w) ?? []), [i, 0]]); for (const w of y) SIDE.set(w, [...(SIDE.get(w) ?? []), [i, 1]]); });

function opposite(a, b) {
  for (const w of a) {
    for (const [i, side] of SIDE.get(w) ?? []) {
      const mine = OPPOSITES[i][side]; const theirs = OPPOSITES[i][1 - side];
      if (mine.some((x) => b.has(x)) || theirs.some((x) => a.has(x))) continue;
      const there = theirs.find((x) => b.has(x));
      if (there) return [w, there];
    }
  }
  return null;
}

// German gives every noun a capital. Before a common noun there is mostly an article or the like, and before a name hardly ever.
const BEFORE_NOUN = /^(?:de[rmsn]|die|das|[mdsk]?ein(?:e[rmsn]?)?|ihre?[rmsn]?|unse?re?[rmsn]?|eue?re?[rmsn]?|(?:dies|jen|jed|welch|manch|solch|all|viel|wenig|beid|einig)e[rmsn]?|zu[mr]|[ia]m|vo[mn]|beim|ins|ans|aufs)$/;
/** Words that are nearly always capitalised, even inside a sentence: people, places, made-up things. from: the language of the texts. */
export function namesIn(texts, from) {
  const seen = new Map(); let last = '';
  for (const t of texts) for (const x of words(t)) {
    const noun = from === 'de' && BEFORE_NOUN.test(last); last = x.w.toLowerCase();
    const k = fold(x.w).replace(/['’]s$/, ''); if (k.length < 3 || /^\d/.test(k)) continue;
    const s = seen.get(k) ?? { all: 0, mid: 0, low: 0, noun: 0, w: x.w.replace(/['’]s$/, '') };
    s.all++; if (!x.cap) s.low++; else if (!x.first) { s.mid++; s.noun += noun; if (/\p{Ll}/u.test(x.w)) s.w = x.w.replace(/['’]s$/, ''); }
    seen.set(k, s);
  }
  // The half keeps out words that come too seldom to tell.
  const common = (s) => from === 'de' && s.noun + 0.5 >= s.mid * 0.2;
  return new Map([...seen].filter(([, s]) => s.mid >= 2 && s.low <= s.all * 0.1 && !common(s)).map(([k, s]) => [k, { word: s.w, times: s.all }]));
}

const count = (texts) => { const n = new Map(); for (const t of texts) for (const x of words(t)) { const k = fold(x.w); n.set(k, (n.get(k) ?? 0) + 1); } return n; };
const less = (from, take) => { const rest = [...take]; return from.filter((x) => { const i = rest.findIndex((y) => Math.abs(x - y) < 1e-9); if (i < 0) return true; rest.splice(i, 1); return false; }); };
const text = (list) => list.join(' ');

/**
 * found: what align() returned. from: the author's language. Some checks need it to be English.
 * Adds to each row { chance, reasons: [{ kind, say }], lost: [words of the original], extra: [words of the reading back] }.
 */
export function examine(found, { from: language = 'en', glossary = [] } = {}) {
  const { rows, links, backLinks } = found; const english = language === 'en';
  const read = rows.some((r) => r.back);
  const aText = rows.flatMap((r) => r.a); const bText = rows.flatMap((r) => r.b);
  const nameA = namesIn(aText, language); const nameB = namesIn(bText);
  const inA = count(aText); const inB = count(bText);
  const totalA = [...inA.values()].reduce((x, y) => x + y, 0) || 1; const totalB = [...inB.values()].reduce((x, y) => x + y, 0) || 1;
  // Small words that are common in the original and rare in the translation give away a passage left untranslated.
  const foreign = (w) => { const f = (inA.get(w) ?? 0) / totalA; return inA.get(w) >= 3 && f > 6 * (inB.get(w) ?? 0) / totalB; };

  const views = rows.map((r) => {
    const a = words(text(r.a)); const t = words(text(r.b)); const back = r.back ? words(text(r.back)) : null;
    const v = { r, a, t, back, ar: new Set(a.map((x) => root(x.w))), tr: new Set(t.map((x) => root(x.w))) };
    v.near = new Set(t.map((x) => fold(x.w).slice(0, 4))); v.nearA = new Set(a.map((x) => fold(x.w).slice(0, 4)));
    if (back) v.br = new Set(back.map((x) => root(x.w)));
    // Nothing came back for this line, so its words cannot be measured like those of the other lines.
    v.blind = read && t.length > 0 && !back;
    return v;
  });
  const linked = (map, r, has) => map?.get(r)?.some((l) => l.n >= 3 && has.has(l.b));
  const sameStart = (r, near) => r.length > 3 && near.has(r.slice(0, 4));
  // Was this word of the original carried over? And does this word of the translation come from somewhere?
  const kept = (v, r) => v.br?.has(r) || (r.length > 2 && v.tr.has(r)) || linked(links, r, v.tr) || sameStart(r, v.near);
  const from = (v, r) => (v.br ? v.ar.has(r) : fromTarget(v, r));
  const fromTarget = (v, r) => (r.length > 2 && v.ar.has(r)) || linked(backLinks, r, v.ar) || sameStart(r, v.nearA);
  const track = (field, pick, test) => {
    const seen = new Map(); let yes = 0; let all = 0;
    for (const v of views) {
      if (!v.a.length || !v.t.length || v.blind) continue;
      const list = []; const used = new Set();
      for (const x of pick(v)) { const r = root(x.w); if (used.has(r)) continue; used.add(r); const ok = Boolean(test(v, r)); list.push({ x, r, ok }); const s = seen.get(r) ?? [0, 0]; s[0] += ok; s[1]++; seen.set(r, s); yes += ok; all++; }
      v[field] = list;
    }
    const base = all ? yes / all : 0.7;
    // How often this word is carried over in the rest of the book, leaving this line out.
    return (r, ok) => { const [y, n] = seen.get(r) ?? [0, 1]; return Math.min(0.98, (y - ok + 3 * base) / (n - 1 + 3)); };
  };
  const rateA = track('keptA', (v) => v.a, kept); const rateB = track('fromB', (v) => v.back ?? v.t, from); const rateT = track('fromT', (v) => v.t, fromTarget);
  const judge = (list, rate) => {
    let gap = 0; let spread = 0.4; let worst = 0; const missing = []; let misses = 0;
    for (const { x, r, ok } of list ?? []) {
      const p = rate(r, ok); gap += (1 - ok) - (1 - p); spread += p * (1 - p);
      if (!ok) { misses++; const s = -Math.log(1 - p); worst = Math.max(worst, s); missing.push({ w: x.w, s }); }
    }
    return { z: gap / Math.sqrt(spread), worst, missing: missing.filter((m) => m.s > 0.9).sort((p, q) => q.s - p.s).map((m) => m.w), share: list?.length ? misses / list.length : 0, n: list?.length ?? 0 };
  };

  let previous = null;
  for (const v of views) {
    const { r } = v; const f = {}; const reasons = [];
    const add = (kind, say) => reasons.push({ kind, say });
    r.lost = []; r.extra = []; r.reasons = reasons;
    if (!v.a.length && !v.t.length) { r.chance = 0; r.features = f; continue; }
    if (!r.b.length) {
      f.missing = 1; f.missingLong = Math.min(1, v.a.length / 12);
      add('missing', r.whole ? 'This paragraph is missing from the translation.' : 'This sentence is missing from the translation.');
    } else if (!r.a.length) {
      f.added = 1; f.addedLong = Math.min(1, v.t.length / 12);
      add('added', 'This is in the translation but not in your book.');
      if (previous?.b.length && fold(text(previous.b)).includes(fold(text(r.b)))) { f.repeated = 1; reasons.pop(); add('repeated', 'The translation says this twice.'); }
    } else {
      const src = fold(text(r.a)); const low = new Set(v.a.map((x) => fold(x.w)));
      const A = judge(v.keptA, rateA); const B = judge(v.fromB, rateB); const T = judge(v.fromT, rateT);
      f.lostZ = Math.max(0, A.z); f.extraZ = Math.max(0, B.z); f.lostTop = Math.min(4, A.worst); f.extraTop = Math.min(4, B.worst); f.bothZ = Math.max(0, Math.min(A.z, B.z));
      // A word that is nearly always carried over is gone, and one that nearly always comes from your text has come from nowhere.
      f.swap = Math.max(0, Math.min(A.worst, B.worst, 4) - 1.2);
      if (v.back) { f.newZ = Math.max(0, T.z); f.newTop = Math.min(4, T.worst); f.swapNew = Math.max(0, Math.min(A.worst, T.worst, 4) - 1.2); }
      // Little words such as "of" and "to" come and go in any good translation, so they are not marked.
      const tells = (w) => isNot(w.toLowerCase()) || found.weigh(root(w)) > 0.5;
      r.lost = A.missing.filter(tells).slice(0, 12); r.extra = B.missing.filter(tells).slice(0, 12);
      const lengthGap = Math.log(((v.t.length + 2) / (v.a.length + 2)) / Math.max(0.3, totalB / totalA));
      f.short = Math.max(0, -lengthGap - 0.25) * 2; f.long = Math.max(0, lengthGap - 0.25) * 2;

      // One sentence of several with almost nothing of it in the translation.
      if (r.a.length > 1 && !v.blind) for (const s of r.a) {
        const own = new Set(words(s).map((x) => root(x.w))); const list = v.keptA.filter((k) => own.has(k.r)); const hits = list.filter((k) => k.ok).reduce((n, k) => n + 1 / (1 + 4 * inShare(k.r)), 0);
        if (list.length >= 4 && hits / list.length < 0.3) { f.partMissing = 1; add('missing', `Part of this seems to be missing: “${clip(s)}”`); break; }
      }
      if (!f.partMissing && f.short > 0.5 && A.z > 1.2) { f.partMissing = 0.6; add('missing', 'The translation is much shorter than your line, and words are missing.'); }
      if (!f.partMissing && f.long > 0.5 && B.z > 1.2) { f.partAdded = 1; add('added', 'The translation is much longer than your line, and says more.'); }

      const alien = v.t.filter((x) => foreign(fold(x.w)) && !nameA.has(fold(x.w)));
      if (v.t.length >= 3 && alien.length >= Math.max(2, v.t.length * 0.35)) { f.untranslated = 1; add('untranslated', 'This was left in your language.'); }
      else {
        const same = new Set(v.a.map((x) => x.w.toLowerCase()));
        const stay = v.t.filter((x) => { const k = fold(x.w); return k.length > 3 && same.has(x.w.toLowerCase()) && !nameA.has(k) && !x.cap && foreign(k); });
        if (stay.length) { f.leftover = 1; add('untranslated', `Left as it was: ${quote(stay.map((x) => x.w))}.`); }
      }
      if (v.back) {
        const targetWords = new Set(v.t.map((x) => fold(x.w)));
        const odd = v.back.filter((x) => { const k = fold(x.w); return k.length > 3 && !x.cap && targetWords.has(k) && !inA.has(k) && (inB.get(k) ?? 0) <= 2; });
        r.unknown = [...new Set(odd.map((x) => x.w.toLowerCase()))];
      }

      const na = numbers(text(r.a), english); const nt = numbers(text(r.b), false); const nb = v.back ? numbers(text(r.back), english) : nt;
      const gone = less(less(na, nb), nt); const fresh = less(less(nb, na), na);
      if (v.back || !english) {
        if (gone.length && fresh.length) { f.number = 1; add('number', `Your line has ${figures(gone)}. The translation has ${figures(fresh)}.`); }
        else if (gone.length) { f.numberLost = 1; add('number', `The number ${figures(gone)} is not in the translation.`); }
        else if (fresh.length) { f.numberNew = 1; add('number', `The translation has the number ${figures(fresh)}, which your line does not.`); }
      } else {
        const digits = numbers(text(r.a), false); const g = less(digits, nt); const n2 = less(nt, na);
        if (g.length && n2.length) { f.number = 1; add('number', `Your line has ${figures(g)}. The translation has ${figures(n2)}.`); } else if (g.length) { f.numberLost = 1; add('number', `The number ${figures(g)} is not in the translation as a figure.`); } else if (n2.length) { f.numberNew = 1; add('number', `The translation has the number ${figures(n2)}, which your line does not.`); }
      }

      const nameGone = v.a.filter((x) => { const k = fold(x.w).replace(/['’]s$/, ''); return nameA.has(k) && x.cap && !kept(v, root(x.w)) && rateA(root(x.w), false) > 0.6 && !v.t.some((y) => fold(y.w) === k); });
      const nameNew = v.t.filter((x) => { const k = fold(x.w); return nameB.has(k) && x.cap && !low.has(k) && !low.has(`${k}'s`) && !low.has(`${k}’s`) && inA.has(k); });
      if (nameGone.length && nameNew.length) { f.name = 1; add('name', `Your line has ${quote(nameGone.map((x) => x.w))}. The translation has ${quote(nameNew.map((x) => x.w))}.`); }
      else if (nameNew.length) { f.nameNew = 1; add('name', `The translation names ${quote(nameNew.map((x) => x.w))}, and your line does not.`); }
      else if (nameGone.length) { f.nameLost = 1; add('name', `The name ${quote(nameGone.map((x) => x.w))} is not in the translation.`); }

      for (const g of glossary) {
        if (g.from && g.to && new RegExp(`(?<!\\p{L})${escapeRe(fold(g.from))}(?!\\p{L})`, 'u').test(src) && !fold(text(r.b)).includes(fold(g.to))) { f.term = 1; add('term', `“${g.from}” should be “${g.to}” here, by your word list.`); }
      }

      if (v.back && english) {
        const lowA = new Set(v.a.map((x) => x.w.toLowerCase())); const lowB = new Set(v.back.map((x) => x.w.toLowerCase()));
        const notA = [...lowA].some(isNot); const notB = [...lowB].some(isNot);
        if (notA !== notB) { f[notA ? 'notLost' : 'notNew'] = 1; add('not', notA ? 'Your line says “not” or “never”. The translation may not.' : 'The translation may say “not” where your line does not.'); }
        const flip = opposite(lowA, lowB);
        if (flip) { f.opposite = 1; add('opposite', `Your line says “${flip[0]}”. The translation seems to say “${flip[1]}”.`); }
        const he = (s, k) => [...s].some((w) => k.has(w)); const [ha, sa, hb, sb] = [he(lowA, HE), he(lowA, SHE), he(lowB, HE), he(lowB, SHE)];
        if ((ha && !sa && sb && !hb) || (sa && !ha && hb && !sb)) { f.person = 1; add('person', ha ? '“He” may have become “she”.' : '“She” may have become “he”.'); }
      }
      const asks = (s) => /[?？]/.test(s);
      if (asks(text(r.a)) !== asks(text(r.b))) { f.question = 1; add('question', asks(text(r.a)) ? 'Your line asks a question. The translation does not.' : 'The translation asks a question. Your line does not.'); }
      if (previous?.b.length && r.b.some((s) => s.length > 12 && previous.b.includes(s)) && !r.a.some((s) => previous.a.includes(s))) { f.repeated = 1; add('repeated', 'The translation repeats the line before.'); }
      if (r.b.length > 1 && r.b.some((s, i) => s.length > 12 && r.b.indexOf(s) < i) && new Set(r.a).size === r.a.length) { f.repeated = 1; add('repeated', 'The translation says this twice.'); }
    }
    r.features = f;
    reasons.sort((x, y) => ORDER.indexOf(x.kind) - ORDER.indexOf(y.kind));
    const w = WEIGHTS[read && !v.blind ? 'read' : 'plain'];
    let sum = w.start; for (const k in f) sum += (w[k] ?? 0) * f[k];
    r.chance = 1 / (1 + Math.exp(-sum));
    if (v.blind && r.a.length && !reasons.length) add('meaning', 'This line could not be read back, so only its names, figures and length were checked.');
    if (r.a.length && r.b.length && !reasons.length) add('meaning', r.lost.length || r.extra.length ? 'The words do not match your line as well as elsewhere in the book.' : 'Nothing stands out.');
    // Three reasons are enough to read, but a break of the author's own word list is always told.
    r.reasons = reasons.filter((x, i) => i < 3 || x.kind === 'term');
    previous = r;
  }
  return found;

  function inShare(r) { return 1 - Math.min(1, found.weigh(r) / 2); }
}

const figures = (list) => [...new Set(list)].map((n) => n.toLocaleString('en')).join(', ');
const quote = (list) => [...new Set(list)].slice(0, 4).map((w) => `“${w}”`).join(', ');
export const clip = (s, n = 90) => (s.length <= n ? s : `${s.slice(0, n).replace(/\s+\S*$/, '')}…`);
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** For every name: how often it comes, and what stands in its place in the translation. */
export function nameTable(found, from) {
  const { rows } = found;
  const names = namesIn(rows.flatMap((r) => r.a), from); const bNames = namesIn(rows.flatMap((r) => r.b));
  // Every line is split into words once, and not again for every name.
  const pairs = rows.filter((r) => r.a.length && r.b.length).map((r) => ({
    src: new Set(words(text(r.a)).map((x) => fold(x.w).replace(/['’]s$/, ''))), t: words(text(r.b)).map((x) => ({ w: fold(x.w), cap: x.cap })),
  }));
  const out = [];
  for (const [k, { word }] of names) {
    let lines = 0; let same = 0; const other = new Map();
    for (const { src, t } of pairs) {
      if (!src.has(k)) continue;
      lines++;
      if (t.some((x) => x.w === k)) { same++; continue; }
      for (const w of new Set(t.filter((x) => (x.cap && bNames.has(x.w)) || x.w.slice(0, 4) === k.slice(0, 4)).map((x) => x.w))) if (!src.has(w)) other.set(w, (other.get(w) ?? 0) + 1);
    }
    if (lines < 2) continue;
    const forms = [...(same ? [[word, same]] : []), ...[...other].filter(([w, n]) => n >= 2 || similar(w, k)).sort((x, y) => y[1] - x[1]).slice(0, 4).map(([w, n]) => [bNames.get(w)?.word ?? w, n])];
    out.push({ word, lines, forms, unmatched: Math.max(0, lines - forms.reduce((n, [, c]) => n + c, 0)) });
  }
  return out.sort((x, y) => y.lines - x.lines);
}
function similar(x, y) {
  if (Math.abs(x.length - y.length) > 2) return false;
  let row = Array.from({ length: y.length + 1 }, (_, i) => i);
  for (let i = 1; i <= x.length; i++) { const next = [i]; for (let j = 1; j <= y.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (x[i - 1] !== y[j - 1])); row = next; }
  return row[y.length] <= Math.max(1, Math.floor(y.length / 4));
}
