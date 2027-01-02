// The page in a real browser. Left out on a computer without Chrome, but not on GitHub, where it has to be there.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { page } from '../src/page.js';
import { toXlsx, fromXlsx } from '../src/workbook.js';
import { browserPath, openBrowser } from './browser.js';

const skip = !browserPath() && !process.env.CI && 'Chrome was not found. CHROME can name it.';
const example = JSON.parse(await readFile(new URL('../web/example.json', import.meta.url), 'utf8'));
const text = (id) => `document.getElementById('${id}').textContent`;
const click = (id) => `document.getElementById('${id}').click()`;
const pick = (id, value) => `{ const s = document.getElementById('${id}'); s.value = ${JSON.stringify(value)}; s.onchange(); }`;
const CARDS = '[...document.querySelectorAll("#cards .card")]';
const wider = 'document.documentElement.scrollWidth - innerWidth';

/** A folder and a browser for one test, both gone afterwards. */
async function setUp(t) {
  const folder = await mkdtemp(join(tmpdir(), 'readback-page-')); t.after(() => rm(folder, { recursive: true, force: true }));
  const browser = await openBrowser(); t.after(() => browser.close());
  const file = join(folder, 'page.html'); await writeFile(file, page({ example })); const downloads = join(folder, 'downloads');
  await browser.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: downloads });
  /** Waits for a saved sheet with this ending, and reads it. */
  const saved = async (ending) => {
    for (let i = 0; i < 200; i++) { const name = (await readdir(downloads).catch(() => [])).find((f) => f.endsWith(ending)); if (name) return { path: join(downloads, name), rows: (await fromXlsx(await readFile(join(downloads, name))))[0] }; await new Promise((r) => setTimeout(r, 50)); }
    throw new Error(`No file was saved that ends in ${ending}.`);
  };
  return { folder, browser, saved, url: pathToFileURL(file).href };
}

