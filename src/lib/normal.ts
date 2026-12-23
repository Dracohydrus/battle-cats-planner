import { nextSeed, nextSeeds } from './prng.ts';
import { nextRerollPosition } from './rare.ts';

/**
 * Normal-ticket gacha is a separate seed from rare tickets.
 * Godfat (battle-cats-rolls) does not implement normal capsules; this matches
 * Ampuri's bc-normal-seed-tracking generateRolls / getUnit, which EduHoff's
 * battle-cats-normal-rolls also follows for pools and A/B tracks.
 */
export const NORMAL_RATE_BASE = 10000;

export interface NormalPool {
  rate: number;
  units: string[];
  reroll: boolean;
}

export interface NormalBannerDef {
  id: string;
  name: string;
  rateCumSum: number[];
  pools: NormalPool[];
}

export type NormalUnitKind = 'cat' | 'utility' | 'item';

export interface NormalReroll {
  unitName: string;
  unitSeed: number;
  slot: number;
  steps: number;
  nextDrawNumber: number;
  nextTrack: 'A' | 'B';
}

export interface NormalTrackCell {
  unitName: string;
  poolIndex: number;
  kind: NormalUnitKind;
  raritySeed: number;
  unitSeed: number;
  slot: number;
  rerollable: boolean;
  rerolled?: NormalReroll;
}

export interface NormalDrawRow {
  drawNumber: number;
  trackA: NormalTrackCell;
  trackB: NormalTrackCell;
}

export interface NormalBannerTrack {
  id: string;
  name: string;
  rateCumSum: number[];
  pools: NormalPool[];
  draws: NormalDrawRow[];
}

const BASE_UPGRADES = new Set([
  'Cat Cannon Attack',
  'Cat Cannon Charge',
  'Worker Cat Rate',
  'Worker Cat Wallet',
  'Base Defense',
  'Research',
  'Accounting',
  'Study',
  'Cat Energy',
]);

const CAT_NAMES = new Set([
  'Cat',
  'Tank Cat',
  'Axe Cat',
  'Gross Cat',
  'Cow Cat',
  'Bird Cat',
  'Fish Cat',
  'Lizard Cat',
  'Titan Cat',
  'Superfeline',
  "Li'l Titan Cat",
  "Li'l Lizard Cat",
  "Li'l Fish Cat",
  "Li'l Bird Cat",
  "Li'l Cow Cat",
  "Li'l Gross Cat",
  "Li'l Axe Cat",
  "Li'l Tank Cat",
  "Li'l Cat",
]);

export function unitKind(name: string): NormalUnitKind {
  if (BASE_UPGRADES.has(name)) return 'utility';
  if (CAT_NAMES.has(name)) return 'cat';
  return 'item';
}

