// Files as Word, LibreOffice and Notepad really write them: tracked changes, text boxes, pictures, and text that is not UTF-8.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeZip } from '../src/zip.js';
import { readBook } from '../src/book.js';
import { fakeEngine } from './fake-engine.js';

const by = 'w:id="1" w:author="A" w:date="2027-01-02T00:00:00Z"';
const run = (text) => `<w:r><w:t xml:space="preserve">${text}</w:t></w:r>`;
const para = (content, style = '') => `<w:p w:rsidR="1">${style && `<w:pPr>${style}</w:pPr>`}${content}</w:p>`;
const gone = (text) => `<w:del ${by}><w:r><w:delText xml:space="preserve">${text}</w:delText></w:r></w:del>`;
/** A text box as Word stores it: once for new programs and once for old ones, next to the numbers for its place. */
const box = (content) => `<w:r><mc:AlternateContent><mc:Choice Requires="wps"><w:drawing><wp:anchor><wp:positionH relativeFrom="column"><wp:posOffset>2286000</wp:posOffset></wp:positionH><wps:txbx><w:txbxContent>${content}</w:txbxContent></wps:txbx></wp:anchor></w:drawing></mc:Choice><mc:Fallback><w:pict><v:textbox><w:txbxContent>${content}</w:txbxContent></v:textbox></w:pict></mc:Fallback></mc:AlternateContent></w:r>`;
const word = async (body) => (await readBook(makeZip([['word/document.xml', `<w:document><w:body>${body}</w:body></w:document>`]]), 'a.docx')).chapters;
const office = async (xml) => (await readBook(makeZip([['content.xml', `<office:text>${xml}</office:text>`]]), 'a.odt')).chapters;
const paras = (chapters) => chapters.flatMap((c) => c.paras);

test('text that was moved in a Word file is read once, at its new place', async () => {
  const moved = para(`<w:moveFrom ${by}>${run('The moved one.')}</w:moveFrom>`, `<w:rPr><w:moveFrom ${by}/></w:rPr>`);
  const body = `${para(run('First.'))}<w:moveFromRangeStart ${by} w:name="move1"/>${moved}<w:moveFromRangeEnd w:id="1"/>${para(run('Second.'))}${para(`<w:moveToRangeStart ${by} w:name="move1"/><w:moveTo ${by}>${run('The moved one.')}</w:moveTo>`)}`;
  assert.deepEqual(paras(await word(body)), ['First.', 'Second.', 'The moved one.']);
  // Words moved inside a paragraph, and one of them deleted after that.
  assert.deepEqual(paras(await word(para(`${run('She ')}<w:moveFrom ${by}>${run('slowly ')}</w:moveFrom>${run('left ')}<w:moveTo ${by}>${run('slowly')}${gone(' now')}</w:moveTo>${run('.')}`))), ['She left slowly.']);
});
test('a deletion that runs from one paragraph into another joins what is left of them', async () => {
  const cut = `<w:rPr><w:del ${by}/></w:rPr>`;
  assert.deepEqual(paras(await word(para(run('He went ') + gone('home.'), cut) + para(gone('All of this.'), cut) + para(gone('She stayed') + run('away.')) + para(run('Next.')))), ['He went away.', 'Next.']);
  assert.deepEqual(paras(await word(para(run('Kept to the end.'), cut))), ['Kept to the end.']);
});
test('a paragraph that is no longer a heading is not taken for one', async () => {
  const [one, ...rest] = await word(para(run('It began.')) + para(run('It went on.'), `<w:pStyle w:val="Normal"/><w:pPrChange ${by}><w:pPr><w:pStyle w:val="Heading1"/></w:pPr></w:pPrChange>`) + para(run('It ended.')));
  assert.equal(rest.length, 0); assert.deepEqual(one.paras, ['It began.', 'It went on.', 'It ended.']);
});