test('a list is worked through: filters, marks, notes, the book, and a sheet that comes back', { skip, timeout: 90000 }, async (t) => {
  const { folder, browser, saved, url } = await setUp(t); const p = await browser.open(url);
  await p.run(click('example')); const all = example.list.length;
  assert.match(await p.run(text('title')), /Jane Eyre, French/); assert.equal(await p.run('document.activeElement.id'), 'title');
  const graded = (grade) => example.list.filter((s) => s.grade === grade).length;
  assert.match(await p.run(text('sum')), new RegExp(`${all} places to look at.*${graded('strong')} strong signs, ${graded('moderate')} moderate signs, ${graded('weak')} weak signs`)); assert.equal(await p.run(text('count')), `0 of ${all} checked, 0 to fix`);

  // The signs and the chapters choose what is shown, and "Show more" goes on from there.
  const ofKind = example.list.filter((s) => s.kinds.includes('missing')).length; await p.run(pick('kind', 'missing')); assert.equal(await p.run(`${CARDS}.length`), ofKind); await p.run(pick('kind', ''));
  const inSecond = example.list.filter((s) => example.rows[s.rows[0]].c === 1).length; await p.run(pick('part', '1')); assert.equal(await p.run(`${CARDS}.length`), Math.min(20, inSecond)); await p.run(pick('part', ''));
  await p.run(click('more')); assert.equal(await p.run(`${CARDS}.length`), 40); assert.ok(await p.run(`${CARDS}[20].contains(document.activeElement)`), 'the keyboard goes on with the first new line');

  // A line can be seen where it stands in the book, and the way back leads to the same line.
  const see = (n) => `[...${CARDS}[${n}].querySelectorAll('button')].find((b) => b.textContent === 'See it in the book')`; await p.run(`${see(3)}.click()`);
  assert.equal(await p.run('document.getElementById("tab-book").hidden'), false); assert.ok(await p.run('document.activeElement.matches("#lines .pair.flag")')); const box = await p.run('(({ top, bottom }) => [top, bottom])(document.activeElement.getBoundingClientRect())'); assert.ok(box[0] >= 0 && box[1] <= 900, `the line is in view: ${box}`);
  await p.run('[...document.activeElement.querySelectorAll("button")].find((b) => b.textContent === "Back to the list").click()'); assert.ok(await p.run(`document.activeElement === ${see(3)}`));

  // A mark opens the room for a better wording. Notes are not kept by the browser, so leaving the page asks first.
  const leave = '!dispatchEvent(new Event("beforeunload", { cancelable: true }))'; const press = (n, name) => `[...${CARDS}[${n}].querySelectorAll('.pick button')].find((b) => b.textContent === '${name}').click()`; const first = example.list[0].rows[0] + 1;
  assert.equal(await p.run(leave), false); await p.run(press(0, 'Needs fixing')); await p.run(press(1, 'It’s fine'));
  await p.run(`{ const [better, comment] = ${CARDS}[0].querySelectorAll('textarea'); better.focus(); better.value = 'Une ligne, « mieux ».'; better.oninput(); comment.value = '=see page 3'; comment.oninput(); }`);
  assert.equal(await p.run(text('count')), `2 of ${all} checked, 1 to fix`); assert.equal(await p.run(leave), true); assert.doesNotMatch(await p.run('JSON.stringify(localStorage)'), /mieux|page 3/);
  await p.run(click('keep')); const mine = await saved('my-review.xlsx'); assert.equal(await p.run(leave), false);
  const [head, ...lines] = mine.rows; const column = (name) => head.findIndex((h) => h.startsWith(name)); assert.equal(new Set(lines.map((l) => l[0])).size, example.list.flatMap((s) => s.rows).length);
  const noted = lines.find((l) => Number(l[0]) === first); assert.deepEqual([noted[column('Right')], noted[column('Better')], noted[column('Comment')]], ['no', 'Une ligne, « mieux ».', '=see page 3']);

  // The sheet for the reader leaves out what is fine. Filled in, it comes back with the answers.
  await p.run(click('save')); const sheet = await saved('lines-to-check.xlsx'); const fine = example.list[1].rows[0] + 1; assert.ok(!sheet.rows.some((r) => r[0] === String(fine)));
  for (const r of sheet.rows.slice(1)) r[column('Right')] = Number(r[0]) === first ? 'yes' : 'no'; const back = join(folder, 'back.xlsx'); await writeFile(back, toXlsx(sheet.rows, { name: 'Lines', open: [], choose: sheet.rows[0][column('Right')] }));
  await p.choose('#load', [back]); await p.until(`${text('said')}.includes('loaded')`); assert.equal(await p.run(text('said')), `${all - 1} answers loaded: ${all - 2} to fix, 1 fine.`);
  assert.equal(await p.run(text('count')), `${all} of ${all} checked, ${all - 2} to fix`); assert.equal(await p.run('document.getElementById("show").value'), 'fix');
  await writeFile(back, 'Name,Price\nTea,3\n'); await p.choose('#load', [back]); await p.until(`${text('said')}.includes('not a sheet')`); assert.equal(await p.run(text('count')), `${all} of ${all} checked, ${all - 2} to fix`);
  assert.deepEqual(p.errors(), []);
});

test('two files are checked in the browser, and wrong files are refused with a reason', { skip, timeout: 60000 }, async (t) => {
  const { folder, browser, url } = await setUp(t); const p = await browser.open(url); const put = async (name, body) => { const f = join(folder, name); await writeFile(f, body); return f; };
  const choose = async (id, file) => { await p.choose(`#${id}`, [file]); };
  await choose('f-a', await put('book.pdf', 'x')); assert.match(await p.run(text('status')), /^book\.pdf cannot be read\. Save it as Word/); assert.equal(await p.run('document.getElementById("f-a").files.length'), 0);
  await choose('f-a', await put('empty.txt', '')); assert.match(await p.run(text('status')), /^empty\.txt is empty/);
  const english = ['Chapter 1', 'The old man opened the door and looked at Martha.', 'Nobody had lit the lamp in the long corridor.', 'She put the letter on the table, next to the bread.', 'It had rained for three days, and the garden was full of water.'];
  const french = ['Chapitre 1', 'Le vieil homme ouvrit la porte et regarda Martha.', 'Personne n’avait allumé la lampe dans le long couloir.', 'Il avait plu pendant trois jours, et le jardin était plein d’eau.'];
  await choose('f-a', await put('book.txt', english.join('\n\n'))); assert.equal(await p.run(text('status')), ''); await choose('f-b', await put('livre.txt', french.join('\n\n')));
  await p.run(click('go')); await p.until('!document.getElementById("report").hidden');
  assert.match(await p.run(text('lead')), /^Basic check: .*not read back/); assert.match(await p.run(`${CARDS}[0].textContent`), /She put the letter on the table/); assert.match(await p.run(text('sum')), /1 line of yours has nothing in the translation/);
  assert.equal(await p.run('document.activeElement.id'), 'title'); assert.deepEqual(p.errors(), []);
});

