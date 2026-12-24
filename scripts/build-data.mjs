// Turns the public bc-en.yaml from godfat/battle-cats-rolls into the small JSON file the site loads.
//   node scripts/build-data.mjs                      fetch the latest data
//   node scripts/build-data.mjs --live               also read the live event list on godfat's site
//   node scripts/build-data.mjs file.yaml 2025-10-23 use a local file and pretend it is that day
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import * as yaml from 'js-yaml';
import { NORMAL_BANNERS } from '../src/lib/normal.ts';
import { instant, normalSchedule, rareEvents } from './events.mjs';
import { mergeRepeats } from './merge.mjs';

const SOURCE = 'https://gitlab.com/godfat/battle-cats-rolls/-/raw/master/build/bc-en.yaml';
// godfat's site passes on the game's own event list, refreshed hourly, so it can be ahead of his repo.
// His site refuses GitHub's servers (403), so the scheduled job doesn't ask. Get his OK before changing that.
const LIVE = 'https://bc-seek.godfat.org/seek/en/gatya.tsv';
const OUT = new URL('../public/data/banners.json', import.meta.url);
const wantLive = process.argv.includes('--live');
const [file, day] = process.argv.slice(2).filter((a) => a !== '--live');

async function load() {
  if (file) return readFile(file, 'utf8');
  const response = await fetch(SOURCE);
  if (!response.ok) throw new Error(`Could not fetch the game data: HTTP ${response.status}`);
  return response.text();
}

/** The game's event files, oldest first. With a local yaml, uses the ones from the same copy of godfat's repo. */
async function loadEvents() {
  const read = async (dir) => {
    const names = (await readdir(dir)).filter((n) => n.endsWith('.tsv')).sort();
    return Promise.all(names.map((n) => readFile(join(dir, n), 'utf8')));
  };
  if (file) return read(join(dirname(file), '../data/en/events'));
  const dir = await mkdtemp(join(tmpdir(), 'bcp-'));
  try {
    const git = (...args) => execFileSync('git', args, { stdio: ['ignore', 'ignore', 'inherit'], timeout: 120000 });
    git('clone', '--quiet', '--depth=1', '--filter=blob:none', '--sparse', 'https://gitlab.com/godfat/battle-cats-rolls.git', dir);
    git('-C', dir, 'sparse-checkout', 'set', 'data/en/events');
    return await read(join(dir, 'data/en/events'));
  } finally { await rm(dir, { recursive: true, force: true }); }
}

/** The live event list, or nothing. It's an extra: any problem just leaves us with the repo's files. */
async function loadLive() {
  if (file) return process.env.LIVE_FILE ? [await readFile(process.env.LIVE_FILE, 'utf8')] : [];
  if (!wantLive) return [];
  try {
    const response = await fetch(LIVE, { signal: AbortSignal.timeout(20000) });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const text = await response.text();
    if (!rareEvents([text]).size) throw new Error('no banners in it');
    return [text];
  } catch (error) {
    console.log(`::warning::The live event list wasn't used (${error.message}).`);
    return [];
  }
}

const iso = (d) => (d instanceof Date ? d.toISOString() : String(d)).slice(0, 10);
const data = yaml.load(await load());
// A changed or cut-off file must stop here, so the site keeps its last good data.
if (Object.keys(data?.cats ?? {}).length < 500 || Object.keys(data?.events ?? {}).length < 500) {
  throw new Error('The game data looks incomplete, so nothing was written.');
}

const today = day ?? new Date().toISOString().slice(0, 10);
const cutoff = new Date(Date.parse(today) - 14 * 864e5).toISOString().slice(0, 10);
const now = day ? instant(day) : new Date().toISOString();
const repo = await loadEvents();
if (!rareEvents(repo).size) throw new Error('The event files look empty, so nothing was written.');
// The live list goes last, because later files win.
const files = [...repo, ...await loadLive()];
const events = rareEvents(files);
const all = [...new Set([...Object.keys(data.events), ...events.keys()])].map((key) => {
  const [e, exact] = [data.events[key], events.get(key)];
  if (!exact && iso(e.end_on) >= cutoff) console.log(`::warning::No exact times for ${key}, so 11:00 is assumed.`);
  return exact ? { key, ...exact } : { key, ...e, start: instant(iso(e.start_on)), end: instant(iso(e.end_on)) };
});
// Platinum and Legend capsules are listed as ending in 2030, so only the newest one that has started is real.
const newest = (kind) => all.filter((e) => e.platinum === kind && e.start <= now).sort((a, b) => b.start.localeCompare(a.start))[0];
const picked = [
  ...all.filter((e) => !e.platinum && e.end >= cutoff),
  ...all.filter((e) => e.platinum && e.start > now),
  ...['platinum', 'legend'].map(newest).filter(Boolean),
];

const cats = {};
const RARITY = { 2: 'rares', 3: 'supers', 4: 'ubers', 5: 'legends' };
const banners = mergeRepeats(picked.flatMap((e) => {
  const gacha = data.gacha[e.id];
  // Cats only come with an app update, so a brand new banner can be announced before we know what's in it.
  if (!gacha || gacha.cats.some((id) => !RARITY[data.cats[id]?.rarity])) {
    console.log(`::warning::${e.key} (${e.name}) was left out, because its cats aren't in godfat's data yet.`);
    return [];
  }
  // Order and repeats matter: the slot number picks the cat.
  const pool = { rares: [], supers: [], ubers: [], legends: [] };
  for (const id of gacha.cats) {
    const cat = data.cats[id];
    const slot = RARITY[cat?.rarity];
    pool[slot].push(id);
    cats[id] = cat.name;
  }
  return [{
    // godfat names most banners; the game itself only has ad text.
    id: e.key, series: gacha.series_id ?? null, text: gacha.name || e.name, start: e.start, end: e.end,
    rate: [e.rare, e.supa, e.uber], ...pool,
    ...(e.guaranteed && { guaranteed: 11 }), ...(e.step_up && { stepUp: true }), ...(e.platinum && { special: e.platinum }),
  }];
}));
if (!banners.length) throw new Error('No banners found, so nothing was written.');

const old = await readFile(OUT, 'utf8').then(JSON.parse).catch(() => null);
const normal = normalSchedule(files, cutoff, Object.fromEntries(NORMAL_BANNERS.map((b) => [b.id, b.pools.map((p) => p.rate)])));
for (const r of normal) if (r.changed) console.log(`::warning::The game changed the rates for silver banner ${r.id}. Update src/lib/normal.ts.`);
const same = old && JSON.stringify([old.cats, old.banners, old.normal]) === JSON.stringify([cats, banners, normal]);
if (same && Date.parse(today) - Date.parse(old.updated) < 4 * 864e5 && today >= old.updated) {
  console.log('No banner changes.');
  process.exit(0);
}
const body = JSON.stringify({ updated: today, cats, banners, normal });
await writeFile(OUT, body);
console.log(`${banners.length} banners, ${Object.keys(cats).length} cats, ${(body.length / 1024).toFixed(0)} KB${old ? ` (was ${old.banners.length} banners)` : ''}`);
