import { normalBanner, rareBanner, type PlannerBanner } from './planner.ts';
import { NORMAL_BANNERS } from './normal.ts';
import { SERIES } from './series.ts';

export interface RawBanner {
  id: string; series: number | null; text: string; start: string; end: string; rate: [number, number, number];
  rares: number[]; supers: number[]; ubers: number[]; legends: number[];
  guaranteed?: number; stepUp?: boolean; special?: 'platinum' | 'legend';
}
export interface GameData { updated: string; cats: Record<string, string[]>; banners: RawBanner[] }

export interface Banner {
  id: string; name: string; detail: string; when: 'now' | 'soon' | 'special' | 'always';
  units: string[]; rerollable: string[]; planner: PlannerBanner;
}

const day = (d: string) => new Date(`${d}T00:00`).toLocaleDateString('en', { month: 'short', day: 'numeric' });
export const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);

/** If the data is too old to have any current banner, show the banners from the day it was made. */
export function effectiveDay(data: GameData, now = today()) {
  const live = data.banners.some((b) => !b.special && b.start <= now && b.end >= now);
  return live ? now : data.updated;
}

/** Step-up is 3, then 5, then 7 rolls, and the very last one is a guaranteed uber. */
export const STEP_UP_ROLLS = 15;
/** Same order as godfat: a plain guaranteed banner wins if both are set. */
export const guaranteedRolls = (b: Pick<RawBanner, 'guaranteed' | 'stepUp'>) => b.guaranteed ?? (b.stepUp ? STEP_UP_ROLLS : undefined);

export function rareBanners(data: GameData, now: string): Banner[] {
  const rank = (b: RawBanner) => (b.special ? 2 : b.start <= now ? 0 : 1);
  return data.banners.filter((b) => b.special || b.end >= now).sort((a, b) => rank(a) - rank(b)).map((b) => {
    const when = b.special ? 'special' : b.start <= now ? 'now' : 'soon';
    const ends = b.end === now ? 'last day' : `ends ${day(b.end)}`;
    return {
      id: b.id,
      name: (b.series != null && SERIES[b.series]) || b.text,
      detail: when === 'special' ? (b.special === 'platinum' ? 'Uses platinum tickets' : 'Uses legend tickets') : when === 'now' ? ends : `starts ${day(b.start)}, ${ends}`,
      when,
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

export const normalBanners: Banner[] = NORMAL_BANNERS.map((def) => ({
  id: def.id, name: def.name, detail: UNSURE.has(def.id) ? 'Repeat rolls may be off, so double-check' : '', when: 'always',
  units: [...new Set(def.pools.flatMap((p) => p.units))],
  rerollable: [...new Set(def.pools.filter((p) => p.reroll).flatMap((p) => p.units))],
  planner: normalBanner(def),
}));