test('a check can be cancelled, in the browser and on the local page', { skip, timeout: 60000 }, async (t) => {
  const { folder, browser, url } = await setUp(t); const line = (i) => `The ${i}th man of the village walked to the market with ${i % 7} baskets, and nobody asked him why.`; const book = join(folder, 'long.txt');
  await writeFile(book, Array.from({ length: 30 }, (_, c) => `Chapter ${c + 1}\n\n${Array.from({ length: 400 }, (_, i) => line(c * 400 + i)).join('\n\n')}`).join('\n\n'));
  const cancel = async (p) => {
    await p.choose('#f-a', [book]); await p.choose('#f-b', [book]); await p.run(click('go')); assert.equal(await p.run('document.activeElement.id'), 'stop'); await p.until(`${text('status')} !== 'Reading the files'`);
    await p.run(click('stop')); await p.until(`${text('status')} === 'Stopped.'`);
    assert.deepEqual(await p.run('[document.getElementById("go").disabled, document.getElementById("stop").hidden, document.getElementById("report").hidden, document.activeElement.id]'), [false, true, true, 'go']); assert.deepEqual(p.errors(), []);
  };
  await cancel(await browser.open(url));
  // The local page: a server that says it has begun and never ends, as the real one does with a long novel.
  const server = createServer((req, res) => {
    if (req.url !== '/check') { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(page({ served: true })); return; }
    req.resume(); res.write('{"step":"Reading it back","done":3,"all":900}\n'); res.once('close', () => server.emit('left'));
  }).listen(0, '127.0.0.1'); t.after(() => { server.closeAllConnections(); server.close(); }); await once(server, 'listening');
  const left = once(server, 'left'); await cancel(await browser.open(`http://127.0.0.1:${server.address().port}/`)); await left; // the server hears of it, and can stop too
});

test('the page fits a phone, and every control has a name and an edge that can be seen', { skip, timeout: 60000 }, async (t) => {
  const { folder, browser, url } = await setUp(t); const p = await browser.open(url, { width: 360, height: 740 });
  const named = async (where) => { const { nodes } = await p.ask('Accessibility.getFullAXTree'); const bad = nodes.filter((n) => !n.ignored && ['button', 'combobox', 'textbox', 'link', 'progressbar'].includes(n.role?.value) && !n.name?.value); assert.deepEqual(bad.map((n) => n.role.value), [], where); };
  assert.ok(await p.run(wider) <= 0, 'the start page'); await named('the start page');
  const wrong = join(folder, 'book.pdf'); await writeFile(wrong, 'x'); await p.choose('#f-a', [wrong]); await p.until(`${text('status')} !== ''`);
  const [bottom, height] = await p.run('[document.getElementById("status").getBoundingClientRect().bottom, innerHeight]'); assert.ok(bottom < height + 1, `an error is in view: it ends at ${bottom} of ${height}`); await p.run(click('example'));
  await p.run('for (const b of document.querySelectorAll("#cards button")) if (b.textContent === "Write a note") b.click(); document.querySelector("details").open = true');
  for (const tab of ['list', 'names', 'book']) { await p.run(`document.querySelector('[data-tab=${tab}]').click()`); assert.ok(await p.run(wider) <= 0, tab); await named(tab); }
  const light = (hex) => { const [r, g, b] = hex.match(/\w\w/g).map((x) => parseInt(x, 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; }; const contrast = (x, y) => { const [a, b] = [light(x), light(y)].sort((m, n) => n - m); return (a + 0.05) / (b + 0.05); };
  for (const scheme of ['light', 'dark']) {
    await p.ask('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: scheme }] }); const c = await p.run('Object.fromEntries(["ink", "soft", "edge", "paper", "desk", "accent", "on"].map((k) => [k, getComputedStyle(document.documentElement).getPropertyValue(`--${k}`).trim()]))');
    assert.ok(contrast(c.edge, c.paper) >= 3, `${scheme}: the edges of the controls`); for (const [x, y] of [['ink', 'paper'], ['soft', 'paper'], ['soft', 'desk'], ['accent', 'paper'], ['accent', 'desk'], ['on', 'accent']]) assert.ok(contrast(c[x], c[y]) >= 4.5, `${scheme}: ${x} on ${y}`);
  }
});
