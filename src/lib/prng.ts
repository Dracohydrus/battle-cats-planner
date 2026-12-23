/**
 * Battle Cats uses a 32-bit xorshift: <<13, >>>17, <<15.
 * Matches godfat's BattleCatsRolls::Gacha#advance_seed.
 */
export function nextSeed(seed: number): number {
  seed ^= seed << 13;
  seed ^= seed >>> 17;
  seed ^= seed << 15;
  return seed >>> 0;
}

export function nextSeeds(initialSeed: number, count: number): number[] {
  const results: number[] = [];
  for (let i = 0; i < count; i++) {
    results.push(nextSeed(results[i - 1] ?? initialSeed));
  }
  return results;
}
