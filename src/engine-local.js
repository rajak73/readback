// The free engine: Mozilla's Firefox translation models, run on this computer. Nothing of the book is sent anywhere.
// The engine (MPL-2.0) and the models are downloaded once, on first use, and kept in a folder.
import { Worker } from 'node:worker_threads';
import { createHash } from 'node:crypto';
import { gunzipSync } from 'node:zlib';
import { mkdir, readFile, writeFile, rename, access } from 'node:fs/promises';
import { homedir, availableParallelism } from 'node:os';
import { join } from 'node:path';

const ENGINE = 'https://registry.npmjs.org/@browsermt/bergamot-translator/-/bergamot-translator-0.4.9.tgz';
const ENGINE_SHA256 = '9011be93222d839d7448ffdf00549d53ce8f541fd782ffc79779d1756397c41f';
const MODELS = 'https://storage.googleapis.com/moz-fx-translations-data--303e-prod-translations-data';
export const FOLDER = process.env.READBACK_CACHE || join(homedir(), '.cache', 'readback');

const there = (p) => access(p).then(() => true, () => false);
const sha = (b) => createHash('sha256').update(b).digest('hex');
async function get(url, say) {
  say?.(`Downloading ${url.split('/').pop()}`);
  const r = await fetch(url).catch((e) => { throw new Error(`Could not reach ${new URL(url).host} (${e.cause?.code ?? e.message}).`); });
  if (!r.ok) throw new Error(`${new URL(url).host} answered ${r.status}.`);
  return Buffer.from(await r.arrayBuffer());
}
async function save(path, bytes) { await writeFile(`${path}.part`, bytes); await rename(`${path}.part`, path); }

export function patchWorker(source) {
  const call = 'readFile(url.pathname)';
  if (!source.includes(call)) throw new Error('The translation worker does not contain the expected file read.');
  return source.replace(call, "readFile(require('node:url').fileURLToPath(url))");
}

async function engineFolder(say) {
  const dir = join(FOLDER, 'engine-0.4.9-1');
  if (await there(join(dir, 'package.json'))) return dir;
  const packed = await get(ENGINE, say);
  if (sha(packed) !== ENGINE_SHA256) throw new Error('The downloaded engine is not the expected file, so it was not used.');
  await mkdir(dir, { recursive: true });
  const tar = gunzipSync(packed);
  for (let at = 0; at + 512 <= tar.length && tar[at];) {
    const name = tar.toString('utf8', at, at + 100).replace(/\0.*$/, ''); const size = parseInt(tar.toString('utf8', at + 124, at + 136), 8);
    const file = name.match(/^package\/worker\/([\w-]+\.(?:js|wasm))$/)?.[1];
    if (file) {
      const bytes = tar.subarray(at + 512, at + 512 + size);
      await save(join(dir, file), file === 'translator-worker.js' ? patchWorker(bytes.toString('utf8')) : bytes);
    }
    at += 512 + Math.ceil(size / 512) * 512;
  }
  await save(join(dir, 'package.json'), '{"type":"commonjs"}');
  return dir;
}

const pair = ({ from, to }) => `${from}-${to}`;
/** The steps from one language to another. Mozilla's models all start or end in English, so other pairs go through it. */
export const route = (from, to) => (from === 'en' || to === 'en' ? [{ from, to }] : [{ from, to: 'en' }, { from: 'en', to }]);

