import { nextSeeds } from './prng.ts';
import { rerollRareCat, rollFromSeeds, type BannerPool } from './rare.ts';
import { getPoolIndex, getUnit, rerollUnit, unitKind, type NormalBannerDef } from './normal.ts';

/**
 * Positions are counted in half steps: 0 = 1A, 1 = 1B, 2 = 2A, 3 = 2B...
 * A roll uses two seeds, so it moves two half steps. A duplicate reroll uses
 * one extra seed per step, which is what switches tracks.
 */
export type Tier = 'common' | 'rare' | 'super' | 'uber' | 'legend';

export interface Outcome {
  unit: string;
  tier: Tier;
  /** The duplicate that was replaced, when this came from a reroll. */
  replaced?: string;
  /** Half-step position after this roll. */
  next: number;
  /** The seed to enter after making this roll. */
  seedAfter: number;
  /** Only units that can be rerolled matter to the next roll. */
  lastKey: string;
}

export interface PlannerBanner {
  id: string;
  roll(seeds: number[], pos: number, last: string): Outcome;
  /** Position of the guaranteed uber once the first rolls are done. */
  guaranteed?: { rolls: number; pick(seeds: number[], pos: number): Outcome };
  /** The same pick for any banner with ubers, guaranteed or not. Only the preview uses it, never a route. */
  uberAt?(seeds: number[], pos: number): Outcome;
  /** Special tickets are too valuable to spend just to move along the track. */
  finalOnly?: boolean;
  /** Exact ISO times, used so a route never goes back to a banner that has ended. */
  start?: string;
  end?: string;
}

export const positionLabel = (pos: number) => `${Math.floor(pos / 2) + 1}${pos % 2 ? 'B' : 'A'}`;

const TIERS = { RARE: 'rare', SUPER_RARE: 'super', UBER_RARE: 'uber', LEGEND_RARE: 'legend' } as const;

export function rareBanner(
  opts: Pick<PlannerBanner, 'id' | 'finalOnly' | 'start' | 'end'> & { pool: BannerPool; guaranteedRolls?: number },
): PlannerBanner {
  const { pool, guaranteedRolls, ...rest } = opts;
  const uberAt = (seeds: number[], pos: number): Outcome => ({
    unit: String(pool.ubers[seeds[pos] % pool.ubers.length]),
    tier: 'uber',
    next: pos + 1,
    seedAfter: seeds[pos],
    lastKey: '',
  });
  return {
    ...rest,
    ...(pool.ubers.length && !rest.finalOnly && { uberAt }),
    roll(seeds, pos, last) {
      const raw = rollFromSeeds(seeds[pos], seeds[pos + 1], pool);
      const unit = String(raw.catId ?? '?');
      const tier = TIERS[raw.rarity];
      if (tier === 'rare' && raw.catId != null && raw.slot != null && unit === last) {
        const again = rerollRareCat(raw.catId, raw.slot, raw.catSeed, pool.rares);
        if (again) {
          const next = String(again.catId);
          return { unit: next, tier, replaced: unit, next: pos + 2 + again.steps, seedAfter: again.catSeed, lastKey: next };
        }
      }
      return { unit, tier, next: pos + 2, seedAfter: raw.catSeed, lastKey: tier === 'rare' ? unit : '' };
    },
    guaranteed:
      guaranteedRolls && pool.ubers.length ? { rolls: guaranteedRolls, pick: uberAt } : undefined,
  };
}

/** The uber a guaranteed multi-roll would end on, if it started at `pos` right after `last`. Null past the known seeds. */
export function previewUber(banner: PlannerBanner, rolls: number, seeds: number[], pos: number, last: string): Outcome | null {
  let at = pos;
  let held = last;
  for (let i = 1; i < rolls; i++) {
    if (at + 1 >= seeds.length) return null;
    const o = banner.roll(seeds, at, held);
    at = o.next;
    held = o.lastKey;
  }
  return at < seeds.length && banner.uberAt ? banner.uberAt(seeds, at) : null;
}

