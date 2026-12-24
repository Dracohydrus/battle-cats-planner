import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { findKey, normalBanner, plan, planAll, positionLabel, previewUber, rareBanner, type PlannerBanner } from './planner.ts';
import { STEP_UP_ROLLS, guaranteedRolls } from './data.ts';
import { buildBannerDraws, type BannerPool } from './rare.ts';
import { NORMAL_BANNERS, buildNormalBannerDraws } from './normal.ts';

const SEED = 2263031574;
const POOL: BannerPool = {
  rares: [377, 326, 309, 199, 198, 150, 149, 148, 147, 146, 59, 57, 56, 53, 52, 51, 50, 49, 48, 47, 42, 39, 38],
  supers: [448, 447, 446, 445, 444, 378, 308, 200, 154, 153, 152, 151, 62, 41, 40, 37, 36, 34, 33, 32, 31],
  ubers: [418, 356, 307, 306, 305],
  legends: [464],
  rareRate: 6970, superRate: 2500, uberRate: 500,
};
const one = rareBanner({ id: 'one', pool: POOL });
const sure = rareBanner({ id: 'sure', pool: POOL, guaranteedRolls: 11 });

/** Replays a route roll by roll, independently of the search. */
function replay(banners: ReturnType<typeof rareBanner>[], seeds: number[], legs: { banner: number; rolls: number; guaranteed: boolean }[], last = '') {
  let pos = 0; let got = '';
  for (const leg of legs) for (let i = 1; i <= leg.rolls; i++) {
    const b = banners[leg.banner];
    const o = leg.guaranteed && i === leg.rolls ? b.guaranteed!.pick(seeds, pos) : b.roll(seeds, pos, last);
    pos = o.next; last = o.lastKey; got = o.unit;
  }
  return { got, pos };
}

describe('single banner route', () => {
  it('follows the rerolls godfat shows: 1A, 2AR, 3BR, 5AR, then 6B', () => {
    const { finds } = plan([one], SEED, 20);
    const find = [...finds.values()].map((f) => f()).find((f) => f.pos === 11)!;
    assert.equal(positionLabel(find.pos), '6B');
    assert.deepEqual(find.path.map((p) => [positionLabel(p.pos), p.outcome.unit]), [
      ['1A', '38'], ['2A', '50'], ['3B', '38'], ['5A', '147'], ['6B', '309'],
    ]);
    assert.deepEqual(find.legs, [{ banner: 0, rolls: 5, guaranteed: false }]);
  });
  it('cannot reach 4A Bomburr on this banner alone, because the reroll at 2A switches tracks', () => {
    const { finds, seeds } = plan([one], SEED, 20);
    assert.equal(finds.has(findKey(0, 6, one.roll(seeds, 6, ''))), false);
  });
  it('returns the seed godfat links to after a roll', () => {
    const { seeds } = plan([one], SEED, 20);
    assert.equal(one.roll(seeds, 0, '').seedAfter, 1227710122);
    assert.equal(one.roll(seeds, 2, '38').seedAfter, 290364420);
  });
});

describe('guaranteed 11 rolls, checked against godfat', () => {
  const { seeds } = plan([sure], SEED, 40);
  const from = (pos: number) => {
    let last = '';
    for (let i = 0; i < 10; i++) { const o = sure.roll(seeds, pos, last); pos = o.next; last = o.lastKey; }
    return sure.guaranteed!.pick(seeds, pos);
  };
  it('1B gives Mighty Thermae D-Lux and continues at 12A', () => {
    const o = from(1);
    assert.deepEqual([o.unit, positionLabel(o.next), o.seedAfter], ['418', '12A', 2694800695]);
  });
  it('2A gives Mighty Bomburr and continues at 12B', () => {
    const o = from(2);
    assert.deepEqual([o.unit, positionLabel(o.next), o.seedAfter], ['307', '12B', 2645304107]);
  });
});

describe('guaranteed uber preview', () => {
  it('gives godfat\'s answers on a banner without a guarantee', () => {
    const { seeds } = plan([one], SEED, 40);
    assert.equal(one.guaranteed, undefined);
    const see = (pos: number) => { const o = previewUber(one, 11, seeds, pos, '')!; return [o.unit, positionLabel(o.next), o.seedAfter]; };
    assert.deepEqual([see(1), see(2)], [['418', '12A', 2694800695], ['307', '12B', 2645304107]]);
    assert.equal(previewUber(one, 11, seeds, seeds.length - 4, ''), null);
  });
  it('never adds a guaranteed uber to a route', () => {
    assert.ok([...plan([one], SEED, 40).best.values()].every((f) => !f.guaranteed));
    assert.equal(rareBanner({ id: 'p', pool: POOL, finalOnly: true }).uberAt, undefined);
  });
});

