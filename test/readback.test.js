import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { deflateRawSync, crc32 } from 'node:zlib';
import { openZip, makeZip } from '../src/zip.js';
import { readBook, fromText, toEpub, toText } from '../src/book.js';
import { sentences, words, numbers, root } from '../src/words.js';
import { align, split, match, unit, weights } from '../src/align.js';
import { examine, nameTable, namesIn } from '../src/checks.js';
import { review, translateBook, withStore } from '../src/run.js';
import { llmEngine } from '../src/engine-llm.js';
import { patchWorker } from '../src/engine-local.js';
import { page, allowed } from '../src/page.js';

const bytes = (s) => new TextEncoder().encode(s);
// A made-up book: 60 short paragraphs built from a small stock, with an exact translation and an exact reading back.
const WHO = [['Mary', 'Mary'], ['Thomas', 'Thomas'], ['Helen', 'Helen'], ['Arthur', 'Arthur'], ['Louise', 'Louise']];
const DID = [['opened the old door', 'ouvrit la vieille porte'], ['closed the window', 'ferma la fenêtre'], ['walked to the river', 'marcha vers la rivière'], ['lost the silver key', 'perdit la clé en argent'], ['found a red letter', 'trouva une lettre rouge'], ['sold the white horse', 'vendit le cheval blanc'], ['climbed the high tower', 'monta dans la haute tour']];
const WHEN = [['in the morning', 'le matin'], ['before the storm', 'avant la tempête'], ['with great care', 'avec grand soin'], ['near the church', 'près de l’église'], ['during the winter', 'pendant l’hiver'], ['for the last time', 'pour la dernière fois']];
const THEN = [['The dog did not bark.', 'Le chien n’aboya pas.'], ['The soldiers waited three days.', 'Les soldats attendirent trois jours.'], ['Nobody saw the lamp fall.', 'Personne ne vit tomber la lampe.'], ['A cold wind came from the mountains.', 'Un vent froid venait des montagnes.']];
const THING = 'garden/jardin roof/toit candle/bougie bridge/pont hill/colline carpet/tapis mirror/miroir ladder/échelle basket/panier shirt/chemise kettle/bouilloire stable/écurie'.split(' ').map((x) => x.split('/'));
const LOOK = 'small/petit dirty/sale empty/vide broken/cassé strange/étrange'.split(' ').map((x) => x.split('/'));
function book() {
  const en = []; const fr = [];
  for (let i = 0; i < 60; i++) {
    const [w, d, t, x, n, l] = [WHO[i % 5], DID[i % 7], WHEN[i % 6], THEN[i % 4], THING[i % 12], LOOK[(i * 3 + 1) % 5]];
    en.push([`${w[0]} ${d[0]} ${t[0]}.`, x[0], `The ${n[0]} looked ${l[0]}.`]); fr.push([`${w[1]} ${d[1]} ${t[1]}.`, x[1], `Ce ${n[1]} semblait ${l[1]}.`]);
  }
  return { en: [{ title: 'One', paras: en }], fr: [{ title: 'Un', paras: fr }] };
}
const readBackOf = () => { const b = book(); const m = new Map(); b.fr[0].paras.flat().forEach((s, i) => m.set(s, b.en[0].paras.flat()[i])); return m; };
const asBook = (c) => ({ title: 'T', chapters: c.map((x) => ({ title: x.title, front: false, paras: x.paras.map((p) => p.join(' ')).filter(Boolean) })) });
/** Changes one line, reads it back as `back`, and returns the row it lands on. */
function change(i, k, fr, back) {
  const b = book(); const m = readBackOf(); const was = b.fr[0].paras[i][k]; if (fr) m.set(fr, back);
  if (fr === null) b.fr[0].paras[i].splice(k, 1); else b.fr[0].paras[i][k] = fr;
  const found = examine(align(b.en, b.fr, b.fr.map((c) => ({ paras: c.paras.map((p) => p.map((s) => m.get(s))) }))));
  return { found, was, row: found.rows.find((r) => r.a[0] === b.en[0].paras[i][k] && r.para === i), kinds: (r) => r.reasons.map((x) => x.kind) };
}

