/** The game's own ids for the normal (silver) banners that come and go. The rest are always on. */
export const TIMED = { 3: 'cf', 65: 'ce' };

/**
 * The event files use a fixed UTC-5 clock all year. In US Eastern time the usual 1100 is 11am in winter
 * and 12pm in summer, which is what players there see. Midnight is written as 0 or 000.
 */
export function instant(date, time = '1100') {
  const d = date.replaceAll('-', ''); const t = Number(time);
  return new Date(Date.UTC(+d.slice(0, 4), +d.slice(4, 6) - 1, +d.slice(6, 8), Math.floor(t / 100) + 5, t % 100)).toISOString();
}

const isEvent = (row, type) => row[8] === type && /^\d{8}$/.test(row[0]) && /^\d{8}$/.test(row[2]);
const poolOf = (row) => row.slice(10 + (Number(row[9]) - 1) * 15).slice(0, 15);

/** Exact start and end of each rare banner, by godfat's id with the end date added. Later files win. */
export function rareTimes(files) {
  const times = new Map();
  for (const text of files) for (const line of text.split('\n')) {
    const row = line.split('\t');
    if (!isEvent(row, '1')) continue;
    const dash = (d) => `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`;
    times.set(`${dash(row[0])}_${poolOf(row)[0]}|${dash(row[2])}`, { start: instant(row[0], row[1]), end: instant(row[2], row[3]) });
  }
  return times;
}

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
    if (!isEvent(row, '0')) continue;
    const pool = poolOf(row);
    const id = TIMED[pool[0]];
    if (!id) continue;
    const live = [4, 6, 8, 10, 12].map((i) => Number(pool[i]));
    const ours = [...rates[id], 0, 0, 0, 0, 0].slice(0, 5);
    // Later files win, because they can correct an earlier end date.
    runs.set(`${id}|${row[0]}`, { id, start: instant(row[0], row[1]), end: instant(row[2], row[3]), ...(String(live) !== String(ours) && { changed: true }) });
  }
  return [...runs.values()].filter((r) => r.end >= cutoff).sort((a, b) => a.start.localeCompare(b.start) || a.id.localeCompare(b.id));
}
