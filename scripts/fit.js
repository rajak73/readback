// Works out how much each sign counts, from mistakes planted in the development books. "node scripts/evaluate.js --fit" runs it. docs/EVALUATION.md explains when its answer may be used.
import { FITTED, HARMLESS } from './plant.js';

const HEAVY = 5; // how many clean rows one mistake weighs. On the list there are more clean rows than mistakes, and there the order matters most
const PULL = 1e-4; // keeps signs that say the same thing from growing without end

/** The rows of a spoiled book as fit() takes them. Rows with a kind of mistake that is not in FITTED are left out, so that those kinds stay a test. */
export function examples(rows, marks) {
  const weight = rows.map((r) => (Object.keys(r.features).length ? 1 : 0)); const wrong = rows.map(() => 0);
  for (const { kind, rows: touched } of marks) {
    if (kind in HARMLESS) continue;
    for (const i of touched) if (kind in FITTED) { wrong[i] = 1; weight[i] = HEAVY / touched.length; } else if (!wrong[i]) weight[i] = 0;
  }
  return rows.map((r, i) => ({ signs: r.features, wrong: wrong[i], weight: weight[i] })).filter((x) => x.weight);
}

/**
 * Logistic regression on the examples of several books, one list for each. All books weigh the same, long or short. Every sign is a sign of a mistake, so no weight may be below zero.
 * keep: weights that stay as they are, so that only the signs without one get a new weight.
 */
export function fit(books, { rounds = 400, keep = {} } = {}) {
  const rows = books.flatMap((list) => { const all = list.reduce((n, x) => n + x.weight, 0); return list.map((x) => ({ ...x, weight: x.weight / all })); });
  const names = [...new Set(rows.flatMap((r) => Object.keys(r.signs)))].sort(); const size = names.length; const total = rows.reduce((n, r) => n + r.weight, 0);
  const x = new Float64Array(rows.length * size); const spread = new Float64Array(size);
  rows.forEach((r, i) => names.forEach((name, j) => { x[i * size + j] = r.signs[name] ?? 0; }));
  for (let j = 0; j < size; j++) {
    let sum = 0; let squares = 0; for (let i = j; i < x.length; i += size) { sum += x[i]; squares += x[i] ** 2; }
    spread[j] = Math.sqrt(squares / rows.length - (sum / rows.length) ** 2) || 1; for (let i = j; i < x.length; i += size) x[i] /= spread[j];
  }
  // Gradient steps with momentum (FISTA). The step is the longest that is sure not to overshoot.
  const step = 1 / (0.25 * (size + 1) + PULL); const fixed = [...names, 'start'].map((name) => name in keep);
  let w = new Float64Array(size + 1); w[size] = keep.start ?? -4; names.forEach((name, j) => { w[j] = (keep[name] ?? 0) * spread[j]; }); let ahead = w.slice(); let t = 1;
  for (let round = 0; round < rounds; round++) {
    const slope = new Float64Array(size + 1);
    rows.forEach((r, i) => {
      let sum = ahead[size]; for (let j = 0; j < size; j++) sum += ahead[j] * x[i * size + j];
      const off = (1 / (1 + Math.exp(-sum)) - r.wrong) * r.weight / total; slope[size] += off; for (let j = 0; j < size; j++) slope[j] += off * x[i * size + j];
    });
    const next = ahead.map((v, j) => (fixed[j] ? v : j === size ? v - step * slope[j] : Math.max(0, v - step * (slope[j] + PULL * v)))); const t2 = (1 + Math.sqrt(1 + 4 * t * t)) / 2;
    ahead = next.map((v, j) => v + (t - 1) / t2 * (v - w[j])); w = next; t = t2;
  }
  const two = (v) => Math.round(v * 100) / 100; const weights = { ...keep, start: two(w[size]) };
  names.forEach((name, j) => { const v = two(w[j] / spread[j]); if (v) weights[name] = v; });
  return weights;
}
