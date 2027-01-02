// Writes and reads Excel workbooks (.xlsx), as far as a sheet of text needs it. Works in Node and in a browser.
import { openZip, makeZip } from './zip.js';
import { spans, without, decode, escape } from './book.js';

const LONGEST = 32767; // letters in one cell. Excel calls a file with more of them damaged
/** What a cell can hold of a text. */
export const cellText = (x) => String(x).replace(/\r\n?/g, '\n').replace(/[^\t\n\x20-\ud7ff\ue000-\ufffd\u{10000}-\u{10ffff}]/gu, '').slice(0, LONGEST).replace(/[\ud800-\udbff]$/, '');
// In a workbook "_x0041_" stands for "A", so a text that has just that is written in another way.
const code = (x) => escape(cellText(x).replace(/_(?=x[\da-f]{4}_)/gi, '_x005F_'));
const uncode = (x) => decode(x).replace(/_x([\da-f]{4})_/gi, (_, n) => String.fromCharCode(parseInt(n, 16))).replace(/\r\n?/g, '\n');

const letters = (n) => (n < 26 ? '' : letters(Math.floor(n / 26) - 1)) + String.fromCharCode(65 + (n % 26));
const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'; const MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const KIND = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'; const LINKS = 'http://schemas.openxmlformats.org/package/2006/relationships';
const links = (...list) => `${XML}<Relationships xmlns="${LINKS}">${list.map(([kind, target], i) => `<Relationship Id="rId${i + 1}" Type="${KIND}/${kind}" Target="${target}"/>`).join('')}</Relationships>`;
// The looks of a cell, by number: 1 text, 2 a heading, 3 a cell to fill in, 4 a number. "49" keeps what is typed as text, so that "=1" is no formula and "1-2" is no date.
const fill = (colour) => `<fill><patternFill patternType="solid"><fgColor rgb="FF${colour}"/><bgColor indexed="64"/></patternFill></fill>`;
const look = (font, colour) => `<xf numFmtId="49" fontId="${font}" fillId="${colour}" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>`;
const STYLES = `${XML}<styleSheet xmlns="${MAIN}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>${fill('E7E6E6')}${fill('FFF8E1')}</fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="5"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>${look(0, 0)}${look(1, 2)}${look(0, 3)}<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
// How many lines a text takes in a column, rather too many than too few: LibreOffice gives every row one line unless the file says more.
// A Chinese or Korean letter counts as three, because it is wider and higher.
const height = (text, width) => text.split('\n').reduce((n, l) => n + Math.max(1, Math.ceil((l.length + 2 * (l.match(/[\u2e80-\uffdc]/g)?.length ?? 0)) / width)), 0);

/**
 * A workbook with one sheet. rows: cells of text or numbers, the first row with the headings.
 * name: of the sheet. open: the headings of the columns that someone fills in. choose: the one of them where a list offers yes and no.
 */
export function toXlsx(rows, { name, open, choose }) {
  const [head] = rows; const texts = new Map(); const id = (x) => { if (!texts.has(x)) texts.set(x, texts.size); return texts.get(x); };
  const cell = (x, at, style) => (typeof x === 'number' ? `<c r="${at}" s="4"><v>${x}</v></c>` : `<c r="${at}" s="${style}"${x === '' ? '/>' : ` t="s"><v>${id(x)}</v></c>`}`);
  const widths = head.map((title, i) => (open.includes(title) && title !== choose ? 40 : Math.min(50, rows.reduce((n, r) => Math.max(n, String(r[i]).length), 0) + 2))); const c = letters(head.indexOf(choose));
  const lines = rows.map((r, y) => `<row r="${y + 1}" ht="${Math.min(409, 15 * Math.max(...r.map((x, i) => height(String(x), widths[i]))))}">${r.map((x, i) => cell(x, `${letters(i)}${y + 1}`, y ? (open.includes(head[i]) ? 3 : 1) : 2)).join('')}</row>`);
  // Anything else may be written there too. The list is only an offer.
  const list = rows.length > 1 ? `<dataValidations count="1"><dataValidation type="list" allowBlank="1" showErrorMessage="0" sqref="${c}2:${c}${rows.length}"><formula1>"yes,no"</formula1></dataValidation></dataValidations>` : '';
  const sheet = `${XML}<worksheet xmlns="${MAIN}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${lines.join('')}</sheetData>${list}</worksheet>`;
  const part = (file, kind) => `<Override PartName="/xl/${file}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.${kind}+xml"/>`;
  return makeZip([
    ['[Content_Types].xml', `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${part('workbook', 'sheet.main')}${part('worksheets/sheet1', 'worksheet')}${part('styles', 'styles')}${part('sharedStrings', 'sharedStrings')}</Types>`],
    ['_rels/.rels', links(['officeDocument', 'xl/workbook.xml'])],
    ['xl/workbook.xml', `${XML}<workbook xmlns="${MAIN}" xmlns:r="${KIND}"><bookViews><workbookView/></bookViews><sheets><sheet name="${code(name)}" sheetId="1" r:id="rId1"/></sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', links(['worksheet', 'worksheets/sheet1.xml'], ['styles', 'styles.xml'], ['sharedStrings', 'sharedStrings.xml'])],
    ['xl/worksheets/sheet1.xml', sheet],
    ['xl/styles.xml', STYLES],
    ['xl/sharedStrings.xml', `${XML}<sst xmlns="${MAIN}" uniqueCount="${texts.size}">${[...texts.keys()].map((x) => `<si><t xml:space="preserve">${code(x)}</t></si>`).join('')}</sst>`],
  ]);
}

const elements = (xml, name) => spans(xml, new RegExp(`<${name}(?=[\\s>])([^<>]*)(?<!/)>`, 'g'), () => `</${name}>`);
const attribute = (tag, name) => decode(tag.match(new RegExp(`(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`))?.slice(1).find((x) => x !== undefined) ?? '');
/** The text of a cell, which can be in several pieces. How to say it, which Japanese cells can have, is no part of it. */
const textOf = (xml) => uncode([...elements(without(xml, /<rPh(?=[\s>])[^<>]*(?<!\/)>/g, () => '</rPh>'), 't')].map((t) => t.inside).join(''));
const WIDEST = 200; // columns that are read. A sheet made here has eleven
const MOST = 5e6; // cells in all. A small file can ask for far more, and the page would stand still

/** The sheets of a workbook, in their order, each as rows of cells. Every cell is given as text, and one that shows an error as an empty one. */
export async function fromXlsx(bytes) {
  const zip = openZip(bytes); const read = async (name) => (await zip.text(name))?.replace(/<(\/?)[\w.-]+:(?=\w)/g, '<$1'); // some programs write <x:row> for <row>
  /** The parts a part of the workbook points to: [{ id, kind, file }]. */
  const linksOf = async (file) => {
    const [folder, name] = [file.replace(/[^/]*$/, ''), file.replace(/^.*\//, '')]; const xml = (await read(`${folder}_rels/${name}.rels`)) ?? '';
    return [...xml.matchAll(/<Relationship(?=\s)([^<>]*)>/g)].map(([, tag]) => { const to = attribute(tag, 'Target'); return { id: attribute(tag, 'Id'), kind: attribute(tag, 'Type').replace(/^.*\//, ''), file: to.startsWith('/') ? to.slice(1) : folder + to }; });
  };
  const main = (await linksOf('')).find((l) => l.kind === 'officeDocument')?.file; const book = main?.endsWith('.xml') ? await read(main) : null;
  if (!book || !/<workbook[\s>]/.test(book)) throw new Error('This is not an Excel workbook. Open it in the program it comes from, save it as .xlsx or .csv, and load that file.');
  const parts = await linksOf(main); const shared = parts.find((l) => l.kind === 'sharedStrings');
  const texts = [...elements((shared && (await read(shared.file))) ?? '', 'si')].map((s) => textOf(s.inside)); const sheets = []; let cells = 0;
  for (const [, tag] of book.matchAll(/<sheet(?=\s)([^<>]*)>/g)) {
    const part = parts.find((l) => l.kind === 'worksheet' && l.id === attribute(tag, '[\\w.-]+:id')); if (!part) continue; // a sheet with only a chart
    parts.splice(parts.indexOf(part), 1); const rows = []; // no two sheets have the same part
    for (const { inside } of elements((await read(part.file)) ?? '', 'row')) {
      const row = [];
      for (const { m: [, c], inside: x } of elements(inside.replace(/<c(?=[\s/])([^<>]*)\/>/g, '<c$1></c>'), 'c')) {
        // Empty cells are mostly left out, so a cell tells where it stands. One that does not comes right after the one before it.
        const [place] = attribute(c, 'r').match(/^[A-Z]+/) ?? []; const at = place ? [...place].reduce((n, l) => n * 26 + l.charCodeAt(0) - 64, 0) - 1 : row.length; if (at >= WIDEST) continue;
        const kind = attribute(c, 't'); const value = [...elements(x, 'v')][0]?.inside ?? ''; while (row.length < at) row.push('');
        row[at] = kind === 's' ? texts[Number(value)] ?? '' : kind === 'inlineStr' ? textOf(x) : kind === 'e' ? '' : uncode(value);
      }
      rows.push(row); cells += row.length; if (cells > MOST) throw new Error('This workbook is far bigger than any sheet from a Readback report.');
    }
    sheets.push(rows);
  }
  return sheets;
}
