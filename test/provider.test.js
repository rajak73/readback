// What happens when a paid AI model is slow, broken, too expensive or stopped. Nothing here leaves this computer.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { llmEngine } from '../src/engine-llm.js';
import { translateBook, review } from '../src/run.js';
import { estimate, dollars } from '../src/cost.js';
import { fakeEngine } from './fake-engine.js';

const pair = { from: 'en', to: 'fr' };
const numbered = (text) => [...text.replace(/^Word list:[^]*?Paragraphs:\n\n/, '').matchAll(/^\[(\d+)\] ([^]*?)(?=\n\n\[\d+\] |$(?![^]))/gm)].map((m) => ({ id: Number(m[1]), text: m[2] }));
const claude = (lines) => ({ stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify({ lines }) }], usage: { input_tokens: 10, output_tokens: 5 } });
const respond = (body, status = 200, headers = {}) => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status, headers });
/** An engine whose requests go to `answer(lines, body, n)`. */
const engineFor = (answer, more) => { let n = 0; return llmEngine({ key: 'k', pause: 1, fetcher: async (url, { body }) => { const b = JSON.parse(body); return answer(numbered(b.messages.at(-1).content), b, ++n); }, ...more }); };
const book = (paras) => ({ title: 'T', chapters: [{ title: 'One', front: false, paras }] });
const walk = (n, word = 'Mary') => Array.from({ length: n }, (_, i) => `We saw ${word} with Helen on day ${i} of the long walk.`);
async function listen(t, handler) {
  const server = createServer(handler); t.after(() => { server.closeAllConnections(); server.close(); });
  await new Promise((yes) => { server.listen(0, '127.0.0.1', yes); });
  return `http://127.0.0.1:${server.address().port}`;
}

test('a service that never answers is given up after two tries', { timeout: 10000 }, async (t) => {
  let asked = 0; const base = await listen(t, () => {});
  const engine = llmEngine({ key: 'k', base, pause: 1, limit: 100, fetcher: (...a) => { asked++; return fetch(...a); } });
  await assert.rejects(engine.judge([['a', 'b']], pair), /gave no answer within/); assert.equal(asked, 2);
  // An answer that begins and does not end is the same.
  const half = await listen(t, (req, res) => { res.writeHead(200).write('{"content":'); });
  await assert.rejects(llmEngine({ key: 'k', base: half, pause: 1, limit: 100 }).judge([['a', 'b']], pair), /gave no answer within/);
});
test('a group that takes too long is asked for in halves', { timeout: 10000 }, async () => {
  const sizes = []; const fetcher = async (url, { body, signal }) => {
    const lines = numbered(JSON.parse(body).messages[0].content); sizes.push(lines.length);
    if (lines.length > 20) await new Promise((yes, no) => { signal.addEventListener('abort', () => no(signal.reason)); });
    return respond(claude(lines.map((l) => ({ id: l.id, text: `<${l.text}>` }))));
  };
  const made = await llmEngine({ key: 'k', limit: 100, fetcher }).translate(walk(40), pair);
  assert.deepEqual(made, walk(40).map((l) => `<${l}>`)); assert.deepEqual(sizes, [40, 20, 20]);
});
test('stopping ends a request that is under way, and a wait for the next try', { timeout: 10000 }, async (t) => {
  for (const handler of [() => {}, (req, res) => { res.writeHead(529, { 'retry-after': '60' }).end(); }]) {
    let asked = 0; const stop = new AbortController(); const reason = new Error('Stopped.');
    const base = await listen(t, (req, res) => { asked++; handler(req, res); setTimeout(() => stop.abort(reason), 50); });
    await assert.rejects(llmEngine({ key: 'k', base }).judge([['a', 'b']], { ...pair, signal: stop.signal }), reason); assert.equal(asked, 1);
  }
});
test('an answer in an unknown form is said plainly, and asked for only once more', async () => {
  for (const body of ['{}', 'null', '[]', '<html>Sign in</html>', '{"content":"no"}', '']) {
    let n = 0; const engine = engineFor(() => { n++; return respond(body); });
    await assert.rejects(engine.judge([['a', 'b']], pair), /answered in a form this tool does not/, body); assert.equal(n, 2, body);
  }
  const other = llmEngine({ provider: 'compatible', model: 'm', base: 'http://localhost:1', pause: 1, fetcher: async () => respond({ error: { message: 'No such model: m' } }) });
  await assert.rejects(other.judge([['a', 'b']], pair), /does not know\. No such model: m$/);
  // One odd answer does not end a long job.
  assert.deepEqual(await engineFor((l, b, n) => respond(n === 1 ? '{}' : claude([]))).judge([['a', 'b']], pair), { problems: [null], unread: [] });
});
test('the reason for a refusal is given in plain words, with what the service said', async () => {
  for (const [status, words, tries] of [[400, /request was not accepted/, 1], [402, /no credit or a billing problem/, 1], [413, /too large/, 1], [418, /request failed \(error 418\)/, 1], [429, /too many requests/, 5], [500, /the service has a problem \(error 500\)/, 5], [529, /too busy/, 5]]) {
    let n = 0; const engine = engineFor(() => { n++; return respond({ type: 'error', error: { type: 'x', message: 'Their words' }, request_id: 'req_1' }, status); });
    await assert.rejects(engine.judge([['a', 'b']], pair), (e) => words.test(e.message) && e.message.endsWith('Their words (req_1)')); assert.equal(n, tries, String(status));
  }
  let n = 0; await assert.rejects(engineFor(() => { n++; return respond('', 500, { 'x-should-retry': 'false' }); }).judge([['a', 'b']], pair)); assert.equal(n, 1);
});
test('no part of the key is shown when a long message is cut', async () => {
  const key = `sk-${'secret'.repeat(5)}`;
  await assert.rejects(llmEngine({ key, fetcher: async () => respond(`${'x'.repeat(290)}${key}`, 400) }).judge([['a', 'b']], pair), (e) => !e.message.includes('sk-s') && e.message.length <= 400);
});

