// The page: a form at the start, and the report. The same file is used for a saved report, with the results inside it.
const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids.filter((k) => k !== null && k !== undefined)); return n; };
const LANGUAGES = { en: 'English', fr: 'French', es: 'Spanish', de: 'German', it: 'Italian', pt: 'Portuguese' };
const nameOf = (code) => { try { return new Intl.DisplayNames('en', { type: 'language' }).of(code); } catch { return code; } };
const many = (n, one, more = `${one}s`) => `${n.toLocaleString('en')} ${n === 1 ? one : more}`;
let data = JSON.parse($('data').textContent); let shown = 0; let marks = {}; const PAGE = 20;
const served = location.protocol.startsWith('http') && document.documentElement.dataset.served === 'yes';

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
  const pick = el('div', { className: 'row pick' });
  for (const [v, t] of [['ok', 'It’s fine'], ['fix', 'Needs fixing']]) {
    const b = el('button', { type: 'button', textContent: t }); b.setAttribute('aria-pressed', String(marks[key] === v));
    b.onclick = () => { if (marks[key] === v) delete marks[key]; else marks[key] = v; keep(); for (const x of pick.children) x.setAttribute('aria-pressed', 'false'); b.setAttribute('aria-pressed', String(marks[key] === v)); tally(); };
    pick.append(b);
  }
  return el('li', { className: 'card' }, el('p', { className: 'where', textContent: place(rows[0]) }), el('h3', { textContent: why }), ...(rows.length > 6 ? [...rows.slice(0, 5).map(pair), el('p', { className: 'note', textContent: `And ${many(rows.length - 5, 'more line')}.` })] : rows.map(pair)), pick);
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
const chosen = () => { const v = $('show').value; return data.list.filter((s) => v === 'all' || (marks[keyOf(s)] ?? 'open') === v); };
function tally() { const n = { ok: 0, fix: 0 }; for (const s of data.list) n[marks[keyOf(s)]] !== undefined && n[marks[keyOf(s)]]++; $('count').textContent = `${n.ok + n.fix} of ${data.list.length} checked, ${n.fix} to fix`; }
function cards(fresh) {
  const list = chosen(); if (fresh) { shown = 0; $('cards').replaceChildren(); }
  for (const s of list.slice(shown, shown + PAGE)) $('cards').append(card(s));
  shown += PAGE; $('more').hidden = shown >= list.length;
  if (!list.length) $('cards').append(el('li', { className: 'card', textContent: 'Nothing here.' }));
  tally();
}
function chapter() {
  const c = Number($('chapter').value); const flagged = new Set(data.list.flatMap((s) => s.rows)); const box = $('lines'); box.replaceChildren();
  const rows = data.rows.map((r, i) => [r, i]).filter(([r]) => r.c === c); let at = 0;
  const more = el('button', { textContent: 'Show more' });
  const next = () => { for (const [r, i] of rows.slice(at, at + 80)) { const p = pair(r); if (flagged.has(i)) p.classList.add('flag'); more.before(p); } at += 80; more.hidden = at >= rows.length; };
  more.onclick = next; box.append(more); next();
}
/** A sheet for a person who reads the other language: only the doubtful lines, in the order of the book. */
function sheet() {
  const quote = (s) => { const t = String(s).replace(/"/g, '""'); return `"${/^[=+\-@\t]/.test(t) ? `'${t}` : t}"`; };
  const rows = data.list.filter((s) => marks[keyOf(s)] !== 'ok').map((s) => s.rows).sort((x, y) => x[0] - y[0]).flatMap((x) => x.map((i) => data.rows[i]));
  return [['Chapter', 'Paragraph', `Original (${nameOf(data.about.from)})`, `Translation (${nameOf(data.about.to)})`, 'Why it is on the list', 'Right? (yes or no)', 'Better wording'], ...rows.map((r) => [data.chapters[r.c] ?? '', r.p + 1, r.a, r.b, r.why.join(' '), '', ''])].map((l) => l.map(quote).join(',')).join('\r\n');
}
function report(example) {
  const { about } = data; readMarks();
  const to = nameOf(about.to); const n = data.list.length; const sure = data.list.filter((s) => s.sure).length;
  const gone = data.rows.filter((r) => !r.b).length;
  const part = Math.round(100 * data.list.flatMap((s) => s.rows).reduce((t, i) => t + (data.rows[i].a || data.rows[i].b).split(/\s+/).length, 0) / Math.max(1, about.words));
  $('title').textContent = `${about.title}, ${to} translation`; $('lead').textContent = !data.rows.some((r) => r.k) ? 'Compared line by line with your book. This check had no reading back.' : 'Read back in your language and compared line by line with your book.';
  document.title = `Readback: ${about.title}`;
  const blind = about.notReadBack ? ` ${many(about.notReadBack, 'line')} could not be read back, so only names, figures and length were checked there.` : '';
  $('sum').textContent = `${n ? `Start with ${many(n, 'spot')}, about ${Math.max(1, part)}% of the book. ${sure ? `${sure.toLocaleString('en')} ${sure === 1 ? 'shows' : 'show'} a strong sign of a mistake. ` : ''}${gone ? `${many(gone, 'line')} of yours ${gone === 1 ? 'has' : 'have'} nothing in the translation.` : 'No line of yours is missing altogether.'}` : 'Nothing stood out in this translation.'}${blind}`;
  $('limits').textContent = `This shows where to look first. It does not prove that the other lines are right, and it cannot judge style. Have a person who reads ${to} check the list before you publish.${about.judge ? ` An AI model also read ${about.judged.toLocaleString('en')} pairs of lines.${about.unread ? ` It gave no answer for ${about.unread.toLocaleString('en')}.` : ''}` : ''}${about.reader ? ' The reading back is done by a machine too, so an odd line can be its mistake and not the translation’s.' : ''}`;
  $('exnote').hidden = !example; $('start').hidden = true; $('report').hidden = false;
  $('names').replaceChildren(...data.names.map((x) => el('tr', {}, el('td', { textContent: x.word }), el('td', { textContent: x.lines }), el('td', { textContent: [...x.forms.map(([w, c]) => `${w} (${c})`), x.unmatched ? `another way (${x.unmatched})` : ''].filter(Boolean).join(', ') }))));
  $('odd').hidden = !data.unknown?.length; $('unknown').textContent = (data.unknown ?? []).join(', ');
  $('chapter').replaceChildren(...data.chapters.map((c, i) => el('option', { value: i, textContent: c })));
  cards(true); tab('list');
}
function tab(name) { for (const b of document.querySelectorAll('[data-tab]')) { b.setAttribute('aria-pressed', String(b.dataset.tab === name)); $(`tab-${b.dataset.tab}`).hidden = b.dataset.tab !== name; } if (name === 'book' && !$('lines').children.length) chapter(); }
for (const b of document.querySelectorAll('[data-tab]')) b.onclick = () => tab(b.dataset.tab);
$('show').onchange = () => cards(true); $('more').onclick = () => cards(false); $('chapter').onchange = chapter;
$('save').onclick = () => { const a = el('a', { href: URL.createObjectURL(new Blob(['\ufeff', sheet()], { type: 'text/csv' })), download: `${data.about.title.replace(/[^\p{L}\d]+/gu, '-')}-lines-to-check.csv` }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); };
$('own').onclick = () => { data = null; $('lines').replaceChildren(); $('report').hidden = true; $('start').hidden = false; $('title').textContent = 'What does your translated novel really say?'; };

for (const [id, pick] of [['s-from', 'en'], ['s-to', 'fr']]) $(id).append(...Object.entries(LANGUAGES).map(([v, t]) => el('option', { value: v, textContent: t, selected: v === pick })));
$('mode').textContent = served
  ? 'Leave the translation empty to have a rough one made. Everything runs on this computer, and a whole novel takes a while.'
  : 'This page alone finds lines that are missing, added, repeated or left untranslated, and wrong names. It cannot read the translation back, so it misses most small wrong words. The full version, run on your computer, does that too. Your files stay in this browser.';
if (served) { $('f-b').required = false; $('l-b').textContent = 'The translation, if you have one'; }
const size = (n) => (n < 1e6 ? `${Math.ceil(n / 1e3)} KB` : `${(n / 1e6).toFixed(1)} MB`);
for (const input of document.querySelectorAll('.file input')) {
  const drop = input.previousElementSibling; const empty = drop.textContent;
  input.onchange = () => {
    const f = input.files[0]; drop.textContent = f ? `${f.name}, ${size(f.size)}` : empty; drop.classList.toggle('picked', Boolean(f));
  };
  input.ondragenter = () => drop.classList.add('over');
  input.ondragleave = input.ondrop = () => drop.classList.remove('over');
}
$('example').onclick = () => { data = structuredClone(EXAMPLE); report(true); };
$('form').onsubmit = async (event) => {
  event.preventDefault(); const say = (t) => { $('status').textContent = t; };
  const [a, b] = [$('f-a').files[0], $('f-b').files[0]]; const from = $('s-from').value; const to = $('s-to').value;
  if (from === to) return say('Choose two different languages.');
  if (served && from !== 'en' && to !== 'en') return say('The free engine works to and from English only.');
  $('go').disabled = $('example').disabled = true;
  try {
    say('Reading the files');
    if (served) data = await ask(a, b, from, to, say);
    else data = await localCheck(a, b, from, to, say);
    say(''); report(false);
  } catch (e) { say(e.message); } finally { $('go').disabled = $('example').disabled = false; }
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

async function localCheck(a, b, from, to, say) {
  const read = () => Promise.all([a, b].map(async (f) => ({ name: f.name, bytes: await f.arrayBuffer() })));
  const files = await read();
  let url, worker, reply;
  try {
    // Reuse the bundled functions without including the page, example or saved report.
    const code = `'use strict';\n${bookTools}\n${compare}\nself.onmessage = ${checkInWorker};`;
    url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
    worker = new Worker(url);
    reply = await new Promise((resolve) => {
      worker.onerror = (e) => { e.preventDefault(); resolve(null); };
      worker.onmessageerror = () => resolve(null);
      worker.onmessage = ({ data }) => {
        if (data.step) say(data.all > 1 ? `${data.step}: chapter ${data.done} of ${data.all}` : data.step);
        else resolve(data);
      };
      worker.postMessage({ files, from, to }, files.map((f) => f.bytes));
    });
  } catch { /* A local file or browser policy may prevent worker startup. */ }
  finally { worker?.terminate(); if (url) URL.revokeObjectURL(url); }

  if (reply?.error) throw new Error(reply.error);
  if (reply) return reply.result;
  say('Comparing the two books. A long novel can take a minute.'); await new Promise((r) => setTimeout(r, 50));
  // If startup failed asynchronously the transferred buffers are detached.
  return compare({ files: worker ? await read() : files, from, to });
}
async function ask(a, b, from, to, say) {
  const pack = async (f) => { if (!f) return null; const u = new Uint8Array(await f.arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return { name: f.name, data: btoa(s) }; };
  const r = await fetch('/check', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ source: await pack(a), target: await pack(b), from, to }) });
  if (!r.ok) throw new Error((await r.text()) || `The check could not start (error ${r.status}).`);
  const reader = r.body.pipeThrough(new TextDecoderStream()).getReader(); let rest = '';
  for (;;) {
    const { done, value } = await reader.read(); rest += value ?? ''; const lines = rest.split('\n'); rest = lines.pop();
    for (const l of lines) { const m = JSON.parse(l); if (m.error) throw new Error(m.error); if (m.result) return m.result; say(m.all > 1 ? `${m.step}: ${m.done.toLocaleString('en')} of ${m.all.toLocaleString('en')}` : m.step); }
    if (done) throw new Error('The check stopped before it was finished.');
  }
}
if (data) report(false);
