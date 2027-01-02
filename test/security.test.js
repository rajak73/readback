import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { chmod, mkdtemp, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeZip } from '../src/zip.js';
import { readBook } from '../src/book.js';
import { match } from '../src/align.js';
import { sentences } from '../src/words.js';
import { llmEngine } from '../src/engine-llm.js';
import { page } from '../src/page.js';
import { fakeEngine } from './fake-engine.js';

const bytes = (s) => new TextEncoder().encode(s);
const PAGE = '<item id="a" href="a.xhtml"/><itemref idref="a"/>';
const epub = (html, opf = PAGE) => [makeZip([['META-INF/container.xml', '<rootfile full-path="b.opf"/>'], ['b.opf', opf], ['a.xhtml', html]]), 'a.epub'];
const docx = (xml) => [makeZip([['word/document.xml', xml]]), 'a.docx'];
const odt = (xml) => [makeZip([['content.xml', xml]]), 'a.odt'];

test('tags that are never closed are read in one pass', { timeout: 15000 }, async () => {
  // Read the old way, the smallest of these took several minutes.
  const n = 200000;
  const files = [
    epub('<!--'.repeat(n)), epub('<script>'.repeat(n)), epub(`<p>a${'<'.repeat(n)}`), epub('<p>a</p>', '<item '.repeat(n)), epub('<p>a</p>', PAGE + '<dc:title>'.repeat(n)),
    docx('<w:p>x'.repeat(n)), docx('<w:del>'.repeat(n)), docx(`<w:p>${'<w:pPr>'.repeat(n)}</w:p>`), docx(`<w:p>${'<w:instrText '.repeat(n)}</w:p>`),
    docx('<w:p>x'.repeat(n) + '</w:p>'.repeat(n)), docx('<mc:Fallback>'.repeat(n)), docx('<w:p><w:pPr><w:del /></w:pPr><w:t>a</w:t></w:p>'.repeat(n)),
    odt('<text:p>x'.repeat(n)), odt('<text:note>'.repeat(n)), odt('<text:p '.repeat(n)), [bytes(`a\n${'[Note'.repeat(n)}`), 'a.txt'],
  ];
  for (const [data, name] of files) await readBook(data, name).catch((e) => assert.match(e.message, /No text was found|is damaged/));
  assert.equal(sentences(`${'.'.repeat(n)}a`).length, 1);
  assert.equal(sentences('A. '.repeat(n)).length, 1);
});
test('a small file that lists one big page many times is refused', async () => {
  const big = `<!--${'a'.repeat(10e6)}--><p>Hello.</p>`;
  await assert.rejects(readBook(...epub(big, '<item id="a" href="a.xhtml"/>' + '<itemref idref="a"/>'.repeat(25))), /more than 200 MB/);
  assert.equal((await readBook(...epub(big))).chapters[0].paras[0], 'Hello.');
});
test('more text than one book can hold is refused', async () => {
  await assert.rejects(readBook(bytes('word '.repeat(4.1e6)), 'a.txt'), /more than 20 million letters/);
  assert.throws(() => match({ length: 20000 }, { length: 20000 }, {}, 1), /too many paragraphs/);
});

test('a paid model is reached only over an encrypted address, or on this computer', () => {
  const at = (base) => () => llmEngine({ provider: 'compatible', model: 'm', key: 'k', base });
  for (const base of ['http://example.com/v1', 'http://192.168.1.5:8000', 'http://localhost.example.com']) assert.throws(at(base), /not encrypted/);
  assert.throws(at('example.com/v1'), /not a web address/);
  for (const base of ['https://example.com/v1', 'http://localhost:11434/v1', 'http://127.0.0.1:1', 'http://[::1]:1']) assert.doesNotThrow(at(base));
});
test('a provider cannot pass the book and the key on to another address', async (t) => {
  let reached = 0;
  const listen = (handler) => new Promise((yes) => { const s = createServer(handler); t.after(() => s.close()); s.listen(0, '127.0.0.1', () => yes(`http://127.0.0.1:${s.address().port}`)); });
  const other = await listen((req, res) => { reached++; res.end('{}'); });
  const first = await listen((req, res) => { res.writeHead(307, { location: other }).end(); });
  const engine = llmEngine({ provider: 'anthropic', key: 'k', base: first, pause: 1 });
  await assert.rejects(engine.translate(['My secret line.'], { from: 'fr', to: 'en' }), /points to another address/);
  assert.equal(reached, 0);
});
test('a key that a server repeats is not shown', async () => {
  const fetcher = async (url, { headers }) => new Response(`Bad header: ${headers['x-api-key']}`, { status: 400 });
  await assert.rejects(llmEngine({ key: 'sk-secret', fetcher }).translate(['a'], { from: 'fr', to: 'en' }), (e) => /your key/.test(e.message) && !e.message.includes('sk-secret'));
});

