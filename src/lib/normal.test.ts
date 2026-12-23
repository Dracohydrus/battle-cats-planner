import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { nextSeed } from './prng.ts';
import {
  buildNormalBannerDraws,
  buildNormalTracks,
  getNormalBanner,
  getPoolIndex,
  getUnit,
  rerollUnit,
  unitKind,
} from './normal.ts';

// Ampuri gold: https://ampuri.github.io/bc-normal-seed-tracking/?seed=872526618&banners=n,ce
const GOLD_SEED = 872526618;
const NORMAL = getNormalBanner('n')!;
const CATSEYE = getNormalBanner('ce')!;
const CATFRUIT = getNormalBanner('cf')!;
const LUCKY_G = getNormalBanner('ltg')!;

describe('normal ticket pools', () => {
  it('exposes the six static Ampuri banners', () => {
    assert.equal(getNormalBanner('n')?.name, 'Normal');
    assert.equal(getNormalBanner('np')?.name, 'Normal+');
    assert.equal(getNormalBanner('cf')?.name, 'Catfruit');
    assert.equal(getNormalBanner('ce')?.name, 'Catseye');
    assert.equal(getNormalBanner('lt')?.name, 'Lucky Ticket');
    assert.equal(getNormalBanner('ltg')?.name, 'Lucky Ticket G');
  });

  it('treats base upgrades as utilities and Superfeline as a cat', () => {
    assert.equal(unitKind('Cat Energy'), 'utility');
    assert.equal(unitKind('Fish Cat'), 'cat');
    assert.equal(unitKind('Superfeline'), 'cat');
    assert.equal(unitKind('Rare Catseye'), 'item');
    assert.equal(unitKind('100K XP (β)'), 'item');
  });

  it('picks rarity with seed % 10000 against cumulative rates', () => {
    assert.equal(getPoolIndex(0, CATSEYE.rateCumSum), 0);
    assert.equal(getPoolIndex(499, CATSEYE.rateCumSum), 0);
    assert.equal(getPoolIndex(500, CATSEYE.rateCumSum), 1);
    assert.equal(getPoolIndex(9899, CATSEYE.rateCumSum), 3);
    assert.equal(getPoolIndex(9999, CATSEYE.rateCumSum), 4);
  });
});

describe('Ampuri getUnit', () => {
  it('uses seed % length when nothing is removed', () => {
    const units = NORMAL.pools[0].units;
    const picked = getUnit(5, units);
    assert.equal(picked.slot, 5);
    assert.equal(picked.unitName, units[5]);
  });

  it('skips a removed index the Ampuri way on a single reroll', () => {
    const units = ['A', 'B', 'C', 'D', 'E'];
    const picked = getUnit(5, units, [2]);
    // seed % 4 = 1, removed 2 is not <= 1, so real slot stays 1
    assert.equal(picked.index, 1);
    assert.equal(picked.unitName, 'B');
  });
});

describe('normal dupe reroll', () => {
  it('rerolls any unit in a rerollable pool, not only cats', () => {
    const units = NORMAL.pools[0].units;
    const energySlot = units.indexOf('Cat Energy');
    const reroll = rerollUnit('Cat Energy', energySlot, 123456789, units);
    assert.ok(reroll);
    assert.notEqual(reroll.unitName, 'Cat Energy');
    assert.equal(reroll.unitSeed, nextSeed(123456789));
    assert.ok(units.includes(reroll.unitName));
  });

  it('does not reroll units from non-rerollable pools', () => {
    const draws = buildNormalBannerDraws({
      initialSeed: GOLD_SEED,
      count: 3,
      banner: CATFRUIT,
    });
    // 1B is 5K XP (pool 0, reroll: false) — even a last 5K XP must not reroll
    const withLast = buildNormalBannerDraws({
      initialSeed: GOLD_SEED,
      count: 2,
      banner: CATFRUIT,
      lastUnitName: '5K XP',
    });
    assert.equal(draws[0].trackB.unitName, '5K XP');
    assert.equal(draws[0].trackB.rerollable, false);
    assert.equal(withLast[0].trackB.rerolled, undefined);
  });
});