test('a note that points at no line is not taken for "nothing wrong"', async () => {
  for (const bad of [null, { id: 99, problem: 'It says hat.' }, { id: 1 }]) {
    const { unread } = await engineFor(() => respond(claude([bad]))).judge([['a', 'b'], ['c', 'd']], pair);
    assert.deepEqual(unread.sort(), [0, 1]);
  }
});
test('after another model took over, its answer is the one that counts', async () => {
  const text = (lines) => ({ type: 'text', text: JSON.stringify({ lines }).slice(0, lines.length ? undefined : 8) });
  const engine = engineFor(() => respond({ stop_reason: 'end_turn', content: [text([]), { type: 'fallback' }, text([{ id: 1, problem: 'wrong' }])] }));
  assert.deepEqual(await engine.judge([['a', 'b']], pair), { problems: ['wrong'], unread: [] });
});

test('a check that fails sends nothing more, and the next one sends only what is left', async () => {
  const source = book(walk(1000)); const target = book(walk(1000, 'Marie')); const store = new Map(); const sent = []; let broken = true;
  const judge = engineFor(async (lines, b, n) => {
    await new Promise((r) => setTimeout(r, n === 9 ? 1 : 10));
    if (broken && n >= 9) return respond('', 402);
    sent.push(...lines.map((l) => l.text)); return respond(claude(lines.filter((l) => l.text.includes('day 7 ')).map((l) => ({ id: l.id, problem: 'It says Marie.' }))));
  });
  await assert.rejects(review(source, target, { ...pair, judge, store }), /no credit/);
  const first = sent.length; assert.ok(first >= 8 * 40 && first <= 12 * 40, String(first)); assert.equal(store.size, first);
  broken = false; const result = await review(source, target, { ...pair, judge, store });
  assert.equal(sent.length, 1000); assert.equal(new Set(sent).size, 1000); assert.equal(result.about.judged, 1000);
  assert.deepEqual(result.rows.filter((r) => r.why.includes('It says Marie.')).length, 1);
  assert.deepEqual(await review(source, target, { ...pair, judge, store }), result); assert.equal(sent.length, 1000);
});
test('lines the model gave no answer for are asked again in the next check', async () => {
  const source = book(['The dog ran.', 'The cat slept.']); const target = book(['Le chien courut.', 'Le chat dormit.']); const store = new Map(); let mute = true; const sent = [];
  const judge = engineFor((lines) => { sent.push(lines.map((l) => l.text)); return respond(mute ? { stop_reason: 'refusal', content: [] } : claude([])); });
  assert.equal((await review(source, target, { ...pair, judge, store })).about.unread, 2); assert.equal(store.size, 0);
  mute = false; sent.length = 0; assert.equal((await review(source, target, { ...pair, judge, store })).about.judged, 2); assert.equal(sent.length, 1);
});
test('a translation goes on where it stopped, also if the model would now write a name in another way', async () => {
  const source = book(walk(1000)); const store = new Map(); const sent = []; let lists = 0; let broken = true;
  const engine = engineFor((lines, b) => {
    if (b.system.startsWith('You prepare a word list')) { lists++; return respond(claude(lines.map((l) => ({ id: l.id, text: `${l.text}${lists}` })))); }
    if (broken && sent.length >= 480) return respond('', 402);
    sent.push(...lines.map((l) => l.text)); return respond(claude(lines.map((l) => ({ id: l.id, text: `fr ${l.text}` }))));
  });
  await assert.rejects(translateBook(source, { engine, ...pair, store }), /no credit/); broken = false;
  const made = await translateBook(source, { engine, ...pair, store });
  assert.equal(made.book.chapters[0].paras.length, 1000); assert.equal(sent.length, 1001); assert.equal(new Set(sent).size, 1001);
  assert.equal(lists, 1); assert.deepEqual(made.glossary[0].to, `${made.glossary[0].from}1`);
});

