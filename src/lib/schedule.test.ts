import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
// @ts-expect-error plain JavaScript shared with the data script
import { instant, normalSchedule, rareEvents } from '../../scripts/events.mjs';
import { normalBanners, rareBanners, type GameData } from './data.ts';
import { NORMAL_BANNERS } from './normal.ts';
import { isSwitchedOn, switchBanner } from './session.ts';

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
    assert.deepEqual(normalSchedule(files, '2026-12-09', rates), [{ id: 'ce', start: '2026-12-18T16:00:00.000Z', end: '2027-01-01T16:00:00.000Z' }]);
  });
  it('flags a banner whose rates no longer match ours', () => {
    assert.equal(normalSchedule([row('20261218', '20270101', 65, [500, 7000, 2000, 500, 0])], '2026-12-09', rates)[0].changed, true);
  });
  it('says which banners are running, and never guesses without dates', () => {
    const normal = [{ id: 'ce', start: instant('2026-12-18'), end: instant('2027-01-01') }, { id: 'cf', start: instant('2027-01-01'), end: instant('2027-01-10') }];
    const at = (now: string, data: Parameters<typeof normalBanners>[0] = { normal }) => normalBanners(data, now).map((b) => `${b.id}:${b.when}`).join(' ');
    assert.equal(at('2027-01-01T15:59:59.000Z'), 'n:now np:now cf:soon ce:now lt:now ltg:now');
    assert.equal(at('2027-01-01T16:00:00.000Z'), 'n:now np:now cf:now ce:off lt:now ltg:now');
    assert.equal(at('2026-12-23T00:00:00.000Z', null), 'n:always np:always cf:always ce:always lt:always ltg:always');
  });
});

describe('exact switch times', () => {
  const eastern = (iso: string) => new Date(iso).toLocaleTimeString('en', { timeZone: 'America/New_York', hour: 'numeric' });
  it('is 11am in winter and 12pm in summer in US Eastern time, and handles midnight', () => {
    assert.equal(eastern(instant('2026-12-25', '1100')), '11 AM');
    assert.equal(eastern(instant('2026-07-10', '1100')), '12 PM');
    assert.equal(instant('20270101', '000'), '2027-01-01T05:00:00.000Z');
    const cells = row('20261223', '20270101', 1089, [7000, 2500, 500, 0, 0], '1').split('\t'); cells[3] = '000';
const [[key, e]] = [...rareEvents([cells.join('\t')])];
    assert.deepEqual([key, e.start, e.end], ['2026-12-23_1089', '2026-12-23T16:00:00.000Z', '2027-01-01T05:00:00.000Z']);
  });
  it('reads rare banners the way godfat does, with later files winning', () => {
    const line = (r: number[], end = '20261225', set: Record<number, string> = {}) => {
      const cells = row('20261218', end, 1086, r, '1').split('\t');
      // The banner sits in the second pool, so its columns start at 25.
      for (const [i, v] of Object.entries(set)) cells[25 + Number(i)] = v;
      return cells.join('\t');
    };
    const read = (...files: string[]) => rareEvents(files).get('2026-12-18_1086');
    const usual = [0, 7000, 2500, 500, 0];
    const plain = read(line(usual));
    assert.deepEqual([plain.id, plain.rare, plain.supa, plain.uber, plain.guaranteed, plain.step_up, plain.platinum], [1086, 7000, 2500, 500, undefined, undefined, undefined]);
    assert.equal(read(line(usual, '20261225', { 11: '1' })).guaranteed, true);
    assert.equal(read(line(usual, '20261225', { 3: '4' })).step_up, true);
    assert.equal(read(line([0, 0, 0, 10000, 0])).platinum, 'platinum');
    assert.equal(read(line([0, 0, 0, 9500, 500], '20300101')).platinum, 'legend');
    assert.equal(read(line(usual), line(usual, '20261228')).to, '2026-12-28');
    assert.equal(rareEvents(['<html>Sorry</html>']).size, 0);
  });
  it('hands over between banners at that moment, and keeps only the newest special set', () => {
    const b = (id: string, start: string, end: string, special?: 'platinum') => ({ id, series: null, text: id, start: instant(start), end: instant(end), rate: [7000, 2500, 500] as [number, number, number], rares: [1], supers: [2], ubers: [3], legends: [], ...(special && { special }) });
    const data: GameData = { updated: '2026-12-20', cats: {}, banners: [b('a', '2026-12-18', '2026-12-21'), b('b', '2026-12-21', '2026-12-23'), b('p1', '2026-11-01', '2030-01-01', 'platinum'), b('p2', '2026-12-21', '2030-01-01', 'platinum')] };
    const at = (now: string) => rareBanners(data, now).filter((x) => x.live).map((x) => x.id).join();
    assert.equal(at('2026-12-21T15:59:59.000Z'), 'a,p1');
    assert.equal(at('2026-12-21T16:00:00.000Z'), 'b,p2');
  });
});

it('keeps a banner on when it was switched on before it started', () => {
  const early = switchBanner('x', false, []);
  assert.deepEqual([isSwitchedOn('x', false, early), isSwitchedOn('x', true, early)], [true, true]);
  const off = switchBanner('x', true, early);
  assert.deepEqual([isSwitchedOn('x', true, off), isSwitchedOn('x', true, switchBanner('x', true, off)), switchBanner('x', false, early)], [false, true, []]);
  assert.equal(isSwitchedOn('x', false, ['x']), true);
});
