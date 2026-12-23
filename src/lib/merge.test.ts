import assert from 'node:assert/strict';
import { it } from 'node:test';
// @ts-expect-error plain JavaScript shared with the data script
import { mergeRepeats } from '../../scripts/merge.mjs';

const b = (id: string, start: string, end: string, more = {}) => ({ id, start, end, text: '', rate: [1, 2, 3], ubers: [1, 2], ...more });

it('joins overlapping repeats of the same banner', () => {
  const out = mergeRepeats([b('c_9', '2026-12-23', '2026-12-28'), b('a_9', '2026-12-14', '2026-12-20'), b('b_9', '2026-12-18', '2026-12-23')]);
  assert.deepEqual(out.map((x: { id: string; start: string; end: string }) => [x.id, x.start, x.end]), [['a_9', '2026-12-14', '2026-12-28']]);
});
it('keeps banners apart when anything about the rolls differs, or there is a gap', () => {
  assert.equal(mergeRepeats([b('a_9', '2026-12-14', '2026-12-20'), b('b_9', '2026-12-18', '2026-12-23', { guaranteed: 11 })]).length, 2);
  assert.equal(mergeRepeats([b('a_9', '2026-12-14', '2026-12-20'), b('b_8', '2026-12-18', '2026-12-23')]).length, 2);
  assert.equal(mergeRepeats([b('a_9', '2026-12-01', '2026-12-05'), b('b_9', '2026-12-18', '2026-12-23')]).length, 2);
});
