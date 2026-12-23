import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
// @ts-expect-error plain JavaScript shared with the data script
import { normalSchedule } from '../../scripts/events.mjs';
import { normalBanners } from './data.ts';
import { NORMAL_BANNERS } from './normal.ts';

const rates = Object.fromEntries(NORMAL_BANNERS.map((b) => [b.id, b.pools.map((p) => p.rate)]));
/** Two 15-column pools after the 10 date columns, with the banner in the second one, as in the game's files. */
const row = (start: string, end: string, id: number, r: number[], type = '0') =>
  [start, '1100', end, '1100', '160000', '999999', '0', '0', type, '2', '-1', ...Array(14).fill('0'), id, '0', '0', '0', ...r.flatMap((x) => [x, '0']), '0'].join('\t');
const EYE = [500, 6900, 2000, 500, 100]; const FRUIT = [400, 2000, 7000, 600, 0];

describe('silver banner dates', () => {
  it('reads the running banner, takes corrections from later files and skips old or rare rows', () => {
    const files = [
      ['[start]', row('20261107', '20261116', 3, FRUIT), row('20261218', '20261230', 65, EYE), row('20261218', '20261230', 65, EYE, '1')].join('\n'),
      row('20261218', '20270101', 65, EYE),
    ];
    assert.deepEqual(normalSchedule(files, '2026-12-09', rates), [{ id: 'ce', start: '2026-12-18', end: '2027-01-01' }]);
  });
  it('flags a banner whose rates no longer match ours', () => {
    assert.equal(normalSchedule([row('20261218', '20270101', 65, [500, 7000, 2000, 500, 0])], '2026-12-09', rates)[0].changed, true);
  });
  it('says which banners are running, and never guesses without dates', () => {
    const normal = [{ id: 'ce', start: '2026-12-18', end: '2027-01-01' }, { id: 'cf', start: '2027-01-01', end: '2027-01-10' }];
    const at = (now: string, data: Parameters<typeof normalBanners>[0] = { normal }) => normalBanners(data, now).map((b) => `${b.id}:${b.when}`).join(' ');
    assert.equal(at('2026-12-23'), 'n:now np:now cf:soon ce:now lt:now ltg:now');
    assert.equal(at('2027-01-05'), 'n:now np:now cf:now ce:off lt:now ltg:now');
    assert.equal(at('2026-12-23', null), 'n:always np:always cf:always ce:always lt:always ltg:always');
  });
});
