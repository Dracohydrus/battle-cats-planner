// Turns the public bc-en.yaml from godfat/battle-cats-rolls into the small JSON file the site loads.
//   node scripts/build-data.mjs                      fetch the latest data
//   node scripts/build-data.mjs file.yaml 2025-10-23 use a local file and pretend it is that day
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import * as yaml from 'js-yaml';
import { NORMAL_BANNERS } from '../src/lib/normal.ts';
import { instant, normalSchedule, rareTimes } from './events.mjs';
import { mergeRepeats } from './merge.mjs';

const SOURCE = 'https://gitlab.com/godfat/battle-cats-rolls/-/raw/master/build/bc-en.yaml';
const OUT = new URL('../public/data/banners.json', import.meta.url);
const [file, day] = process.argv.slice(2);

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

const iso = (d) => (d instanceof Date ? d.toISOString() : String(d)).slice(0, 10);
const data = yaml.load(await load());
// A changed or cut-off file must stop here, so the site keeps its last good data.
if (Object.keys(data?.cats ?? {}).length < 500 || Object.keys(data?.events ?? {}).length < 500) {
  throw new Error('The game data looks incomplete, so nothing was written.');
}

const today = day ?? new Date().toISOString().slice(0, 10);
const cutoff = new Date(Date.parse(today) - 14 * 864e5).toISOString().slice(0, 10);
const now = day ? instant(day) : new Date().toISOString();
const files = await loadEvents();
const times = rareTimes(files);
if (!times.size) throw new Error('The event files look empty, so nothing was written.');
const all = Object.entries(data.events).map(([key, e]) => {
  const [from, to] = [iso(e.start_on), iso(e.end_on)];
  const exact = times.get(`${key}|${to}`);
  if (!exact && to >= cutoff) console.log(`::warning::No exact times for ${key}, so 11:00 is assumed.`);
  return { key, ...e, start: exact?.start ?? instant(from), end: exact?.end ?? instant(to) };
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
  if (!gacha) return [];
  // Order and repeats matter: the slot number picks the cat.
  const pool = { rares: [], supers: [], ubers: [], legends: [] };
  for (const id of gacha.cats) {
    const cat = data.cats[id];
    const slot = RARITY[cat?.rarity];
    if (!slot) continue;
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
