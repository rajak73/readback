import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { rm } from 'node:fs/promises';
import { fakeEngine } from './fake-engine.js';

const cache = await fakeEngine(['fr-en', 'en-de']);
test.after(() => rm(cache, { recursive: true }));
process.env.READBACK_CACHE = cache;
const { localEngine, route } = await import('../src/engine-local.js');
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

test('a pair without English goes through it, and the others do not', { timeout: 10000 }, async (t) => {
  assert.deepEqual(route('fr', 'en'), [pair]); assert.deepEqual(route('en', 'de'), [{ from: 'en', to: 'de' }]); assert.deepEqual(route('fr', 'de'), [pair, { from: 'en', to: 'de' }]);
  const engine = await localEngine({ workers: 2 }); t.after(() => engine.close());
  assert.deepEqual(await engine.translate(['MODELS'], pair), ['fr>en']);
  // By now one of the two models is there already.
  assert.deepEqual(await engine.translate(Array(64).fill('MODELS'), { from: 'fr', to: 'de' }), Array(64).fill('fr>en,en>de'));
  // Models that are no longer needed are not kept, since each takes more than 100 MB in every worker.
  assert.deepEqual(await engine.translate(['MODELS'], pair), ['fr>en']);
});
test('when a model does not exist nothing is downloaded, and the message names it', { timeout: 10000 }, async (t) => {
  const asked = []; const files = { model: { path: 'x.gz' } }; const real = globalThis.fetch; t.after(() => { globalThis.fetch = real; });
  globalThis.fetch = async (url) => { asked.push(url.split('/').pop()); return new Response(JSON.stringify({ models: { 'it-en': [{ releaseStatus: 'Release', files }], 'en-hr': [{ releaseStatus: 'Nightly', files }] } })); };
  const engine = await localEngine({ workers: 1 }); t.after(() => engine.close());
  await assert.rejects(engine.translate(['Ciao.'], { from: 'it', to: 'hr' }), /^Error: The free engine cannot turn "it" into "hr"\. There is no model from "en" to "hr"\.$/);
  await assert.rejects(engine.translate(['Bok.'], { from: 'hr', to: 'en' }), /cannot turn "hr" into "en"\. There is no model from "hr" to "en"/);
  assert.deepEqual(asked, ['models.json', 'models.json']);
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
  const post = (text, signal, from = 'en') => fetch(`${address}/check`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ source: file('The dog ran.'), target: file(text), from, to: 'fr' }), signal });
  const said = async (r) => (await r.text()).trim().split('\n').map((l) => JSON.parse(l));
  return { post, said, check: async (text, from) => (await said(await post(text, undefined, from))).at(-1) };
}

test('the local page starts a new engine after a worker stopped', { timeout: 20000 }, async (t) => {
  const { check } = await localPage(t);
  assert.match((await check('EXIT')).error, /stopped before it was done/);
  assert.equal((await check('Le chien courut.')).result.about.lines, 1);
});
test('the local page takes two languages without English', { timeout: 20000 }, async (t) => {
  const { check } = await localPage(t); const { rows } = (await check('MODELS', 'de')).result; assert.equal(rows.find((r) => r.b).k, 'fr>en,en>de');
});
test('after a check is cancelled the next one waits for it, and a running one is not disturbed', { timeout: 20000 }, async (t) => {
  const { post, said, check } = await localPage(t); await check('Le chien courut.'); // so that the engine is there
  const wait = (ms) => new Promise((r) => setTimeout(r, ms)); const stop = new AbortController(); const first = assert.rejects(post('SLOW. Le chien courut.', stop.signal), /aborted/);
  await wait(300); stop.abort(); await first; await wait(100); const next = post('SLOW. Le chien courut.').then(said);
  await wait(1900); // by now the first has ended, and the next one is being read
  assert.match((await check('Le chien courut.')).error, /Another book is being checked/);
  const steps = await next; assert.match(steps[0].step, /cancelled check to end/); assert.equal(steps.at(-1).result.about.lines, 2);
});