export function normalBanner(def: NormalBannerDef): PlannerBanner {
  return {
    id: def.id,
    roll(seeds, pos, last) {
      const index = getPoolIndex(seeds[pos], def.rateCumSum);
      const pool = def.pools[index] ?? def.pools[0];
      const seed = seeds[pos + 1];
      const picked = getUnit(seed, pool.units);
      const tier = normalTier(def, index, picked.unitName);
      if (pool.reroll && picked.unitName === last) {
        const again = rerollUnit(picked.unitName, picked.index, seed, pool.units);
        if (again) {
          return {
            unit: again.unitName,
            tier: normalTier(def, index, again.unitName),
            replaced: picked.unitName,
            next: pos + 2 + again.steps,
            seedAfter: again.unitSeed,
            lastKey: again.unitName,
          };
        }
      }
      return { unit: picked.unitName, tier, next: pos + 2, seedAfter: seed, lastKey: picked.unitName };
    },
  };
}

/** Normal tickets have no rarity, so tiers follow how scarce the pool is. */
function normalTier(def: NormalBannerDef, index: number, name: string): Tier {
  const rate = def.pools[index].rate;
  if (def.pools.length === 1) return name === 'Superfeline' ? 'uber' : unitKind(name) === 'cat' ? 'common' : 'rare';
  if (index === 0) return 'common';
  if (rate <= 100) return 'legend';
  if (rate <= 1400) return 'uber';
  return rate <= 3500 ? 'super' : 'rare';
}

export interface Leg {
  banner: number;
  rolls: number;
  guaranteed: boolean;
}

export interface Find {
  banner: number;
  /** Where the roll starts, such as 14A. For a guaranteed uber, where the multi-roll starts. */
  pos: number;
  outcome: Outcome;
  rolls: number;
  legs: Leg[];
  guaranteed: boolean;
  /** Everything the route gives you on the way, in order. */
  path: { banner: number; pos: number; outcome: Outcome; guaranteed: boolean }[];
}

type Step = Find['path'][number];

interface Node {
  pos: number;
  last: string;
  banner: number;
  rolls: number;
  switches: number;
  latest: string;
  prev: Node | null;
  via: { banner: number; pos: number; outcome: Outcome; guaranteed: boolean }[];
}

export const findKey = (banner: number, pos: number, outcome: Outcome, guaranteed = false) =>
  `${banner}|${pos}|${outcome.unit}|${outcome.replaced ? 'r' : ''}${guaranteed ? 'g' : ''}`;

const better = (a: { rolls: number; switches: number }, b: { rolls: number; switches: number }) =>
  a.rolls !== b.rolls ? a.rolls < b.rolls : a.switches < b.switches;

/** Joins single rolls on one banner into one step. A multi-roll is always its own step. */
function toLegs(chunks: Step[][]): Leg[] {
  const legs: Leg[] = [];
  for (const chunk of chunks) {
    const multi = chunk[chunk.length - 1].guaranteed;
    const tail = legs[legs.length - 1];
    if (!multi && tail && !tail.guaranteed && tail.banner === chunk[0].banner) tail.rolls += chunk.length;
    else legs.push({ banner: chunk[0].banner, rolls: chunk.length, guaranteed: multi });
  }
  return legs;
}

/**
 * Finds the cheapest way to reach every result on every banner: fewest rolls,
 * then fewest banner changes. It simulates real rolls, carrying the last unit
 * from one banner to the next, so duplicate rerolls are always accounted for.
 */
