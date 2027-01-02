import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// A stand-in for the downloaded engine. It gives each text back, and is slow, stops, fails or names its models when a text asks for it.
const WORKER = `
const { parentPort } = require('node:worker_threads'); const loaded = new Set();
parentPort.on('message', ({ id, name, args }) => {
  if (name === 'loadTranslationModel' && args[1].model) loaded.add(args[0].from + '>' + args[0].to);
  if (name === 'freeTranslationModel') loaded.delete(args[0].from + '>' + args[0].to);
  const texts = name === 'translate' ? args[0].texts.map((t) => t.text) : [];
  if (texts.some((t) => t.includes('EXIT'))) process.exit(3);
  else if (texts.some((t) => t.includes('THROW'))) setTimeout(() => { throw new Error('out of memory'); });
  else setTimeout(() => parentPort.postMessage({ id, result: texts.map((text) => ({ target: { text: text === 'MODELS' ? args[0].models.map((m) => m.from + '>' + m.to).filter((m) => loaded.has(m)).join() + (loaded.size > args[0].models.length ? ' and more' : '') : text } })) }), texts.some((t) => t.includes('SLOW')) ? 1500 : 0);
});`;

/** Makes a folder for READBACK_CACHE with the stand-in and empty models, and returns its path. */
export async function fakeEngine(pairs = ['fr-en']) {
  const cache = await mkdtemp(join(tmpdir(), 'readback-'));
  const engine = join(cache, 'engine-0.4.9-1'); await mkdir(engine);
  await writeFile(join(engine, 'package.json'), '{"type":"commonjs"}');
  await writeFile(join(engine, 'translator-worker.js'), WORKER);
  for (const pair of pairs) { await mkdir(join(cache, pair)); for (const file of ['ready', 'model', 'vocab']) await writeFile(join(cache, pair, file), 'x'); }
  return cache;
}
