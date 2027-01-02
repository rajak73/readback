// Measures the list against a person who reads both languages. Planted mistakes cannot tell how many real mistakes are found; only a reader can.
//   node scripts/human.js sheet book.txt translation.txt --to fr --out folder [--lines 100]
//   node scripts/human.js count folder
// "sheet" draws lines at random from the list and from the rest of the book, and mixes them. The reader is not told which is which: that stays in key.json.
import { readFile, writeFile, mkdir, access } from 'node:fs/promises';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { readBook } from '../src/book.js';
import { review } from '../src/run.js';
import { localEngine } from '../src/engine-local.js';
import { fromSample } from './metrics.js';
import { random } from './plant.js';

export const HEAD = ['Line', 'Chapter', 'Original', 'Translation', 'Is it right? (yes or no)', 'What is wrong'];
// A cell that starts like a formula would be run by a spreadsheet, so it gets an apostrophe.
const cell = (x) => `"${String(x).replace(/^[=+@\t-]/, "'$&").replace(/"/g, '""')}"`;
export const toCsv = (rows) => `\ufeff${rows.map((r) => r.map(cell).join(',')).join('\r\n')}\r\n`;

/** Reads a sheet back, also after a spreadsheet program has saved it with semicolons or tabs. */
export function fromCsv(text) {
  const first = text.slice(0, text.search(/\r?\n|$/)); const mark = [',', ';', '\t'].find((c) => first.split(c).length >= HEAD.length) ?? ',';
  const rows = [[]]; let at = text.startsWith('\ufeff') ? 1 : 0;
  while (at < text.length) {
    let value = '';
    if (text[at] === '"') {
      for (at++; at < text.length; at++) { if (text[at] !== '"') value += text[at]; else if (text[at + 1] === '"') { value += '"'; at++; } else { at++; break; } }
    } else while (at < text.length && text[at] !== mark && !/[\r\n]/.test(text[at])) value += text[at++];
    rows.at(-1).push(value);
    if (text[at] === mark) at++;
    else { if (text[at] === '\r') at++; if (text[at] === '\n') at++; if (at < text.length) rows.push([]); }
  }
  return rows;
}

const shuffle = (list, r) => { const out = [...list]; for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; } return out; };

/** data: what review() returns. Takes up to `lines` lines from the list and as many from the rest. */
export function draw(data, lines, seed = 1) {
  const r = random(seed); const listed = new Set(data.list.flatMap((s) => s.rows)); const all = data.rows.map((_, i) => i);
  const on = all.filter((i) => listed.has(i)); const off = all.filter((i) => !listed.has(i)); const picked = [...shuffle(on, r).slice(0, lines), ...shuffle(off, r).slice(0, lines)];
  const order = shuffle(picked, r);
  return {
    sheet: [HEAD, ...order.map((i, n) => [n + 1, data.chapters[data.rows[i].c] ?? '', data.rows[i].a, data.rows[i].b, '', ''])],
    key: { on: on.length, off: off.length, listed: order.map((i) => listed.has(i)) },
  };
}

const YES = /^(?:y|yes|ok|oui|ja|s[ií]|haan?)$/i; const NO = /^(?:n|no|non|nein|nahi|nahin)$/i;
/** rows: the filled-in sheet. Lines without a clear yes or no are left out, and counted. */
export function count(rows, key) {
  const group = { on: { lines: key.on, read: 0, wrong: 0 }, off: { lines: key.off, read: 0, wrong: 0 } }; let blank = 0;
  for (const [n, , , , answer = ''] of rows.slice(1)) {
    const listed = key.listed[Number(n) - 1]; if (listed === undefined) throw new Error(`The sheet has a line “${n}” that the key does not know.`);
    const no = NO.test(answer.trim()); if (!no && !YES.test(answer.trim())) { blank++; continue; }
    const g = group[listed ? 'on' : 'off']; g.read++; g.wrong += Number(no);
  }
  return { ...group, blank, ...fromSample(group) };
}

async function main() {
  const { values: o, positionals: [what, ...files] } = parseArgs({ allowPositionals: true, options: { to: { type: 'string' }, from: { type: 'string', default: 'en' }, out: { type: 'string' }, lines: { type: 'string', default: '100' } } });
  if (what === 'sheet' && files.length === 2 && o.to && o.out) {
    // A sheet may have been filled in, so it is never written over. Looked at first, because reading a book back takes minutes.
    for (const f of ['sheet.csv', 'key.json']) if (await access(join(o.out, f)).then(() => true, () => false)) throw new Error(`${join(o.out, f)} is already there. Give another folder.`);
    const [source, target] = await Promise.all(files.map(async (f) => readBook(await readFile(f), f))); const engine = await localEngine({ say: (t) => console.error(t) });
    let data; try { data = await review(source, target, { from: o.from, to: o.to, engine }); } finally { await engine.close(); }
    const { sheet, key } = draw(data, Number(o.lines)); await mkdir(o.out, { recursive: true });
    // Both hold or describe an unpublished book, so only the owner may read them.
    await writeFile(join(o.out, 'sheet.csv'), toCsv(sheet), { mode: 0o600, flag: 'wx' }); await writeFile(join(o.out, 'key.json'), JSON.stringify(key), { mode: 0o600, flag: 'wx' });
    console.log(`Give ${join(o.out, 'sheet.csv')} to someone who reads both languages. Keep key.json to yourself.`);
  } else if (what === 'count' && files.length === 1) {
    const r = count(fromCsv(await readFile(join(files[0], 'sheet.csv'), 'utf8')), JSON.parse(await readFile(join(files[0], 'key.json'), 'utf8')));
    const say = (x, range) => (x === null ? 'not known' : `${Math.round(x * 100)}%${range ? ` (${range.map((y) => Math.round(y * 100)).join(' to ')})` : ''}`);
    console.log(`Read: ${r.on.read} lines from the list, ${r.off.read} others. Without an answer: ${r.blank}.\nWrong among those on the list: ${say(r.precision, r.precisionRange)}\nWrong among the others: ${say(r.missed, r.missedRange)}\nShare of all wrong lines that is on the list: ${say(r.recall, r.recallRange)}`);
  } else throw new Error('Use: human.js sheet book.txt translation.txt --to fr --out folder, or: human.js count folder');
}
if (process.argv[1]?.endsWith('human.js')) main().catch((e) => { console.error(e.message); process.exitCode = 1; });
