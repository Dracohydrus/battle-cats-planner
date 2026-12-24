import { useCallback, useEffect, useState } from 'react';

export interface Goal { seedAfter: number; unit: string; banner: string }
export interface Session {
  seed: number; last: string; count: number;
  /** Banners the user switched away from their default, so newly released banners appear on their own. See isSwitchedOn. */
  flipped: string[];
  wanted: string[]; goal: Goal | null; example: boolean;
  /** Cats still to collect on one shared route. Null when not doing that. */
  goals: string[] | null;
  history: { seed: number; last: string; goals?: string[] }[];
  /** Rolls in the pretend guarantee shown by the preview. Missing means off. */
  preview?: number;
}

/**
 * "+id" means switched on by hand, a plain id means changed from the default. They are kept apart so a
 * banner switched on before it starts stays on once it starts and is on by default.
 * Plain ids on banners that are off by default come from older saves.
 */
export const isSwitchedOn = (id: string, byDefault: boolean, flipped: string[]) =>
  byDefault ? !flipped.includes(id) : flipped.includes(`+${id}`) || flipped.includes(id);
export function switchBanner(id: string, byDefault: boolean, flipped: string[]) {
  const rest = flipped.filter((x) => x !== id && x !== `+${id}`);
  if (isSwitchedOn(id, byDefault, flipped)) return byDefault ? [...rest, id] : rest;
  return byDefault ? rest : [...rest, `+${id}`];
}

export function useSession(key: string, seed: number) {
  const [session, set] = useState<Session>(() => {
    const base: Session = { seed, last: '', count: 100, flipped: [], wanted: [], goal: null, goals: null, example: true, history: [] };
    let saved: Partial<Session> = {};
    try { saved = JSON.parse(localStorage.getItem(key) ?? '{}') ?? {}; } catch { /* storage is off, so start fresh */ }
    const linked = key.includes('rare') ? Number(new URLSearchParams(location.search).get('seed')) : 0;
    const start = { ...base, ...saved };
    return linked > 0 && linked !== start.seed ? { ...start, seed: linked >>> 0, last: '', goal: null, goals: null, example: false } : start;
  });
  const [saved, setSaved] = useState(false);
  useEffect(() => { try { localStorage.setItem(key, JSON.stringify(session)); setSaved(true); } catch { setSaved(false); /* still works for this visit */ } }, [key, session]);
  // A seed in the link is only for arriving. Left there, a reload would undo any rolls made since.
  useEffect(() => {
    const url = new URL(location.href);
    if (!key.includes('rare') || !url.searchParams.has('seed')) return;
    url.searchParams.delete('seed');
    history.replaceState(null, '', url);
  }, [key]);
  const update = useCallback((patch: Partial<Session>) => set((s) => ({ ...s, ...patch })), []);
  /** `got` is every unit from these rolls, so collected cats come off the shared route. */
  const move = useCallback((to: number, last: string, got: string[], goal?: Goal | null) =>
    set((s) => {
      const left = s.goals?.filter((u) => !got.includes(u));
      return { ...s, seed: to, last, example: false, goal: goal === undefined ? s.goal : goal, goals: left?.length ? left : null,
        history: [...s.history, { seed: s.seed, last: s.last, ...(s.goals && { goals: s.goals }) }].slice(-50) };
    }), []);
  /** Changes what you're aiming for. Undo must not bring back a shared route you chose to leave. */
  const aim = useCallback((patch: Pick<Session, 'goal' | 'goals'>) =>
    set((s) => ({ ...s, ...patch, history: s.history.map(({ seed, last }) => ({ seed, last })) })), []);
  const undo = useCallback(() => set((s) => {
    const back = s.history[s.history.length - 1];
    return back ? { ...s, ...back, history: s.history.slice(0, -1) } : s;
  }), []);
  return { session, saved, update, move, aim, undo };
}

type Mode = 'rare' | 'normal';
/** The ticket tab you were last on. A link with a rare seed always opens rare tickets. */
export function useMode() {
  const [mode, set] = useState<Mode>(() => {
    try { return !new URLSearchParams(location.search).has('seed') && localStorage.getItem('bcp.mode.v1') === 'normal' ? 'normal' : 'rare'; } catch { return 'rare'; }
  });
  useEffect(() => { try { localStorage.setItem('bcp.mode.v1', mode); } catch { /* still works for this visit */ } }, [mode]);
  return [mode, set] as const;
}

/** Which sections are folded away. Shared by both ticket types, and kept apart from the saved seeds. */
export function useClosed() {
  const [closed, set] = useState<string[]>(() => {
    try { const saved = JSON.parse(localStorage.getItem('bcp.closed.v1') ?? '[]'); return Array.isArray(saved) ? saved : []; } catch { return []; }
  });
  useEffect(() => { try { localStorage.setItem('bcp.closed.v1', JSON.stringify(closed)); } catch { /* still works for this visit */ } }, [closed]);
  const toggle = useCallback((id: string) => set((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id])), []);
  const open = useCallback((id: string) => set((c) => c.filter((x) => x !== id)), []);
  return { closed, toggle, open };
}

export const LOOKS = [['ocean', 'Ocean'], ['cherry', 'Cherry'], ['forest', 'Forest'], ['grape', 'Grape'], ['capsule', 'Capsule'], ['ink', 'Ink']] as const;
export const SHADES = [['light', 'Light'], ['dark', 'Dark'], ['auto', 'Auto']] as const;
type Look = (typeof LOOKS)[number][0];
type Shade = (typeof SHADES)[number][0];

/** The colour theme. index.html applies the saved one before the page shows, so it never flashes the default. */
export function useTheme() {
  const [theme, set] = useState<{ look: Look; shade: Shade }>(() => {
    let saved: { look?: string; shade?: string } = {};
    try { saved = JSON.parse(localStorage.getItem('bcp.theme.v1') ?? '{}') ?? {}; } catch { /* use the defaults */ }
    return { look: LOOKS.find(([id]) => id === saved.look)?.[0] ?? 'ocean', shade: SHADES.find(([id]) => id === saved.shade)?.[0] ?? 'auto' };
  });
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.look = theme.look;
    if (theme.shade === 'auto') delete root.dataset.theme; else root.dataset.theme = theme.shade;
    try { localStorage.setItem('bcp.theme.v1', JSON.stringify(theme)); } catch { /* still works for this visit */ }
  }, [theme]);
  const setTheme = useCallback((patch: Partial<typeof theme>) => set((t) => ({ ...t, ...patch })), []);
  return [theme, setTheme] as const;
}
