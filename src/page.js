// Puts the page, its style and its code into one file. With results, that file is a report anyone can open.
import { readFileSync } from 'node:fs';
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const plain = (code, file) => {
  const output = code.replace(/^import .*;$/gm, '').replace(/^export /gm, '');
  const leftover = output.match(/^\s*(?:import|export)\b.*$/gm);
  if (leftover) throw new Error(`Unsupported import/export statement left in ${file}: ${leftover[0].trim()}`);
  return output;
};
const CODE = ['src/zip.js', 'src/book.js', 'src/words.js', 'src/lexicon.js', 'src/align.js', 'src/weights.js', 'src/watch.js', 'src/checks.js', 'src/run.js'];
const SHEET = ['src/workbook.js', 'src/sheet.js']; // used by the page itself, and not by the worker that compares the books

export function page({ data = null, example = null, served = false } = {}) {
  // Each file keeps its own names, and passes on only what it exports.
  const owners = new Map();
  const part = (f) => {
    const code = read(f); const names = [...code.matchAll(/^export (?:async )?(?:const|function\*?) (\w+)/gm)].map((m) => m[1]);
    if (names.length !== code.match(/^export /gm)?.length) throw new Error(`An export of ${f} is written in a way the page does not know.`);
    for (const name of names) {
      const previous = owners.get(name);
      if (previous) throw new Error(`Duplicate export "${name}" in ${previous} and ${f}`);
      owners.set(name, f);
    }
    return `const { ${names.join(', ')} } = (() => {\n${plain(code, f)}\nreturn { ${names.join(', ')} };\n})();`;
  };
  const parts = CODE.map(part);
  const app = plain(read('web/app.js'), 'web/app.js');
  const script = `(() => {\n'use strict';\nconst EXAMPLE = ${safe(example)};\nfunction bookTools() {\n${parts.join('\n')}\nreturn { readBook, review, openZip, makeZip, spans, without, decode, escape };\n}\nconst { openZip, makeZip, spans, without, decode, escape } = bookTools();\n${SHEET.map(part).join('\n')}\n${app}\n})();`;
  if (/<\/script/i.test(script)) throw new Error('The code would close its own script tag.');
  return read('web/index.html').replace('<html lang="en">', () => `<html lang="en" data-served="${served ? 'yes' : 'no'}">`).replace('/*STYLE*/', () => read('web/style.css')).replace('id="data">null<', () => `id="data">${safe(data)}<`).replace('/*SCRIPT*/', () => script);
}
const safe = (x) => JSON.stringify(x).replace(/</g, '\\u003c').replace(/\u2028|\u2029/g, ' ');

/** The served page answers this computer only. Checking the host also stops other websites that point their own name here. */
export function allowed({ host, origin }, port) {
  return [`127.0.0.1:${port}`, `localhost:${port}`].includes(host) && (!origin || origin === `http://${host}`);
}
