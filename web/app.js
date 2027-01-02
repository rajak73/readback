// The page: a form at the start, and the report. The same file is used for a saved report, with the results inside it.
const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids.filter((k) => k !== null && k !== undefined)); return n; };
const LANGUAGES = { en: 'English', fr: 'French', es: 'Spanish', de: 'German', it: 'Italian', pt: 'Portuguese' };
const nameOf = (code) => { try { return new Intl.DisplayNames('en', { type: 'language' }).of(code); } catch { return code; } };
const many = (n, one, more = `${one}s`) => `${n.toLocaleString('en')} ${n === 1 ? one : more}`;
let data = JSON.parse($('data').textContent); let shown = 0; let marks = {}; const PAGE = 20;
let notes = {}; let unsaved = false; // what is written about a line. It can be text of the book, so the browser does not store it
const HELLO = { title: $('title').textContent, lead: $('lead').textContent }; // before a report takes their place
const served = location.protocol.startsWith('http') && document.documentElement.dataset.served === 'yes';

const GRADE = { strong: 'Strong sign', moderate: 'Moderate sign', weak: 'Weak sign' };
// How many in 100 places with a strong sign, and with another one, held a mistake that was put into the published translations kept aside for tests.
// A test compares these with the counts behind docs/EVALUATION.md.
const HELD = { read: { strong: 35, other: 12 }, plain: { strong: 40, other: 13 } };
const KINDS = {
  missing: 'something missing', added: 'something added', repeated: 'something said twice', untranslated: 'a line left untranslated', name: 'a wrong name', number: 'a wrong number',
  term: 'a break of your word list', opposite: 'an opposite or exchanged word', not: 'a lost or new “not”', person: '“he” and “she” mixed up', question: 'a question changed', model: 'a mistake, by the AI model', unread: 'no answer from the AI model', meaning: 'other words than yours',
};