// From godfat's own engine, forced to 15 rolls on 2019-11-27_377 (force_guaranteed=15 on the site).
describe('step-up, 3 + 5 + 7 rolls ending on a guaranteed uber', () => {
  const stepUp = rareBanner({ id: 'step', pool: POOL, guaranteedRolls: STEP_UP_ROLLS });
  const { seeds, finds } = plan([stepUp], SEED, 40);
  const expected = [
    ['1A', '418', '17A', 2561219750], ['1B', '356', '16A', 3349766701], ['2A', '356', '16B', 2952869851], ['2B', '418', '17A', 2561219750],
    ['3A', '305', '17B', 2074181944], ['3B', '306', '18A', 435889403], ['4A', '356', '18B', 1078000201], ['4B', '356', '19A', 2783933901],
    ['5A', '305', '19B', 862318694], ['5B', '307', '20A', 906000082],
  ];
  it('matches godfat from every start', () => {
    assert.deepEqual(expected.map((_, start) => {
      let pos = start; let last = '';
      for (let i = 1; i < 15; i++) { const o = stepUp.roll(seeds, pos, last); pos = o.next; last = o.lastKey; }
      const o = stepUp.guaranteed!.pick(seeds, pos);
      return [positionLabel(start), o.unit, positionLabel(o.next), o.seedAfter];
    }), expected);
  });
  it('counts as 15 rolls in one go', () => {
    const f = [...finds.values()].map((make) => make()).find((x) => x.guaranteed && x.pos === 0)!;
    assert.deepEqual([f.outcome.unit, f.rolls, f.legs], ['418', 15, [{ banner: 0, rolls: 15, guaranteed: true }]]);
  });
  it('is only used for step-up banners', () => {
    assert.deepEqual([guaranteedRolls({ stepUp: true }), guaranteedRolls({ guaranteed: 11 }), guaranteedRolls({ guaranteed: 11, stepUp: true }), guaranteedRolls({})], [15, 11, 11, undefined]);
  });
});

describe('routes across banners', () => {
  const two = rareBanner({ id: 'two', pool: { ...POOL, rares: [...POOL.rares].reverse(), ubers: [900, 901, 902], legends: [] } });
  const ticket = rareBanner({ id: 'platinum', finalOnly: true, pool: { ...POOL, rareRate: 0, superRate: 0, uberRate: 10000 } });
  it('every route lands on the cat it promises when replayed', () => {
    for (const seed of [SEED, 1, 3884456539, 872526618, 4294967295]) for (const last of ['', '38', '50']) {
      const set = [sure, two, ticket];
      const { finds, seeds } = plan(set, seed, 60, last);
      assert.ok(finds.size > 100);
      for (const make of finds.values()) {
        const f = make(); const end = replay(set, seeds, f.legs, last);
        assert.equal(end.got, f.outcome.unit); assert.equal(end.pos, f.outcome.next);
        assert.equal(f.legs.reduce((n, l) => n + l.rolls, 0), f.rolls);
      }
    }
  });
  it('changing banner opens up the uber a single banner would miss', () => {
    const { finds, seeds } = plan([one, two], SEED, 20);
    const f = finds.get(findKey(0, 6, one.roll(seeds, 6, '')))!();
    assert.equal(f.outcome.unit, '307'); assert.equal(f.rolls, 4); assert.ok(f.legs.length > 1);
  });
  it('never spends a special ticket along the way', () => {
    const { finds } = plan([one, ticket], SEED, 40);
    for (const make of finds.values()) { const f = make(); f.path.slice(0, -1).forEach((p) => assert.notEqual(p.banner, 1)); }
  });
  it('never returns to a banner that ended before the next one started', () => {
    const early = rareBanner({ id: 'e', pool: POOL, start: '2026-01-01', end: '2026-01-05' });
    const late = rareBanner({ id: 'l', pool: two.id ? { ...POOL, ubers: [7] } : POOL, start: '2026-01-08', end: '2026-01-12' });
    for (const make of plan([early, late], SEED, 40).finds.values()) {
      const order = make().path.map((p) => p.banner); assert.equal(order.join('').includes('10'), false);
    }
  });
});

describe('agrees with the original grid code', () => {
  it('for raw rare rolls', () => {
    const { seeds } = plan([one], 987654321, 200);
    buildBannerDraws({ initialSeed: 987654321, count: 200, pool: POOL }).forEach((row, i) => {
      assert.equal(one.roll(seeds, i * 2, '').unit, String(row.trackA.catId));
      assert.equal(one.roll(seeds, i * 2 + 1, '').unit, String(row.trackB.catId));
    });
  });
  it('for normal tickets', () => {
    for (const def of NORMAL_BANNERS) {
      const b = normalBanner(def); const { seeds } = plan([b], 872526618, 100);
      buildNormalBannerDraws({ initialSeed: 872526618, count: 100, banner: def }).forEach((row, i) => {
        assert.equal(b.roll(seeds, i * 2, '').unit, row.trackA.unitName);
        if (row.trackA.rerolled) {
          const o = b.roll(seeds, i * 2, row.trackA.unitName);
          assert.equal(o.unit, row.trackA.rerolled.unitName);
          assert.equal(positionLabel(o.next), `${row.trackA.rerolled.nextDrawNumber}${row.trackA.rerolled.nextTrack}`);
        }
      });
    }
  });
});