test('sentences are parted at their ends and not at titles or initials', () => {
  assert.deepEqual(sentences('Mr. Hyde ran. “Stop!” cried Dr. J. Lanyon. He did not.'), ['Mr. Hyde ran.', '“Stop!” cried Dr. J. Lanyon.', 'He did not.']);
  assert.deepEqual(sentences('« Où est-il ? » demanda-t-elle. Personne ne répondit… Le vent tomba.'), ['« Où est-il ? » demanda-t-elle.', 'Personne ne répondit…', 'Le vent tomba.']);
});
test('French small words are parted from the word they lean on', () => {
  assert.deepEqual(words('L’homme n’a qu’une clé').map((x) => x.w), ['L’', 'homme', 'n’', 'a', 'qu’', 'une', 'clé']);
  assert.deepEqual(words("She didn't take Tom's hat").map((x) => x.w), ['She', "didn't", 'take', 'Tom', 'hat']);
});
test('forms of one word share a root', () => { assert.equal(root('walked'), root('walking')); assert.equal(root('went'), root('goes')); assert.notEqual(root('left'), root('right')); });
test('numbers are read in figures and in English words', () => {
  assert.deepEqual(numbers('twenty-one men and 1,250 horses'), [21, 1250]); assert.deepEqual(numbers('two hundred and fifty'), [250]);
  assert.deepEqual(numbers('forty millions of miles'), [40e6]); assert.deepEqual(numbers('several thousand in the 19th century'), []);
  assert.deepEqual(numbers('1 250 hommes et 3.500 chevaux', false), [1250, 3500]);
});
test('a text file keeps wrapped paragraphs whole and finds chapters', () => {
  const c = fromText('A Book\n\n\nCHAPTER I\n\nIt was a dark\nnight.\n\nIl arriva.\n\nII\n\nTHE ROAD\n\nI went out.\n');
  assert.deepEqual(c.map((x) => [x.title, x.paras, x.front]), [['Before the first chapter', ['A Book'], true], ['CHAPTER I', ['It was a dark night.', 'Il arriva.'], false], ['II. THE ROAD', ['I went out.'], false]]);
});
test('part and book can start paragraphs as well as numbered headings', () => {
  const paras = ['She waited.', 'Part of her still hoped.', 'Book after book fell from the shelf.', 'Part only when ready.', 'She laughed.'];
  const heads = ['Part One', 'PART II: THE ROAD', 'Book 3', 'Partie I', 'Teil 2', 'Prologue', 'CHAPTER I',
    'Book the First', 'Book Two', 'Partie Deux', 'Livre Premier', 'Teil Eins', 'Parte Uno', 'Libro Primero', 'BOOK OF SONGS'];
  const text = ['Chapter 1', ...paras, ...heads.flatMap((h) => [h, 'Then he came.'])].join('\n\n');
  const chapters = fromText(text);
  assert.deepEqual(chapters.map((c) => c.title), ['Chapter 1', ...heads]);
  assert.deepEqual(chapters[0].paras, paras);
});
test('chapters numbered by a word, and titles that ask or quote, are headings', () => {
  const heads = ['Erstes Kapitel', 'ZWEITES KAPITEL.', 'Einundzwanzigstes Kapitel: Marleys Geist', 'Zweiter Teil', 'Première partie', 'PREMIÈRE PARTIE LA GUERRE', 'Troisième livre', 'Dernier chapitre – Le retour', 'Primera parte', 'Segundo capítulo', 'Prima parte', 'Primeira parte', 'First Part',
    'CHAPTER XI. Who Stole the Tarts?', 'Chapter 7: Run!', 'CAPITOLO XI. CHI HA RUBATO LE TORTE?', 'XXVII. “PIECES OF EIGHT”', 'II. M. Myriel', 'XLIX. THE END', 'IIII', '3. Kapitel'];
  assert.deepEqual(fromText(['A Book', ...heads.flatMap((h) => [h, 'Then he came.'])].join('\n\n')).map((c) => c.title), ['Before the first chapter', ...heads]);
});
test('words that look like Roman numerals, names and sentences are not headings', () => {
  const paras = ['IL A ÉTÉ TIRÉ DE CET OUVRAGE:', 'CIVIL WAR', 'L. Uhland.', 'C. B. Shaw', 'L. M. Alcott', 'I WON’T GO!', '3. Who killed him?', 'First part of the journey was over.', 'Second part-time job.', 'Last part. I promise.',
    'White Book', 'Part later.', 'Chapter and verse?', 'Parte di me voleva restare.', 'Ein Buch.', 'Erster Teil der Reise war geschafft.', 'Première partie de chasse.'];
  assert.deepEqual(fromText(['Chapter 1', 'She waited.', ...paras, 'Chapter 2', 'She left.'].join('\n\n')).map((c) => [c.title, c.paras]), [['Chapter 1', ['She waited.', ...paras]], ['Chapter 2', ['She left.']]]);
});
test('a chapter number on a line of its own needs no empty line after it', () => {
  const long = 'El coche partía de la extremidad del barrio de Salamanca, para\natravesar todo Madrid en dirección al de Pozas.';
  const list = ['I. The Inn 5', 'II. The Road to the Sea 19', 'III. The Ship and her Captain 31', 'IV. The Island 44'].join('\n');
  const c = fromText(`I\nThe Old Sea-dog\n\nHe came.\n\nChapter 2\n${long}\n\n12\nShe went on.\n\nCHAPTER PAGE\n${list}\n\nThe end.\n`);
  assert.deepEqual(c.map((x) => [x.title, x.paras]), [['I The Old Sea-dog', ['He came.']], ['Chapter 2', [long.replace('\n', ' '), '12 She went on.', `CHAPTER PAGE ${list.replaceAll('\n', ' ')}`, 'The end.']]]);
});
test('a Word file is read, with struck-out text left out', async () => {
  const xml = '<w:document><w:body><w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>Start</w:t></w:r></w:p><w:p w:rsidR="1"><w:r><w:t xml:space="preserve">She said </w:t></w:r><w:del><w:r><w:delText>no</w:delText></w:r></w:del><w:ins><w:r><w:t>yes &amp; left.</w:t></w:r></w:ins></w:p><w:p/></w:body></w:document>';
  const b = await readBook(makeZip([['word/document.xml', xml]]), 'my book.docx');
  assert.equal(b.title, 'my book'); assert.deepEqual(b.chapters, [{ title: 'Start', paras: ['She said yes & left.'], front: false }]);
});
test('a deleted paragraph mark in a Word file takes no kept text with it', async () => {
  const p = (text, mark = '') => `<w:p>${mark}<w:r><w:t>${text}</w:t></w:r></w:p>`;
  const mark = '<w:pPr><w:rPr><w:del w:id="1" w:author="A"/></w:rPr></w:pPr>';
  const struck = '<w:p><w:r><w:t>Third.</w:t></w:r><w:del w:id="2"><w:r><w:delText> Gone.</w:delText></w:r></w:del></w:p>';
  const xml = `<w:document><w:body>${p('First.', mark)}${p('Second.')}${struck}${p('Fourth.')}</w:body></w:document>`;
  const b = await readBook(makeZip([['word/document.xml', xml]]), 'book.docx');
  assert.deepEqual(b.chapters[0].paras, ['First. Second.', 'Third.', 'Fourth.']); // without its end, the first goes on in the second
});
test('an OpenDocument file keeps visible paragraphs and skips deletions, notes and comments', async () => {
  const xml = '<office:text><text:tracked-changes><text:deletion><text:p>Deleted</text:p></text:deletion></text:tracked-changes>' +
    '<text:p text:style-name="Empty"/><text:h text:outline-level="2">Start</text:h>' +
    '<text:p>She<text:s/>said<text:note><text:note-body><text:p>Footnote</text:p></text:note-body></text:note> yes.</text:p>' +
    '<text:p>He<text:tab/>left<office:annotation><text:p>Comment</text:p></office:annotation><text:line-break/>&amp; <text:span>returned.</text:span></text:p></office:text>';
  const b = await readBook(makeZip([['content.xml', xml]]), 'book.odt');
  assert.deepEqual(b.chapters, [{ title: 'Start', paras: ['She said yes.', 'He left & returned.'], front: false }]);
});
test('an e-book written here reads back the same', async () => {
  const b = { title: 'Élan & co', chapters: [{ title: 'Un', paras: ['« Oui », dit-elle.', '1 < 2'], front: false }, { title: 'Deux', paras: ['Fin.'], front: false }] };
  assert.deepEqual(await readBook(toEpub(b, 'fr'), 'x.epub'), b); assert.match(toText(b), /# Deux\n\nFin\./);
});
test('packed zip files open, and damaged or strange ones say so', async () => {
  const data = bytes('hello '.repeat(50)); const packed = deflateRawSync(data); const z = Buffer.from(makeZip([['a.txt', 'x'.repeat(packed.length)]]));
  const at = z.indexOf('xxx'); packed.copy(z, at); const dir = z.indexOf(Buffer.from([0x50, 0x4b, 1, 2])); z.writeUInt16LE(8, 8); z.writeUInt16LE(8, dir + 10); z.writeUInt32LE(crc32(data), dir + 16);
  assert.equal(await openZip(new Uint8Array(z)).text('a.txt'), 'hello '.repeat(50));
  assert.throws(() => openZip(bytes('not a zip at all, sorry about that')), /damaged/); await assert.rejects(readBook(bytes('x'), 'book.pdf'), /cannot be read yet/);
});
test('a true translation is matched line for line, with and without a reading back', () => {
  const b = book(); const m = readBackOf(); const back = b.fr.map((c) => ({ paras: c.paras.map((p) => p.map((s) => m.get(s))) }));
  for (const r of [align(b.en, b.fr, back), align(b.en, b.fr)]) { assert.equal(r.rows.length, 180); assert.ok(r.rows.every((x) => x.a.length === 1 && x.b.length === 1)); }
  assert.ok(examine(align(b.en, b.fr, back)).rows.every((r) => r.chance < 0.1));
});
test('chapters are matched by what they say, even when both books have as many', () => {
  // Four chapters of Jane Eyre. The translation gets a preface and loses the last chapter, so the counts stay equal.
  const { rows } = JSON.parse(readFileSync(new URL('../web/example.json', import.meta.url), 'utf8'));
  const chapters = (field) => [0, 1, 2, 3].map((c) => {
    const paras = []; for (const r of rows) if (r.c === c && r.p < 12 && r[field]) (paras[r.p] ??= []).push(r[field]);
    return { paras: paras.filter(Boolean) };
  });
  const preface = (...lines) => ({ paras: lines.map((l) => [l]) });
  const target = [preface('Cette traduction nouvelle paraît pour la première fois.', 'Le traducteur remercie son éditeur.'), ...chapters('b').slice(0, 3)];
  const back = [preface('This new translation appears for the first time.', 'The translator thanks his publisher.'), ...chapters('k').slice(0, 3)];
  for (const r of [align(chapters('a'), target, back), align(chapters('a'), target)]) {
    assert.deepEqual(r.chapters.map(({ a, b }) => [a, b]), [[[], [0]], [[0], [1]], [[1], [2]], [[2], [3]], [[3], []]]);
  }
});
test('chapters keep their places when the two books share no letters', () => {
  const b = book(); const cyrillic = (s) => s.replace(/[a-z]/gi, (c) => String.fromCharCode(0x430 + c.toLowerCase().charCodeAt(0) - 97)).replace(/[éèêîœà’]/g, 'я');
  const thirds = (paras) => [0, 20, 40].map((at) => ({ title: '', paras: paras.slice(at, at + 20) }));
  const r = align(thirds(b.en[0].paras), thirds(b.fr[0].paras.map((p) => p.map(cyrillic))));
  assert.deepEqual(r.chapters.map(({ a, b: to }) => [a, to]), [[[0], [0]], [[1], [1]], [[2], [2]]]);
});
test('a word that JavaScript also uses is a word like any other', async () => {
  const book = (line) => ({ title: 'T', chapters: [{ title: 'A', front: false, paras: [line, ...Array.from({ length: 8 }, (_, i) => `Mary saw house number ${i + 3} by the river.`)] }] });
  const r = await review(book('The constructor of the bridge had two sons.'), book('El constructor del puente tenía 2 hijos.'), { from: 'en', to: 'es' });
  assert.equal(r.rows.length, 9); assert.equal(typeof root('constructor'), 'string'); assert.deepEqual(numbers('two constructor hats, constructor three'), [2, 3]);
  const word = await readBook(makeZip([['word/document.xml', '<w:p><w:r><w:t>The &constructor; came.</w:t></w:r></w:p>']]), 'a.docx'); assert.deepEqual(word.chapters[0].paras, ['The &constructor; came.']);
});
test('the fast comparison gives what comparing word by word gives', () => {
  const b = book(); const back = readBackOf(); b.fr[0].paras.splice(40, 2); b.fr[0].paras[9].reverse(); b.en[0].paras.splice(20, 1);
  // Four lines made into one, on each side once, is the widest join there is.
  const join = (list, at) => list.toSpliced(at, 4, list.slice(at, at + 4).join(' ')); const ratio = 1.1;
  const A = join(b.en[0].paras.flat(), 20).map((s) => unit(s)); const lines = b.fr[0].paras.flat(); const plain = join(lines, 100); back.set(plain[100], lines.slice(100, 104).map((s) => back.get(s)).join(' '));
  const has = (units, field, r) => units.some((u) => u[field].has(r)); const linked = (links, r, units) => links?.get(r)?.some((l) => has(units, 'roots', l.b));
  const share = (units, field, met, weigh) => { const all = units.flatMap((u) => [...u[field]]); const sum = (list) => list.reduce((n, r) => n + weigh(r), 0); return sum(all.filter(met)) / sum(all); };
  for (const read of [true, false]) {
    const B = plain.map((s) => unit(s, read ? back.get(s) : undefined)); const know = { wa: weights(A), wb: weights(B), wna: weights(A, 'near'), wnb: weights(B, 'near') };
    for (const learned of [false, true]) {
      if (learned) { const { links, backLinks } = align(b.en, b.fr); know.ab = links; know.ba = backLinks; }
      const beads = match(A, B, know, ratio); const joins = new Set();
      for (const { a, b: to, like } of beads) {
        if (!a.length || !to.length) continue;
        const x = a.map((i) => A[i]); const y = to.map((i) => B[i]); joins.add(`${x.length}-${y.length}`);
        const near = (units) => (r) => has(units, 'near', r.slice(0, 4));
        const [there, here] = read ? [share(x, 'roots', (r) => has(y, 'backRoots', r) || linked(know.ab, r, y), know.wa), share(y, 'backRoots', (r) => has(x, 'roots', r), know.wa)]
          : learned ? [share(x, 'roots', (r) => near(y)(r) || linked(know.ab, r, y), know.wa), share(y, 'roots', (r) => near(x)(r) || linked(know.ba, r, x), know.wb)]
            : [share(x, 'near', near(y), know.wna), share(y, 'near', near(x), know.wnb)];
        assert.ok(Math.abs(like - (there + here) / 2) < 1e-6, `${read} ${learned} ${a} ${to}: ${like}, not ${(there + here) / 2}`);
      }
      assert.ok(beads.length > 150); if (read || learned) assert.ok(joins.has('4-1') && joins.has('1-4'), [...joins].join(' '));
    }
  }
});
test('the book itself teaches which words belong together', () => { const b = book(); const { links } = align(b.en, b.fr); assert.equal(links.get(root('garden'))[0].b, root('jardin')); assert.equal(links.get(root('mirror'))[0].b, root('miroir')); });
test('a sentence left out is found', () => { const { found, row, kinds } = change(20, 1, null); assert.deepEqual(row.b, []); assert.deepEqual(kinds(row), ['missing']); assert.ok(found.rows.every((r) => r === row || r.chance < row.chance), 'no right line looks as doubtful'); });
test('a short sentence left out stays on the list when a model has read the rest', async () => {
  const b = book(); const source = asBook(b.en); b.fr[0].paras[20].splice(1, 1); const judge = { name: 'm', judge: async (pairs) => ({ problems: pairs.map(() => null), unread: [] }) };
  const r = await review(source, asBook(b.fr), { from: 'en', to: 'fr', engine: fake(), judge }); assert.deepEqual(r.list.map((s) => r.rows[s.rows[0]].a), [b.en[0].paras[20][1]]); assert.equal(r.list[0].side, 'missing');
});
test('a paragraph left out is found', () => { const b = book(); b.fr[0].paras.splice(30, 1); const r = examine(align(b.en, b.fr)).rows.filter((x) => !x.b.length); assert.equal(r.length, 3); assert.ok(r.every((x) => x.para === 30 && x.whole)); });
test('a sentence that was put in is found', () => { const b = book(); b.fr[0].paras[12].push('Un éléphant vert dansait sur le toit du musée.'); const r = examine(align(b.en, b.fr)).rows.filter((x) => !x.a.length); assert.equal(r.length, 1); assert.match(r[0].b[0], /éléphant/); });
test('a changed name, number, "not" and opposite are named in plain words', () => {
  const b = book().fr[0].paras; const has = (r, k) => r.reasons.find((x) => x.kind === k)?.say;
  const swapped = book(); swapped.en[0].paras.push(['We saw Helen and Mary.'], ['Then Helen met Mary.']); swapped.fr[0].paras.push(['Nous vîmes Helen et Mary.'], ['Puis Helen rencontra Mary.']); swapped.fr[0].paras[10][0] = b[10][0].replace('Mary', 'Helen');
  assert.match(has(examine(align(swapped.en, swapped.fr)).rows.find((r) => r.para === 10), 'name'), /“Mary”.*“Helen”/);
  assert.match(has(change(9, 1, 'Les soldats attendirent huit jours.', 'The soldiers waited eight days.').row, 'number'), /has 3\..*has 8\./);
  assert.match(has(change(8, 1, 'Le chien aboya.', 'The dog barked.').row, 'not'), /“not”/);
  assert.match(has(change(7, 0, 'Helen ferma la vieille porte avant la tempête.', 'Helen closed the old door before the storm.').row, 'opposite'), /“opened”.*“closed”/);
});
test('a line left in the first language is found', () => { const { found } = change(15, 1, 'A cold wind came from the mountains.', 'A cold wind came from the mountains.'); const r = found.rows.find((x) => x.b[0] === 'A cold wind came from the mountains.'); assert.equal(r.reasons[0].kind, 'untranslated'); });
test('a wrong word shows in the marks', () => { const { row } = change(6, 2, 'Ce chapeau semblait cassé.', 'The hat looked broken.'); assert.ok(row.lost.includes('mirror')); assert.ok(row.extra.includes('hat')); });
test('the word list is checked', () => { const b = book(); const f = examine(align(b.en, b.fr), { glossary: [{ from: 'tower', to: 'donjon' }] }); assert.ok(f.rows.filter((r) => /tower/.test(r.a[0])).every((r) => r.reasons.some((x) => x.kind === 'term'))); });
test('names are listed with every form they take', () => {
  const b = book(); b.fr[0].paras[4][0] = b.fr[0].paras[4][0].replace('Louise', 'Louisa'); b.en[0].paras.push(['We saw Louise and Mary.'], ['Then Louise met Mary.']); b.fr[0].paras.push(['Nous vîmes Louise et Mary.'], ['Puis Louise rencontra Mary.']);
  assert.ok(namesIn(b.en[0].paras.flat()).has('louise')); const t = nameTable(align(b.en, b.fr)).find((x) => x.word === 'Louise'); assert.equal(t.lines, 14); assert.deepEqual(t.forms.map(([w]) => w), ['Louise', 'louisa']);
});

test('in German a common noun is no name, though it has a capital', () => {
  const lines = ['Gestern kam Johanna spät in die Stadt.', 'Da stand Johanna vor der Tür.', 'Die Tür war zu, und Johanna sah durch das Fenster.', 'Er öffnete die Tür und das Fenster.', 'Dann ging Johanna durch die Tür in die Stadt.'];
  assert.deepEqual([...namesIn(lines, 'de').keys()], ['johanna']); assert.ok(namesIn(lines).has('tur'));
  // A word that comes only twice is not enough to tell.
  assert.equal(namesIn(['Dort lag Silber.', 'Er nahm Silber mit.'], 'de').size, 0);
});

const fake = (over = {}) => { const m = readBackOf(); return { name: 'fake', translate: async (t) => t.map((x) => m.get(x) ?? x), ...over }; };
test('the whole check gives a list, and lines missing in a row are one spot', async () => {
  const b = book(); const t = asBook(b.fr); t.chapters[0].paras.splice(20, 3); const r = await review(asBook(b.en), t, { from: 'en', to: 'fr', engine: fake() });
  assert.equal(r.about.lines, 180); assert.equal(r.list[0].side, 'missing'); assert.equal(r.list[0].rows.length, 9); assert.equal(r.list.filter((s) => s.side === 'missing').length, 1);
});
test('what a model finds comes first, and a line it gave no answer for is said so', async () => {
  const b = book(); const judge = { name: 'm', judge: async (pairs) => ({ problems: pairs.map((_, i) => (i === 50 ? 'It says hat, not horse.' : null)), unread: [3] }) };
  const r = await review(asBook(b.en), asBook(b.fr), { from: 'en', to: 'fr', engine: fake(), judge });
  assert.deepEqual(r.list.map((s) => r.rows[s.rows[0]].why[0]), ['It says hat, not horse.', 'The AI model gave no answer for this line.']); assert.equal(r.about.judged, 179); assert.equal(r.about.unread, 1);
});
test('everything a model finds is listed, and takes no room from lines that are missing', async () => {
  const b = book(); const t = asBook(b.fr); t.chapters[0].paras.splice(20, 1);
  const judge = { name: 'm', judge: async (pairs) => ({ problems: pairs.map((_, i) => (i % 3 ? null : `Problem ${i}`)), unread: [] }) };
  const r = await review(asBook(b.en), t, { from: 'en', to: 'fr', engine: fake(), judge });
  const found = r.rows.filter((x) => x.why[0]?.startsWith('Problem')).length;
  assert.equal(found, 59);
  assert.equal(r.list.filter((s) => r.rows[s.rows[0]].why[0].startsWith('Problem')).length, found);
  assert.ok(r.list.some((s) => s.side === 'missing'));
});
test('a line that breaks the word list is always on the list, with its reason', async () => {
  const b = book(); const glossary = [{ from: 'tower', to: 'donjon' }];
  const r = await review(asBook(b.en), asBook(b.fr), { from: 'en', to: 'fr', engine: fake(), glossary });
  const broken = r.rows.flatMap((x, i) => (/tower/.test(x.a) ? [i] : []));
  assert.equal(broken.length, 8);
  for (const i of broken) assert.ok(r.list.some((s) => s.rows.includes(i)) && r.rows[i].why.some((w) => /by your word list/.test(w)));
});
test('a line that could not be read back is counted, and is not called wrong', async () => {
  const b = book(); const m = readBackOf(); const lost = new Set(b.fr[0].paras.slice(10, 20).flat());
  const engine = fake({ translate: async (lines) => lines.map((x) => (lost.has(x) ? '' : m.get(x))) });
  const r = await review(asBook(b.en), asBook(b.fr), { from: 'en', to: 'fr', engine });
  const blind = r.rows.filter((x) => lost.has(x.b));
  assert.equal(r.about.notReadBack, blind.length); assert.ok(blind.length >= 30);
  assert.ok(blind.every((x) => x.why.length === 1 && /could not be read back/.test(x.why[0])));
  assert.deepEqual(r.list, []);
  const silent = await review(asBook(b.en), asBook(b.fr), { from: 'en', to: 'fr', engine: fake({ translate: async (lines) => lines.map(() => '') }) });
  assert.equal(silent.about.notReadBack, 180);
  assert.equal((await review(asBook(b.en), asBook(b.fr), { from: 'en', to: 'fr', engine: fake() })).about.notReadBack, 0);
});
test('a wrong name is still found in a line that could not be read back', async () => {
  const b = book(); const m = readBackOf();
  for (const [en, fr] of [['We saw Helen and Mary.', 'Nous vîmes Helen et Mary.'], ['Then Helen met Mary.', 'Puis Helen rencontra Mary.']]) { b.en[0].paras.push([en]); b.fr[0].paras.push([fr]); m.set(fr, en); }
  b.fr[0].paras[20][0] = b.fr[0].paras[20][0].replace('Mary', 'Helen');
  const engine = fake({ translate: async (lines) => lines.map((x) => m.get(x) ?? '') });
  const r = await review(asBook(b.en), asBook(b.fr), { from: 'en', to: 'fr', engine });
  assert.equal(r.about.notReadBack, 1);
  assert.match(r.rows[r.list[0].rows[0]].why[0], /“Mary”.*“Helen”/);
});
test('cancelling a check stops at the current store batch', async () => {
  const stop = new AbortController(); const sizes = [];
  const texts = Array.from({ length: 801 }, (_, i) => String(i));
  const work = async (part) => { sizes.push(part.length); stop.abort(); return part; };
  await assert.rejects(withStore(texts, new Map(), 't', work, stop.signal), { name: 'AbortError' });
  assert.deepEqual(sizes, [400]);
});

test('both translation directions pass on cancellation and skip matching after the last batch', async () => {
  const b = book(); const source = asBook(b.en); const target = asBook(b.fr);
  for (const translate of [true, false]) {
    const stop = new AbortController(); const steps = [];
    const engine = fake({ translate: async (lines, { signal }) => {
      assert.equal(signal, stop.signal);
      stop.abort();
      return lines;
    } });
    const options = { from: 'en', to: 'fr', engine, signal: stop.signal, onProgress: (step) => steps.push(step) };
    await assert.rejects(translate ? translateBook(source, options) : review(source, target, options), { name: 'AbortError' });
    assert.ok(!steps.includes('Matching'));
  }
});

test('matching reports each chapter on each pass without changing the report', async () => {
  const text = (first, last) => ({ title: 'Story', chapters: [
    { title: 'One', paras: [first] }, { title: 'Two', paras: [last] },
  ] });
  const a = text('Ana crossed the road.', 'Luis stayed home.');
  const b = text('Ana traverse la rue.', 'Luis reste chez lui.');
  const steps = [];
  const options = { from: 'en', to: 'fr' };
  const result = await review(a, b, { ...options, onProgress: (...step) => steps.push(step) });
  assert.deepEqual(result, await review(a, b, options));
  assert.deepEqual(steps, [['Matching', 0, 1], ...[1, 2, 3].flatMap((pass) =>
    [1, 2].map((chapter) => [`Matching (pass ${pass} of 3)`, chapter, 2]))]);
});

test('finished lines are not translated twice', async () => { const store = new Map(); let n = 0; const work = async (p) => { n += p.length; return p.map((x) => x.toUpperCase()); }; await withStore(['a', 'b', 'a'], store, 't', work); assert.deepEqual(await withStore(['b', 'c'], store, 't', work), ['B', 'C']); assert.equal(n, 3); });

/** A stand-in for a provider's server. `answer` gets the numbered lines. */
function server(answer, seen = []) {
  return async (url, { headers, body }) => { const b = JSON.parse(body); seen.push({ url, headers, b }); const text = b.messages.at(-1).content; const lines = [...text.matchAll(/^\[(\d+)\] ([\s\S]*?)(?=\n\n\[\d+\] |$(?![\s\S]))/gm)].map((m) => ({ id: Number(m[1]), text: m[2] })); const r = answer(lines, seen.length, b); return new Response(typeof r === 'number' ? 'busy' : JSON.stringify(r), { status: typeof r === 'number' ? r : 200 }); };
}
const claude = (lines, stop = 'end_turn') => ({ stop_reason: stop, content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: JSON.stringify({ lines }) }], usage: { input_tokens: 10, output_tokens: 5 } });
test('Anthropic: a dropped line is asked for again, and a busy server is tried again', async () => {
  const seen = []; const e = llmEngine({ key: 'k', pause: 1, fetcher: server((l, n) => (n === 1 ? 529 : claude(l.filter((x) => n !== 2 || x.id !== 2).map((x) => ({ id: x.id, text: `<${x.text}>` })))), seen) });
  assert.deepEqual(await e.translate(['a', 'b', 'c'], { from: 'fr', to: 'en' }), ['<a>', '<b>', '<c>']); assert.equal(seen.length, 3);
  assert.equal(seen[0].headers['x-api-key'], 'k'); assert.equal(seen[0].b.model, 'claude-opus-5-5'); assert.equal(seen[0].b.fallbacks, 'default');
  assert.equal(seen[0].b.output_config.format.type, 'json_schema'); assert.deepEqual(e.used, [20, 10]); assert.ok(!JSON.stringify(seen[0].b).includes('"k"'));
});
test('a line that never comes back stays empty, so the check reports it as missing', async () => { const e = llmEngine({ key: 'k', pause: 1, fetcher: server((l) => claude(l.filter((x) => x.text !== 'b').map((x) => ({ id: x.id, text: 'ok' })))) }); assert.deepEqual(await e.translate(['a', 'b'], { from: 'fr', to: 'en' }), ['ok', '']); });
test('a model that declines or is cut off is not taken for "no mistakes"', async () => {
  const e = llmEngine({ key: 'k', pause: 1, fetcher: server(() => claude([], 'refusal')) }); const r = await e.judge([['a', 'b'], ['c', 'd']], { from: 'en', to: 'fr' }); assert.deepEqual(r.unread.sort(), [0, 1]);
  const ok = llmEngine({ key: 'k', pause: 1, fetcher: server(() => claude([{ id: 2, problem: 'wrong' }])) }); assert.deepEqual(await ok.judge([['a', 'b'], ['c', 'd']], { from: 'en', to: 'fr' }), { problems: [null, 'wrong'], unread: [] });
});
test('other providers work through the common form, and a bad key is said plainly', async () => {
  const seen = []; const e = llmEngine({ provider: 'compatible', base: 'http://localhost:1/v1/', model: 'm', key: '', pause: 1, fetcher: server((l) => ({ choices: [{ finish_reason: 'stop', message: { content: `\`\`\`json\n${JSON.stringify({ lines: l.map((x) => ({ id: x.id, text: 'x' })) })}\n\`\`\`` } }] }), seen) });
  assert.deepEqual(await e.translate(['a'], { from: 'fr', to: 'en' }), ['x']); assert.equal(seen[0].url, 'http://localhost:1/v1/chat/completions');
  await assert.rejects(llmEngine({ key: 'bad', pause: 1, fetcher: server(() => 401) }).translate(['a'], { from: 'fr', to: 'en' }), /key was not accepted/); assert.throws(() => llmEngine({}), /ANTHROPIC_API_KEY/);
});
test('the local worker reads the WASM file using a native path', () => {
  const source = 'const buffer = await readFile(url.pathname);';
  assert.equal(patchWorker(source), "const buffer = await readFile(require('node:url').fileURLToPath(url));");
  assert.throws(() => patchWorker('const buffer = await readFile(path);'), /expected file read/);
});