function marked(text, list, kind) {
  const out = document.createDocumentFragment(); if (!list?.length) { out.append(text); return out; }
  const safe = [...new Set(list)].sort((x, y) => y.length - x.length).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
  let at = 0;
  for (const m of text.matchAll(new RegExp(`(?<![\\p{L}\\p{M}\\d])(?:${safe})(?![\\p{L}\\p{M}\\d])`, 'gu'))) { out.append(text.slice(at, m.index), el('mark', { className: kind, textContent: m[0] })); at = m.index + m[0].length; }
  out.append(text.slice(at)); return out;
}
function pair(r) {
  const back = Boolean(r.k); const lang = nameOf(data.about.to);
  const mine = el('p', {}, el('small', { textContent: 'Your line' }), r.a ? marked(r.a, r.lost, 'gone') : el('span', { className: 'none', textContent: 'Nothing like this in your book' }));
  const said = r.b ? el('p', {}, el('small', { textContent: back ? `What the ${lang} says` : `The ${lang}` }), marked(back ? r.k : r.b, r.extra, 'new')) : el('p', {}, el('small', { textContent: `What the ${lang} says` }), el('span', { className: 'none', textContent: 'Nothing' }));
  if (!back && r.b) said.lang = data.about.to;
  const box = el('div', { className: 'pair' }, mine, said);
  if (back) box.append(el('p', { className: 'there', lang: data.about.to }, el('small', { lang: 'en', textContent: `The ${lang} itself` }), r.b));
  return box;
}
/** A short code that stands for a text (cyrb53). The browser keeps the marks under it, and so keeps no words of the book. */
function digest(text) {
  let x = 0xdeadbeef; let y = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); x = Math.imul(x ^ c, 2654435761); y = Math.imul(y ^ c, 1597334677); }
  x = Math.imul(x ^ (x >>> 16), 2246822507) ^ Math.imul(y ^ (y >>> 13), 3266489909);
  y = Math.imul(y ^ (y >>> 16), 2246822507) ^ Math.imul(x ^ (x >>> 13), 3266489909);
  return (4294967296 * (2097151 & y) + (x >>> 0)).toString(36);
}
const keyOf = (s) => { const r = data.rows[s.rows[0]]; return `${r.c}.${r.p}.${digest(r.a || r.b)}`; };
const place = (r) => `${data.chapters[r.c] ?? ''}, paragraph ${r.p + 1}`;
function card(s) {
  const rows = s.rows.map((i) => data.rows[i]); const key = keyOf(s);
  const why = rows.length > 1 ? `${many(rows.length, 'line')} in a row ${s.side === 'missing' ? 'missing from the translation.' : 'in the translation, but not in your book.'}` : rows[0].why.join(' ');
  const pick = el('div', { className: 'row pick' }); const fields = noteFields(key);
  for (const [v, t] of [['ok', 'It’s fine'], ['fix', 'Needs fixing']]) {
    const b = el('button', { type: 'button', textContent: t }); b.setAttribute('aria-pressed', String(marks[key] === v));
    b.onclick = () => { if (marks[key] === v) delete marks[key]; else marks[key] = v; keep(); for (const x of pick.children) x.setAttribute('aria-pressed', 'false'); b.setAttribute('aria-pressed', String(marks[key] === v)); if (marks[key] === 'fix') fields.hidden = false; tally(); };
    pick.append(b);
  }
  const see = el('button', { type: 'button', className: 'link', textContent: 'See it in the book' }); see.onclick = () => showInBook(s.rows[0], see);
  const write = el('button', { type: 'button', className: 'link', textContent: 'Write a note' }); write.onclick = () => { fields.hidden = false; fields.querySelector('textarea').focus(); };
  return el('li', { className: 'card' }, el('p', { className: 'where' }, el('span', { className: `grade ${s.grade}`, textContent: GRADE[s.grade] }), ` ${place(rows[0])}`), el('h3', { tabIndex: -1, textContent: why }), ...(rows.length > 6 ? [...rows.slice(0, 5).map(pair), el('p', { className: 'note', textContent: `And ${many(rows.length - 5, 'more line')}.` })] : rows.map(pair)), pick, el('div', { className: 'row' }, see, write), fields);
}
/** Room for a better wording and a comment on one place. */
function noteFields(key) {
  const box = el('div', { className: 'two', hidden: !notes[key]?.better && !notes[key]?.comment });
  for (const [name, label, lang] of [['better', `Better wording in ${nameOf(data.about.to)}`, data.about.to], ['comment', 'Comment', '']]) {
    const field = el('textarea', { rows: 2, lang, value: notes[key]?.[name] ?? '' });
    field.oninput = () => { (notes[key] ??= {})[name] = field.value; unsaved = true; };
    box.append(el('label', {}, el('span', { textContent: label }), field));
  }
  return box;
}
const store = () => `readback:${digest(`${data.about.title}\n${data.about.to}\n${data.about.lines}`)}`;
const keep = () => { try { localStorage.setItem(store(), JSON.stringify(marks)); } catch { /* the page still works, it only forgets */ } };
function readMarks() {
  marks = {};
  try {
    marks = JSON.parse(localStorage.getItem(store())) ?? {};
    // Version 0.1.0 kept the title and the first words of each line. Move those marks, and leave no words behind.
    const old = `readback:${data.about.title}:${data.about.to}:${data.about.lines}`; const before = JSON.parse(localStorage.getItem(old));
    if (!before) return;
    for (const s of data.list) { const r = data.rows[s.rows[0]]; const mark = before[`${r.c}.${r.p}.${(r.a || r.b).slice(0, 40)}`]; if (mark) marks[keyOf(s)] ??= mark; }
    keep(); localStorage.removeItem(old);
  } catch { /* the page still works, it only forgets */ }
}
function chosen() {
  const [state, kind, part] = ['show', 'kind', 'part'].map((id) => $(id).value);
  return data.list.filter((s) => (state === 'all' || (marks[keyOf(s)] ?? 'open') === state) && (!kind || s.kinds.includes(kind)) && (!part || data.rows[s.rows[0]].c === Number(part)));
}
function tally() { const n = { ok: 0, fix: 0 }; for (const s of data.list) n[marks[keyOf(s)]] !== undefined && n[marks[keyOf(s)]]++; $('count').textContent = `${n.ok + n.fix} of ${data.list.length} checked, ${n.fix} to fix`; }
function cards(fresh) {
  const list = chosen(); if (fresh) { shown = 0; $('cards').replaceChildren(); }
  const next = list.slice(shown, shown + PAGE).map(card); $('cards').append(...next); if (!fresh) next[0]?.querySelector('h3').focus();
  shown += PAGE; $('more').hidden = shown >= list.length;
  if (!list.length) $('cards').append(el('li', { className: 'card', textContent: data.list.length ? 'No line here. Choose something else above to see others.' : 'There is no line on the list.' }));
  tally();
}
/** One chapter, side by side. row: a line that has to be in view, with the button that leads back to the list. */
function chapter(row, from) {
  const c = Number($('chapter').value); const flagged = new Set(data.list.flatMap((s) => s.rows)); const box = $('lines'); box.replaceChildren();
  const rows = data.rows.map((r, i) => [r, i]).filter(([r]) => r.c === c); let at = 0; let seen;
  const more = el('button', { textContent: 'Show more' });
  const next = (to) => {
    for (const [r, i] of rows.slice(at, to)) {
      const p = pair(r); if (flagged.has(i)) { p.classList.add('flag'); p.prepend(el('p', { className: 'where', textContent: 'On the list' })); } more.before(p);
      if (i === row) { seen = p; const back = el('button', { type: 'button', className: 'link', textContent: 'Back to the list' }); back.onclick = () => { tab('list'); from.focus(); }; p.append(back); }
    }
    at = to; more.hidden = at >= rows.length;
  };
  more.onclick = () => next(at + 80); box.append(more); next(Math.max(80, rows.findIndex(([, i]) => i === row) + 20)); return seen;
}
function showInBook(row, from) {
  $('chapter').value = data.rows[row].c; const line = chapter(row, from); tab('book');
  line.tabIndex = -1; line.focus({ preventScroll: true }); line.scrollIntoView({ block: 'center' });
}
function saveSheet(all, name) {
  const reviews = data.list.map((s) => ({ mark: marks[keyOf(s)], ...notes[keyOf(s)] }));
  const a = el('a', { href: URL.createObjectURL(new Blob([sheetFile(data, reviews, { all, language: nameOf })], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })), download: `${data.about.title.replace(/[^\p{L}\d]+/gu, '-')}-${name}.xlsx` });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
