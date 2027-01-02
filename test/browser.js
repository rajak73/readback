// A real browser for the tests of the page, driven over its debugging pipe. It needs Chrome or Chromium on the computer, and no package.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/** Where the browser is, or undefined. CHROME names another one. */
export const browserPath = () => [process.env.CHROME, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find((p) => p && existsSync(p));

/** Starts the browser with an empty profile of its own. Call close() when done. */
export async function openBrowser() {
  const home = await mkdtemp(join(tmpdir(), 'readback-browser-'));
  const child = spawn(browserPath(), ['--headless=new', '--remote-debugging-pipe', `--user-data-dir=${home}`, '--no-first-run', '--no-default-browser-check', '--disable-background-networking', 'about:blank'], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
  const waiting = new Map(); const heard = []; let count = 0; let rest = '';
  child.stdio[4].setEncoding('utf8').on('data', (text) => {
    const parts = (rest + text).split('\0'); rest = parts.pop();
    for (const m of parts.map((p) => JSON.parse(p))) {
      if (!m.id) { heard.push(m); continue; }
      const { resolve, reject } = waiting.get(m.id); waiting.delete(m.id);
      if (m.error) reject(new Error(m.error.message)); else resolve(m.result);
    }
  });
  child.once('exit', () => { for (const { reject } of waiting.values()) reject(new Error('The browser stopped.')); });
  const send = (method, params = {}, sessionId = undefined) => new Promise((resolve, reject) => { const id = ++count; waiting.set(id, { resolve, reject }); child.stdio[3].write(`${JSON.stringify({ id, method, params, sessionId })}\0`); });

  /** Opens a page. run() evaluates code in it and returns the value. */
  async function open(url, { width = 1200, height = 900 } = {}) {
    const { targetId } = await send('Target.createTarget', { url: 'about:blank' }); const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const ask = (method, params) => send(method, params, sessionId);
    await Promise.all([ask('Page.enable'), ask('Runtime.enable'), ask('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false })]);
    const run = async (code) => {
      const r = await ask('Runtime.evaluate', { expression: code, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text); return r.result.value;
    };
    const until = async (code, ms = 20000) => { const end = Date.now() + ms; while (!await run(code)) { if (Date.now() > end) throw new Error(`Waited too long for: ${code}`); await new Promise((r) => setTimeout(r, 50)); } };
    await ask('Page.navigate', { url }); await until('document.readyState === "complete" && location.href !== "about:blank"');
    return {
      ask, run, until,
      errors: () => heard.filter((m) => m.sessionId === sessionId && (m.method === 'Runtime.exceptionThrown' || (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error'))).map((m) => m.params.exceptionDetails?.exception?.description ?? JSON.stringify(m.params.args)),
      async choose(selector, files) { const { result } = await ask('Runtime.evaluate', { expression: `document.querySelector(${JSON.stringify(selector)})` }); await ask('DOM.setFileInputFiles', { files, objectId: result.objectId }); },
    };
  }
  return { open, send, async close() { const gone = new Promise((r) => { child.once('exit', r); }); child.kill(); await gone; await rm(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); } };
}
