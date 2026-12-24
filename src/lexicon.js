// Learns which word goes with which from the book itself, so no dictionary is needed for any language.
// This is IBM Model 1, the oldest statistical translation model, run in one direction over matched sentences.

/** pairs: [[aIds, bIds]]. Returns Map(a -> [{ b, p, n }]), the likely partners of each a, where n is how many sentences share both. */
export function learn(pairs, { rounds = 5, floor = 0.06, keep = 8 } = {}) {
  const cells = new Map(); // b -> Map(a -> [probability, count, shared])
  for (const [as, bs] of pairs) {
    for (const b of bs) {
      let row = cells.get(b);
      if (!row) cells.set(b, row = new Map());
      for (const a of as) { const c = row.get(a); if (c) c[2]++; else row.set(a, [1, 0, 1]); }
    }
  }
  for (let r = 0; r < rounds; r++) {
    for (const [as, bs] of pairs) {
      const rows = bs.map((b) => cells.get(b));
      for (const a of as) {
        let sum = 1e-3;
        for (const row of rows) sum += row.get(a)[0];
        for (const row of rows) { const c = row.get(a); c[1] += c[0] / sum; }
      }
    }
    for (const row of cells.values()) {
      let sum = 0;
      for (const c of row.values()) sum += c[1];
      for (const c of row.values()) { c[0] = c[1] / sum; c[1] = 0; }
    }
  }
  const links = new Map();
  for (const [b, row] of cells) {
    for (const [a, [p, , n]] of row) {
      if (n < 2 || p < floor) continue;
      if (!links.has(a)) links.set(a, []);
      links.get(a).push({ b, p, n });
    }
  }
  for (const list of links.values()) { list.sort((x, y) => y.p * y.n - x.p * x.n); list.length = Math.min(list.length, keep); }
  return links;
}
