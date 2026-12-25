// Puts the page, its style and its code into one file. With results, that file is a report anyone can open.
import { readFileSync } from 'node:fs';
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const plain = (code) => code.replace(/^import .*;$/gm, '').replace(/^export /gm, '');
const CODE = ['src/zip.js', 'src/book.js', 'src/words.js', 'src/lexicon.js', 'src/align.js', 'src/weights.js', 'src/checks.js', 'src/run.js', 'web/app.js'];

export function page({ data = null, example = null, served = false } = {}) {
  // Each file keeps its own names, and passes on only what it exports.
  const parts = CODE.map((f) => {
    const code = read(f); const names = [...code.matchAll(/^export (?:async )?(?:const|function) (\w+)/gm)].map((m) => m[1]);
    return f === 'web/app.js' ? plain(code) : `const { ${names.join(', ')} } = (() => {\n${plain(code)}\nreturn { ${names.join(', ')} };\n})();`;
  });
  const script = `(() => {\n'use strict';\nconst EXAMPLE = ${safe(example)};\n${parts.join('\n')}\n})();`;
  if (/<\/script/i.test(script)) throw new Error('The code would close its own script tag.');
  return read('web/index.html').replace('<html lang="en">', () => `<html lang="en" data-served="${served ? 'yes' : 'no'}">`).replace('/*STYLE*/', () => read('web/style.css')).replace('id="data">null<', () => `id="data">${safe(data)}<`).replace('/*SCRIPT*/', () => script);
}
const safe = (x) => JSON.stringify(x).replace(/</g, '\\u003c').replace(/\u2028|\u2029/g, ' ');

/** The served page answers this computer only. Checking the host also stops other websites that point their own name here. */
export function allowed({ host, origin }, port) {
  return [`127.0.0.1:${port}`, `localhost:${port}`].includes(host) && (!origin || origin === `http://${host}`);
}
