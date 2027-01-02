// Turns a .txt, .md, .epub or .docx file into chapters and paragraphs, and writes a simple .epub back.
import { openZip, makeZip } from './zip.js';

const NAMED = { __proto__: null, amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', mdash: '—', ndash: '–', hellip: '…', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', laquo: '«', raquo: '»', eacute: 'é', egrave: 'è', ecirc: 'ê', agrave: 'à', acirc: 'â', ccedil: 'ç', ocirc: 'ô', icirc: 'î', iuml: 'ï', ucirc: 'û', ugrave: 'ù', euml: 'ë', uuml: 'ü', ouml: 'ö', auml: 'ä', szlig: 'ß', ntilde: 'ñ', aacute: 'á', iacute: 'í', oacute: 'ó', uacute: 'ú', atilde: 'ã', otilde: 'õ', oelig: 'œ', shy: '' };
export const decode = (s) => s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (all, k) => {
  if (k[0] !== '#') return NAMED[k] ?? NAMED[k.toLowerCase()] ?? all;
  const n = /^#x/i.test(k) ? parseInt(k.slice(2), 16) : parseInt(k.slice(1), 10);
  return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : '';
});
const tidy = (s) => s.replace(/[\s\u00ad\ufeff]+/g, ' ').replace(/^ | $/g, '');
/**
 * Every stretch from an opening tag to its closing tag, in order. `close` gives the closing tag for an opening one.
 * A pattern such as /<a>[^]*?<\/a>/g reads to the end again for each tag left open, so a small broken file could keep it busy for hours.
 * Here a closing tag that is not found is not looked for twice.
 */
export function* spans(text, open, close) {
  const gone = new Set();
  for (let m; (m = open.exec(text));) {
    const tag = close(m); if (gone.has(tag)) continue;
    const from = open.lastIndex; const to = text.indexOf(tag, from);
    if (to < 0) { gone.add(tag); continue; }
    open.lastIndex = to + tag.length;
    yield { m, at: m.index, inside: text.slice(from, to), end: open.lastIndex };
  }
}
/** The text with those stretches taken out. */
export function without(text, open, close) {
  let out = ''; let at = 0;
  for (const s of spans(text, open, close)) { out += text.slice(at, s.at); at = s.end; }
  return out + text.slice(at);
}
const DAMAGED = 'This document is damaged, so it cannot be read in full. Open it in your word processor, save it under a new name, and try that file.';
/** The XML without these elements and all they hold, also where one stands inside another. */
function drop(xml, names) {
  const tag = new RegExp(`<(/?)(?:${names})(?=[\\s>])[^<>]*(?<!/)>`, 'g'); let out = ''; let at = 0; let depth = 0;
  for (const m of xml.matchAll(tag)) {
    if (!m[1] && !depth++) out += xml.slice(at, m.index);
    if (m[1] && depth && !--depth) at = m.index + m[0].length;
  }
  if (depth) throw new Error(DAMAGED);
  return out + xml.slice(at);
}
/** All paragraphs: { name, attrs, inside, depth }. A text box stands inside a paragraph and has paragraphs of its own. They come after the one around them. */
function paragraphs(xml, names) {
  const tag = new RegExp(`<(/?)(${names})(?=[\\s>])([^<>]*)(?<!/)>`, 'g'); const all = []; const open = []; let at = 0;
  for (const m of xml.matchAll(tag)) {
    if (open.length) open.at(-1).inside += xml.slice(at, m.index);
    at = m.index + m[0].length;
    if (m[1]) { open.pop(); continue; }
    const p = { name: m[2], attrs: m[3], inside: '', depth: open.length };
    all.push(p); open.push(p);
  }
  if (open.length) throw new Error(DAMAGED);
  return all;
}
const untag = (s) => s.replace(/<[^<>]*>/g, '');
export const escape = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

