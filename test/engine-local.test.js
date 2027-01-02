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

/** Starts the local page. post() sends it two small books and gives the answer back as it comes in. */
async function localPage(t) {
  const server = spawn(process.execPath, ['src/cli.js'], { cwd: new URL('..', import.meta.url), env: process.env });
  t.after(() => server.kill());
  const address = await new Promise((yes, no) => {
    server.stdout.on('data', (d) => { const at = String(d).match(/http:\/\/[\d.:]+/); if (at) yes(at[0]); });
    server.on('exit', () => no(new Error('The server did not start.')));
  });
  const file = (text) => ({ name: 'book.txt', data: Buffer.from(text).toString('base64') });
  const post = (text, signal) => fetch(`${address}/check`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ source: file('The dog ran.'), target: file(text), from: 'en', to: 'fr' }), signal });
  const said = async (r) => (await r.text()).trim().split('\n').map((l) => JSON.parse(l));
  return { post, said, check: async (text) => (await said(await post(text))).at(-1) };
}

test('the local page starts a new engine after a worker stopped', { timeout: 20000 }, async (t) => {
  const { check } = await localPage(t);
  assert.match((await check('EXIT')).error, /stopped before it was done/);
  assert.equal((await check('Le chien courut.')).result.about.lines, 1);
});
test('after a check is cancelled the next one waits for it, and a running one is not disturbed', { timeout: 20000 }, async (t) => {
  const { post, said, check } = await localPage(t); await check('Le chien courut.'); // so that the engine is there
  const wait = (ms) => new Promise((r) => setTimeout(r, ms)); const stop = new AbortController(); const first = assert.rejects(post('SLOW. Le chien courut.', stop.signal), /aborted/);
  await wait(300); stop.abort(); await first; await wait(100); const next = post('SLOW. Le chien courut.').then(said);
  await wait(1900); // by now the first has ended, and the next one is being read
  assert.match((await check('Le chien courut.')).error, /Another book is being checked/);
  const steps = await next; assert.match(steps[0].step, /cancelled check to end/); assert.equal(steps.at(-1).result.about.lines, 2);
});