export const NORMAL_BANNERS: NormalBannerDef[] = [
  {
    id: 'n',
    name: 'Normal',
    rateCumSum: [10000],
    pools: [
      {
        rate: 10000,
        units: [
          'Cat',
          'Tank Cat',
          'Axe Cat',
          'Gross Cat',
          'Cow Cat',
          'Bird Cat',
          'Fish Cat',
          'Lizard Cat',
          'Titan Cat',
          'Cat Cannon Attack',
          'Cat Cannon Charge',
          'Worker Cat Rate',
          'Worker Cat Wallet',
          'Base Defense',
          'Research',
          'Accounting',
          'Study',
          'Cat Energy',
        ],
        reroll: true,
      },
    ],
  },
  {
    id: 'np',
    name: 'Normal+',
    rateCumSum: [10000],
    pools: [
      {
        rate: 10000,
        units: [
          'Cat',
          'Tank Cat',
          'Axe Cat',
          'Gross Cat',
          'Cow Cat',
          'Bird Cat',
          'Fish Cat',
          'Lizard Cat',
          'Titan Cat',
          'Superfeline',
          'Cat Cannon Attack',
          'Cat Cannon Charge',
          'Worker Cat Rate',
          'Worker Cat Wallet',
          'Base Defense',
          'Research',
          'Accounting',
          'Study',
          'Cat Energy',
        ],
        reroll: true,
      },
    ],
  },
  {
    id: 'cf',
    name: 'Catfruit',
    rateCumSum: [400, 2400, 9400, 10000],
    pools: [
      { rate: 400, units: ['5K XP'], reroll: false },
      {
        rate: 2000,
        units: [
          'Speed Up',
          'Cat CPU',
          '10K XP',
          '30K XP',
          '50K XP',
          'Purple Catfruit Seed',
          'Red Catfruit Seed',
          'Blue Catfruit Seed',
          'Green Catfruit Seed',
          'Yellow Catfruit Seed',
        ],
        reroll: true,
      },
      {
        rate: 7000,
        units: [
          'Rich Cat',
          'Cat Jobs',
          'Sniper the Cat',
          '100K XP',
          '200K XP',
          'Purple Catfruit',
          'Red Catfruit',
          'Blue Catfruit',
          'Green Catfruit',
          'Yellow Catfruit',
        ],
        reroll: false,
      },
      {
        rate: 600,
        units: ['Treasure Radar', '500K XP', 'Epic Catfruit'],
        reroll: false,
      },
    ],
  },
  {
    id: 'ce',
    name: 'Catseye',
    rateCumSum: [500, 7400, 9400, 9900, 10000],
    pools: [
      { rate: 500, units: ['5K XP'], reroll: false },
      {
        rate: 6900,
        units: ['10K XP', '30K XP', 'Special Catseye', 'Rare Catseye'],
        reroll: true,
      },
      {
        rate: 2000,
        units: ['100K XP', 'Super Rare Catseye'],
        reroll: false,
      },
      { rate: 500, units: ['Uber Rare Catseye'], reroll: false },
      { rate: 100, units: ['Dark Catseye'], reroll: false },
    ],
  },
  {
    id: 'lt',
    name: 'Lucky Ticket',
    rateCumSum: [0, 7400, 9500, 10000],
    pools: [
      { rate: 0, units: [], reroll: false },
      {
        rate: 7400,
        units: [
          "Li'l Titan Cat",
          "Li'l Lizard Cat",
          "Li'l Fish Cat",
          "Li'l Bird Cat",
          "Li'l Cow Cat",
          "Li'l Gross Cat",
          "Li'l Axe Cat",
          "Li'l Tank Cat",
          "Li'l Cat",
          'Speed Up',
          'Speed Up',
          'Speed Up',
          'Cat CPU',
          'Cat CPU',
          '10K XP',
          '10K XP',
          '10K XP',
          '30K XP',
          '30K XP',
          '30K XP',
        ],
        reroll: true,
      },
      {
        rate: 2100,
        units: ['Rich Cat', 'Cat Jobs', 'Sniper the Cat'],
        reroll: false,
      },
      { rate: 500, units: ['Treasure Radar'], reroll: false },
    ],
  },
  {
    id: 'ltg',
    name: 'Lucky Ticket G',
    rateCumSum: [0, 5100, 8600, 10000],
    pools: [
      { rate: 0, units: [], reroll: false },
      {
        rate: 5100,
        units: [
          'Catamin A',
          'Catamin A',
          'Catamin A',
          '100K XP (β)',
          '100K XP (β)',
          '100K XP (β)',
        ],
        reroll: true,
      },
      {
        rate: 3500,
        units: ['Catamin B', 'Catamin B', 'Catamin B', '500K XP'],
        reroll: false,
      },
      {
        rate: 1400,
        units: ['Catamin C', 'Catamin C', 'Catamin C', '1M XP'],
        reroll: false,
      },
    ],
  },
];

export function getNormalBanner(id: string): NormalBannerDef | undefined {
  return NORMAL_BANNERS.find((banner) => banner.id === id);
}

export function getPoolIndex(seed: number, rateCumSum: number[]): number {
  const seedMod = seed % NORMAL_RATE_BASE;
  const index = rateCumSum.findIndex((sum) => seedMod < sum);
  return index >= 0 ? index : 0;
}

/**
 * Ampuri getUnit: when rerolling, return the compressed seedMod as the next
 * index to eliminate (not the real units[] index). Matches generateRolls in
 * bc-normal-seed-tracking/src/utils/seed.tsx.
 */
export function getUnit(
  seed: number,
  units: string[],
  removedIndices: number[] = []
): { index: number; unitName: string; slot: number } {
  if (units.length === 0) {
    return { index: 0, unitName: '', slot: 0 };
  }

  if (removedIndices.length === 0) {
    const seedMod = seed % units.length;
    return { index: seedMod, unitName: units[seedMod], slot: seedMod };
  }

  const numUnitsInPool = Math.max(1, units.length - removedIndices.length);
  const seedMod = seed % numUnitsInPool;
  const numRemovedBefore = removedIndices.filter(
    (index) => index <= seedMod
  ).length;
  const realSlot = seedMod + numRemovedBefore;
  const unitName = units[realSlot] ?? units[units.length - 1];
  return { index: seedMod, unitName, slot: Math.min(realSlot, units.length - 1) };
}

export function rerollUnit(
  unitName: string,
  unitId: number,
  unitSeed: number,
  units: string[]
): Omit<NormalReroll, 'nextDrawNumber' | 'nextTrack'> | null {
  if (units.length <= 1) return null;

  let rerollSeed = unitSeed;
  let rerollName = unitName;
  const removed = [unitId];
  let steps = 0;
  let slot = unitId;

  while (rerollName === unitName && steps < units.length) {
    steps += 1;
    rerollSeed = nextSeed(rerollSeed);
    const next = getUnit(rerollSeed, units, removed);
    rerollName = next.unitName;
    slot = next.slot;
    removed.push(next.index);
  }

  if (!rerollName || rerollName === unitName) return null;

  return {
    unitName: rerollName,
    unitSeed: rerollSeed,
    slot,
    steps,
  };
}

