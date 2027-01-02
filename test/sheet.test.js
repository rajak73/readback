import test from 'node:test';
import assert from 'node:assert/strict';
import { fromCsv, sheetOf, sheetFile, readSheet } from '../src/sheet.js';
import { toXlsx, fromXlsx } from '../src/workbook.js';
import { makeZip, openZip } from '../src/zip.js';

const row = (p, a, b, k = '') => ({ c: 0, p, a, b, k, why: ['Why.'] });
const data = {
  about: { title: 'A book', from: 'en', to: 'fr', lines: 5 }, chapters: ['One'],
  rows: [row(0, 'The door was “open”.', 'La porte était ouverte.'), row(1, 'He ran, and fell.', 'Elle courut, et tomba.'), row(2, 'It rained.', 'Il pleuvait.'), row(3, 'One more.', ''), row(4, 'And another.', '')],
  // The most doubtful place comes first here, and the sheet has to keep the order of the book.
  list: [{ rows: [3, 4], grade: 'strong' }, { rows: [1], grade: 'moderate' }, { rows: [0], grade: 'weak' }],
};
const utf8 = (text) => new TextEncoder().encode(text);
const LOOKS = { name: 'Lines to check', open: ['Right? (yes or no)', 'Better wording', 'Comment'], choose: 'Right? (yes or no)' };
const bytesOf = (rows) => toXlsx(rows, LOOKS);
const csvOf = (rows, mark = ',') => rows.map((r) => r.map((c) => `"${String(c).replaceAll('"', '""')}"`).join(mark)).join('\r\n');
const part = (bytes, name) => openZip(bytes).text(name);
/** A sheet with some cells written over: { 'line:column': text }. */
const filled = (cells, sheet = sheetOf(data, [])) => { for (const [at, text] of Object.entries(cells)) { const [line, name] = at.split(':'); sheet.find((r) => r[0] === Number(line))[sheet[0].findIndex((h) => h.startsWith(name))] = text; } return sheet; };

