// Learns which word goes with which from the book itself, so no dictionary is needed for any language.
// This is IBM Model 1, the oldest statistical translation model, run in one direction over matched sentences.

/** pairs: [[aIds, bIds]]. Returns Map(a -> [{ b, p, n }]), the likely partners of each a, where n is how many sentences share both. */
export function learn(pairs, { rounds = 5, floor = 0.06, keep = 8 } = {}) {
  // Every a and b seen together have a cell. Cells are numbered once, and the rounds then work on plain lists of numbers.
  const rows = new Map(); // b -> Map(a -> cell)
  const shared = []; // cell -> how many sentences share both
  const places = pairs.map(([as, bs]) => {
    const list = new Int32Array(as.length * bs.length);
    bs.forEach((b, j) => {
      let row = rows.get(b);
      if (!row) rows.set(b, row = new Map());
      as.forEach((a, i) => {
        let cell = row.get(a);
        if (cell === undefined) row.set(a, cell = shared.push(0) - 1);
        shared[cell]++; list[i * bs.length + j] = cell;
      });
    });
    return { list, wide: bs.length };
  });
  const chance = new Float64Array(shared.length).fill(1); const count = new Float64Array(shared.length);
  const groups = [...rows.values()].map((row) => Int32Array.from(row.values()));
  for (let r = 0; r < rounds; r++) {
    for (const { list, wide } of places) {
      for (let at = 0; at < list.length; at += wide) {
        let sum = 1e-3;
        for (let k = at; k < at + wide; k++) sum += chance[list[k]];
        for (let k = at; k < at + wide; k++) count[list[k]] += chance[list[k]] / sum;
      }
    }
    for (const cells of groups) {
      let sum = 0;
      for (const c of cells) sum += count[c];
      for (const c of cells) { chance[c] = count[c] / sum; count[c] = 0; }
    }
  }
  const links = new Map();
  for (const [b, row] of rows) {
    for (const [a, cell] of row) {
      const p = chance[cell]; const n = shared[cell];
      if (n < 2 || p < floor) continue;
      if (!links.has(a)) links.set(a, []);
      links.get(a).push({ b, p, n });
    }
  }
  for (const list of links.values()) { list.sort((x, y) => y.p * y.n - x.p * x.n); list.length = Math.min(list.length, keep); }
  return links;
}