test('results are private files, and the work file can be removed', async (t) => {
  const cache = await fakeEngine(); const home = await mkdtemp(join(tmpdir(), 'readback-'));
  t.after(async () => { await rm(cache, { recursive: true }); await rm(home, { recursive: true }); });
  const run = (...args) => spawnSync(process.execPath, [fileURLToPath(new URL('../src/cli.js', import.meta.url)), ...args], { cwd: home, encoding: 'utf8', env: { ...process.env, READBACK_CACHE: cache } });
  await writeFile(join(home, 'book.txt'), 'The dog ran to Mary.\n\nIt was a dark night.'); await writeFile(join(home, 'livre.txt'), 'Le chien courut vers Mary.\n\nIl faisait nuit noire.');
  const mode = async (path) => (await stat(join(home, path))).mode & 0o777;
  const windows = process.platform === 'win32'; // it has no such file modes

  const first = run('check', 'book.txt', 'livre.txt', '--out', 'out');
  assert.equal(first.status, 0, first.stderr); assert.match(first.stdout, /cli\.js"? clean out\n/);
  assert.deepEqual((await readdir(join(home, 'out'))).sort(), ['report.html', 'work.jsonl']);
  if (!windows) assert.deepEqual([await mode('out'), await mode('out/report.html'), await mode('out/work.jsonl')], [0o700, 0o600, 0o600]);
  // Files from an earlier version were open to others. Another run closes them.
  for (const file of ['report.html', 'work.jsonl']) await chmod(join(home, 'out', file), 0o644);
  run('check', 'book.txt', 'livre.txt', '--out', 'out');
  if (!windows) assert.deepEqual([await mode('out/report.html'), await mode('out/work.jsonl')], [0o600, 0o600]);

  assert.equal(run('clean', 'out').status, 0);
  assert.deepEqual(await readdir(join(home, 'out')), ['report.html']);
  // The command it shows can be copied as it is, whatever the book is called.
  await writeFile(join(home, "Mary's été.txt"), 'The dog ran to Mary.'); const named = run('check', "Mary's été.txt", 'livre.txt');
  const copied = spawnSync(named.stdout.match(/To remove it: (.+)/)[1], { cwd: home, encoding: 'utf8', shell: true });
  assert.equal(copied.status, 0, copied.stderr); assert.deepEqual(await readdir(join(home, "Mary's été-fr")), ['report.html']);
  await writeFile(join(home, 'work.jsonl'), '{"someone":"else"}\n');
  const refused = run('clean', '.');
  assert.equal(refused.status, 1); assert.match(refused.stderr, /was not made by Readback/);
  assert.equal(await readFile(join(home, 'work.jsonl'), 'utf8'), '{"someone":"else"}\n');
});

/** Runs the page with a saved report and a very small stand-in for the browser. */
function openReport(data, storage) {
  const made = [];
  class Node {
    children = []; dataset = {}; style = {}; classList = { add() {}, remove() {}, toggle() {} };
    append(...kids) { this.children.push(...kids); } replaceChildren(...kids) { this.children = kids; }
    before() {} remove() {} setAttribute() {}
  }
  const ids = new Map([['data', Object.assign(new Node(), { textContent: JSON.stringify(data) })], ['show', Object.assign(new Node(), { value: 'all' })]]);
  const document = {
    documentElement: new Node(), body: new Node(), querySelectorAll: () => [], createDocumentFragment: () => new Node(),
    createElement: () => { const n = new Node(); made.push(n); return n; },
    getElementById: (id) => { if (!ids.has(id)) ids.set(id, new Node()); return ids.get(id); },
  };
  const localStorage = { getItem: (k) => storage.get(k) ?? null, setItem: (k, v) => storage.set(k, String(v)), removeItem: (k) => storage.delete(k) };
  vm.runInNewContext(page().match(/<script>([\s\S]*?)<\/script>/)[1], { document, localStorage, location: { protocol: 'file:' }, Intl, AbortController, addEventListener() {} });
  return { fix: made.filter((n) => n.textContent === 'Needs fixing'), notes: made.filter((n) => n.oninput), count: () => ids.get('count').textContent };
}
test('the browser keeps the marks, and no words of the book', () => {
  const line = (p, a) => ({ c: 0, p, a, b: 'Une ligne.', k: 'A line.', lost: [], extra: [], why: ['Why.'] });
  const data = { about: { title: 'Secret Title', from: 'en', to: 'fr', lines: 2, words: 9 }, chapters: ['One'], rows: [line(0, 'The butler hid the silver knife.'), line(1, 'Nobody saw him do it.')], list: [{ rows: [0], side: '', grade: 'strong', kinds: ['name'] }, { rows: [1], side: '', grade: 'weak', kinds: ['meaning'] }], names: [] };
  const storage = new Map(); const first = openReport(data, storage);
  // A note can quote the book, so it is not kept either.
  for (const n of first.notes) { n.value = 'The butler again.'; n.oninput(); } assert.equal(first.notes.length, 4);
  first.fix[0].onclick();
  assert.match(first.count(), /^1 of 2 checked, 1 to fix/);
  assert.match(openReport(data, storage).count(), /^1 of 2 checked/);
  const kept = JSON.stringify([...storage]);
  assert.equal(storage.size, 1); assert.doesNotMatch(kept, /Secret|butler|Nobody/);
  // Marks made with the first version move over, and its words go.
  const old = new Map([['readback:Secret Title:fr:2', JSON.stringify({ '0.0.The butler hid the silver knife.': 'fix' })]]);
  assert.match(openReport(data, old).count(), /^1 of 2 checked, 1 to fix/);
  assert.deepEqual([...old], [...storage]);
});