test('a saved review can be loaded again, with every mark and note', async () => {
  const reviews = [{ mark: 'fix', better: '- Encore une.\nEt une autre.', comment: '=two lines, "left out"' }, { mark: 'ok' }, { comment: 'Ask Marie; she knows.' }];
  const sheet = sheetOf(data, reviews); assert.deepEqual(sheet.slice(1).map((r) => r[0]), [1, 2, 4, 5]);
  const read = await readSheet(sheetFile(data, reviews), data); const plain = JSON.parse(JSON.stringify(read.reviews));
  assert.deepEqual(plain, { 0: { ...reviews[0] }, 1: { mark: 'ok', better: '', comment: '' }, 2: { better: '', comment: 'Ask Marie; she knows.' } });
  assert.equal(read.answered, 2); assert.equal(read.other, 0);
});
test('the sheet for a reader leaves out the places marked as fine', () => {
  assert.deepEqual(sheetOf(data, [{ mark: 'ok' }, {}, { mark: 'fix' }], { all: false }).slice(1).map((r) => r[0]), [1, 2]);
});
test('a sheet is read however a spreadsheet program has saved it', async () => {
  const sheet = filled({ '1:Right': 'OUI', '2:Right': 'non', '2:Better': 'Il courut, et tomba. Où ça ?', '4:Right': 'yes' }); const good = { 1: { mark: 'fix', better: 'Il courut, et tomba. Où ça ?', comment: '' }, 2: { mark: 'ok', better: '', comment: '' } };
  const csv = csvOf(sheet); const semicolons = csvOf(sheet, ';').replaceAll('\r\n', '\n'); const tabs = sheet.map((r) => r.join('\t')).join('\r\n');
  const wide = (text) => { const out = new Uint8Array(text.length * 2 + 2); out.set([0xff, 0xfe]); [...text].forEach((c, i) => { out[i * 2 + 2] = c.charCodeAt(0) & 255; out[i * 2 + 3] = c.charCodeAt(0) >> 8; }); return out; };
  const windows = Uint8Array.from(csv, (c) => ({ '“': 0x93, '”': 0x94 })[c] ?? c.charCodeAt(0)); const mac = Uint8Array.from(csv, (c) => ({ '“': 0xd2, '”': 0xd3, é: 0x8e, ù: 0x9d, ç: 0x8d })[c] ?? c.charCodeAt(0));
  for (const [name, bytes] of Object.entries({ workbook: bytesOf(sheet), plain: utf8(csv), marked: utf8(`\ufeff${csv}`), semicolons: utf8(semicolons), tabs: utf8(tabs), wide: wide(tabs), windows, mac })) { const { reviews, other } = await readSheet(bytes, data); assert.equal(other, 0, name); assert.deepEqual(reviews[1], good[1], name); assert.deepEqual(reviews[2], good[2], name); }
});
test('what a reader writes in an unexpected place is not lost', async () => {
  const { reviews, answered } = await readSheet(bytesOf(filled({ '1:Right': 'perhaps', '1:Comment': 'See page 3.', '2:Translation': 'Il courut, et tomba.', '4:Better': 'Encore une.' })), data);
  assert.deepEqual(reviews[2], { mark: undefined, better: '', comment: 'perhaps\nSee page 3.' });
  assert.deepEqual(reviews[1], { mark: 'fix', better: 'Il courut, et tomba.', comment: '' }); assert.equal(reviews[0].mark, 'fix'); assert.equal(answered, 2);
});
test('two lines of one place count as fine only when both are', async () => {
  const of = async (cells) => (await readSheet(bytesOf(filled(cells)), data)).reviews[0]?.mark;
  assert.equal(await of({ '4:Right': 'yes', '5:Right': 'yes' }), 'ok'); assert.equal(await of({ '4:Right': 'yes', '5:Right': 'no' }), 'fix'); assert.equal(await of({ '4:Right': 'yes' }), undefined);
});
test('a sheet that does not fit is refused, in words that help', async () => {
  const refused = (bytes, why, of = data) => assert.rejects(readSheet(bytes, of), why);
  await refused(utf8('Name,Price\nTea,3'), /not a sheet from a Readback report: it has no column “Line”/); await refused(toXlsx([['Name', 'Price'], ['Tea', 3]], { ...LOOKS, choose: 'Price' }), /it has no column “Line”/);
  await refused(utf8(''), /not a sheet/); await refused(bytesOf(sheetOf(data, []).slice(0, 1)), /no lines in it/);
  await refused(makeZip([['mimetype', 'application/vnd.oasis.opendocument.spreadsheet'], ['content.xml', '<a/>']]), /save it as \.xlsx or \.csv/); await refused(new Uint8Array([0x50, 0x4b, 3, 4]), /damaged/); await refused(new Uint8Array([0xd0, 0xcf, 0x11, 0xe0]), /without a password/);
  const other = { ...data, rows: data.rows.map((r) => ({ ...r, a: `Not ${r.a}` })) }; await refused(bytesOf(sheetOf(data, [])), /another book/, other);
  const russian = { ...data, rows: data.rows.map((r) => ({ ...r, a: '- Он вошёл.' })) }; const rain = { ...data, rows: data.rows.map((r) => ({ ...r, a: 'Шёл дождь.' })) }; await refused(bytesOf(sheetOf(russian, [])), /another book/, rain);
  const sheet = filled({ '2:Right': 'no' }, sheetOf(russian, [])); for (const bytes of [bytesOf(sheet), utf8(csvOf(sheet).replaceAll('"-', `"'-`))]) assert.equal((await readSheet(bytes, russian)).other, 0);
  // One line of another book among good ones is counted, and does no harm.
  const mixed = await readSheet(bytesOf(filled({ '1:Original': 'Something else.', '2:Right': 'no' })), data); assert.equal(mixed.other, 1); assert.deepEqual(Object.keys(mixed.reviews), ['1']);
});
test('a sheet in CSV keeps line breaks and quotes inside a cell', () => {
  const rows = [['a', 'b'], ['two\nlines', 'a "quote", and more'], ['', '']]; assert.deepEqual(fromCsv(`${csvOf(rows)}\r\n`), rows);
});