describe('Ampuri gold tracks (seed 872526618)', () => {
  const normal = buildNormalBannerDraws({
    initialSeed: GOLD_SEED,
    count: 12,
    banner: NORMAL,
  });
  const catseye = buildNormalBannerDraws({
    initialSeed: GOLD_SEED,
    count: 12,
    banner: CATSEYE,
  });

  it('matches Normal A/B unit names', () => {
    const names = normal.map((row) => [row.trackA.unitName, row.trackB.unitName]);
    assert.deepEqual(names, [
      ['Fish Cat', 'Cat'],
      ['Cat Energy', 'Study'],
      ['Cat Energy', 'Study'],
      ['Worker Cat Rate', 'Gross Cat'],
      ['Tank Cat', 'Worker Cat Rate'],
      ['Fish Cat', 'Cat Cannon Attack'],
      ['Worker Cat Wallet', 'Cat Energy'],
      ['Worker Cat Rate', 'Tank Cat'],
      ['Accounting', 'Cow Cat'],
      ['Tank Cat', 'Research'],
      ['Axe Cat', 'Tank Cat'],
      ['Tank Cat', 'Gross Cat'],
    ]);
  });

  it('rerolls consecutive Cat Energy / Study with a track switch', () => {
    assert.equal(normal[2].trackA.rerolled?.unitName, 'Base Defense');
    assert.equal(normal[2].trackA.rerolled?.nextDrawNumber, 4);
    assert.equal(normal[2].trackA.rerolled?.nextTrack, 'B');
    assert.equal(normal[2].trackA.rerolled?.steps, 1);

    assert.equal(normal[2].trackB.rerolled?.unitName, 'Lizard Cat');
    assert.equal(normal[2].trackB.rerolled?.nextDrawNumber, 5);
    assert.equal(normal[2].trackB.rerolled?.nextTrack, 'A');
  });

  it('matches Catseye A/B unit names including item pools', () => {
    const names = catseye.map((row) => [row.trackA.unitName, row.trackB.unitName]);
    assert.deepEqual(names, [
      ['Special Catseye', '5K XP'],
      ['Super Rare Catseye', 'Special Catseye'],
      ['30K XP', '100K XP'],
      ['Rare Catseye', '30K XP'],
      ['Rare Catseye', '30K XP'],
      ['10K XP', 'Rare Catseye'],
      ['Special Catseye', 'Rare Catseye'],
      ['Rare Catseye', 'Uber Rare Catseye'],
      ['Rare Catseye', 'Special Catseye'],
      ['30K XP', '10K XP'],
      ['Special Catseye', '30K XP'],
      ['5K XP', '30K XP'],
    ]);
  });

  it('rerolls consecutive Catseye pool-1 dupes, including bounce onto 9A', () => {
    assert.equal(catseye[4].trackA.rerolled?.unitName, 'Special Catseye');
    assert.equal(catseye[4].trackA.rerolled?.nextDrawNumber, 6);
    assert.equal(catseye[4].trackA.rerolled?.nextTrack, 'B');

    assert.equal(catseye[4].trackB.rerolled?.unitName, '10K XP');
    assert.equal(catseye[4].trackB.rerolled?.nextDrawNumber, 7);
    assert.equal(catseye[4].trackB.rerolled?.nextTrack, 'A');

    assert.equal(catseye[6].trackB.rerolled?.unitName, 'Special Catseye');
    assert.equal(catseye[6].trackB.rerolled?.nextDrawNumber, 9);
    assert.equal(catseye[6].trackB.rerolled?.nextTrack, 'A');

    assert.equal(catseye[8].trackA.rerolled?.unitName, '30K XP');
    assert.equal(catseye[8].trackA.rerolled?.nextDrawNumber, 10);
    assert.equal(catseye[8].trackA.rerolled?.nextTrack, 'B');
  });

  it('respects lastUnitName for a 1A dupe on a rerollable pool', () => {
    const withLast = buildNormalBannerDraws({
      initialSeed: GOLD_SEED,
      count: 2,
      banner: NORMAL,
      lastUnitName: 'Fish Cat',
    });
    assert.equal(withLast[0].trackA.unitName, 'Fish Cat');
    assert.ok(withLast[0].trackA.rerolled);
    assert.notEqual(withLast[0].trackA.rerolled?.unitName, 'Fish Cat');
    assert.equal(withLast[0].trackB.rerolled, undefined);
  });
});

describe('Lucky Ticket G duplicate copies', () => {
  it('takes extra steps when the rerollable pool repeats the same name', () => {
    const draws = buildNormalBannerDraws({
      initialSeed: GOLD_SEED,
      count: 6,
      banner: LUCKY_G,
    });
    // 4A 100K XP (β) consecutive with 3A; three copies of β plus Catamin A
    assert.equal(draws[3].trackA.unitName, '100K XP (β)');
    assert.equal(draws[2].trackA.unitName, '100K XP (β)');
    assert.equal(draws[3].trackA.rerolled?.unitName, 'Catamin A');
    assert.equal(draws[3].trackA.rerolled?.steps, 3);
    assert.equal(draws[3].trackA.rerolled?.nextDrawNumber, 6);
    assert.equal(draws[3].trackA.rerolled?.nextTrack, 'B');
  });
});

describe('buildNormalTracks', () => {
  it('builds only requested banners in order and ignores unknown ids', () => {
    const tracks = buildNormalTracks({
      initialSeed: GOLD_SEED,
      count: 1,
      bannerIds: ['ce', 'n', 'nope', 'n'],
    });
    assert.deepEqual(
      tracks.map((banner) => banner.id),
      ['ce', 'n']
    );
    assert.equal(tracks[0].draws[0].trackA.unitName, 'Special Catseye');
    assert.equal(tracks[1].draws[0].trackA.unitName, 'Fish Cat');
  });
});
