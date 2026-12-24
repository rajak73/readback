// Makes the one-file page that works without a server.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { page } from '../src/page.js';
const html = page({ example: JSON.parse(readFileSync(new URL('../web/example.json', import.meta.url), 'utf8')) });
mkdirSync(new URL('../dist/', import.meta.url), { recursive: true });
writeFileSync(new URL('../dist/readback.html', import.meta.url), html);
console.log(`dist/readback.html, ${Math.round(html.length / 1024)} KB`);
