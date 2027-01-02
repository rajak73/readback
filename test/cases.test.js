// In a file of its own, since it checks a book of 560 lines four times and can then run beside the other tests.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cases } from '../scripts/cases.js';

test('the hand-written cases do no worse than when they were recorded', async () => {
  const r = await cases(); const sum = (field, kinds = Object.keys(r.kinds)) => kinds.reduce((n, k) => n + (r.kinds[k][field] ?? 0), 0); assert.equal(sum('wrong'), 37); assert.equal(sum('right'), 53);
  const plain = ['passage left out', 'passage added', 'passage repeated', 'wrong name', 'wrong number']; assert.equal(sum('found', plain), 15, 'the plain mistakes are all listed');
  // 22 until the weights were fitted on seven books. They lost one line here and found more in every held-out book: see docs/EVALUATION.md.
  assert.ok(sum('found') >= 21, `only ${sum('found')} of 37 wrong lines are listed`); assert.ok(sum('alarms') <= 8, `${sum('alarms')} of 53 right lines are listed`);
});
