import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// A stand-in for the downloaded engine. What it does with a text depends on that text.
const WORKER = `
const { parentPort } = require('node:worker_threads');
parentPort.on('message', ({ id, name, args }) => {
  const texts = name === 'translate' ? args[0].texts.map((t) => t.text) : [];
  if (texts.some((t) => t.includes('EXIT'))) process.exit(3);
  else if (texts.some((t) => t.includes('THROW'))) setTimeout(() => { throw new Error('out of memory'); });
  else parentPort.postMessage({ id, result: texts.map((text) => ({ target: { text } })) });
});`;
const cache = await mkdtemp(join(tmpdir(), 'readback-'));
test.after(() => rm(cache, { recursive: true }));
await mkdir(join(cache, 'engine-0.4.9-1')); await mkdir(join(cache, 'fr-en'));
await writeFile(join(cache, 'engine-0.4.9-1', 'package.json'), '{"type":"commonjs"}');
await writeFile(join(cache, 'engine-0.4.9-1', 'translator-worker.js'), WORKER);
for (const file of ['ready', 'model', 'vocab']) await writeFile(join(cache, 'fr-en', file), 'x');
process.env.READBACK_CACHE = cache;
const { localEngine } = await import('../src/engine-local.js');
const pair = { from: 'fr', to: 'en' };

test('a translation worker that stops ends the job with an error', { timeout: 10000 }, async () => {
  for (const [text, message] of [['EXIT', /stopped before it was done/], ['THROW', /out of memory/]]) {
    const engine = await localEngine({ workers: 2 });
    assert.deepEqual(await engine.translate(['Bonjour.'], pair), ['Bonjour.']);
    await assert.rejects(engine.translate([text], pair), message);
    // Both workers are needed here, so the one that is gone must answer too.
    await assert.rejects(engine.translate(Array(64).fill('Bonjour.'), pair), message);
    await engine.close();
  }
});

test('the local page starts a new engine after a worker stopped', { timeout: 20000 }, async (t) => {
  const server = spawn(process.execPath, ['src/cli.js'], { cwd: new URL('..', import.meta.url), env: process.env });
  t.after(() => server.kill());
  const address = await new Promise((yes, no) => {
    server.stdout.on('data', (d) => { const at = String(d).match(/http:\/\/[\d.:]+/); if (at) yes(at[0]); });
    server.on('exit', () => no(new Error('The server did not start.')));
  });
  const file = (text) => ({ name: 'book.txt', data: Buffer.from(text).toString('base64') });
  const check = async (text) => {
    const body = JSON.stringify({ source: file('The dog ran.'), target: file(text), from: 'en', to: 'fr' });
    const r = await fetch(`${address}/check`, { method: 'POST', headers: { 'content-type': 'application/json' }, body });
    return JSON.parse((await r.text()).trim().split('\n').at(-1));
  };
  assert.match((await check('EXIT')).error, /stopped before it was done/);
  assert.equal((await check('Le chien courut.')).result.about.lines, 1);
});
