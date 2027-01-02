// Reads and writes zip files, which is what .epub, .docx and .xlsx are. Works in Node and in a browser.
const u16 = (b, i) => b[i] | (b[i + 1] << 8);
const u32 = (b, i) => (u16(b, i) | (u16(b, i + 2) << 16)) >>> 0;
const MAX = 200 * 1024 * 1024; // a novel is never this big, so a larger one is a mistake or a trap
const TOO_BIG = 'This file unpacks to more than 200 MB, so it was not opened.';

async function inflate(bytes, most) {
  const out = [];
  let size = 0;
  const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > most) { await reader.cancel(); throw new Error(TOO_BIG); }
    out.push(value);
  }
  return join(out);
}

export function join(parts) {
  const all = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { all.set(p, at); at += p.length; }
  return all;
}

/** Returns { names, text(name) } for a zip file's bytes. */
export function openZip(bytes) {
  let end = bytes.length - 22;
  const stop = Math.max(0, end - 65536);
  while (end >= stop && u32(bytes, end) !== 0x06054b50) end--;
  if (end < stop) throw new Error('This file is damaged, or is not really what its name says.');
  const entries = new Map();
  let at = u32(bytes, end + 16);
  for (let i = u16(bytes, end + 10); i > 0 && u32(bytes, at) === 0x02014b50; i--) {
    const nameLength = u16(bytes, at + 28);
    const name = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameLength));
    entries.set(name, { method: u16(bytes, at + 10), packed: u32(bytes, at + 20), start: u32(bytes, at + 42), locked: u16(bytes, at + 8) & 1 });
    at += 46 + nameLength + u16(bytes, at + 30) + u16(bytes, at + 32);
  }
  let left = MAX; // for everything read from this file, since a small file can list one big page many times
  return {
    names: [...entries.keys()],
    async text(name) {
      const e = entries.get(name);
      if (!e) return null;
      if (e.locked) throw new Error('This file is locked with a password.');
      const from = e.start + 30 + u16(bytes, e.start + 26) + u16(bytes, e.start + 28);
      const raw = bytes.subarray(from, from + e.packed);
      if (e.method !== 0 && e.method !== 8) throw new Error('This file is packed in a way this tool cannot read.');
      const out = e.method === 8 ? await inflate(raw, left) : raw;
      left -= out.length; if (left < 0) throw new Error(TOO_BIG);
      return new TextDecoder().decode(out);
    },
  };
}

const TABLE = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc = (b) => { let c = ~0; for (const x of b) c = TABLE[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0; };
const bytesOf = (...pairs) => { const o = []; for (const [v, n] of pairs) for (let i = 0; i < n; i++) o.push((v >>> (8 * i)) & 255); return Uint8Array.from(o); };

/** Makes a zip file from [name, text] pairs, unpacked, in the order given. */
export function makeZip(files) {
  const body = []; const index = [];
  let at = 0;
  for (const [name, text] of files) {
    const n = new TextEncoder().encode(name); const d = new TextEncoder().encode(text); const c = crc(d);
    const common = [[20, 2], [0x0800, 2], [0, 2], [0, 2], [0x5c21, 2], [c, 4], [d.length, 4], [d.length, 4], [n.length, 2], [0, 2]];
    const head = join([bytesOf([0x04034b50, 4], ...common), n, d]);
    index.push(join([bytesOf([0x02014b50, 4], [20, 2], ...common, [0, 2], [0, 2], [0, 2], [0, 4], [at, 4]), n]));
    body.push(head); at += head.length;
  }
  const dir = join(index);
  return join([...body, dir, bytesOf([0x06054b50, 4], [0, 2], [0, 2], [files.length, 2], [files.length, 2], [dir.length, 4], [at, 4], [0, 2])]);
}