export function plan(
  banners: PlannerBanner[],
  seed: number,
  count: number,
  last = '',
  allowGuaranteed = true,
): { seeds: number[]; finds: Map<string, () => Find>; best: Map<string, { rolls: number; pos: number; guaranteed: boolean; banner: number; outcome: Outcome }> } {
  const limit = count * 2;
  const seeds = nextSeeds(seed, limit + 80);
  const queue: Map<string, Node>[] = Array.from({ length: limit + 80 }, () => new Map());
  const finds = new Map<string, { node: Node; via: Node['via']; rolls: number; switches: number }>();

  const push = (node: Node) => {
    if (node.pos >= limit) return;
    const key = `${node.last}|${node.banner}`;
    const held = queue[node.pos].get(key);
    if (!held || better(node, held)) queue[node.pos].set(key, node);
  };
  const record = (key: string, node: Node, via: Node['via'], rolls: number, switches: number) => {
    const held = finds.get(key);
    if (!held || better({ rolls, switches }, held)) finds.set(key, { node, via, rolls, switches });
  };

  push({ pos: 0, last, banner: -1, rolls: 0, switches: 0, latest: '', prev: null, via: [] });

  for (let pos = 0; pos < limit; pos++) {
    for (const node of queue[pos].values()) {
      banners.forEach((banner, b) => {
        if (banner.end && node.latest && banner.end <= node.latest) return;
        const latest = banner.start && banner.start > node.latest ? banner.start : node.latest;
        const switches = node.switches + (node.banner >= 0 && node.banner !== b ? 1 : 0);
        const outcome = banner.roll(seeds, pos, node.last);
        const step = [{ banner: b, pos, outcome, guaranteed: false }];
        record(findKey(b, pos, outcome), node, step, node.rolls + 1, switches);
        if (!banner.finalOnly) {
          push({ pos: outcome.next, last: outcome.lastKey, banner: b, rolls: node.rolls + 1, switches, latest, prev: node, via: step });
        }

        const sure = banner.guaranteed;
        if (!allowGuaranteed || !sure) return;
        const via: Node['via'] = [];
        let at = pos;
        let held = node.last;
        for (let i = 1; i < sure.rolls && at < limit; i++) {
          const o = banner.roll(seeds, at, held);
          via.push({ banner: b, pos: at, outcome: o, guaranteed: false });
          at = o.next;
          held = o.lastKey;
        }
        if (at >= limit) return;
        const prize = sure.pick(seeds, at);
        via.push({ banner: b, pos: at, outcome: prize, guaranteed: true });
        record(findKey(b, pos, prize, true), node, via, node.rolls + sure.rolls, switches);
        push({ pos: prize.next, last: prize.lastKey, banner: b, rolls: node.rolls + sure.rolls, switches, latest, prev: node, via });
      });
    }
  }

  const built = new Map<string, () => Find>();
  const best = new Map<string, { rolls: number; pos: number; guaranteed: boolean; banner: number; outcome: Outcome }>();
  for (const [key, { node, via, rolls }] of finds) {
    const end = via[via.length - 1];
    const guaranteed = end.guaranteed;
    best.set(key, { rolls, pos: via[0].pos, guaranteed, banner: end.banner, outcome: end.outcome });
    built.set(key, () => {
      const chunks = [via];
      for (let n: Node | null = node; n && n.prev; n = n.prev) chunks.push(n.via);
      chunks.reverse();
      const legs = toLegs(chunks);
      return { banner: end.banner, pos: via[0].pos, outcome: end.outcome, rolls, legs, guaranteed, path: chunks.flat() };
    });
  }
  return { seeds, finds: built, best };
}

export interface Trip extends Pick<Find, 'rolls' | 'legs' | 'path'> {
  /** The targets this route collects, and the ones no route within reach can add. */
  got: string[]; missing: string[];
}

interface TripNode { pos: number; last: string; banner: number; latest: string; mask: number; count: number; rolls: number; switches: number; prev: TripNode | null; via: Step[] }

/** More targets double the work each time, so this keeps the page quick. */
export const MAX_TARGETS = 8;

/**
 * Finds one route that collects as many of the targets as possible, in any order: most targets first,
 * then fewest rolls, then fewest banner changes. `limit` is in half steps.
 * It follows the same rules as plan(), but also remembers which targets each route already has.
 */