test('the estimate is close to what is really sent', async () => {
  const source = book(walk(600)); const target = book(walk(600, 'Marie')); let sent = 0;
  const engine = llmEngine({ key: 'k', fetcher: async (url, { body }) => {
    const b = JSON.parse(body); const l = numbered(b.messages[0].content); sent += Buffer.byteLength(b.system + JSON.stringify(b.output_config) + b.messages[0].content);
    return respond(claude(b.system.startsWith('You check') ? [] : l.map((x) => ({ id: x.id, text: x.text }))));
  } });
  await review(source, target, { ...pair, judge: engine });
  assert.ok(Math.abs(estimate(source, target)[0] / (sent / 2.5) - 1) < 0.35, `${estimate(source, target)[0]} and ${sent / 2.5}`);
  sent = 0; const made = await translateBook(source, { engine, ...pair });
  await review(source, made.book, { ...pair, judge: engine });
  assert.ok(Math.abs(estimate(source)[0] / (sent / 2.5) - 1) < 0.35, `${estimate(source)[0]} and ${sent / 2.5}`);
});
test('a price is given only where it is known', () => {
  assert.equal(dollars({ model: 'claude-opus-5-5', host: 'api.anthropic.com' }, [1e6, 1e5]), 6);
  assert.equal(dollars({ model: 'claude-opus-5-5', host: 'example.com' }, [1e6, 1e5]), null);
  assert.equal(dollars({ model: 'another', host: 'api.anthropic.com' }, [1e6, 1e5]), null);
});

