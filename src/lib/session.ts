import { useCallback, useEffect, useState } from 'react';

export interface Goal { seedAfter: number; unit: string; banner: string }
export interface Session {
  seed: number; last: string; count: number;
  /** Banners the user switched away from their default, so newly released banners appear on their own. See isSwitchedOn. */
  flipped: string[];
  wanted: string[]; goal: Goal | null; example: boolean;
  history: { seed: number; last: string }[];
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
    const base: Session = { seed, last: '', count: 100, flipped: [], wanted: [], goal: null, example: true, history: [] };
    let saved: Partial<Session> = {};
    try { saved = JSON.parse(localStorage.getItem(key) ?? '{}') ?? {}; } catch { /* storage is off, so start fresh */ }
    const linked = key.includes('rare') ? Number(new URLSearchParams(location.search).get('seed')) : 0;
    const start = { ...base, ...saved };
    return linked > 0 && linked !== start.seed ? { ...start, seed: linked >>> 0, last: '', goal: null, example: false } : start;
  });
  useEffect(() => { try { localStorage.setItem(key, JSON.stringify(session)); } catch { /* still works for this visit */ } }, [key, session]);
  const update = useCallback((patch: Partial<Session>) => set((s) => ({ ...s, ...patch })), []);
  const move = useCallback((to: number, last: string, goal?: Goal | null) =>
    set((s) => ({ ...s, seed: to, last, example: false, goal: goal === undefined ? s.goal : goal, history: [...s.history, { seed: s.seed, last: s.last }].slice(-50) })), []);
  const undo = useCallback(() => set((s) => {
    const back = s.history[s.history.length - 1];
    return back ? { ...s, ...back, history: s.history.slice(0, -1) } : s;
  }), []);
  return { session, update, move, undo };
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
