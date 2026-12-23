import { normalBanner, rareBanner, type PlannerBanner } from './planner.ts';
import { NORMAL_BANNERS } from './normal.ts';
import { SERIES } from './series.ts';

export interface RawBanner {
  id: string; series: number | null; text: string; start: string; end: string; rate: [number, number, number];
  rares: number[]; supers: number[]; ubers: number[]; legends: number[];
  guaranteed?: number; stepUp?: boolean; special?: 'platinum' | 'legend';
}
/** When a silver banner that comes and goes is running. */
export interface NormalRun { id: string; start: string; end: string; changed?: boolean }
export interface GameData { updated: string; cats: Record<string, string[]>; banners: RawBanner[]; normal?: NormalRun[] }

export interface Banner {
  id: string; name: string; detail: string; when: 'now' | 'soon' | 'special' | 'always' | 'off';
  /** Can be rolled right now. */
  live: boolean;
  /** Why results on this banner might be wrong. */
  warning?: string;
  units: string[]; rerollable: string[]; planner: PlannerBanner;
}

/** A switch time in the visitor's own time zone, such as "Dec 25, 11:00 AM". */
const moment = (iso: string, now: string) => {
  const [at, from] = [new Date(iso), new Date(now)];
  const time = at.toLocaleTimeString('en', { hour: 'numeric', minute: '2-digit' });
  return `${at.toDateString() === from.toDateString() ? 'today' : at.toLocaleDateString('en', { month: 'short', day: 'numeric' })}, ${time}`;
};
export const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);

/** If the data is too old to have any current banner, show the banners from the day it was made. */
export function effectiveNow(data: GameData, now: string) {
  const live = data.banners.some((b) => !b.special && b.start <= now && b.end > now);
  return live ? now : `${data.updated}T16:00:00.000Z`;
}

/** Step-up is 3, then 5, then 7 rolls, and the very last one is a guaranteed uber. */
export const STEP_UP_ROLLS = 15;
/** Same order as godfat: a plain guaranteed banner wins if both are set. */
export const guaranteedRolls = (b: Pick<RawBanner, 'guaranteed' | 'stepUp'>) => b.guaranteed ?? (b.stepUp ? STEP_UP_ROLLS : undefined);

export function rareBanners(data: GameData, now: string): Banner[] {
  const rank = (b: RawBanner) => (b.special ? 2 : b.start <= now ? 0 : 1);
  // A new platinum or legend set replaces the one before it, even though the old one is listed until 2030.
  const replaced = (b: RawBanner) => data.banners.some((x) => x.special === b.special && x.start > b.start && x.start <= now);
  return data.banners.filter((b) => b.end > now && !(b.special && replaced(b))).sort((a, b) => rank(a) - rank(b)).map((b) => {
    const when = b.special ? 'special' : b.start <= now ? 'now' : 'soon';
    const ends = `ends ${moment(b.end, now)}`;
    return {
      id: b.id,
      name: (b.series != null && SERIES[b.series]) || b.text,
      detail: when === 'special' ? `Uses ${b.special} tickets${b.start > now ? `, starts ${moment(b.start, now)}` : ''}` : when === 'now' ? ends : `starts ${moment(b.start, now)}, ${ends}`,
      when, live: b.start <= now,
      units: [...new Set([...b.legends, ...b.ubers, ...b.supers, ...b.rares])].map(String),
      rerollable: [...new Set(b.rares)].map(String),
      planner: rareBanner({
        id: b.id, start: b.start, end: b.end, finalOnly: !!b.special, guaranteedRolls: guaranteedRolls(b),
        pool: { rares: b.rares, supers: b.supers, ubers: b.ubers, legends: b.legends, rareRate: b.rate[0], superRate: b.rate[1], uberRate: b.rate[2] },
      }),
    };
  });
}

/** Ampuri's and godfat's reroll methods can disagree when a pool repeats an item. See Known gaps in CLAUDE.md. */
const UNSURE = new Set(['lt', 'ltg']);

const TIMED = new Set(['cf', 'ce']);

/** Without banner data the dates are unknown, so nothing is marked as running or not. */
export function normalBanners(data: Pick<GameData, 'normal'> | null, now: string): Banner[] {
  return NORMAL_BANNERS.map((def) => {
    const known = !!data?.normal;
    const run = data?.normal?.filter((r) => r.id === def.id && r.end > now).sort((a, b) => a.start.localeCompare(b.start))[0];
    const timed = TIMED.has(def.id);
    const when = !known ? 'always' : !timed || (run && run.start <= now) ? 'now' : run ? 'soon' : 'off';
    const ends = run && `ends ${moment(run.end, now)}`;
    const dates = !known ? (timed ? 'Not always on, so check your game' : '') : !timed ? 'Always on' : when === 'now' ? ends! : when === 'soon' ? `starts ${moment(run!.start, now)}, ${ends}` : 'Not running now';
    const warning = run?.changed ? 'The game changed this banner, so results may be wrong' : UNSURE.has(def.id) ? 'Repeat rolls may be off, so double-check' : '';
    return {
      id: def.id, name: def.name, detail: dates, warning, when, live: when === 'now',
      units: [...new Set(def.pools.flatMap((p) => p.units))],
      rerollable: [...new Set(def.pools.filter((p) => p.reroll).flatMap((p) => p.units))],
      planner: { ...normalBanner(def), start: run?.start, end: run?.end },
    };
  });
}