test('a text box does not cut its paragraph short, and is read once, after it', async () => {
  const style = '<w:pStyle w:val="Heading1"/>';
  assert.deepEqual(paras(await word(para(run('Before the box. ') + box(para(run('Inside, one.')) + para(run('Inside, two.'))) + run('After the box.')) + para(run('Next.')))), ['Before the box. After the box.', 'Inside, one.', 'Inside, two.', 'Next.']);
  // A box in a box, and the older form that is stored once.
  assert.deepEqual(paras(await word(para(run('A ') + box(para(run('b ') + box(para(run('deep'))) + run('c'))) + run('d')) + para(run('Next.')))), ['A d', 'b c', 'deep', 'Next.']);
  assert.deepEqual(paras(await word(para(`${run('A ')}<w:r><w:pict><v:textbox><w:txbxContent>${para(run('old'))}</w:txbxContent></v:textbox></w:pict></w:r>${run('d')}`))), ['A d', 'old']);
  // The style of what is in the box is not that of the paragraph around it.
  assert.deepEqual((await word(para(run('Start')) + para(run('Around. ') + box(para(run('In the box'), style))) + para(run('Next.')))).map((c) => [c.title, c.paras]), [['Before the first chapter', ['Start', 'Around.']], ['In the box', ['Next.']]]);
  const frame = (x) => `<draw:frame svg:width="5cm"><draw:text-box>${x}</draw:text-box></draw:frame>`;
  assert.deepEqual(paras(await office(`<text:p>Before. ${frame(`<text:p>In one. ${frame('<text:p>Deep.</text:p>')}In two.</text:p>`)}After.</text:p><text:p>Next.</text:p>`)), ['Before. After.', 'In one. In two.', 'Deep.', 'Next.']);
});
test('the place and the name of a picture are not read as words of the book', async () => {
  const picture = '<w:r><w:drawing><wp:anchor><wp:positionH relativeFrom="column"><wp:posOffset>1882747</wp:posOffset></wp:positionH><wp:positionV relativeFrom="page"><wp:align>top</wp:align></wp:positionV></wp:anchor></w:drawing></w:r>';
  assert.deepEqual(paras(await word(para(picture + run('It was late.')) + para(picture))), ['It was late.']);
  // Programs that set each element on its own line add no space inside a word.
  assert.deepEqual(paras(await word('<w:p>\n  <w:r>\n    <w:t>Mid</w:t>\n  </w:r>\n  <w:r>\n    <w:t>night</w:t><w:tab/><w:t>came</w:t><w:br/><w:t>half</w:t><w:noBreakHyphen/><w:t>way.</w:t>\n  </w:r>\n</w:p>')), ['Midnight came half-way.']);
  assert.deepEqual(paras(await office('<text:p>It was<draw:frame><draw:image/><svg:title>Map</svg:title><svg:desc>A map of the town</svg:desc></draw:frame> late.</text:p>')), ['It was late.']);
});
test('a document with parts missing is refused, and not read in part', async () => {
  for (const body of ['<w:p><w:r><w:t>One.</w:t></w:r></w:p><w:p><w:r><w:t>Two.', `${para(run('One.'))}<w:del ${by}>${para(run('Two.'))}`]) await assert.rejects(word(body), /damaged, so it cannot be read in full/);
  await assert.rejects(office('<text:p>One.</text:p><text:p>Two.'), /damaged/);
});

const TEXT = 'Chapter 1\n\n“It’s late,” said José.\n\nShe left — at once.'; const RUSSIAN = 'Глава первая.\n\nОн ушёл домой, и она осталась одна.';
const swap = (b) => Buffer.from(b).swap16(); const marked = (b, ...mark) => Buffer.concat([Buffer.from(mark), b]);
test('text saved as UTF-16 is read, with a mark at its start or without', async () => {
  for (const [text, last] of [[TEXT, 'She left — at once.'], [RUSSIAN, 'Он ушёл домой, и она осталась одна.']]) {
    const little = Buffer.from(text, 'utf16le'); const plain = await readBook(Buffer.from(text), 'a.txt'); assert.equal(plain.chapters.at(-1).paras.at(-1), last);
    for (const data of [little, swap(little), marked(little, 0xff, 0xfe), marked(swap(little), 0xfe, 0xff), marked(Buffer.from(text), 0xef, 0xbb, 0xbf)]) assert.deepEqual(await readBook(data, 'a.txt'), plain);
  }
  assert.deepEqual((await readBook(Buffer.from('“Il était tard.”', 'latin1'), 'a.txt')).chapters[0].paras.length, 1);
});
test('a file that is no text is refused, and one stray zero does not spoil a text', async () => {
  for (const data of [Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0, 0, 0, 0, 65, 66, 0, 0, 0xff, 7, 67]), Buffer.from(new Uint32Array([0xfeff, 72, 105]).buffer)]) await assert.rejects(readBook(data, 'a.txt'), /a\.txt is not a plain text file/);
  assert.match((await readBook(Buffer.from(`${'It was late. '.repeat(400)}\0`), 'a.txt')).chapters[0].paras[0], /^It was late\. It was/);
});
test('a word list from Excel is read, whatever way it was saved', async (t) => {
  const cache = await fakeEngine(); const home = await mkdtemp(join(tmpdir(), 'readback-')); t.after(async () => { await rm(cache, { recursive: true }); await rm(home, { recursive: true }); });
  await writeFile(join(home, 'book.txt'), 'The castle was old.\n\nThe night came.'); await writeFile(join(home, 'livre.txt'), 'Le château était vieux.\n\nLa nuit vint.');
  for (const [name, encoding] of [['utf8.csv', 'utf8'], ['windows.csv', 'latin1'], ['unicode.csv', 'utf16le']]) {
    await writeFile(join(home, name), Buffer.from('castle,château\n', encoding));
    const { status, stderr } = spawnSync(process.execPath, [fileURLToPath(new URL('../src/cli.js', import.meta.url)), 'check', 'book.txt', 'livre.txt', '--words', name, '--out', name.slice(0, 4)], { cwd: home, encoding: 'utf8', env: { ...process.env, READBACK_CACHE: cache } });
    assert.equal(status, 0, stderr); assert.doesNotMatch(await readFile(join(home, name.slice(0, 4), 'report.html'), 'utf8'), /“castle” should be/, name);
  }
});
