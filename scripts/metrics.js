// The numbers of an evaluation, from plain counts. Nothing here knows about books.

const part = (n, of) => (of ? n / of : null);

/** The range the true share most likely lies in (Wilson, 95%). With few cases it is wide, and that is the point of giving it. */
export function range(n, of, z = 1.96) {
  if (!of) return null;
  const p = n / of; const d = 1 + z * z / of; const middle = (p + z * z / (2 * of)) / d;
  const half = z * Math.sqrt(p * (1 - p) / of + z * z / (4 * of * of)) / d;
  return [Math.max(0, middle - half), Math.min(1, middle + half)];
}

/**
 * planted, found: mistakes put in, and how many of them are on the list.
 * listed, right: places on the list, and how many of them hold such a mistake.
 * clean, alarms: lines without such a mistake, and how many of them are on the list.
 */
export function rates({ planted, found, listed, right, clean, alarms }) {
  const recall = part(found, planted); const precision = part(right, listed);
  return {
    precision, recall, recallRange: range(found, planted), missRate: recall === null ? null : 1 - recall,
    f1: precision + recall ? 2 * precision * recall / (precision + recall) : null, alarmRate: part(alarms, clean),
  };
}

/** hits: for each place on the list, most doubtful first, whether it holds a mistake. Returns the share of right ones among the first `top`. */
export const atTop = (hits, top) => (hits.length >= top ? hits.slice(0, top).filter(Boolean).length / top : null);

/** Adds counts of several runs: numbers are summed, objects are added field by field. */
export function add(x, y) {
  if (x === undefined) return y; if (y === undefined) return x;
  if (typeof x === 'number') return x + y;
  return Object.fromEntries([...new Set([...Object.keys(x), ...Object.keys(y)])].map((k) => [k, add(x[k], y[k])]));
}

/**
 * From a sample a person read without knowing which lines were on the list.
 * on, off: { lines: how many such lines the book has, read: how many of them the person judged, wrong: how many they found wrong }.
 * The lines on the list and the others are drawn separately, so each group is scaled back to its own size in the book.
 */
export function fromSample({ on, off }) {
  const guess = (p, q) => part(p * on.lines, p * on.lines + q * off.lines);
  if (!on.read || !off.read) return { precision: part(on.wrong, on.read), missed: part(off.wrong, off.read), recall: null, recallRange: null };
  const [p, q] = [on.wrong / on.read, off.wrong / off.read]; const [pr, qr] = [range(on.wrong, on.read), range(off.wrong, off.read)];
  return { precision: p, precisionRange: pr, missed: q, missedRange: qr, recall: guess(p, q), recallRange: [guess(pr[0], qr[1]), guess(pr[1], qr[0])] };
}

/** How likely a split as uneven as this is when neither way is better (two-sided sign test). more, fewer: cases that changed one way and the other. */
export function signTest(more, fewer) {
  const n = more + fewer; let one = 0.5 ** n; let sum = 0;
  for (let i = 0; i <= Math.min(more, fewer); i++) { sum += one; one *= (n - i) / (i + 1); }
  return Math.min(1, 2 * sum);
}
