// Watches the words that turn a sentence around when they are lost or exchanged: "not", he and she, left and right, numbers, hours, colours, and names.
// What stands for them in the translation is learned from the book itself, so no dictionary is needed for any language. The author's book has to be in English.
import { words, root, fold } from './words.js';
import { learn } from './lexicon.js';

const set = (s) => new Set(s.split(' '));
const groups = (s) => s.split(' ').map((g) => g.split('/').map((w) => w.split('|')));
const NOT = set('not never no none nothing nobody nowhere neither nor cannot without');
export const isNot = (w) => NOT.has(w) || /n['’]t$/.test(w);
const OPPOSITES = groups('left/right up/down above/below|under|beneath|underneath before/after|behind|afterwards open|opened/closed|shut|close day|daylight/night morning/evening first/last early/late|later high|higher/low|lower long|longer/short|shorter big|large|great|tall|larger|bigger/small|little|smaller young|younger/old|elder|older hot|warm|heat/cold|cool|chill black|dark/white|light|bright more/less|fewer most/least many/few always/never alive|living|live/dead love|loved/hate|hated friend|friends/enemy|enemies|foe inside|within|indoors/outside|outdoors near|close|nearer/far|distant|farther|further full/empty strong|stronger/weak|weaker|feeble rich/poor good|better/bad|evil|worse happy|joyful|glad/sad|unhappy easy/difficult|hard fast|quick|quickly|rapid|rapidly|swift|swiftly/slow|slowly begin|began|beginning|start|started/end|ended|finish|finished|stop|stopped man|men|gentleman/woman|women|lady boy|boys/girl|girls king/queen win|won/lose|lost buy|bought/sell|sold remember|remembered/forget|forgot|forgotten true/false|untrue same/different everything|all|everybody|everyone/nothing|none|nobody everywhere/nowhere yes/no laugh|laughed|laughing/cry|cried|weep|wept|crying life/death war/peace beautiful|pretty|handsome/ugly thick/thin|slender deep/shallow wide|broad/narrow loud|loudly/quiet|quietly|soft|softly heavy/light accepted|accept/refused|refuse|declined|rejected right/wrong guilty/innocent noon/midnight');

// A watched word is one member of a group, and no member may stand in the place of another.
const WATCHED = [];
const byWord = new Map();
const put = (map, key, x) => { if (map.has(key)) map.get(key).push(x); else map.set(key, [x]); };
function watchGroup(kind, members) {
  const ids = members.map((_, i) => WATCHED.length + i);
  for (const forms of members) { for (const w of forms) put(byWord, w, WATCHED.length); WATCHED.push({ kind, forms: set(forms.join(' ')), rivals: ids.filter((id) => id !== WATCHED.length) }); }
}
watchGroup('not', [[...NOT]]);
watchGroup('person', [['he'], ['she']]);
for (const pair of OPPOSITES) watchGroup('opposite', pair);
// Words that have one fixed counterpart in most languages. "Second", "march" and "may" are left out, since they are mostly other words.
const CALENDAR = ['monday tuesday wednesday thursday friday saturday sunday', 'january february april june july august september october november december'];
for (const g of [
  ...CALENDAR, 'seconds minute|minutes hour|hours day|days week|weeks month|months year|years', 'spring summer autumn winter', 'north|northern|northward east|eastern|eastward south|southern|southward west|western|westward',
  'red blue green yellow brown grey|gray white black purple pink', 'father mother son|sons daughter|daughters brother|brothers sister|sisters uncle|uncles aunt|aunts nephew|nephews niece|nieces cousin|cousins grandfather grandmother husband|husbands wife|wives',
]) watchGroup('exact', g.split(' ').map((s) => s.split('|')));
watchGroup('number', 'two|2 three|3 four|4 five|5 six|6 seven|7 eight|8 nine|9 ten|10 eleven|11 twelve|12 fifteen|15 sixteen|16 eighteen|18 twenty|20 thirty|30 forty|40 fifty|50 sixty|60 hundred|hundreds|100 thousand|thousands|1000'.split(' ').map((s) => s.split('|')));

// "Mr Brown" is no colour. Days and months have a capital too, and are meant.
const DATES = set(CALENDAR.join(' '));
const low = (sentences, names) => words(sentences.join(' ')).filter((x) => !x.cap || !names.has(fold(x.w)) || DATES.has(fold(x.w))).map((x) => x.w.toLowerCase());
const isNumber = (w) => Boolean(byWord.get(w)?.some((id) => WATCHED[id].kind === 'number'));
/** "Eighteen hundred" and "a hundred and twenty" are one number. Another language builds it from other words, so its parts say nothing. */
function inLongNumber(list, i) {
  const beside = (step) => isNumber(list[i + step]) || (list[i + step] === 'and' && isNumber(list[i + 2 * step]) && /^(?:hundred|thousand)s?$/.test(list[step < 0 ? i - 2 : i]));
  return isNumber(list[i]) && (beside(-1) || beside(1));
}
const watchedIn = (list) => new Set(list.flatMap((w, i) => (inLongNumber(list, i) ? [] : [...(byWord.get(w) ?? []), ...(/n['’]t$/.test(w) ? [0] : [])])));

/** What stands for each watched word in the translation: [Set(words of the translation)], in the order of WATCHED. */
function learnWatched(rows, weigh) {
  const ids = new Map(); const times = new Map();
  const idOf = (r) => { if (!ids.has(r)) ids.set(r, WATCHED.length + ids.size); return ids.get(r); };
  const pairs = rows.map((v) => {
    for (const w of v.target) times.set(w, (times.get(w) ?? 0) + 1);
    // The other words of the line are there to explain the other words of the translation.
    const rest = v.list.filter((w) => !byWord.has(w) && weigh(root(w)) > 0.2).map((w) => idOf(root(w)));
    return [[...new Set([...v.mine, ...rest])], [...v.target]];
  });
  const links = learn(pairs.filter(([x, y]) => x.length && x.length < 90 && y.length < 90), { keep: 40, floor: 0.35 });
  return WATCHED.map((_, id) => new Set((links.get(id) ?? []).filter((l) => l.n >= 3 && l.n >= times.get(l.b) * 0.4).map((l) => l.b)));
}

const RARE = 0.05;
/** Finds watched words that are gone while another of their group is there. Free wording does that too, so it only counts where it is rare in this book. */
function exchanged(rows, stand) {
  // "Him" and "his" stay when "he" turns into "she", so for these two only a reading back is a good witness.
  const shown = (v, id) => Boolean(v.read?.has(id)) || (WATCHED[id].kind !== 'person' && v.there.has(id));
  const share = (id, mine, test) => { let n = 0; let all = 0; for (const v of rows) if (v.mine.has(id) === mine) { all++; n += test(v); } return (n + 0.01) / (all + 1); };
  const known = new Map();
  const rate = (id, rival) => {
    const key = id * WATCHED.length + rival;
    if (!known.has(key)) {
      let n = 0; let all = 0; for (const v of rows) if (v.mine.has(id) && !v.mine.has(rival)) { all++; n += !shown(v, id) && shown(v, rival); }
      const expected = share(id, true, (v) => !shown(v, id)) * share(rival, false, (v) => shown(v, rival));
      known.set(key, (n - 1 + 6 * expected) / (all + 5)); // without the line that is looked at
    }
    return known.get(key);
  };
  for (const v of rows) for (const id of v.mine) {
    const { kind, forms, rivals } = WATCHED[id];
    if (shown(v, id) || (rivals.length === 1 && v.mine.has(rivals[0]))) continue;
    for (const rival of rivals) {
      if (v.mine.has(rival) || !shown(v, rival) || rate(id, rival) > RARE) continue;
      const sure = v.there.has(rival) && (!v.read || v.read.has(rival));
      if (!v.found[kind] || sure) v.found[kind] = { word: v.list.find((w) => forms.has(w)), rival: v.back.find((w) => WATCHED[rival].forms.has(w)) ?? [...WATCHED[rival].forms][0], sure, as: [...v.target].find((w) => stand[rival].has(w)) };
    }
  }
}

const SMALL = set('a an the this that these those his her its my your our their and or but of in on at to from by with for as is are was were be been being has have had do does did will would shall should can could may might must he she it they we you i me him them us who which what when where while if than then so there here into over under through up down out off upon about after before against between towards toward within any ever more much very quite all one again long longer yet still just even also too am said');
const AMOUNT = set('a one two three four five six seven eight nine ten twelve twenty thirty forty fifty hundred');
// Ways to say no without "not".
const SOFT = /^(?:without|hardly|scarcely|barely|little|few|less|least|too|instead|rather|only|missing|absen(?:t|ce)|ignoran(?:t|ce)|(?:lack|fail|refus|avoid|den[iy]|doubt|ignor|stop|ceas|neglect)(?:e?[sd]?|ing|es)|un\p{L}{4,}|in(?:cap|vis|diff|suff|expl|conc|evit|cess)\p{L}+|im(?:poss|mob|pass|per)\p{L}+|\p{L}{3,}less)$/u;
const denies = (x) => (isNot(x.w) && x.w !== 'without') || SOFT.test(x.w);

/** The words of a line. cut: a comma or another sign stands before it. after: the text that follows it. */
function parsed(text) {
  const list = words(text);
  return list.map((x, i) => { const gap = i ? text.slice(list[i - 1].at + list[i - 1].w.length, x.at) : '.'; return { w: x.w.toLowerCase(), r: root(x.w), cut: /\S/.test(gap), after: text.slice(x.at + x.w.length) }; });
}

/** The words each "not" of a line belongs to: [[word]]. */
function denied(list) {
  const out = [];
  list.forEach((x, i) => {
    if (!isNot(x.w) || x.w === 'without') return;
    const next = list[i + 1]?.w ?? '';
    const idiom = (x.w === 'no' && /^(?:doubt|sooner|)$/.test(next)) || (x.w === 'not' && /^(?:only|merely)$/.test(next)) || (/^(?:nothing|cannot)$/.test(x.w) && next === 'but')
      || (/^not?$/.test(x.w) && (AMOUNT.has(next) || (/^(?:fewer|less|more)$/.test(next) && list[i + 2]?.w === 'than')));
    // "Don't you see?" asks for a yes.
    if (idiom || (/n['’]t$/.test(x.w) && /^\s+(?:you|he|she|it|we|they|i)\b[^.!;]*\?/i.test(x.after))) return;
    const own = [];
    for (let j = i + 1; j < Math.min(list.length, i + 7) && own.length < 3; j++) { if ((list[j].cut && j > i + 1) || isNot(list[j].w)) break; if (!SMALL.has(list[j].w)) own.push(list[j]); }
    out.push(own);
  });
  return out;
}

/** The word of a line that has lost its "not" in the reading back, if nothing there says no in any way. */
function freed(line, back) {
  const read = parsed(back); if (read.some(denies)) return undefined;
  for (const own of denied(parsed(line))) { const x = own.find((y) => read.some((z) => z.r === y.r)); if (x) return x.w; }
  return undefined;
}

/** Two names that stand in the other order in the translation. names: what namesIn() gave for the original. */
function turned(rows, names) {
  const plain = (w) => fold(w).replace(/['’]s$/, '');
  const inA = rows.map((v) => words(v.r.a.join(' ')).filter((x) => x.cap).map((x) => plain(x.w)).filter((w) => names.has(w)));
  const allB = rows.map((v) => words(v.r.b.join(' '))); const inB = allB.map((list) => list.filter((x) => x.cap).map((x) => plain(x.w)));
  const nameOf = new Map([...names.keys()].map((n) => [n, n])); const lines = new Map(); const same = new Map();
  inA.forEach((a, i) => { for (const n of new Set(a)) { lines.set(n, (lines.get(n) ?? 0) + 1); if (inB[i].includes(n)) same.set(n, (same.get(n) ?? 0) + 1); } });
  // Another form, such as "Jean" for "John", is only looked for where the name itself is mostly not kept. A word that also comes without a capital is no name.
  const common = new Set(allB.flatMap((list) => list.filter((x) => !x.cap).map((x) => plain(x.w))));
  const links = learn(inA.map((a, i) => [[...new Set(a)], [...new Set(inB[i])]]).filter(([x, y]) => x.length && y.length), { floor: 0.3 });
  for (const [n, list] of links) if ((same.get(n) ?? 0) * 2 < lines.get(n)) for (const l of list) if (l.n >= 3 && !common.has(l.b) && !nameOf.has(l.b)) nameOf.set(l.b, n);
  const once = (list) => list.filter((x) => list.indexOf(x) === list.lastIndexOf(x));
  rows.forEach((v, i) => {
    const there = once(inB[i].map((w) => nameOf.get(w)).filter(Boolean)); const both = once(inA[i]).filter((n) => there.includes(n));
    const at = both.findIndex((n, k) => k && there.indexOf(both[k - 1]) > there.indexOf(n));
    if (at > 0) v.found.turned = [both[at - 1], both[at]].map((n) => names.get(n).word);
  });
}

/**
 * rows: from align(). names: what namesIn() gave for the original. weigh: how much a word tells, from align().
 * Returns Map(row -> { person, opposite, exact, number: { word, rival, sure, as }, free, turned }), with only what was found.
 * sure: the translation itself and the reading back both have the rival. as: the word of the translation for it. free: a word that lost its "not".
 */
export function watch(allRows, { names, weigh }) {
  const reading = allRows.some((r) => r.back);
  const rows = allRows.filter((r) => r.a.length && r.b.length && (r.back || !reading)).map((r) => {
    const list = low(r.a, names); const back = low(r.back ?? [], names);
    return { r, list, back, mine: watchedIn(list), target: new Set(words(r.b.join(' ')).map((x) => fold(x.w))), read: r.back && watchedIn(back), found: {} };
  });
  const stand = learnWatched(rows, weigh);
  for (const v of rows) v.there = new Set(stand.flatMap((known, id) => ([...known].some((w) => v.target.has(w)) ? [id] : [])));
  exchanged(rows, stand); turned(rows, names);
  if (reading) for (const v of rows) v.found.free = freed(v.r.a.join(' '), v.r.back.join(' '));
  return new Map(rows.map((v) => [v.r, v.found]));
}
