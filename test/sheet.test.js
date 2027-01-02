import test from 'node:test';
import assert from 'node:assert/strict';
import { toCsv, fromCsv, sheetOf, readSheet } from '../src/sheet.js';

const row = (p, a, b, k = '') => ({ c: 0, p, a, b, k, why: ['Why.'] });
const data = {
  about: { title: 'A book', from: 'en', to: 'fr', lines: 5 }, chapters: ['One'],
  rows: [row(0, 'The door was “open”.', 'La porte était ouverte.'), row(1, 'He ran, and fell.', 'Elle courut, et tomba.'), row(2, 'It rained.', 'Il pleuvait.'), row(3, 'One more.', ''), row(4, 'And another.', '')],
  // The most doubtful place comes first here, and the sheet has to keep the order of the book.
  list: [{ rows: [3, 4], grade: 'strong' }, { rows: [1], grade: 'moderate' }, { rows: [0], grade: 'weak' }],
};
const utf8 = (text) => new TextEncoder().encode(text);
const bytesOf = (rows) => utf8(toCsv(rows));
/** A sheet with some cells written over: { 'line:column': text }. */
const filled = (cells, sheet = sheetOf(data, [])) => { for (const [at, text] of Object.entries(cells)) { const [line, name] = at.split(':'); sheet.find((r) => r[0] === Number(line))[sheet[0].findIndex((h) => h.startsWith(name))] = text; } return sheet; };

test('a saved review can be loaded again, with every mark and note', () => {
  const reviews = [{ mark: 'fix', better: '- Encore une.\nEt une autre.', comment: '=two lines, "left out"' }, { mark: 'ok' }, { comment: 'Ask Marie; she knows.' }];
  const sheet = sheetOf(data, reviews); assert.deepEqual(sheet.slice(1).map((r) => r[0]), [1, 2, 4, 5]);
  assert.match(toCsv(sheet), /"'=two lines, ""left out"""/, 'a spreadsheet must not run it as a formula');
  const read = readSheet(bytesOf(sheet), data); const plain = JSON.parse(JSON.stringify(read.reviews));
  assert.deepEqual(plain, { 0: { ...reviews[0] }, 1: { mark: 'ok', better: '', comment: '' }, 2: { better: '', comment: 'Ask Marie; she knows.' } });
  assert.equal(read.answered, 2); assert.equal(read.other, 0);
});
test('the sheet for a reader leaves out the places marked as fine', () => {
  assert.deepEqual(sheetOf(data, [{ mark: 'ok' }, {}, { mark: 'fix' }], { all: false }).slice(1).map((r) => r[0]), [1, 2]);
});
test('a sheet is read however a spreadsheet program has saved it', () => {
  const sheet = filled({ '1:Right': 'OUI', '2:Right': 'non', '2:Better': 'Il courut, et tomba. Où ça ?', '4:Right': 'yes' }); const good = { 1: { mark: 'fix', better: 'Il courut, et tomba. Où ça ?', comment: '' }, 2: { mark: 'ok', better: '', comment: '' } };
  const csv = toCsv(sheet).slice(1); const semicolons = sheet.map((r) => r.map((c) => `"${String(c).replaceAll('"', '""')}"`).join(';')).join('\n'); const tabs = sheet.map((r) => r.join('\t')).join('\r\n');
  const wide = (text) => { const out = new Uint8Array(text.length * 2 + 2); out.set([0xff, 0xfe]); [...text].forEach((c, i) => { out[i * 2 + 2] = c.charCodeAt(0) & 255; out[i * 2 + 3] = c.charCodeAt(0) >> 8; }); return out; };
  const windows = Uint8Array.from(csv, (c) => ({ '“': 0x93, '”': 0x94 })[c] ?? c.charCodeAt(0)); const mac = Uint8Array.from(csv, (c) => ({ '“': 0xd2, '”': 0xd3, é: 0x8e, ù: 0x9d, ç: 0x8d })[c] ?? c.charCodeAt(0));
  for (const [name, bytes] of Object.entries({ plain: utf8(csv), semicolons: utf8(semicolons), tabs: utf8(tabs), wide: wide(tabs), windows, mac })) { const { reviews, other } = readSheet(bytes, data); assert.equal(other, 0, name); assert.deepEqual(reviews[1], good[1], name); assert.deepEqual(reviews[2], good[2], name); }
});
test('what a reader writes in an unexpected place is not lost', () => {
  const { reviews, answered } = readSheet(bytesOf(filled({ '1:Right': 'perhaps', '1:Comment': 'See page 3.', '2:Translation': 'Il courut, et tomba.', '4:Better': 'Encore une.' })), data);
  assert.deepEqual(reviews[2], { mark: undefined, better: '', comment: 'perhaps\nSee page 3.' });
  assert.deepEqual(reviews[1], { mark: 'fix', better: 'Il courut, et tomba.', comment: '' }); assert.equal(reviews[0].mark, 'fix'); assert.equal(answered, 2);
});
test('two lines of one place count as fine only when both are', () => {
  const of = (cells) => readSheet(bytesOf(filled(cells)), data).reviews[0]?.mark;
  assert.equal(of({ '4:Right': 'yes', '5:Right': 'yes' }), 'ok'); assert.equal(of({ '4:Right': 'yes', '5:Right': 'no' }), 'fix'); assert.equal(of({ '4:Right': 'yes' }), undefined);
});
test('a sheet that does not fit is refused, in words that help', () => {
  assert.throws(() => readSheet(new Uint8Array([0x50, 0x4b, 3, 4]), data), /save it as CSV/);
  assert.throws(() => readSheet(utf8('Name,Price\nTea,3'), data), /not a sheet from a Readback report: it has no column “Line”/);
  assert.throws(() => readSheet(utf8(''), data), /not a sheet/); assert.throws(() => readSheet(bytesOf(sheetOf(data, []).slice(0, 1)), data), /no lines in it/);
  const other = { ...data, rows: data.rows.map((r) => ({ ...r, a: `Not ${r.a}` })) }; assert.throws(() => readSheet(bytesOf(sheetOf(data, [])), other), /another book/);
  const russian = { ...data, rows: data.rows.map((r) => ({ ...r, a: 'Он вошёл.' })) }; assert.throws(() => readSheet(bytesOf(sheetOf(russian, [])), { ...data, rows: data.rows.map((r) => ({ ...r, a: 'Шёл дождь.' })) }), /another book/);
  // One line of another book among good ones is counted, and does no harm.
  const mixed = readSheet(bytesOf(filled({ '1:Original': 'Something else.', '2:Right': 'no' })), data); assert.equal(mixed.other, 1); assert.deepEqual(Object.keys(mixed.reviews), ['1']);
});
test('a sheet keeps line breaks and quotes inside a cell', () => {
  const rows = [['a', 'b'], ['two\nlines', 'a "quote", and more'], ['', '']]; assert.deepEqual(fromCsv(toCsv(rows)), rows);
});
