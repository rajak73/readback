import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// A stand-in for the downloaded engine. It gives each text back, and is slow, stops or fails when a text asks for it.
const WORKER = `
const { parentPort } = require('node:worker_threads');
parentPort.on('message', ({ id, name, args }) => {
  const texts = name === 'translate' ? args[0].texts.map((t) => t.text) : [];
  if (texts.some((t) => t.includes('EXIT'))) process.exit(3);
  else if (texts.some((t) => t.includes('THROW'))) setTimeout(() => { throw new Error('out of memory'); });
  else setTimeout(() => parentPort.postMessage({ id, result: texts.map((text) => ({ target: { text } })) }), texts.some((t) => t.includes('SLOW')) ? 1500 : 0);
});`;

/** Makes a folder for READBACK_CACHE with the stand-in and an empty French to English model, and returns its path. */
export async function fakeEngine() {
  const cache = await mkdtemp(join(tmpdir(), 'readback-'));
  const engine = join(cache, 'engine-0.4.9-1'); const model = join(cache, 'fr-en');
  await mkdir(engine); await mkdir(model);
  await writeFile(join(engine, 'package.json'), '{"type":"commonjs"}');
  await writeFile(join(engine, 'translator-worker.js'), WORKER);
  for (const file of ['ready', 'model', 'vocab']) await writeFile(join(model, file), 'x');
  return cache;
}
