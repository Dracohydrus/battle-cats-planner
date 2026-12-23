import { nextSeed, nextSeeds } from './prng.ts';

export const RARITY_BASE = 10000;

export type RollRarity = 'RARE' | 'SUPER_RARE' | 'UBER_RARE' | 'LEGEND_RARE';

export interface BannerPool {
  rares: number[];
  supers: number[];
  ubers: number[];
  legends: number[];
  rareRate: number;
  superRate: number;
  uberRate: number;
}

export interface RawRoll {
  catId: number | null;
  rarity: RollRarity;
  raritySeed: number;
  catSeed: number;
  slot: number | null;
}

export interface RerollResult {
  catId: number;
  slot: number;
  catSeed: number;
  steps: number;
  nextDrawNumber: number;
  nextTrack: 'A' | 'B';
}

export interface TrackCell extends RawRoll {
  rerolled?: RerollResult;
}

export interface DrawRow {
  drawNumber: number;
  trackA: TrackCell;
  trackB: TrackCell;
}

export function getRarityFromScore(
  raritySeed: number,
  pool: Pick<BannerPool, 'rareRate' | 'superRate' | 'uberRate'>
): RollRarity {
  const score = raritySeed % RARITY_BASE;
  const rareSupa = pool.rareRate + pool.superRate;

  if (score < pool.rareRate) return 'RARE';
  if (score < rareSupa) return 'SUPER_RARE';
  if (score < rareSupa + pool.uberRate) return 'UBER_RARE';
  return 'LEGEND_RARE';
}

export function poolForRarity(pool: BannerPool, rarity: RollRarity): number[] {
  switch (rarity) {
    case 'RARE':
      return pool.rares;
    case 'SUPER_RARE':
      return pool.supers;
    case 'UBER_RARE':
      return pool.ubers;
    case 'LEGEND_RARE':
      return pool.legends;
  }
}

export function pickCatFromPool(
  catSeed: number,
  slots: number[]
): { catId: number; slot: number } | null {
  if (slots.length === 0) return null;
  const slot = catSeed % slots.length;
  return { catId: slots[slot], slot };
}

export function rollFromSeeds(
  raritySeed: number,
  catSeed: number,
  pool: BannerPool
): RawRoll {
  const rarity = getRarityFromScore(raritySeed, pool);
  const picked = pickCatFromPool(catSeed, poolForRarity(pool, rarity));
  return {
    catId: picked?.catId ?? null,
    rarity,
    raritySeed,
    catSeed,
    slot: picked?.slot ?? null,
  };
}

/**
 * 8.6+ consecutive-duplicate rare handling from godfat:
 * consume extra PRNG steps, delete the rolled slot from a copy of the rare
 * pool, and pick again until the cat id differs. Repeated copies in collab
 * banners can require more than one extra step.
 */
export function rerollRareCat(
  catId: number,
  slot: number,
  slotSeed: number,
  rarePool: number[]
): Omit<RerollResult, 'nextDrawNumber' | 'nextTrack'> | null {
  const slots = [...rarePool];
  if (slots.length === 0) return null;

  let next = slotSeed;
  let currentSlot = slot;
  let id: number | null = null;
  const copies = slots.filter((poolId) => poolId === catId).length;
  let steps: number | null = null;

  for (let step = 1; step <= copies; step++) {
    next = nextSeed(next);
    slots.splice(currentSlot, 1);
    if (slots.length === 0) break;

    currentSlot = next % slots.length;
    id = slots[currentSlot];
    if (id !== catId) {
      steps = step;
      break;
    }
  }

  if (id == null || steps == null) return null;

  return {
    catId: id,
    slot: currentSlot,
    catSeed: next,
    steps,
  };
}

export function nextRerollPosition(
  drawIndex0: number,
  track: 0 | 1,
  steps: number
): { drawNumber: number; track: 'A' | 'B' } {
  const nextIndex = drawIndex0 + Math.floor((track + steps) / 2) + 1;
  const nextTrack = ((track + steps - 1) ^ 1) & 1;
  return {
    drawNumber: nextIndex + 1,
    track: nextTrack === 0 ? 'A' : 'B',
  };
}

function isRareDupe(
  cell: TrackCell,
  previousCatId: number | null | undefined
): boolean {
  return (
    cell.rarity === 'RARE' &&
    cell.catId != null &&
    cell.catId > 0 &&
    cell.catId === previousCatId
  );
}

function attachReroll(
  cell: TrackCell,
  drawIndex0: number,
  track: 0 | 1,
  rarePool: number[]
): void {
  if (cell.rerolled || cell.catId == null || cell.slot == null) return;

  const reroll = rerollRareCat(cell.catId, cell.slot, cell.catSeed, rarePool);
  if (!reroll) return;

  const dest = nextRerollPosition(drawIndex0, track, reroll.steps);
  cell.rerolled = {
    ...reroll,
    nextDrawNumber: dest.drawNumber,
    nextTrack: dest.track,
  };
}

function cellAt(
  draws: DrawRow[],
  drawNumber: number,
  track: 'A' | 'B'
): TrackCell | undefined {
  const row = draws[drawNumber - 1];
  if (!row) return undefined;
  return track === 'A' ? row.trackA : row.trackB;
}

export function buildBannerDraws({
  initialSeed,
  count,
  pool,
  lastCatId,
}: {
  initialSeed: number;
  count: number;
  pool: BannerPool;
  lastCatId?: number | null;
}): DrawRow[] {
  const seeds = nextSeeds(initialSeed, count * 2 + 1);
  const draws: DrawRow[] = [];

  for (let i = 0; i < count; i++) {
    draws.push({
      drawNumber: i + 1,
      trackA: rollFromSeeds(seeds[i * 2], seeds[i * 2 + 1], pool),
      trackB: rollFromSeeds(seeds[i * 2 + 1], seeds[i * 2 + 2], pool),
    });
  }

  for (let i = 0; i < draws.length; i++) {
    const prevA = i === 0 ? lastCatId : draws[i - 1].trackA.catId;
    const prevB = i === 0 ? null : draws[i - 1].trackB.catId;
    if (isRareDupe(draws[i].trackA, prevA)) {
      attachReroll(draws[i].trackA, i, 0, pool.rares);
    }
    if (isRareDupe(draws[i].trackB, prevB)) {
      attachReroll(draws[i].trackB, i, 1, pool.rares);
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
        if (dest && isRareDupe(dest, rerolled.catId) && !dest.rerolled) {
          attachReroll(
            dest,
            rerolled.nextDrawNumber - 1,
            rerolled.nextTrack === 'A' ? 0 : 1,
            pool.rares
          );
          changed = true;
        }
      }
    }
  }

  return draws;
}