test('a workbook keeps every text, and none of it can be run as a formula', async () => {
  const texts = ['=1+1', '-5', '+x', '@y', '1-2', '  two  spaces\n\nlines\ttab ', '<b> & "q" \'a\' &amp;', '_x0041_ and _x005F_', '😀 é Привет 你好', 'yes'];
  const rows = [['Line', 'Right? (yes or no)'], ...texts.map((t, i) => [i + 1, t])]; const bytes = bytesOf(rows); const [back] = await fromXlsx(bytes);
  assert.deepEqual(back, rows.map((r) => r.map(String))); const sheet = await part(bytes, 'xl/worksheets/sheet1.xml'); assert.doesNotMatch(sheet, /<f\b/);
  // "49" means text, also for what is typed later. So a date or a formula does not come out of an answer.
  const looks = (await part(bytes, 'xl/styles.xml')).match(/<cellXfs.*<\/cellXfs>/)[0].split('<xf ').slice(1); for (const [, style] of sheet.matchAll(/<c r="\w+" s="(\d)"(?: t="s"|\/)/g)) assert.match(looks[style], /numFmtId="49"/);
  assert.match(sheet, /<dataValidation type="list" allowBlank="1" showErrorMessage="0" sqref="B2:B11"><formula1>"yes,no"</);
  // Long texts are seen in full, without touching the rows.
  const long = await part(bytesOf([['Line', 'Right? (yes or no)'], [1, 'x '.repeat(100)], [2, 'a\nb\nc'], [3, '好'.repeat(60)], [4, 'x'.repeat(40000)]]), 'xl/worksheets/sheet1.xml'); assert.deepEqual([...long.matchAll(/ ht="(\d+)"/g)].map((m) => Number(m[1])), [15, 60, 45, 60, 409]);
  // What no workbook may hold is left out, and a text that is too long for a cell is cut. Such a line is still known when it comes back.
  const big = { ...data, rows: data.rows.map((r) => ({ ...r, a: `Il ${'x'.repeat(33000)}`, b: `a\u0001b\ufffe\ud800 ${r.b}` })) }; const file = sheetFile(big, [{ mark: 'ok' }]);
  const cells = (await fromXlsx(file))[0]; assert.ok(cells.flat().every((c) => c.length <= 32767)); assert.match(cells[2][4], /^ab Elle/); assert.deepEqual(Object.keys((await readSheet(file, big)).reviews), ['0']);
});
test('a workbook is read however another program has written it', async () => {
  const head = sheetOf(data, [])[0]; const letter = (name) => String.fromCharCode(65 + head.findIndex((h) => h.startsWith(name)));
  // Other names and prefixes, text in the cells or in pieces, empty cells left out, a title above the table, a chart, and a sheet of the reader's own in front.
  const book = (rows, { x = '', shared = '' } = {}) => makeZip([
    ['_rels/.rels', '<Relationships><Relationship Id="a" Type="http://purl.oclc.org/ooxml/officeDocument/relationships/officeDocument" Target="/xl/workbook22.xml"/></Relationships>'],
    ['xl/workbook22.xml', `<${x}workbook xmlns:r="r"><${x}sheets><${x}sheet name="A chart" sheetId="3" r:id="c"/><${x}sheet name="Mine" sheetId="2" r:id="n"/><${x}sheet name="Lines" sheetId="1" r:id='s'/></${x}sheets></${x}workbook>`],
    ['xl/_rels/workbook22.xml.rels', '<Relationships><Relationship Id="c" Type="x/chartsheet" Target="c.xml"/><Relationship Target="worksheets/mine.xml" Type="x/worksheet" Id="n"/><Relationship Id="s" Type="x/worksheet" Target="/xl/worksheets/lines.xml"/><Relationship Id="t" Type="x/sharedStrings" Target="texts.xml"/></Relationships>'],
    ['xl/worksheets/mine.xml', `<${x}worksheet><${x}sheetData><${x}row r="1"><${x}c r="A1"><${x}v>7</${x}v></${x}c></${x}row></${x}sheetData></${x}worksheet>`],
    ['xl/worksheets/lines.xml', `<${x}worksheet><${x}sheetData>${rows}</${x}sheetData></${x}worksheet>`], ['xl/texts.xml', `<${x}sst>${shared}</${x}sst>`],
  ]);
  const inline = (at, text) => `<x:c r="${at}" t="inlineStr"><x:is><x:t>${text}</x:t></x:is></x:c>`; const right = `<x:c r="${letter('Right')}9" t="str"><x:f>LOWER("NO")</x:f><x:v>no</x:v></x:c>`;
  const first = book(`<x:row r="1">${inline('A1', 'Table 1')}</x:row><x:row r="2"/><x:row r="3">${head.map((h, i) => inline(`${String.fromCharCode(65 + i)}3`, h)).join('')}</x:row><x:row r="9"><x:c r="A9"><x:v>2.0</x:v></x:c>${inline('D9', 'He ran, and fell.')}${inline('E9', 'Elle courut, et tomba.')}${right}${inline(`${letter('Better')}9`, 'Il courut,_x000D_\n&#233;t tomba.')}</x:row>`, { x: 'x:' });
  assert.deepEqual(await readSheet(first, data), { reviews: { 1: { mark: 'fix', better: 'Il courut,\nét tomba.', comment: '' } }, answered: 1, other: 0 });
  const shared = '<si><r><rPr><b/></rPr><t>He ran,</t></r><r><t xml:space="preserve"> and fell.</t></r><rPh sb="0" eb="1"><t>never</t></rPh></si><si><t>yes</t></si>';
  const second = await fromXlsx(book('<row><c t="inlineStr"><is><t>2</t></is></c><c/><c s="4"/><c><v>5</v></c><c t="e"><v>#REF!</v></c></row><row r="2"><c r="D2" t="s"><v>0</v></c><c r="G2" t="s"><v>1</v></c><c r="H2" t="s"><v>99</v></c><c r="XFD2"><v>1</v></c></row>', { shared }));
  assert.deepEqual(second[1], [['2', '', '', '5', ''], ['', '', '', 'He ran, and fell.', '', '', 'yes', '']]);
  // A small file that asks for a million cells again and again would stop the page.
  const wide = '<row><c r="GR1"/></row>'; await assert.rejects(fromXlsx(book(wide.repeat(30000))), /far bigger/);
  const many = book(wide.repeat(100)); const names = openZip(many); const sheets = '<sheet name="a" r:id="s"/>'.repeat(5000);
  const again = makeZip(await Promise.all(names.names.map(async (n) => [n, n === 'xl/workbook22.xml' ? `<workbook><sheets>${sheets}</sheets></workbook>` : await names.text(n)]))); assert.equal((await fromXlsx(again)).length, 1);
});