async function loadSheet(file) {
  const { reviews, answered, other } = await readSheet(new Uint8Array(await file.arrayBuffer()), data); const n = { ok: 0, fix: 0 };
  for (const [i, { mark, better, comment }] of Object.entries(reviews)) {
    const key = keyOf(data.list[i]); if (mark) { marks[key] = mark; n[mark]++; }
    notes[key] = { better: better || notes[key]?.better, comment: comment || notes[key]?.comment };
  }
  keep(); $('show').value = n.fix ? 'fix' : 'all'; cards(true);
  return `${many(answered, 'answer')} loaded: ${n.fix.toLocaleString('en')} to fix, ${n.ok.toLocaleString('en')} fine.${other ? ` ${many(other, 'line')} of the sheet ${other === 1 ? 'is' : 'are'} not on this list, and ${other === 1 ? 'was' : 'were'} left out.` : ''}`;
}
function report(example) {
  const { about } = data; readMarks();
  const to = nameOf(about.to); const n = data.list.length; notes = {}; unsaved = false;
  const gone = data.rows.filter((r) => !r.b).length;
  const part = Math.round(100 * data.list.flatMap((s) => s.rows).reduce((t, i) => t + (data.rows[i].a || data.rows[i].b).split(/\s+/).length, 0) / Math.max(1, about.words));
  const grades = Object.keys(GRADE).map((g) => [g, data.list.filter((s) => s.grade === g).length]).filter(([, count]) => count);
  $('title').textContent = `${about.title}, ${to} translation`;
  $('lead').textContent = !data.rows.some((r) => r.k) ? 'Basic check: compared line by line with your book, and not read back. Most small wrong words are missed this way.' : `${about.judge ? 'Check with an AI model' : 'Full check'}: read back in your language and compared line by line with your book.`;
  document.title = `Readback: ${about.title}`;
  const blind = about.notReadBack ? ` ${many(about.notReadBack, 'line')} could not be read back, so only names, figures and length were checked there.` : '';
  $('sum').textContent = `${n ? `${many(n, 'place')} to look at, about ${Math.max(1, part)}% of the book: ${grades.map(([g, count]) => many(count, `${g} sign`)).join(', ')}. ${gone ? `${many(gone, 'line')} of yours ${gone === 1 ? 'has' : 'have'} nothing in the translation.` : 'No line of yours is missing altogether.'}` : 'Nothing stood out in this translation.'}${blind}`;
  $('limits').textContent = `This shows where to look first. It does not prove that the other lines are right, and it cannot judge style. Have a person who reads ${to} check the list before you publish.${about.judge ? ` An AI model also read ${about.judged.toLocaleString('en')} pairs of lines.${about.unread ? ` It gave no answer for ${about.unread.toLocaleString('en')}.` : ''}` : ''}${about.reader ? ' The reading back is done by a machine too, so an odd line can be its mistake and not the translation’s.' : ''}${about.rough && about.from !== 'en' && about.to !== 'en' ? ' It went through English on the way, which adds mistakes of its own and can turn a formal “you” into a familiar one.' : ''}`;
  $('exnote').hidden = !example; $('start').hidden = true; $('report').hidden = false;
  $('names').replaceChildren(...data.names.map((x) => el('tr', {}, el('td', { textContent: x.word }), el('td', { textContent: x.lines }), el('td', { textContent: [...x.forms.map(([w, c]) => `${w} (${c})`), x.unmatched ? `another way (${x.unmatched})` : ''].filter(Boolean).join(', ') }))));
  $('odd').hidden = !data.unknown?.length; $('unknown').textContent = (data.unknown ?? []).join(', ');
  const chapters = () => data.chapters.map((c, i) => el('option', { value: i, textContent: c })); $('chapter').replaceChildren(...chapters()); $('part').replaceChildren(el('option', { value: '', textContent: 'every chapter' }), ...chapters());
  const kinds = Object.entries(KINDS).map(([k, text]) => [k, text, data.list.filter((s) => s.kinds.includes(k)).length]).filter(([, , count]) => count);
  $('kind').replaceChildren(el('option', { value: '', textContent: 'anything' }), ...kinds.map(([k, text, count]) => el('option', { value: k, textContent: `${text} (${count.toLocaleString('en')})` })));
  const held = HELD[data.rows.some((r) => r.k) ? 'read' : 'plain'];
  $('grades').textContent = about.judge
    ? 'What the AI model reports always counts as a strong sign. How often it is right was tried in one small test only, so look at each one.'
    : `We put mistakes into published translations of English books to test this. Of the places with a strong sign ${held.strong} in 100 held one, and of the others ${held.other} in 100. So a strong sign is the place to begin, and no proof.${about.from === 'en' ? '' : ' In two books that were not in English it was less: about 10 and 25 in 100 of the strong signs.'} This is not the chance that a line of your book is wrong.`;
  if (data.list.some((s) => s.kinds.includes('term'))) $('grades').textContent += ' What breaks your own word list always counts as a strong sign.';
  $('tongue').textContent = to; $('lines').replaceChildren(); $('show').value = 'open'; cards(true); tab('list');
}
function tab(name) { for (const b of document.querySelectorAll('[data-tab]')) { b.setAttribute('aria-pressed', String(b.dataset.tab === name)); $(`tab-${b.dataset.tab}`).hidden = b.dataset.tab !== name; } if (name === 'book' && !$('lines').children.length) chapter(); }
for (const b of document.querySelectorAll('[data-tab]')) b.onclick = () => tab(b.dataset.tab);
for (const id of ['show', 'kind', 'part']) $(id).onchange = () => cards(true);
$('more').onclick = () => cards(false); $('chapter').onchange = () => chapter();
$('save').onclick = () => saveSheet(false, 'lines-to-check'); $('keep').onclick = () => { saveSheet(true, 'my-review'); unsaved = false; };
$('load').onchange = async ({ target }) => { const [file] = target.files; target.value = ''; if (file) $('said').textContent = await loadSheet(file).catch((e) => e.message); };
addEventListener('beforeunload', (e) => { if (unsaved) e.preventDefault(); });
$('own').onclick = () => { data = null; unsaved = false; $('report').hidden = true; $('start').hidden = false; $('title').textContent = HELLO.title; $('lead').textContent = HELLO.lead; $('title').focus(); };