export function planAll(banners: PlannerBanner[], seed: number, limit: number, last: string, targets: string[]): Trip {
  const goals = [...new Set(targets)].slice(0, MAX_TARGETS);
  const bit = new Map(goals.map((unit, i) => [unit, 1 << i]));
  const full = (1 << goals.length) - 1;
  const seeds = nextSeeds(seed, limit + 80);
  const queue: Map<string, TripNode>[] = Array.from({ length: limit + 80 }, () => new Map());
  let best: TripNode | null = null;

  const rolls = new Map<string, Outcome>();
  const roll = (b: number, pos: number, held: string) => {
    const key = `${b}|${pos}|${held}`;
    let o = rolls.get(key);
    if (!o) rolls.set(key, (o = banners[b].roll(seeds, pos, held)));
    return o;
  };
  const multis = new Map<string, Step[] | null>();
  const multi = (b: number, pos: number, held: string) => {
    const key = `${b}|${pos}|${held}`;
    let via = multis.get(key);
    if (via !== undefined) return via;
    const sure = banners[b].guaranteed!;
    via = [];
    let at = pos;
    for (let i = 1; i < sure.rolls && at < limit; i++) {
      const outcome = roll(b, at, held);
      via.push({ banner: b, pos: at, outcome, guaranteed: false });
      at = outcome.next; held = outcome.lastKey;
    }
    if (at >= limit) via = null;
    else via.push({ banner: b, pos: at, outcome: sure.pick(seeds, at), guaranteed: true });
    multis.set(key, via);
    return via;
  };
  // Routes only differ if the last cat could reroll the next roll, or a banner has ended by now.
  // Treating the rest as equal keeps this fast without changing the answer.
  const matters = new Map<string, boolean>();
  const lastMatters = (pos: number, held: string) => {
    const key = `${pos}|${held}`;
    let yes = matters.get(key);
    if (yes === undefined) matters.set(key, (yes = banners.some((_, b) => !!roll(b, pos, held).replaced)));
    return yes;
  };
  const ended = (latest: string) => banners.reduce((n, b, i) => (latest && b.end && b.end <= latest ? n + 2 ** i : n), 0);

  const add = (from: TripNode, b: number, via: Step[]) => {
    let { mask, count } = from;
    for (const step of via) {
      const got = bit.get(step.outcome.unit);
      if (got && !(mask & got)) { mask |= got; count++; }
    }
    const { start, finalOnly } = banners[b];
    const end = via[via.length - 1].outcome;
    const node: TripNode = {
      pos: end.next, last: end.lastKey, banner: b, latest: start && start > from.latest ? start : from.latest, mask, count,
      rolls: from.rolls + via.length, switches: from.switches + (from.banner >= 0 && from.banner !== b ? 1 : 0), prev: from, via,
    };
    if (count > (best?.count ?? 0) || (best && count === best.count && better(node, best))) best = node;
    if (finalOnly || mask === full || node.pos >= limit) return;
    if (node.last && !lastMatters(node.pos, node.last)) node.last = '';
    const key = `${mask}|${b}|${node.last}|${ended(node.latest)}`;
    const held = queue[node.pos].get(key);
    if (!held || better(node, held)) queue[node.pos].set(key, node);
  };

  if (full) queue[0].set('', { pos: 0, last, banner: -1, latest: '', mask: 0, count: 0, rolls: 0, switches: 0, prev: null, via: [] });
  for (let pos = 0; pos < limit; pos++) {
    // Drop routes that have nothing over another one at the same spot: no extra targets and no fewer rolls.
    const groups = new Map<string, TripNode[]>();
    for (const [key, node] of queue[pos]) {
      const spot = key.slice(key.indexOf('|')); const held = groups.get(spot);
      if (held) held.push(node); else groups.set(spot, [node]);
    }
    const nodes = [...groups.values()].flatMap((group) => {
      const kept: TripNode[] = [];
      for (const node of group.sort((x, y) => y.count - x.count || x.rolls - y.rolls || x.switches - y.switches)) {
        if (!kept.some((k) => (k.mask & node.mask) === node.mask && !better(node, k))) kept.push(node);
      }
      return kept;
    });
    for (const node of nodes) {
      const top = best as TripNode | null;
      if (top && top.mask === full && node.rolls >= top.rolls) continue;
      banners.forEach((banner, b) => {
        if (banner.end && node.latest && banner.end <= node.latest) return;
        const outcome = roll(b, pos, node.last);
        add(node, b, [{ banner: b, pos, outcome, guaranteed: false }]);
        const via = banner.guaranteed && multi(b, pos, node.last);
        if (via) add(node, b, via);
      });
    }
    queue[pos].clear();
  }

  const found = best as TripNode | null;
  const chunks: Step[][] = [];
  for (let n = found; n && n.prev; n = n.prev) chunks.push(n.via);
  chunks.reverse();
  const mask = found?.mask ?? 0;
  return {
    rolls: found?.rolls ?? 0, legs: toLegs(chunks), path: chunks.flat(),
    got: goals.filter((_, i) => mask & (1 << i)), missing: goals.filter((_, i) => !(mask & (1 << i))),
  };
}