function rollFromSeeds(
  raritySeed: number,
  unitSeed: number,
  banner: NormalBannerDef
): NormalTrackCell {
  const poolIndex = getPoolIndex(raritySeed, banner.rateCumSum);
  const pool = banner.pools[poolIndex] ?? banner.pools[0];
  const picked = getUnit(unitSeed, pool.units);
  return {
    unitName: picked.unitName,
    poolIndex,
    kind: unitKind(picked.unitName),
    raritySeed,
    unitSeed,
    slot: picked.slot,
    rerollable: pool.reroll,
  };
}

function attachReroll(
  cell: NormalTrackCell,
  drawIndex0: number,
  track: 0 | 1,
  banner: NormalBannerDef
): void {
  if (cell.rerolled || !cell.rerollable || !cell.unitName) return;
  const pool = banner.pools[cell.poolIndex];
  if (!pool) return;

  const first = getUnit(cell.unitSeed, pool.units);
  const reroll = rerollUnit(
    cell.unitName,
    first.index,
    cell.unitSeed,
    pool.units
  );
  if (!reroll) return;

  const dest = nextRerollPosition(drawIndex0, track, reroll.steps);
  cell.rerolled = {
    ...reroll,
    nextDrawNumber: dest.drawNumber,
    nextTrack: dest.track,
  };
}

function cellAt(
  draws: NormalDrawRow[],
  drawNumber: number,
  track: 'A' | 'B'
): NormalTrackCell | undefined {
  const row = draws[drawNumber - 1];
  if (!row) return undefined;
  return track === 'A' ? row.trackA : row.trackB;
}

function isNameDupe(
  cell: NormalTrackCell,
  previousName: string | null | undefined
): boolean {
  return (
    cell.rerollable &&
    Boolean(previousName) &&
    cell.unitName === previousName
  );
}

export function buildNormalBannerDraws({
  initialSeed,
  count,
  banner,
  lastUnitName,
}: {
  initialSeed: number;
  count: number;
  banner: NormalBannerDef;
  lastUnitName?: string | null;
}): NormalDrawRow[] {
  const seeds = nextSeeds(initialSeed, count * 2 + 1);
  const draws: NormalDrawRow[] = [];

  for (let i = 0; i < count; i++) {
    draws.push({
      drawNumber: i + 1,
      trackA: rollFromSeeds(seeds[i * 2], seeds[i * 2 + 1], banner),
      trackB: rollFromSeeds(seeds[i * 2 + 1], seeds[i * 2 + 2], banner),
    });
  }

  for (let i = 0; i < draws.length; i++) {
    const prevA = i === 0 ? lastUnitName : draws[i - 1].trackA.unitName;
    const prevB = i === 0 ? null : draws[i - 1].trackB.unitName;
    if (isNameDupe(draws[i].trackA, prevA)) {
      attachReroll(draws[i].trackA, i, 0, banner);
    }
    if (isNameDupe(draws[i].trackB, prevB)) {
      attachReroll(draws[i].trackB, i, 1, banner);
    }
  }

  let changed = true;
  while (changed) {
    changed = false;
    for (const row of draws) {
      for (const [cell] of [
        [row.trackA, 0],
        [row.trackB, 1],
      ] as const) {
        const rerolled = cell.rerolled;
        if (!rerolled) continue;
        const dest = cellAt(draws, rerolled.nextDrawNumber, rerolled.nextTrack);
        if (dest && isNameDupe(dest, rerolled.unitName) && !dest.rerolled) {
          attachReroll(
            dest,
            rerolled.nextDrawNumber - 1,
            rerolled.nextTrack === 'A' ? 0 : 1,
            banner
          );
          changed = true;
        }
      }
    }
  }

  return draws;
}

export function buildNormalTracks({
  initialSeed,
  count,
  bannerIds,
  lastUnitName,
}: {
  initialSeed: number;
  count: number;
  bannerIds: string[];
  lastUnitName?: string | null;
}): NormalBannerTrack[] {
  const tracks: NormalBannerTrack[] = [];
  const seen = new Set<string>();

  for (const id of bannerIds) {
    if (seen.has(id)) continue;
    seen.add(id);
    const banner = getNormalBanner(id);
    if (!banner) continue;
    tracks.push({
      id: banner.id,
      name: banner.name,
      rateCumSum: banner.rateCumSum,
      pools: banner.pools,
      draws: buildNormalBannerDraws({
        initialSeed,
        count,
        banner,
        lastUnitName,
      }),
    });
  }

  return tracks;
}