/** Starts the program. `done` gives what it said and how it ended. */
function program(args, { cwd, env, input } = {}) {
  const child = spawn(process.execPath, [fileURLToPath(new URL('../src/cli.js', import.meta.url)), ...args], { cwd, env: { ...process.env, ...env } });
  let out = ''; let err = ''; child.stdout.on('data', (d) => { out += d; }); child.stderr.on('data', (d) => { err += d; input?.(String(d), child); });
  return { child, done: new Promise((yes) => { child.on('close', (code) => yes({ code, out, err })); }) };
}
test('a paid check shows its price first, can be stopped with Ctrl+C, and goes on where it was', { timeout: 30000, skip: process.platform === 'win32' && 'Windows has no such signal' }, async (t) => {
  const cache = await fakeEngine(); const home = await mkdtemp(join(tmpdir(), 'readback-')); t.after(async () => { await rm(cache, { recursive: true }); await rm(home, { recursive: true }); });
  await writeFile(join(home, 'book.txt'), walk(300).join('\n\n')); await writeFile(join(home, 'livre.txt'), walk(300, 'Marie').join('\n\n'));
  const sent = []; let held = true; const child = {};
  const base = await listen(t, async (req, res) => {
    const parts = []; for await (const p of req) parts.push(p);
    const lines = numbered(JSON.parse(Buffer.concat(parts)).messages.at(-1).content);
    if (held && sent.length >= 120) { child.now?.kill('SIGINT'); child.now = null; return; } // this request never gets an answer
    sent.push(...lines.map((l) => l.text)); res.end(JSON.stringify({ choices: [{ finish_reason: 'stop', message: { content: '{"lines":[]}' } }], usage: { prompt_tokens: 1000, completion_tokens: 10 } }));
  });
  const args = ['check', 'book.txt', 'livre.txt', '--provider', 'compatible', '--url', `${base}/v1`, '--model', 'm', '--judge', '--out', 'out']; const options = { cwd: home, env: { READBACK_CACHE: cache, READBACK_API_KEY: 'sk-test' } };
  const asked = await program(args, options).done;
  assert.equal(asked.code, 0, asked.err); assert.equal(sent.length, 0); assert.match(asked.out, /thousand tokens to m, by 127\.0\.0\.1:\d+.*\nThe price of this model is not known here\.[^]*--yes to start/);
  const priced = await program([...args.slice(0, 3), '--provider', 'anthropic', '--judge', '--out', 'out'], { cwd: home, env: { ...options.env, ANTHROPIC_API_KEY: 'sk-test' } }).done;
  assert.match(priced.out, /claude-opus-5-5, by api\.anthropic\.com.*\nThat is about \$\d+\.\d\d at the prices of/);

  const running = program([...args, '--yes'], options); child.now = running.child; const stopped = await running.done;
  assert.equal(stopped.code, 1); assert.match(stopped.err, /Stopping\.[^]*Stopped\.\nWhat is finished is kept in out[/\\]work\.jsonl\. Run the same command again/); assert.doesNotMatch(stopped.err, /at .*\.js:\d/); assert.match(stopped.out, /m, by 127\.0\.0\.1:\d+ read [\d,]+ tokens/);
  const before = sent.length; assert.ok(before >= 120 && before < 300, String(before));
  assert.match((await program(args, options).done).out, /are not sent again/);
  held = false; const finished = await program([...args, '--yes'], options).done;
  assert.equal(finished.code, 0, finished.err); assert.equal(sent.length, 300); assert.equal(new Set(sent).size, 300); assert.match(finished.out, /spots? to check in 300 lines/);
  assert.ok(!(await readFile(join(home, 'out', 'work.jsonl'), 'utf8')).includes('sk-test'));
});
test('a port that cannot be used is said in one line', async (t) => {
  const busy = new URL(await listen(t, () => {})).port;
  for (const [port, words] of [[busy, /^\s*Port \d+ is already in use\. Choose another with --port/], ['99999', /--port needs a number from 0 to 65535, not "99999"/], ['abc', /not "abc"/]]) {
    const { code, err } = await program(['--port', port]).done;
    assert.equal(code, 1); assert.match(err, words); assert.equal(err.trim().split('\n').length, 1, err);
  }
});