for (const [id, pick] of [['s-from', 'en'], ['s-to', 'fr']]) $(id).append(...Object.entries(LANGUAGES).map(([v, t]) => el('option', { value: v, textContent: t, selected: v === pick })));
$('mode').textContent = served ? 'Full check, on this computer' : 'Basic check, in this browser';
const FULL = el('a', { href: 'https://github.com/rajak73/readback#use-it', textContent: 'The full version' });
const FACTS = served ? [
  ['It finds', 'Lines that are missing, added, repeated or left untranslated, wrong names and numbers, and lines that say something else when they are read back.'],
  ['It misses', 'Many small changes of meaning. An AI model finds more, but then the company that runs it gets your book. So that is started on the command line only, with --provider.'],
  ['Your files', 'They stay on this computer. Only the translation models are downloaded. A whole novel can take ten minutes or more, and twice that between two languages that are not English.'],
  ['No translation?', 'Leave that field empty, and a rough one is made.'],
] : [
  ['It finds', 'Lines that are missing, added, repeated or left untranslated, and wrong names.'],
  ['It misses', 'Most small wrong words. ', FULL, ' reads the translation back into your language and finds more. You run it on your own computer.'],
  ['Your files', 'They stay in this browser. Nothing is uploaded.'],
];
$('facts').append(...FACTS.flatMap(([name, ...text]) => [el('dt', { textContent: name }), el('dd', {}, ...text)]));
if (served) { $('f-b').required = false; $('l-b').textContent = 'The translation, if you have one'; }
const size = (n) => (n < 1e6 ? `${Math.ceil(n / 1e3)} KB` : `${(n / 1e6).toFixed(1)} MB`);
const TYPES = ['docx', 'odt', 'epub', 'txt', 'md']; const MOST = 100e6; // both files together. The program on this computer takes no more
/** What is wrong with the chosen files, in words that say what to do, or ''. */
function problemWith(files) {
  for (const { name, size: bytes } of files) {
    const type = name.includes('.') ? name.split('.').pop().toLowerCase() : '';
    if (!TYPES.includes(type)) return `${name} cannot be read. Save it as Word (.docx), OpenDocument (.odt), EPUB or plain text (.txt), and choose that file.`;
    if (!bytes) return `${name} is empty. Choose another file.`;
  }
  return files.reduce((n, f) => n + f.size, 0) > MOST ? `These files are larger than ${size(MOST)} together. A book without its pictures is much smaller.` : '';
}
for (const input of document.querySelectorAll('.file input')) {
  const drop = input.previousElementSibling; const empty = drop.textContent;
  input.onchange = () => {
    const f = input.files[0]; const problem = f ? problemWith([f]) : ''; if (problem) input.value = '';
    say(problem, true); drop.textContent = f && !problem ? `${f.name}, ${size(f.size)}` : empty; drop.classList.toggle('picked', Boolean(f) && !problem);
  };
  input.ondragenter = () => drop.classList.add('over');
  input.ondragleave = input.ondrop = () => drop.classList.remove('over');
}
/** Says how the check is going, or what went wrong. On a phone the message can be below the screen. */
function say(text, bad = false) { $('status').textContent = text; $('status').classList.toggle('bad', bad); $('progress').hidden = true; if (bad && text) $('status').scrollIntoView({ block: 'nearest' }); }
/** One step of the check, with how much of it is done when that is known. unit: 'chapter ' when chapters are counted. */
function step({ step: name, done, all }, unit = '') {
  say(all > 1 ? `${name}: ${unit}${done.toLocaleString('en')} of ${all.toLocaleString('en')}` : name);
  if (all > 1) Object.assign($('progress'), { hidden: false, max: all, value: done });
}
$('example').onclick = () => { data = structuredClone(EXAMPLE); report(true); $('title').focus(); };
let stop = new AbortController(); $('stop').onclick = () => stop.abort();
$('form').onsubmit = async (event) => {
  event.preventDefault();
  const [a, b] = [$('f-a').files[0], $('f-b').files[0]]; const from = $('s-from').value; const to = $('s-to').value;
  if (from === to) return say('Choose two different languages.', true);
  const problem = problemWith([a, b].filter(Boolean)); if (problem) return say(problem, true);
  stop = new AbortController(); const { signal } = stop; const busy = (yes) => { $('go').disabled = $('example').disabled = yes; $('stop').hidden = !yes; };
  busy(true); $('stop').focus();
  try {
    say('Reading the files');
    data = await (served ? ask : localCheck)(a, b, from, to, signal);
    say(''); report(false);
  } catch (e) { if (signal.aborted) say('Stopped.'); else say(e.message, true); } finally { busy(false); if (data) $('title').focus(); else $('go').focus(); }
};
// One comparison for both the worker and browsers that cannot start one.
async function compare({ files, from, to }, onProgress) {
  const { readBook, review } = bookTools();
  const [x, y] = await Promise.all(files.map(({ bytes, name }) => readBook(new Uint8Array(bytes), name)));
  return review(x, y, { from, to, onProgress });
}

