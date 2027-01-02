#!/usr/bin/env node
import { readFile, writeFile, mkdir, appendFile, chmod, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { basename, dirname, join, relative } from 'node:path';
import { parseArgs } from 'node:util';
import { readBook, plain, toEpub, toText } from './book.js';
import { translateBook, review } from './run.js';
import { localEngine } from './engine-local.js';
import { llmEngine, PROVIDERS, languageName } from './engine-llm.js';
import { estimate, dollars, PRICED } from './cost.js';
import { page, allowed } from './page.js';

const HELP = `readback                                     open the page on this computer
readback check book.docx translation.epub    check a translation you have
readback translate book.docx                 translate, then check
readback clean folder                        remove the work file left in a results folder

  --from en --to fr      languages, as two letters
  --out folder           where the results go (default: next to the book)
  --provider name        use a paid AI model for the work: ${Object.keys(PROVIDERS).join(' or ')}
                         Put your key in ${PROVIDERS.anthropic.key} (or ${PROVIDERS.compatible.key}).
  --model name --url address
  --judge                check only: also have the paid model read every line
  --words words.csv      your own word list: original,translation on each line
  --style "text"         what the translator should know about your voice
  --port number          port for the local page (default: any free port)
  --yes                  do not stop to show what goes to the paid model and its price

Ctrl+C stops a job. The same command, given again, goes on where it was.

Without --provider everything runs on this computer, free. That translation is
rough. It is good enough to read back a book, not to publish one.`;

let parsed;
try {
  parsed = parseArgs({ allowPositionals: true, options: { from: { type: 'string', default: 'en' }, to: { type: 'string', default: 'fr' }, out: { type: 'string' }, provider: { type: 'string' }, model: { type: 'string' }, url: { type: 'string' }, judge: { type: 'boolean' }, words: { type: 'string' }, style: { type: 'string' }, yes: { type: 'boolean' }, port: { type: 'string', default: '0' }, help: { type: 'boolean' } } });
} catch (e) {
  if (e?.code === 'ERR_PARSE_ARGS_UNKNOWN_OPTION') {
    const opt = e.message.match(/--?[\w-]+/)?.[0];
    console.error(opt ? `There is no option ${opt}.` : e.message);
    console.log(HELP);
    process.exitCode = 1;
  } else if (e?.code === 'ERR_PARSE_ARGS_INVALID_OPTION_VALUE') {
    const opt = e.message.match(/--?[\w-]+/)?.[0];
    const missing = /argument missing/.test(e.message);
    console.error(!opt ? e.message : missing ? `${opt} needs a value${opt === '--to' ? ', such as --to fr' : ''}.` : `${opt} does not take a value.`);
    console.log(HELP);
    process.exitCode = 1;
  } else {
    throw e;
  }
}
const { values: o = {}, positionals: [job, first, second] = [] } = parsed ?? {};
const say = (t) => process.stderr.write(`${process.stderr.isTTY ? '\r\x1b[K' : ''}${t}${process.stderr.isTTY ? '' : '\n'}`);
let lastSaid = 0;
const progress = (step, done, all) => { if (process.stderr.isTTY || done >= all || Date.now() - lastSaid > 15000) { lastSaid = Date.now(); say(all > 1 ? `${step}: ${done} of ${all}` : step); } };

const WORK = 'work.jsonl';
/** A path as it has to be typed in a terminal. */
const typed = (path) => (/^[\w./:-]+$/.test(path) ? path : process.platform === 'win32' ? `"${path}"` : `'${path.replaceAll("'", "'\\''")}'`);
/** How this program was started, for a command that can be copied. */
const ME = basename(process.argv[1]) === 'cli.js' ? `node ${typed(relative('', process.argv[1]))}` : 'readback';
/** Writes a result. It holds the text of a book, so only this account on the computer may read it. */
async function put(path, content) { await writeFile(path, content, { mode: 0o600 }); await chmod(path, 0o600); }

/** Finished lines are kept in a file, so a job that stops can go on where it was. */
async function openStore(path) {
  await chmod(path, 0o600).catch(() => { /* there is no such file yet */ });
  const map = new Map(); let fresh = [];
  for (const line of (await readFile(path, 'utf8').catch(() => '')).split('\n')) { try { const [k, v] = JSON.parse(line); map.set(k, v); } catch { /* a line cut short when the job stopped */ } }
  return {
    get size() { return map.size; }, get: (k) => map.get(k), set: (k, v) => { map.set(k, v); fresh.push(JSON.stringify([k, v])); },
    async save() { const lines = fresh; fresh = []; if (lines.length) await appendFile(path, `${lines.join('\n')}\n`, { mode: 0o600 }); },
  };
}
/** Removes the work file, and only if this tool made it. */
async function clean(folder) {
  const path = join(folder, WORK); const [line] = (await readFile(path, 'utf8')).split('\n', 1);
  let ours = false; try { const pair = JSON.parse(line); ours = Array.isArray(pair) && pair.length === 2 && pair.every((x) => typeof x === 'string'); } catch { /* not one of ours */ }
  if (!ours) throw new Error(`${path} was not made by Readback, so it was left alone.`);
  await rm(path);
  console.log(`Removed ${path}. Other results in that folder still hold the text of your book. Delete them yourself when you no longer need them.`);
}
const list = (csv) => csv.split(/\r?\n/).map((l) => l.split(/[,;\t]/).map((x) => x.trim().replace(/^"|"$/g, ''))).filter(([a, b]) => a && b).map(([from, to]) => ({ from, to }));

/** What is about to go to a paid model, and what that may cost. */
function announce(paid, { job, source, target, begun }) {
  const start = 'Run the same command with --yes to start.';
  if (job === 'check' && !o.judge) return `Without --judge, ${paid.name} gets nothing, unless the free reader cannot be loaded. Then the whole translation goes there to be read back, and you pay for that.\n${start}`;
  const words = source.chapters.flatMap((c) => c.paras).join(' ').split(/\s+/).length;
  const tokens = estimate(source, target); const price = dollars(paid, tokens); const [read, written] = tokens.map((n) => Math.ceil(n / 1000).toLocaleString('en'));
  return `Your book has ${words.toLocaleString('en')} words. ${job === 'translate' ? 'Translating and checking' : 'Checking'} it sends about ${read} thousand tokens to ${paid.name}, and gets about ${written} thousand back.
${price === null ? 'The price of this model is not known here.' : `That is about $${price.toFixed(2)} at the prices of ${PRICED}.`} What the model uses to think is billed too and not counted here, so expect to pay more.${begun ? `\nLines already in ${WORK} are not sent again, so it may also be less.` : ''}
You pay the provider for this. The text of your book goes to them.\n${start}`;
}
/** What was really used. Requests that were broken off are not in it, because no count came back. */
function spent(paid) {
  const [read, written] = paid.used.map((n) => n.toLocaleString('en')); const price = dollars(paid, paid.used);
  return `${paid.name} read ${read} tokens and wrote ${written}, thinking included.${price === null ? '' : ` That is about $${price.toFixed(2)}.`}`;
}

async function main() {
  if (o.help || (job && !['check', 'translate', 'clean'].includes(job))) { console.log(HELP); process.exitCode = o.help ? 0 : 1; return; }
  if (!job) return serve();
  if (!first || (job === 'check' && !second)) throw new Error({ check: 'Give your book and its translation.', translate: 'Give your book.', clean: 'Give the folder with the results.' }[job]);
  if (job === 'clean') return clean(first);
  if (o.from === o.to) throw new Error('The two languages are the same.');
  const source = await readBook(await readFile(first), first);
  let target = job === 'check' ? await readBook(await readFile(second), second) : undefined;
  const out = o.out ?? join(dirname(first), `${basename(first).replace(/\.\w+$/, '')}-${o.to}`); await mkdir(out, { recursive: true, mode: 0o700 });
  const work = join(out, WORK); const store = await openStore(work);
  const paid = o.provider && llmEngine({ provider: o.provider, key: process.env[PROVIDERS[o.provider]?.key], model: o.model, base: o.url });
  if (o.judge && !paid) throw new Error('--judge needs --provider.');
  if (paid && !o.yes) { console.log(announce(paid, { job, source, target, begun: store.size > 0 })); return; }
  let free; const local = async () => (free ??= await localEngine({ say }));
  let glossary = o.words ? list(plain(await readFile(o.words), o.words)) : undefined;
  const stop = new AbortController(); const { signal } = stop;
  process.once('SIGINT', () => { say('Stopping. Press Ctrl+C again to quit at once.\n'); stop.abort(new Error('Stopped.')); free?.close(); });
  try {
    if (job === 'translate') {
      const made = await translateBook(source, { engine: paid || await local(), from: o.from, to: o.to, glossary, style: o.style, store, signal, onProgress: progress });
      target = made.book; glossary = made.glossary;
      await put(join(out, 'translation.epub'), toEpub(target, o.to)); await put(join(out, 'translation.txt'), toText(target));
      if (glossary.length) await put(join(out, 'words.csv'), `${glossary.map((g) => `${g.from},${g.to}`).join('\n')}\n`);
    }
    // Prefer a separate reader: the model that wrote the translation might repair its own slips.
    let reader = null;
    try {
      reader = await local();
      if (paid) await reader.translate([], { from: o.to, to: o.from });
    } catch (e) { if (!paid || signal.aborted) throw e; say(`${e.message} The paid model reads the book back instead.\n`); reader = paid; }
    const data = await review(source, target, { from: o.from, to: o.to, engine: reader, judge: paid && (o.judge || job === 'translate') ? paid : undefined, glossary: o.words ? glossary : [], store, signal, onProgress: progress });
    await put(join(out, 'report.html'), page({ data }));
    say(''); console.log(`${data.list.length} spots to check in ${data.about.lines} lines. Open ${join(out, 'report.html')}`);
    if (data.about.notReadBack) console.log(`${data.about.notReadBack} of these lines could not be read back, so they were checked less closely. Run the same command again to try them once more.`);
    console.log(`${WORK} in that folder keeps lines of your book, so that running this again is quick. To remove it: ${ME} clean ${typed(dirname(work))}`);
    if (job === 'translate' && !paid) console.log(`This ${languageName(o.to)} is a rough machine draft. Do not publish it.`);
  } catch (error) {
    const e = signal.aborted ? signal.reason : error;
    throw store.size ? new Error(`${e.message}\nWhat is finished is kept in ${work}. Run the same command again to go on from there.`, { cause: e }) : e;
  } finally {
    await store.save(); await free?.close();
    if (paid?.used.some(Boolean)) { say(''); console.log(spent(paid)); }
  }
}

/** The page on this computer only. Other machines and other websites are refused. */
async function serve() {
  let engine; let active;
  // The engine outlives the first response. Send model downloads to the current check.
  const say = (step) => active?.tell({ step });
  const server = createServer(async (req, res) => {
    const { port } = server.address();
    if (!allowed(req.headers, port)) {
      res.writeHead(403, { 'content-type': 'text/plain; charset=utf-8' });
      res.end(`Readback answers only this computer. Open http://127.0.0.1:${port} in your browser.`);
      return;
    }
    if (req.method === 'GET' && req.url === '/') { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(page({ served: true, example: JSON.parse(await readFile(new URL('../web/example.json', import.meta.url), 'utf8')) })); return; }
    if (req.method !== 'POST' || req.url !== '/check' || !/^application\/json/.test(req.headers['content-type'] ?? '')) { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'content-type': 'application/x-ndjson' });
    const tell = (x) => { if (!res.destroyed) res.write(`${JSON.stringify(x)}\n`); };
    const stop = new AbortController(); const { signal } = stop; let over;
    res.once('close', () => { if (!res.writableEnded) stop.abort(); });
    try {
      const parts = []; let size = 0; for await (const p of req) { size += p.length; if (size > 150e6) throw new Error('These files are too big.'); parts.push(p); }
      // A cancelled check still finishes the lines it has begun. The next one waits for that.
      if (active?.signal.aborted) { tell({ step: 'Waiting for the cancelled check to end' }); await active.over; }
      if (active) throw new Error('Another book is being checked. Wait until it is done.');
      active = { tell, signal, over: new Promise((done) => { over = done; }) };
      const { source, target, from, to } = JSON.parse(Buffer.concat(parts)); const open = (f) => readBook(new Uint8Array(Buffer.from(f.data, 'base64')), String(f.name));
      for (const l of [from, to]) if (!/^[a-z]{2,3}$/.test(l)) throw new Error('That language is not known.');
      const onProgress = (step, done, all) => tell({ step, done, all });
      const a = await open(source);
      signal.throwIfAborted();
      engine ??= await localEngine({ say });
      const options = { engine, from, to, onProgress, signal };
      const b = target ? await open(target) : (await translateBook(a, options)).book;
      tell({ result: await review(a, b, options) });
    } catch (e) {
      if (!signal.aborted) {
        tell({ error: e.message });
        // One of its threads may be gone, so the next check starts a new engine.
        if (over) { await engine?.close(); engine = undefined; }
      }
    }
    finally { if (over) { active = undefined; over(); } if (!res.destroyed) res.end(); }
  });
  const port = Number(o.port);
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error(`--port needs a number from 0 to 65535, not "${o.port}".`);
  await new Promise((ready, fail) => { server.once('error', fail); server.listen(port, '127.0.0.1', ready); }).catch((e) => {
    const why = { EADDRINUSE: 'is already in use', EACCES: 'may not be used by this account' }[e.code];
    throw why ? new Error(`Port ${port} ${why}. Choose another with --port, or leave --port out for any free one.`) : e;
  });
  console.log(`Open http://127.0.0.1:${server.address().port} in your browser. Press Ctrl+C here to stop.`);
}
if (parsed) main().catch((e) => { say(''); console.error(e.code === 'ENOENT' ? `There is no file at ${e.path}.` : e.message); process.exitCode = 1; });
