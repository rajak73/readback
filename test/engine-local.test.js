import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { rm } from 'node:fs/promises';
import { fakeEngine } from './fake-engine.js';

const cache = await fakeEngine();
test.after(() => rm(cache, { recursive: true }));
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