async function checkInWorker({ data }) {
  try {
    const result = await compare(data, (step, done, all) => self.postMessage({ step, done, all }));
    self.postMessage({ result });
  } catch (e) { self.postMessage({ error: e.message }); }
}

async function localCheck(a, b, from, to, signal) {
  const read = () => Promise.all([a, b].map(async (f) => ({ name: f.name, bytes: await f.arrayBuffer() })));
  const files = await read(); signal.throwIfAborted();
  let url, worker, reply;
  try {
    // Reuse the bundled functions without including the page, example or saved report.
    const code = `'use strict';\n${bookTools}\n${compare}\nself.onmessage = ${checkInWorker};`;
    url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
    worker = new Worker(url);
    reply = await new Promise((resolve, reject) => {
      signal.addEventListener('abort', () => reject(signal.reason));
      worker.onerror = (e) => { e.preventDefault(); resolve(null); };
      worker.onmessageerror = () => resolve(null);
      worker.onmessage = ({ data }) => {
        if (data.step) step(data, 'chapter ');
        else resolve(data);
      };
      worker.postMessage({ files, from, to }, files.map((f) => f.bytes));
    });
  } catch { /* A local file or browser policy may prevent worker startup. */ }
  finally { worker?.terminate(); if (url) URL.revokeObjectURL(url); }

  signal.throwIfAborted();
  if (reply?.error) throw new Error(reply.error);
  if (reply) return reply.result;
  $('stop').hidden = true; // without a worker the page itself is busy, and cannot hear the button
  say('Comparing the two books. A long novel can take a minute.'); await new Promise((r) => setTimeout(r, 50));
  // If startup failed asynchronously the transferred buffers are detached.
  return compare({ files: worker ? await read() : files, from, to });
}
async function ask(a, b, from, to, signal) {
  const pack = async (f) => { if (!f) return null; const u = new Uint8Array(await f.arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return { name: f.name, data: btoa(s) }; };
  const r = await fetch('/check', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ source: await pack(a), target: await pack(b), from, to }), signal });
  if (!r.ok) throw new Error((await r.text()) || `The check could not start (error ${r.status}).`);
  const reader = r.body.pipeThrough(new TextDecoderStream()).getReader(); let rest = '';
  for (;;) {
    const { done, value } = await reader.read(); rest += value ?? ''; const lines = rest.split('\n'); rest = lines.pop();
    for (const l of lines) { const m = JSON.parse(l); if (m.error) throw new Error(m.error); if (m.result) return m.result; step(m); }
    if (done) throw new Error('The check stopped before it was finished.');
  }
}
if (data) report(false);