test('translating keeps chapters and uses the word list', async () => {
  const src = { title: 'T', chapters: [{ title: 'A', paras: ['We saw Mary.', 'Then Mary left.'], front: false }] }; const seen = [];
  const engine = llmEngine({ key: 'k', pause: 1, fetcher: server((l) => claude(l.map((x) => ({ id: x.id, text: x.text === 'Mary' ? 'Marie' : `fr:${x.text}` }))), seen) });
  const r = await translateBook(src, { engine, from: 'en', to: 'fr' }); assert.deepEqual(r.glossary, [{ from: 'Mary', to: 'Marie' }]); assert.deepEqual(r.book.chapters[0], { title: 'fr:A', paras: ['fr:We saw Mary.', 'fr:Then Mary left.'], front: false }); assert.match(seen.at(-1).b.messages[0].content, /Mary = Marie/);
});
test('text from a book cannot run as code in the report', () => { const html = page({ data: { x: '</script><script>alert(1)</script>' } }); assert.ok(!html.includes('</script><script>alert(1)')); assert.equal((html.match(/<\/script>/g) ?? []).length, 2); });
test('the bundled page script compiles for example and data pages', () => {
  for (const options of [{ example: { title: 'Example' } }, { data: { title: 'Saved report' } }]) {
    const html = page(options);
    const script = html.match(/<script>([\s\S]*?)<\/script>/)?.[1];
    assert.ok(script);
    assert.doesNotThrow(() => new vm.Script(script));
  }
});
test('the page on this computer answers only this computer, by either of its names', () => {
  assert.ok(allowed({ host: '127.0.0.1:8080' }, 8080));
  assert.ok(allowed({ host: 'localhost:8080', origin: 'http://localhost:8080' }, 8080));
  assert.ok(!allowed({ host: 'evil.test:8080' }, 8080));
  assert.ok(!allowed({ host: 'localhost:8080', origin: 'http://evil.test' }, 8080));
  assert.ok(!allowed({ host: 'localhost:8081' }, 8080));
});
test('the page can reach only its own origin and start only blob workers', () => {
  const policy = page().match(/Content-Security-Policy" content="([^"]+)"/)[1];
  assert.equal(policy, "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; worker-src blob:; connect-src 'self'; form-action 'none'; base-uri 'none'");
});