describe('one route to several cats', () => {
  const pool = (ubers: number[], more = {}): BannerPool => ({ rares: [1, 2, 3, 3], supers: [11, 12, 13], ubers, legends: [], rareRate: 5000, superRate: 3000, uberRate: 2000, ...more });
  const set = [
    rareBanner({ id: 'a', pool: pool([21, 22, 23]), start: '2026-01-01', end: '2026-01-05' }),
    rareBanner({ id: 'b', pool: pool([24, 25, 21, 26]), guaranteedRolls: 3, start: '2026-01-05', end: '2026-01-09' }),
    rareBanner({ id: 'c', pool: pool([27, 28]), start: '2026-01-02', end: '2026-01-09' }),
    rareBanner({ id: 't', pool: pool([22, 29], { rareRate: 0, superRate: 0, uberRate: 10000 }), finalOnly: true }),
  ];
  const targets = ['21', '25', '28', '29', '12'];

  /** Tries every possible order of rolls, with none of the shortcuts. */
  function everyRoute(banners: PlannerBanner[], seed: number, limit: number, last: string, wanted: string[]) {
    const { seeds } = plan(banners, seed, limit); let best = [0, 0, 0];
    const walk = (pos: number, held: string, on: number, latest: string, got: Set<string>, rolls: number, switches: number) => {
      if (got.size > best[0] || (got.size === best[0] && got.size && (rolls < best[1] || (rolls === best[1] && switches < best[2])))) best = [got.size, rolls, switches];
      if (pos >= limit) return;
      banners.forEach((b, i) => {
        if (b.end && latest && b.end <= latest) return;
        const then = b.start && b.start > latest ? b.start : latest; const sw = switches + (on >= 0 && on !== i ? 1 : 0);
        const take = (units: string[]) => new Set([...got, ...units.filter((u) => wanted.includes(u))]);
        const o = b.roll(seeds, pos, held); const mine = take([o.unit]);
        if (b.finalOnly) walk(Infinity, '', i, then, mine, rolls + 1, sw); else walk(o.next, o.lastKey, i, then, mine, rolls + 1, sw);
        if (!b.guaranteed) return;
        let at = pos; let h = held; const units: string[] = [];
        for (let n = 1; n < b.guaranteed.rolls && at < limit; n++) { const x = b.roll(seeds, at, h); units.push(x.unit); at = x.next; h = x.lastKey; }
        if (at >= limit) return;
        const prize = b.guaranteed.pick(seeds, at); walk(prize.next, prize.lastKey, i, then, take([...units, prize.unit]), rolls + b.guaranteed.rolls, sw);
      });
    };
    walk(0, last, -1, '', new Set(), 0, 0);
    return best;
  }

  it('is as good as trying every possible route', () => {
    for (let seed = 1; seed <= 60; seed++) for (const last of ['', '3']) {
      const trip = planAll(set, seed * 7919, 11, last, targets);
      const changes = trip.path.filter((p, i) => i && p.banner !== trip.path[i - 1].banner).length;
      assert.deepEqual([trip.got.length, trip.rolls, changes], everyRoute(set, seed * 7919, 11, last, targets), `seed ${seed * 7919}`);
    }
  });
  it('really collects what it promises when replayed, and spends special tickets last', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const { seeds } = plan(set, seed * 104729, 60); const trip = planAll(set, seed * 104729, 120, '3', targets);
      let pos = 0; let last = '3'; const seen = new Set<string>();
      for (const leg of trip.legs) for (let i = 1; i <= leg.rolls; i++) {
        const b = set[leg.banner]; const o = leg.guaranteed && i === leg.rolls ? b.guaranteed!.pick(seeds, pos) : b.roll(seeds, pos, last);
        pos = o.next; last = o.lastKey; seen.add(o.unit);
      }
      assert.ok(trip.got.length > 0); assert.ok(trip.got.every((u) => seen.has(u))); assert.ok(trip.missing.every((u) => !seen.has(u)));
      assert.equal(trip.legs.reduce((n, l) => n + l.rolls, 0), trip.rolls);
      trip.path.slice(0, -1).forEach((p) => assert.notEqual(p.banner, 3));
    }
  });
  it('agrees with the single-cat search', () => {
    const banners = [sure, one]; const { best } = plan(banners, SEED, 60);
    for (const unit of ['418', '356', '307', '306', '305', '464']) {
      const rolls = Math.min(...[...best.values()].filter((f) => f.outcome.unit === unit).map((f) => f.rolls));
      const trip = planAll(banners, SEED, 120, '', [unit]);
      assert.equal(trip.got.length ? trip.rolls : Infinity, rolls, unit);
    }
  });
});
