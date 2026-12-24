// Measures the checks: puts known mistakes into a French translation of an English book, and counts how many are found.
//   node scripts/measure.js book.txt traduction.txt [mistakes of each kind] [seed] [plain]
// "plain" leaves the reading back out. A whole novel takes about ten minutes the first time.
import { readFileSync } from 'node:fs';
import { readBook } from '../src/book.js';
import { split, align } from '../src/align.js';
import { examine, namesIn } from '../src/checks.js';
import { sentences } from '../src/words.js';
import { localEngine } from '../src/engine-local.js';
import { LIST } from '../src/run.js';
import { plant } from './plant.js';

const [fileA, fileB, per = '12', seed = '1', mode] = process.argv.slice(2);
if (!fileB) { console.error('Give an English book and its French translation.'); process.exit(1); }
const load = async (f) => split({ chapters: (await readBook(readFileSync(f), f)).chapters.filter((c) => !c.front && c.paras.length > 3) });
const source = await load(fileA); const target = await load(fileB);
const engine = mode === 'plain' ? null : await localEngine({ say: (t) => console.error(t) });
const known = new Map();
async function readBack(book) {
  if (!engine) return undefined;
  const need = [...new Set(book.flatMap((c) => c.paras.flat()).filter((s) => !known.has(s)))];
  (await engine.translate(need, { from: 'fr', to: 'en' })).forEach((t, i) => known.set(need[i], t));
  return book.map((c) => ({ paras: c.paras.map((p) => p.map((s) => known.get(s))) }));
}
const clean = align(source, target, await readBack(target)); const originalOf = new Map(clean.rows.flatMap((r) => r.b.map((b) => [b, r.a])));
const names = [...namesIn(source.flatMap((c) => c.paras.flat())).values()].filter((n) => n.times >= 4 && !n.word.includes('-') && !/^(I|Mr|Mrs|Miss|Sir|God|English|French|London)$/i.test(n.word)).map((n) => n.word);
const nouns = 'table porte maison cheval route fenêtre main tête lumière chapeau rivière arbre jardin voiture montagne livre lettre pierre robe chaise feu pain bras visage chambre ville champ mur bouche épaule'.split(' ');
const { book, planted } = plant(target, { seed: Number(seed), per: Number(per), names, nouns, outside: target.flatMap((c) => c.paras.flat()).filter((s) => s.length > 40 && s.length < 140), sourceOf: (i, j, k) => originalOf.get(target[i].paras[j][k])?.join(' ') });
const spoiled = book.map((c) => ({ ...c, paras: c.paras.map((p) => p.flatMap(sentences)) }));
const { rows } = examine(align(source, spoiled, await readBack(spoiled))); await engine?.close();
const top = new Set([...rows].sort((x, y) => y.chance - x.chance).slice(0, Math.round(rows.length * LIST.share)));
const score = new Map(); const theirs = new Set();
for (const p of planted) {
  const parts = sentences(p.now); const lost = new Set(sentences(p.was).concat(p.was).flatMap((s) => originalOf.get(s) ?? []));
  const hit = rows.filter((r) => Math.abs(r.chapter - p.chapter) < 2 && (r.b.some((b) => parts.includes(b)) || (!p.now || p.kind.startsWith('half')) && r.a.some((a) => lost.has(a)))); hit.forEach((r) => theirs.add(r));
  const s = score.get(p.kind) ?? [0, 0]; s[0] += hit.some((r) => top.has(r)); s[1]++; score.set(p.kind, s);
}
for (const [k, [n, all]] of score) console.log(`${k.padEnd(26)} ${n} of ${all}`);
const sum = [...score.values()].reduce((x, y) => [x[0] + y[0], x[1] + y[1]], [0, 0]);
console.log(`\nFound ${sum[0]} of ${sum[1]} by checking ${top.size} of ${rows.length} lines. ${[...top].filter((r) => !theirs.has(r)).length} of those lines had no mistake put in.`);