const WORD = 'chapter|chapitre|kapitel|cap[ií]tulo|capitolo|prologue|prologo|prólogo|epilogue|épilogue|epilog|epilogo|epílogo';
const DIVISION = 'book|livre|buch|libro|livro|part|partie|teil|parte';
const HEADING = new RegExp(`^(?:${WORD}|(${DIVISION}))(?=$|[\\s.:—-]).{0,60}$`, 'iu');
const NUMERAL = /^([IVXLC]{1,8}|\d{1,3})(?:$|[.:](?:\s.{1,60})?$|\s(?=\P{Lu}*\p{Lu})\P{Ll}{2,60}$)/u;
// "L. Uhland." and "V. B. Shaw" are names. "II. M. Myriel" is a title: M. is Monsieur.
const INITIALS = /^(?:[IVX]\.\s(?!M\.)\p{Lu}\.|[LC]\.\s(?:\p{Lu}\.|\S+$))/u;
const isShout = (p) => p.length <= 80 && /\p{Lu}/u.test(p) && p === p.toUpperCase();
// Up to 399, with the older IIII and XXXX. "IL", "CIVIL" and "di" are made of the same letters and are words.
const ROMAN = /^(?=[clxvi])c{0,3}(xc|xl|l?x{0,4})(ix|iv|v?i{0,4})$/i;
const ORDINALS = [
  'first second third fourth fifth sixth seventh eighth ninth tenth eleventh twelfth last',
  'premier première second seconde dernier dernière',
  'primero primera primer segundo segunda tercero tercera tercer cuarto cuarta quinto quinta sexto sexta séptimo séptima octavo octava noveno novena décimo décima último última',
  'primo prima secondo seconda terzo terza quarto quarta quinto quinta sesto sesta settimo settima ottavo ottava nono nona decimo decima ultimo ultima',
  'primeiro primeira segundo segunda terceiro terceira quarto quarta quinto quinta sexto sexta sétimo sétima oitavo oitava nono nona décimo décima',
].join(' ').split(' ');
const NUMBER_WORDS = new Set([...ORDINALS, ...[
  'one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty',
  'un une deux trois quatre cinq six sept huit neuf dix deuxième troisième',
  'eins zwei drei vier fünf sechs sieben acht neun zehn erste erster zweiter dritter',
  'uno dos tres cuatro cinco seis siete ocho nueve diez',
  'uno due tre quattro cinque sei sette otto nove dieci',
  'um uma dois duas três quatro cinco seis sete oito nove dez',
].join(' ').split(' ')]);
const isNumber = (w) => /^\d+$/.test(w) || ROMAN.test(w) || NUMBER_WORDS.has(w);
// "Erstes Kapitel", "Second Part". German and French build these with an ending, as in "einundzwanzigstes" and "troisième".
const ORDINAL_FIRST = new RegExp(`^(?:\\p{L}+te[rs]?\\s(?:kapitel|buch|teil)|\\p{L}+ième\\s(?:chapitre|livre|partie)|(?:${ORDINALS.join('|')})\\s(?:${WORD}|${DIVISION}))(?![\\p{L}\\d])(.*)$`, 'iu');

