/** The game's own ids for the normal (silver) banners that come and go. The rest are always on. */
export const TIMED = { 3: 'cf', 65: 'ce' };

const iso = (d) => `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`;

/**
 * Reads when each timed normal banner runs from the game's event files, oldest file first.
 * Same columns as godfat's tsv_reader.rb: type 0 is normal capsules, and the pool number says which
 * block of 15 columns holds the banner id and rates.
 * `rates` are ours by banner id. A different rate means our pools are out of date, so it gets flagged.
 */
export function normalSchedule(files, cutoff, rates) {
  const runs = new Map();
  for (const text of files) for (const line of text.split('\n')) {
    const row = line.split('\t');
    if (row[8] !== '0' || !/^\d{8}$/.test(row[0]) || !/^\d{8}$/.test(row[2])) continue;
    const pool = row.slice(10 + (Number(row[9]) - 1) * 15).slice(0, 15);
    const id = TIMED[pool[0]];
    if (!id) continue;
    const live = [4, 6, 8, 10, 12].map((i) => Number(pool[i]));
    const ours = [...rates[id], 0, 0, 0, 0, 0].slice(0, 5);
    // Later files win, because they can correct an earlier end date.
    runs.set(`${id}|${row[0]}`, { id, start: iso(row[0]), end: iso(row[2]), ...(String(live) !== String(ours) && { changed: true }) });
  }
  return [...runs.values()].filter((r) => r.end >= cutoff).sort((a, b) => a.start.localeCompare(b.start) || a.id.localeCompare(b.id));
}
