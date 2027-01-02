// The sheet for a person who reads the other language: made here, filled in with any spreadsheet program, and read back.

// A cell that starts like a formula would be run by a spreadsheet, so it gets an apostrophe.
const cell = (x) => `"${String(x).replace(/^[=+@\t-]/, "'$&").replace(/"/g, '""')}"`;
export const toCsv = (rows) => `\ufeff${rows.map((r) => r.map(cell).join(',')).join('\r\n')}\r\n`;

/** Reads a sheet, also after a spreadsheet program has saved it with semicolons or tabs. */
export function fromCsv(text) {
  const first = text.slice(0, text.search(/\r?\n|$/)); const mark = [',', ';', '\t'].reduce((best, c) => (first.split(c).length > first.split(best).length ? c : best));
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

const YES = /^(?:y|yes|ok|oui|ja|s[ií]|haan?)$/i; const NO = /^(?:n|no|non|nein|nahi|nahin)$/i;
/** What a reader wrote under "right?": 'yes', 'no', or '' when it is neither. */
export const answer = (text) => (YES.test(text.trim()) ? 'yes' : NO.test(text.trim()) ? 'no' : '');

const HEAD = { line: 'Line', right: 'Right? (yes or no)', better: 'Better wording', comment: 'Comment' };

/**
 * The sheet as rows of cells, in the order of the book. data: what review() returns.
 * reviews: for each place on the list { mark: 'ok', 'fix' or undefined, better, comment }, or nothing.
 * all: false leaves out the places already marked as fine, so that nobody is paid to read them.
 */
export function sheetOf(data, reviews, { all = true, language = (code) => code } = {}) {
  const { from, to } = data.about; const readBack = data.rows.some((r) => r.k);
  const head = [HEAD.line, 'Chapter', 'Paragraph', `Original (${language(from)})`, `Translation (${language(to)})`, ...(readBack ? [`What the machine reads in it (${language(from)})`] : []), 'Why it is on the list', 'Sign', HEAD.right, HEAD.better, HEAD.comment];
  const places = data.list.map((s, i) => ({ ...s, review: reviews[i] ?? {} })).filter((s) => all || s.review.mark !== 'ok').sort((x, y) => x.rows[0] - y.rows[0]);
  return [head, ...places.flatMap((s) => s.rows.map((i, n) => {
    const r = data.rows[i]; const { mark, better = '', comment = '' } = s.review;
    return [i + 1, data.chapters[r.c] ?? '', r.p + 1, r.a, r.b, ...(readBack ? [r.k] : []), r.why.join(' '), s.grade, mark ? (mark === 'ok' ? 'yes' : 'no') : '', n ? '' : better, n ? '' : comment];
  }))];
}

/** The text of a sheet. Excel may save it as UTF-8, as UTF-16, or in the old code page of Windows or of the Mac. */
function decode(bytes, data) {
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) throw new Error('This is a workbook, not a sheet in plain text. Open it and save it as CSV, then load that file.');
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { /* an old code page */ }
  // Only the letters tell the two apart, so the one that gives back more lines of the translation is right.
  const texts = ['windows-1252', 'macintosh'].map((name) => new TextDecoder(name).decode(bytes)); const [windows, mac] = texts.map((text) => data.list.filter((s) => text.includes(data.rows[s.rows[0]].b)).length);
  return texts[Number(mac > windows)];
}
// Only letters without accents and digits are compared, since a spreadsheet may change quotes, spaces and accents.
const bare = (text) => text.toLowerCase().replace(/[^a-z\d]+/g, '');
// A text without any such letter, in Russian for example, has to be the same as it is.
const same = (x, y) => bare(x) === bare(y) && (bare(x) !== '' || x.trim() === y.trim());

/**
 * Reads a filled-in sheet. Returns { reviews, answered, other }: reviews as sheetOf() takes them, with only the places the sheet says something about,
 * answered: how many those are, other: how many of its lines are not on the list of this report.
 */
export function readSheet(bytes, data) {
  const [head, ...lines] = fromCsv(decode(bytes, data));
  const at = Object.fromEntries(Object.entries(HEAD).map(([k, name]) => [k, head.findIndex((h) => h.trim() === name)]));
  const [original, translation] = ['Original', 'Translation'].map((name) => head.findIndex((h) => h.startsWith(`${name} (`)));
  const gone = Object.keys(HEAD).find((k) => at[k] < 0);
  if (gone || original < 0 || translation < 0) throw new Error(`This is not a sheet from a Readback report${gone ? `: it has no column “${HEAD[gone]}”` : ''}.`);
  const placeOf = new Map(data.list.flatMap((s, i) => s.rows.map((row) => [row, i]))); const said = new Map(); let other = 0;
  for (const cells of lines.filter((l) => l.some((c) => c.trim()))) {
    const row = Number(cells[at.line]) - 1; const r = data.rows[row]; const text = (k) => (cells[at[k]] ?? '').trim().replace(/^'(?=[=+@\t-])/, '');
    if (!placeOf.has(row) || !same(cells[original] ?? '', r.a)) { other++; continue; }
    const place = placeOf.get(row); if (!said.has(place)) said.set(place, { answers: [], better: [], comment: [] });
    const s = said.get(place); const right = answer(text('right')); s.answers.push(right);
    // An answer that is neither yes nor no, such as “perhaps”, is kept as a comment.
    for (const note of [right ? '' : text('right'), text('comment')]) if (note) s.comment.push(note);
    // Some readers write over the translation itself. That is a better wording too.
    const over = cells[translation] ?? ''; const better = text('better') || (same(over, r.b) ? '' : over.trim()); if (better) s.better.push(better);
  }
  if (!said.size) throw new Error(other ? 'This sheet belongs to another book, or to another check of this one.' : 'This sheet has no lines in it.');
  const reviews = {}; let answered = 0;
  for (const [place, { answers, better, comment }] of said) {
    // A better wording without an answer says that the line is not right.
    const mark = answers.includes('no') ? 'fix' : answers.every((x) => x === 'yes') ? 'ok' : better.length ? 'fix' : undefined;
    if (!mark && !comment.length) continue;
    reviews[place] = { mark, better: better.join('\n'), comment: comment.join('\n') }; answered += Number(Boolean(mark));
  }
  return { reviews, answered, other };
}