function isHeading(p) {
  if (p.length > 80 || /[,;]$/.test(p) || INITIALS.test(p)) return false;
  // What ends like this is mostly something said or asked. A title may too, when a chapter number comes before it.
  const said = /[!?”"»]$/.test(p);
  const numeral = NUMERAL.exec(p)?.[1];
  if (numeral && isNumber(numeral)) return !said || /^[IVXLC]+[.:]/.test(p);
  // More words make it a sentence, as in "First part of the way", unless it is all in capitals or a sign parts them.
  const rest = ORDINAL_FIRST.exec(p)?.[1];
  if (rest !== undefined && (isShout(p) || /^(?:\.?$|:|\s?[—–]|\s-\s)/.test(rest))) return true;
  const match = HEADING.exec(p);
  if (!match) return false;
  // "Part" and "Book" can also start a sentence. Look for a number, as in "Book the First".
  const [, next, after] = p.toLowerCase().split(/[\s.:—-]+/);
  return isNumber(next === 'the' ? after : next) || (!said && (!match[1] || isShout(p)));
}

// A line with nothing but the number of a chapter: "XII", "Chapter 3", "Erstes Kapitel". Digits alone could be the number of a page.
const isLabel = (line) => /^(?!\d)[^\s.:]+(?:\s[^\s.:]+)?[.:]?$/.test(line) && isHeading(line) && (ORDINAL_FIRST.test(line) || line.toLowerCase().split(/[\s.:]/).some(isNumber));

/** blocks: [{ text, heading? }] in reading order. */
function chaptersFrom(blocks) {
  const chapters = [{ title: '', paras: [], front: true }];
  for (const { text, heading } of blocks) {
    const now = chapters.at(-1);
    const fresh = !now.paras.length;
    if (heading ?? isHeading(text)) {
      if (fresh && !now.front) now.title += `. ${text}`; else chapters.push({ title: text, paras: [] });
    } else if (fresh && !now.front && heading === undefined && isShout(text)) now.title += `. ${text}`;
    else now.paras.push(text);
  }
  const real = chapters.filter((c) => c.paras.length);
  // With no headings at all, the whole text is the story, not front matter.
  if (real.length === 1) real[0].front = false;
  return real.map((c) => ({ title: c.title.replace(/\.+\. /g, '. ') || (c.front ? 'Before the first chapter' : 'The text'), paras: c.paras, front: Boolean(c.front) }));
}

export function fromText(raw) {
  let text = raw.replace(/\r\n?/g, '\n').replace(/^\ufeff/, '');
  const start = text.match(/^\*\*\* ?START OF.*$/m); if (start) text = text.slice(start.index + start[0].length);
  const end = text.search(/^(\*\*\* ?END OF|End of (the )?Project Gutenberg)/m); if (end > 0) text = text.slice(0, end);
  text = without(text, /\[(?:Illustration|Footnote|Note)/g, () => ']');
  const gaps = (text.match(/\n[ \t]*\n/g) || []).length; const lines = (text.match(/\n/g) || []).length;
  // Files with blank lines between paragraphs may also have wrapped lines inside them. Others put one paragraph on each line.
  const parts = gaps > lines / 25 ? text.split(/\n[ \t]*\n+/) : text.split('\n');
  const blocks = [];
  const add = (part, heading) => {
    const t = tidy(part.replace(/(^|[\s(“‘"'«—-])[_*]{1,2}(?=\S)/g, '$1').replace(/(\S)[_*]{1,2}(?=$|[\s).,;:!?”’"'»—-])/g, '$1'));
    if (/[\p{L}\d]/u.test(t)) blocks.push(heading ? { text: t, heading: true } : { text: t });
  };
  for (const part of parts) {
    const md = part.match(/^\s*(#{1,3})\s+(.+)$/s);
    const [line, rest] = part.trim().split(/\n([^]*)/);
    // The name of the chapter, or its first paragraph, can follow the number with no empty line between.
    const label = !md && rest && isLabel(tidy(line));
    if (label && tidy(part).length > 80) { add(line); add(rest); } else add(md ? md[2] : part, md || label);
  }
  return chaptersFrom(blocks);
}

function fromHtml(html) {
  const blocks = [];
  const shown = without(html, /<(script|style|head)\b/gi, (m) => `</${m[1]}>`);
  const body = without(shown, /<!--/g, () => '-->').replace(/<br\s*\/?>/gi, ' ');
  for (const part of body.split(/(?=<(?:p|h[1-6]|div|li|blockquote|section|article|tr|td|header|nav)\b)|(?<=<\/(?:p|h[1-6]|div|li|blockquote|section|article|tr|td|header|nav)>)/i)) {
    const t = tidy(decode(untag(part)));
    if (/[\p{L}\d]/u.test(t)) blocks.push(/^\s*<h[1-6]\b/i.test(part) ? { text: t, heading: true } : { text: t });
  }
  return blocks;
}

async function fromEpub(bytes) {
  const zip = openZip(bytes);
  const container = await zip.text('META-INF/container.xml');
  const opfPath = decode(container?.match(/full-path\s*=\s*["']([^"']+)/)?.[1] ?? '');
  const opf = opfPath && await zip.text(opfPath);
  if (!opf) throw new Error('This .epub has no list of its pages, so it cannot be read.');
  if (zip.names.includes('META-INF/rights.xml')) throw new Error('This .epub is copy-protected. Use the file you publish from, not a bought copy.');
  const attribute = (tag, name) => decode(tag.match(new RegExp(`\\s${name}\\s*=\\s*["']([^"']*)`, 'i'))?.[1] ?? '');
  const base = opfPath.includes('/') ? opfPath.slice(0, opfPath.lastIndexOf('/') + 1) : '';
  const items = new Map([...opf.matchAll(/<(?:\w+:)?item\s[^<>]*>/gi)].map(([t]) => [attribute(t, 'id'), t]));
  const blocks = [];
  for (const [ref] of opf.matchAll(/<(?:\w+:)?itemref\s[^<>]*>/gi)) {
    const item = items.get(attribute(ref, 'idref'));
    if (!item || /\bnav\b/.test(attribute(item, 'properties'))) continue;
    const path = new URL(base + attribute(item, 'href'), 'file:///').pathname.slice(1);
    const html = await zip.text(decodeURIComponent(path)) ?? await zip.text(path);
    if (html) blocks.push(...fromHtml(html));
  }
  if (blocks.some((b) => b.heading)) for (const b of blocks) b.heading ??= isHeading(b.text);
  const [title] = spans(opf, /<dc:title[^<>]*>/gi, () => '</dc:title>');
  return { title: tidy(decode(title?.inside ?? '')), chapters: chaptersFrom(blocks) };
}

/** Only what stands in text elements. Others hold numbers, such as the place of a picture. */
function wordText(xml) {
  let text = '';
  for (const [tag, letters] of xml.matchAll(/<[wm]:t(?=[\s>])[^<>]*(?<!\/)>([^<]*)|<w:(?:tab|br|cr|noBreakHyphen)(?=[\s/>])[^<>]*>/g)) text += letters ?? (tag.startsWith('<w:no') ? '-' : ' ');
  return decode(text);
}

async function fromDocx(bytes) {
  const xml = await openZip(bytes).text('word/document.xml');
  if (!xml) throw new Error('This is not a Word document that can be read.');
  const blocks = [];
  const add = (parts, heading) => { const text = tidy(parts.join(' ')); if (/[\p{L}\d]/u.test(text)) blocks.push(heading ? { text, heading: true } : { text }); };
  // The book as it is with all tracked changes accepted. Text boxes are stored twice, the second time for old programs.
  const kept = drop(xml, 'w:del|w:moveFrom|w:pPrChange|mc:Fallback');
  const begun = []; // paragraphs that lost their end in a tracked change, and so go on in the next one
  for (const { inside: p, depth } of paragraphs(kept, 'w:p')) {
    const end = Math.max(0, p.indexOf('</w:pPr>')); const style = p.slice(0, end);
    const parts = begun[depth] ?? []; parts.push(wordText(p.slice(end)));
    begun[depth] = /<w:(?:del|moveFrom)\b/.test(style) ? parts : undefined;
    if (!begun[depth]) add(parts, /<w:pStyle w:val="(Heading|Titre|berschrift|Ttulo|Titolo)\s?[1-3]"/i.test(style));
  }
  for (const parts of begun) if (parts) add(parts);
  return chaptersFrom(blocks);
}

async function fromOdt(bytes) {
  const xml = await openZip(bytes).text('content.xml');
  if (!xml) throw new Error('This is not an OpenDocument text file that can be read.');
  const blocks = [];
  const visible = drop(xml, 'text:tracked-changes|text:note|office:annotation|svg:title|svg:desc');
  for (const { name, attrs, inside } of paragraphs(visible, 'text:h|text:p')) {
    const t = tidy(decode(untag(inside.replace(/<text:(?:s|tab|line-break)\b[^<>]*\/>/g, ' '))));
    if (/[\p{L}\d]/u.test(t)) blocks.push({ text: t, heading: name === 'text:h' && /\btext:outline-level=["'][1-3]["']/.test(attrs) });
  }
  return chaptersFrom(blocks);
}

const MOST = 20e6; // letters in one book. The longest novels have about ten million

/** The name of the encoding if this is UTF-16. It has a mark at the start, or else nearly all its zero bytes stand on one side of each pair. */
function utf16(bytes) {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return 'utf-16le';
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return 'utf-16be';
  const seen = bytes.subarray(0, 4000); const zeros = [0, 0]; seen.forEach((b, i) => { if (!b) zeros[i % 2]++; });
  const [few, many] = [...zeros].sort((x, y) => x - y);
  return many > seen.length / 50 && few < many / 10 ? (zeros[1] === many ? 'utf-16le' : 'utf-16be') : '';
}
/** The letters of a text file. Windows and older programs do not always save UTF-8. */
export function plain(bytes, name) {
  const wide = utf16(bytes); const text = wide && new TextDecoder(wide).decode(bytes);
  if (text && !text.includes('\0')) return text;
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { /* an old code page, or no text at all */ }
  if (bytes.includes(0)) throw new Error(`${name} is not a plain text file that can be read. Save it again as plain text in UTF-8.`);
  return new TextDecoder('windows-1252').decode(bytes);
}

/** Returns { title, chapters: [{ title, paras, front }] }. */
export async function readBook(bytes, name) {
  const kind = name.toLowerCase().split('.').pop();
  let book;
  if (kind === 'epub') book = await fromEpub(bytes);
  else if (kind === 'docx') book = { chapters: await fromDocx(bytes) };
  else if (kind === 'odt') book = { chapters: await fromOdt(bytes) };
  else if (['txt', 'md', 'text'].includes(kind)) book = { chapters: fromText(plain(bytes, name)) };
  else throw new Error(`Give a .docx, .odt, .epub, .txt or .md file. A .${kind} file cannot be read yet.`);
  if (!book.chapters.length) throw new Error(`No text was found in ${name}.`);
  const letters = book.chapters.reduce((n, c) => c.paras.reduce((m, p) => m + p.length, n), 0);
  if (letters > MOST) throw new Error(`${name} holds more than ${MOST / 1e6} million letters, which is more than one book. It was not opened.`);
  return { title: book.title || name.replace(/^.*[\\/]/, '').replace(/\.\w+$/, ''), chapters: book.chapters };
}

export const toText = (book) => book.chapters.map((c) => [c.front ? '' : `# ${c.title}`, ...c.paras].filter(Boolean).join('\n\n')).join('\n\n\n') + '\n';

export function toEpub(book, lang, id = `readback-${Date.now()}`) {
  const page = (title, body) => `<?xml version="1.0" encoding="utf-8"?>\n<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="${lang}" lang="${lang}"><head><title>${escape(title)}</title></head><body>${body}</body></html>`;
  const file = (i) => `c${String(i + 1).padStart(3, '0')}.xhtml`;
  const list = book.chapters.map((c, i) => [file(i), c]);
  return makeZip([
    ['mimetype', 'application/epub+zip'],
    ['META-INF/container.xml', '<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="book.opf" media-type="application/oebps-package+xml"/></rootfiles></container>'],
    ['book.opf', `<?xml version="1.0" encoding="utf-8"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">${escape(id)}</dc:identifier><dc:title>${escape(book.title)}</dc:title><dc:language>${lang}</dc:language><meta property="dcterms:modified">${new Date().toISOString().slice(0, 19)}Z</meta></metadata><manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>${list.map(([f], i) => `<item id="c${i}" href="${f}" media-type="application/xhtml+xml"/>`).join('')}</manifest><spine>${list.map((_, i) => `<itemref idref="c${i}"/>`).join('')}</spine></package>`],
    ['nav.xhtml', page(book.title, `<nav epub:type="toc"><ol>${list.map(([f, c]) => `<li><a href="${f}">${escape(c.title)}</a></li>`).join('')}</ol></nav>`)],
    ...list.map(([f, c]) => [f, page(c.title, `${c.front ? '' : `<h1>${escape(c.title)}</h1>`}${c.paras.map((p) => `<p>${escape(p)}</p>`).join('\n')}`)]),
  ]);
}