/** Downloads the models that are not here yet, or nothing at all when one of them does not exist. */
async function fetchModels(steps, say) {
  const names = ['model', 'lexicalShortlist', 'vocab', 'srcVocab', 'trgVocab']; const need = [];
  for (const step of steps) if (!await there(join(FOLDER, pair(step), 'ready'))) need.push(step);
  if (!need.length) return;
  const { models } = JSON.parse(await get(`${MODELS}/db/models.json`, say));
  const picks = need.map((step) => {
    const pick = models[pair(step)]?.find((m) => m.releaseStatus === 'Release');
    if (!pick) throw new Error(`The free engine cannot turn "${steps[0].from}" into "${steps.at(-1).to}". There is no model from "${step.from}" to "${step.to}".`);
    return [join(FOLDER, pair(step)), pick];
  });
  for (const [dir, pick] of picks) {
    await mkdir(dir, { recursive: true });
    for (const [name, f] of Object.entries(pick.files)) {
      if (!names.includes(name)) continue;
      const bytes = gunzipSync(await get(`${MODELS}/${f.path}`, say));
      if (f.uncompressedHash && sha(bytes) !== f.uncompressedHash) throw new Error('A downloaded model is damaged. Try again.');
      await save(join(dir, name), bytes);
    }
    await save(join(dir, 'ready'), pick.files.model.path);
  }
}
async function modelFiles(step) {
  const dir = join(FOLDER, pair(step));
  const read = async (n) => { const b = await readFile(join(dir, n)).catch(() => null); return b && b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
  const vocab = await read('vocab');
  return { model: await read('model'), shortlist: await read('lexicalShortlist'), vocabs: vocab ? [vocab] : [await read('srcVocab'), await read('trgVocab')] };
}

/** One translation thread. Every call to it is answered, or fails once the thread has stopped. */
function startWorker(file) {
  const thread = new Worker(file); const open = new Map(); let id = 0; let stopped;
  const stop = (e) => { stopped ??= e; for (const [, no] of open.values()) no(stopped); open.clear(); };
  thread.on('message', (m) => { const [yes, no] = open.get(m.id); open.delete(m.id); if (m.error) no(new Error(m.error.message)); else yes(m.result); });
  thread.on('error', stop);
  thread.on('exit', () => stop(new Error('The translation engine stopped before it was done. Try again.')));
  const call = (name, ...args) => new Promise((yes, no) => {
    if (stopped) { no(stopped); return; }
    open.set(++id, [yes, no]); thread.postMessage({ id, name, args });
  });
  return { call, thread, has: new Map() };
}

/** Returns { name, translate(texts, { from, to, onProgress, keep, signal }), close() }. keep(i, answer) is called as soon as an answer is in. */
export async function localEngine({ say, workers = Math.max(1, Math.min(4, availableParallelism() - 1)) } = {}) {
  const dir = await engineFolder(say);
  const crew = Array.from({ length: workers }, () => startWorker(join(dir, 'translator-worker.js')));
  const close = async () => { await Promise.all(crew.map((w) => w.thread.terminate())); };
  // A thread left running would keep the whole program from ending.
  try { await Promise.all(crew.map((w) => w.call('initialize', {}))); } catch (e) { await close(); throw e; }
  return {
    name: 'Firefox translation models, on this computer',
    rough: true,
    async translate(texts, { from, to, onProgress, keep, signal }) {
      signal?.throwIfAborted();
      const steps = route(from, to); const files = new Map();
      await fetchModels(steps, say);
      for (const step of steps) if (crew.some((w) => !w.has.has(pair(step)))) files.set(step, await modelFiles(step));
      signal?.throwIfAborted();
      const out = new Array(texts.length); const size = 32; let next = 0; let done = 0;
      await Promise.all(crew.map(async (w) => {
        // A model takes more than 100 MB in every worker, so those of an earlier job go first.
        for (const [name, step] of w.has) if (!steps.some((s) => pair(s) === name)) { await w.call('freeTranslationModel', step); w.has.delete(name); }
        for (const step of steps) if (!w.has.has(pair(step))) { await w.call('loadTranslationModel', step, files.get(step)); w.has.set(pair(step), step); }
        for (let start = next; start < texts.length && !signal?.aborted; start = next) {
          next += size;
          const part = texts.slice(start, start + size);
          const answers = await w.call('translate', { models: steps, texts: part.map((text) => ({ text, html: false })) });
          answers.forEach((r, i) => { out[start + i] = r.target.text.trim(); keep?.(start + i, out[start + i]); });
          if (signal?.aborted) return;
          onProgress?.(done += part.length, texts.length);
        }
      }));
      // Let every in-flight batch finish before the next request reuses these workers.
      signal?.throwIfAborted();
      return out;
    },
    close,
  };
}
