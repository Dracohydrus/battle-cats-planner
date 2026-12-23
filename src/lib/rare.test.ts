import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { nextSeed, nextSeeds } from './prng.ts';
import {
  type BannerPool,
  buildBannerDraws,
  nextRerollPosition,
  rerollRareCat,
  rollFromSeeds,
} from './rare.ts';

// Godfat gold example: https://bc.godfat.org/?seed=2263031574&event=2019-11-27_377&count=8
// Gacha 377 "Ultimate Cat artillery" rare/super/uber/legend slot order from bc-en.yaml
const ARTILLERY_POOL: BannerPool = {
  rares: [
    377, 326, 309, 199, 198, 150, 149, 148, 147, 146, 59, 57, 56, 53, 52, 51,
    50, 49, 48, 47, 42, 39, 38,
  ],
  supers: [
    448, 447, 446, 445, 444, 378, 308, 200, 154, 153, 152, 151, 62, 41, 40, 37,
    36, 34, 33, 32, 31,
  ],
  ubers: [418, 356, 307, 306, 305],
  legends: [464],
  rareRate: 6970,
  superRate: 2500,
  uberRate: 500,
};

const IDS = {
  pogo: 38,
  rocker: 149,
  thief: 50,
  rover: 377,
  jurassic: 47,
  bomburr: 307,
  gunslinger: 146,
  stilts: 147,
  fencer: 378,
  gardener: 309,
  wheel: 39,
  fortuneTeller: 52,
  thermae: 418,
};

describe('prng', () => {
  it('advances with 32-bit xorshift and stays in uint32 range', () => {
    const seed = nextSeed(2263031574);
    assert.equal(seed, seed >>> 0);
    assert.notEqual(seed, 2263031574);
  });

  it('produces a deterministic sequence', () => {
    const a = nextSeeds(3884456539, 5);
    const b = nextSeeds(3884456539, 5);
    assert.deepEqual(a, b);
    assert.equal(a.length, 5);
  });
});

describe('next reroll position', () => {
  it('matches godfat Gacha.next_index / next_track', () => {
    // 1A + 1 step -> 2B
    assert.deepEqual(nextRerollPosition(0, 0, 1), {
      drawNumber: 2,
      track: 'B',
    });
    // 1B + 1 step -> 3A
    assert.deepEqual(nextRerollPosition(0, 1, 1), {
      drawNumber: 3,
      track: 'A',
    });
    // 2A + 1 step -> 3B
    assert.deepEqual(nextRerollPosition(1, 0, 1), {
      drawNumber: 3,
      track: 'B',
    });
    // 5A + 1 step -> 6B
    assert.deepEqual(nextRerollPosition(4, 0, 1), {
      drawNumber: 6,
      track: 'B',
    });
    // 3B + 1 step -> 5A
    assert.deepEqual(nextRerollPosition(2, 1, 1), {
      drawNumber: 5,
      track: 'A',
    });
  });
});

describe('rare dupe reroll', () => {
  it('advances the PRNG and picks a different rare after removing the rolled slot', () => {
    const rarePool = ARTILLERY_POOL.rares;
    const pogoSlot = rarePool.indexOf(IDS.pogo);
    const slotSeed = 123456789;
    const reroll = rerollRareCat(IDS.pogo, pogoSlot, slotSeed, rarePool);
    assert.ok(reroll);
    assert.notEqual(reroll.catId, IDS.pogo);
    assert.equal(reroll.steps, 1);
    assert.equal(reroll.catSeed, nextSeed(slotSeed));
    assert.ok(rarePool.includes(reroll.catId));
  });

  it('keeps deleting duplicate slots on collab-style pools with repeated cats', () => {
    const rarePool = [38, 38, 38, 50, 149];
    const reroll = rerollRareCat(38, 0, 42, rarePool);
    assert.ok(reroll);
    assert.notEqual(reroll.catId, 38);
    assert.ok(reroll.steps >= 1);
  });
});

describe('godfat gold tracks (seed 2263031574, gacha 377)', () => {
  const draws = buildBannerDraws({
    initialSeed: 2263031574,
    count: 8,
    pool: ARTILLERY_POOL,
  });

  it('matches raw A/B cats from godfat', () => {
    const ids = draws.map((row) => [row.trackA.catId, row.trackB.catId]);
    assert.deepEqual(ids, [
      [IDS.pogo, IDS.rocker],
      [IDS.pogo, IDS.rover],
      [IDS.jurassic, IDS.thief],
      [IDS.bomburr, IDS.gunslinger],
      [IDS.pogo, IDS.fencer],
      [IDS.gunslinger, IDS.gardener],
      [IDS.gardener, IDS.wheel],
      [IDS.fortuneTeller, IDS.thermae],
    ]);
  });

  it('rerolls consecutive same-track rare dupes with a track switch', () => {
    // 2A Pogo is a dupe of 1A Pogo -> Thief Cat -> 3B
    assert.equal(draws[1].trackA.rerolled?.catId, IDS.thief);
    assert.equal(draws[1].trackA.rerolled?.nextDrawNumber, 3);
    assert.equal(draws[1].trackA.rerolled?.nextTrack, 'B');
  });

  it('bounces a reroll onto the other track when that landing cat is also a dupe', () => {
    // 2AR Thief lands on 3B, which is also Thief -> Pogo -> 5A
    assert.equal(draws[2].trackB.rerolled?.catId, IDS.pogo);
    assert.equal(draws[2].trackB.rerolled?.nextDrawNumber, 5);
    assert.equal(draws[2].trackB.rerolled?.nextTrack, 'A');

    // 3BR Pogo lands on 5A, which is Pogo -> Stilts -> 6B
    assert.equal(draws[4].trackA.rerolled?.catId, IDS.stilts);
    assert.equal(draws[4].trackA.rerolled?.nextDrawNumber, 6);
    assert.equal(draws[4].trackA.rerolled?.nextTrack, 'B');
  });

  it('does not treat a rare as a dupe when the previous same-track cat differs', () => {
    // 1B Rocker vs 2B Rover — no reroll from same-track
    // 2B itself should not have a same-track reroll
    assert.equal(draws[0].trackB.rerolled, undefined);
    assert.equal(draws[1].trackB.rerolled, undefined);
    // 4B Gunslinger is not a rare dupe of 3B Thief
    assert.equal(draws[3].trackB.rerolled, undefined);
  });

  it('respects lastCatId for a 1A rare dupe', () => {
    const withLast = buildBannerDraws({
      initialSeed: 2263031574,
      count: 3,
      pool: ARTILLERY_POOL,
      lastCatId: IDS.pogo,
    });
    assert.equal(withLast[0].trackA.catId, IDS.pogo);
    assert.ok(withLast[0].trackA.rerolled);
    assert.notEqual(withLast[0].trackA.rerolled?.catId, IDS.pogo);
    assert.equal(withLast[0].trackB.rerolled, undefined);
  });
});

describe('rollFromSeeds', () => {
  it('uses remainder after uber as legend, matching godfat', () => {
    // score 9999 should be legend when rates sum to 9970
    const raritySeed = 9999; // 9999 % 10000 = 9999
    const roll = rollFromSeeds(raritySeed, 0, ARTILLERY_POOL);
    assert.equal(roll.rarity, 'LEGEND_RARE');
    assert.equal(roll.catId, 464);
  });
});
