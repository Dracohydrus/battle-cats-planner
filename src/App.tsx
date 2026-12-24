import { memo, useDeferredValue, useEffect, useMemo, useState, type ReactNode } from 'react';
import { STEP_UP_ROLLS, daysBetween, effectiveNow, normalBanners, rareBanners, today, type Banner, type GameData } from './lib/data.ts';
import { MAX_TARGETS, findKey, plan, planAll, positionLabel, previewUber, type Find, type Outcome, type Tier, type Trip } from './lib/planner.ts';
import { LOOKS, SHADES, isSwitchedOn, switchBanner, useClosed, useMode, useSession, useTheme } from './lib/session.ts';

const TAG: Record<Tier, string> = { common: 'Common', rare: 'Rare', super: 'Super', uber: 'Uber', legend: 'Legend' };
const COLORS = 8;
const times = (n: number) => (n === 1 ? 'once' : `${n} times`);
const AWAY: Partial<Record<Banner['when'], string>> = { soon: ', not started yet', off: ', not running now' };
const isStepUp = (rolls?: number) => rolls === STEP_UP_ROLLS;
const rollId = (o: Outcome) => `${o.seedAfter}|${o.unit}`;
const listOf = (names: string[]) => new Intl.ListFormat('en').format(names);
const rollsText = (n: number) => `${n} roll${n === 1 ? '' : 's'}`;

const Badge = ({ n, name }: { n: number; name?: string }) => (
  <span className={`badge b${n % COLORS}`} title={name}>{n + 1}{name && <span className="sr"> {name}</span>}</span>
);
const Star = ({ on }: { on: boolean }) => (
  <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="m12 3 2.7 5.8 6.3.8-4.6 4.3 1.2 6.3L12 17l-5.6 3.2 1.2-6.3L3 9.6l6.3-.8z" fill={on ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" /></svg>
);

/** A section that folds away. The contents stay in the page so their settings survive. */
function Fold({ id, title, note, open, toggle, children }: { id: string; title: string; note?: string; open: boolean; toggle: (id: string) => void; children: ReactNode }) {
  return (
    <section id={id} tabIndex={-1} aria-labelledby={`h-${id}`}>
      <h2 id={`h-${id}`}><button className="fold" aria-expanded={open} aria-controls={`c-${id}`} onClick={() => toggle(id)}>
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="m9 5 7 7-7 7" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg>
        <span>{title}{note && <small> {note}</small>}</span>
      </button></h2>
      <div id={`c-${id}`} hidden={!open}>{children}</div>
    </section>
  );
}

function Theme() {
  const [theme, setTheme] = useTheme();
  return (
    <>
      <button className="look" popoverTarget="looks">
        <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M12 3a9 9 0 0 0 0 18c1.3 0 2-.9 2-1.9 0-1.3-1-1.6-1-2.7 0-.8.7-1.4 1.6-1.4H17a4 4 0 0 0 4-4c0-4.5-4-8-9-8z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" /><g fill="currentColor"><circle cx="7.5" cy="11.5" r="1.5" /><circle cx="11" cy="7.5" r="1.5" /><circle cx="15.5" cy="8.5" r="1.5" /></g></svg>
        <span>Theme</span>
      </button>
      <div id="looks" className="looks" popover="auto" role="dialog" aria-label="Theme">
        <fieldset><legend>Theme</legend><div className="opts">
          {LOOKS.map(([id, text]) => <label key={id}><input type="radio" name="look" checked={theme.look === id} onChange={() => setTheme({ look: id })} /><span className="swatch" data-look={id} />{text}</label>)}
        </div></fieldset>
        <fieldset><legend>Light or dark</legend><div className="opts shades">
          {SHADES.map(([id, text]) => <label key={id}><input type="radio" name="shade" checked={theme.shade === id} onChange={() => setTheme({ shade: id })} />{text}</label>)}
        </div><p className="hint">Auto follows your device.</p></fieldset>
        <button className="close" popoverTarget="looks" popoverTargetAction="hide">Done</button>
      </div>
    </>
  );
}

export default function App() {
  const [mode, setMode] = useMode();
  const [data, setData] = useState<GameData | null>(null);
  const [failed, setFailed] = useState(false);
  const load = () => {
    setFailed(false);
    fetch('./data/banners.json').then((r) => (r.ok ? r.json() : Promise.reject())).then(setData).catch(() => setFailed(true));
  };
  useEffect(load, []);
  const [clock, setClock] = useState(() => new Date().toISOString());
  // Move on as soon as a banner starts or ends, so a page left open never shows an ended banner as on.
  useEffect(() => {
    if (!data) return;
    const times = [...data.banners, ...(data.normal ?? [])].flatMap((b) => [b.start, b.end]);
    const check = () => setClock((old) => { const at = new Date().toISOString(); return times.some((t) => t > old && t <= at) ? at : old; });
    check();
    const timer = setInterval(check, 15000);
    return () => clearInterval(timer);
  }, [data]);
  const now = data ? effectiveNow(data, clock) : clock;
  const banners = useMemo(() => (data ? rareBanners(data, now) : []), [data, now]);
  const silver = useMemo(() => normalBanners(data, clock), [data, clock]);
  const age = data ? daysBetween(data.updated, today()) : 0;
  const name = (unit: string) => data?.cats[unit]?.[0] ?? unit;

  return (
    <>
      <a className="skip" href="#main">Skip to content</a>
      <header className="top"><div className="wrap">
        <div className="head"><h1>Battle Cats roll planner</h1><Theme /></div>
        <p>Compare every banner at once, pick the cat you want and follow the route to it.</p>
        <div className="tabs" role="group" aria-label="Ticket type">
          <button aria-pressed={mode === 'rare'} onClick={() => setMode('rare')}>Rare tickets</button>
          <button aria-pressed={mode === 'normal'} onClick={() => setMode('normal')}>Normal (silver) tickets</button>
        </div>
      </div></header>
      <main id="main" className="wrap">
        {age > 6 && (
          <p className="notice" role="status">
            <b>Banner data is from {new Date(`${data!.updated}T00:00`).toLocaleDateString('en', { dateStyle: 'medium' })}.</b> Check the banners match your game before you roll.
          </p>
        )}
        {mode === 'rare' && failed && <p className="notice" role="alert"><b>The banners didn’t load.</b> Check your connection. <button className="link" onClick={load}>Load again</button></p>}
        {mode === 'rare' && !data && !failed && <p role="status">Loading banners…</p>}
        {mode === 'rare' && data && <Planner key="rare" id="bcp.rare.v1" seed={1008806155} banners={banners} name={name} defaults={(b) => b.when === 'now'} />}
        {mode === 'normal' && <Planner key="normal" id="bcp.normal.v1" seed={872526618} banners={silver} name={(u) => u} defaults={(b) => b.id === 'n' || b.id === 'ce'} />}
      </main>
      <footer className="wrap">
        <p><b>All the inspiration for this site came from <a href="https://bc.godfat.org/">godfat’s Battle Cats Rolls</a> and, for normal (silver) tickets, <a href="https://ampuri.github.io/bc-normal-seed-tracking/">Ampuri’s Normal Seed Tracker</a>.</b> Thank you both.</p>
        <p>Banner data comes from <a href="https://gitlab.com/godfat/battle-cats-rolls">godfat/battle-cats-rolls</a> (Apache 2.0). Normal ticket pools and rules come from Ampuri’s tracker. A fan project, not affiliated with PONOS.</p>
      </footer>
    </>
  );
}

interface PlannerProps { id: string; seed: number; banners: Banner[]; name: (unit: string) => string; defaults: (b: Banner) => boolean }

function Planner({ id, seed: example, banners, name, defaults }: PlannerProps) {
  const { session: s, saved, update, move, aim, undo } = useSession(id, example);
  const [said, setSaid] = useState('');
  const { closed, toggle, open } = useClosed();
  const fold = (key: string) => ({ id: key, open: !closed.includes(key), toggle });
  const jump = (to: string) => {
    open(to);
    // Wait for the section to unfold, or the page may be too short to scroll to it.
    requestAnimationFrame(() => { const el = document.getElementById(to); el?.scrollIntoView(); el?.focus({ preventScroll: true }); });
  };
  const isRare = id.includes('rare');
  const isOn = (b: Banner) => isSwitchedOn(b.id, defaults(b), s.flipped);
  // Numbers and colours stay with a banner whether or not it is switched on.
  const order = useMemo(() => new Map(banners.map((b, i) => [b.id, i])), [banners]);
  const selected = useMemo(() => banners.filter(isOn), [banners, s.flipped]); // eslint-disable-line
  const input = useDeferredValue(useMemo(() => ({ seed: s.seed, last: s.last, count: s.count, selected, goals: s.goals }), [s.seed, s.last, s.count, selected, s.goals]));
  const result = useMemo(() => plan(input.selected.map((b) => b.planner), input.seed, input.count, input.last), [input]);
  const active = input.selected;
  const no = (b: Banner) => order.get(b.id)!;

  const goalKey = useMemo(() => {
    if (!s.goal) return null;
    let key: string | null = null; let rolls = Infinity;
    for (const [k, f] of result.best) {
      if (f.outcome.seedAfter === s.goal.seedAfter && f.outcome.unit === s.goal.unit && active[f.banner].id === s.goal.banner && f.rolls < rolls) { key = k; rolls = f.rolls; }
    }
    return key;
  }, [result, s.goal, active]);
  const trip = useMemo(() => (input.goals ? planAll(input.selected.map((b) => b.planner), input.seed, input.count * 2, input.last, input.goals) : null), [input]);
  const route = useMemo(() => (trip ? (trip.got.length ? trip : null) : goalKey ? result.finds.get(goalKey)!() : null), [trip, goalKey, result]);
  /** The rolls being aimed for, so the lists below can point them out. */
  const aims = useMemo(() => {
    const keys = new Set<string>(); const rolls = new Set<string>();
    if (trip) {
      const left = new Set(trip.got);
      for (const p of trip.path) if (left.delete(p.outcome.unit)) { keys.add(findKey(p.banner, p.pos, p.outcome, p.guaranteed)); rolls.add(rollId(p.outcome)); }
    } else if (goalKey) { keys.add(goalKey); rolls.add(rollId(result.best.get(goalKey)!.outcome)); }
    return { keys, rolls };
  }, [trip, goalKey, result]);

  const pick = (key: string) => {
    const f = result.best.get(key)!;
    aim({ goals: null, goal: { seedAfter: f.outcome.seedAfter, unit: f.outcome.unit, banner: active[f.banner].id } });
    setSaid(`Route to ${name(f.outcome.unit)} ready: ${rollsText(f.rolls)}.`);
    requestAnimationFrame(() => document.getElementById('route')?.scrollIntoView({ block: 'nearest' }));
  };
  /** `units` is everything those rolls gave, ending with `o`. */
  const done = (o: Outcome, units: string[]) => {
    const rolls = units.length;
    if (s.goals) {
      const now = s.goals.filter((u) => units.includes(u)); const left = s.goals.length - now.length;
      move(o.seedAfter, o.lastKey, units);
      setSaid(now.length ? `You got ${listOf(now.map(name))}. ${left ? `${left} to go.` : 'That’s all of them.'}` : `Moved on ${rollsText(rolls)}. Your last cat was ${name(o.unit)}.`);
      return;
    }
    const got = s.goal && o.seedAfter === s.goal.seedAfter && o.unit === s.goal.unit;
    move(o.seedAfter, o.lastKey, units, got ? null : undefined);
    setSaid(got ? `You got ${name(o.unit)}. Pick your next target when you’re ready.` : `Moved on ${rollsText(rolls)}. Your last cat was ${name(o.unit)}.`);
  };
  const want = (unit: string) => {
    const on = !s.wanted.includes(unit);
    update({ wanted: on ? [...s.wanted, unit] : s.wanted.filter((u) => u !== unit) });
    // Starring a cat while on a shared route adds it to that route, and removing the star takes it off.
    if (!s.goals) return;
    const goals = on ? [...s.goals, unit].slice(0, MAX_TARGETS) : s.goals.filter((u) => u !== unit);
    update({ goals: goals.length ? goals : null });
  };
  const planStars = (units: string[]) => {
    aim({ goal: null, goals: units });
    setSaid(`Planning one route to ${units.length} cats.`);
    requestAnimationFrame(() => document.getElementById('route')?.scrollIntoView({ block: 'nearest' }));
  };

  /** What rolling once on each banner does to the current target. */
  const next = useMemo(() => {
    const trips = new Map<string, Trip>();
    const rows = active.map((b) => {
    const o = b.planner.roll(result.seeds, 0, input.last);
    let safe: boolean | null = null; let note = '';
    if (trip && route) {
      const left = trip.got.filter((u) => u !== o.unit);
      // Banners often give the same cat, and the search is the slow part, so only do it once for each.
      const same = `${rollId(o)}|${o.lastKey}`;
      const after = trips.get(same) ?? planAll(active.map((x) => x.planner), o.seedAfter, input.count * 2 - o.next, o.lastKey, left);
      trips.set(same, after);
      const extra = 1 + after.rolls - trip.rolls;
      safe = !after.missing.length;
      note = !safe ? `Loses ${listOf(after.missing.map(name))}` : extra > 0 ? `Still gets them all, but takes ${rollsText(extra)} more` : 'Keeps your route';
    } else if (s.goal && route) {
      if (o.seedAfter === s.goal.seedAfter && o.unit === s.goal.unit) safe = true;
      else {
        const reach = Math.min(input.count, Math.ceil(route.path[route.path.length - 1].pos / 2) + 3);
        const after = plan(active.map((x) => x.planner), o.seedAfter, reach, o.lastKey);
        safe = [...after.best.values()].some((f) => f.outcome.seedAfter === s.goal!.seedAfter && f.outcome.unit === s.goal!.unit && active[f.banner].id === s.goal!.banner);
      }
      note = safe ? 'Keeps your route' : `Loses ${name(s.goal.unit)}`;
    }
    return { on: [b], o, safe, note };
    });
    // Banners that give the same cat and leave you in the same place share a row.
    const merged = new Map<string, (typeof rows)[number]>();
    for (const row of rows) {
      const k = `${row.o.unit}|${row.o.seedAfter}|${row.safe}|${row.on[0].planner.finalOnly}`; const held = merged.get(k);
      if (held) held.on.push(row.on[0]); else merged.set(k, row);
    }
    return [...merged.values()];
  }, [active, result, input, s.goal, route, trip]);

  const finds = useMemo(() => {
    const rows = [...result.best].filter(([, f]) => {
      const wanted = s.wanted.includes(f.outcome.unit);
      return wanted || ((f.outcome.tier === 'uber' || f.outcome.tier === 'legend') && !active[f.banner].planner.finalOnly);
    });
    // One row per result, even when several banners or routes reach the same roll.
    const seen = new Map<string, (typeof rows)[number]>();
    for (const row of rows) {
      const k = `${row[1].outcome.seedAfter}|${row[1].outcome.unit}`; const held = seen.get(k);
      if (!held || row[1].rolls < held[1].rolls) seen.set(k, row);
    }
    return [...seen.values()].sort((a, b) => a[1].rolls - b[1].rolls || a[1].pos - b[1].pos);
  }, [result, s.wanted, active]);

  const groups = [['now', 'On now'], ['always', 'Banners'], ['special', 'Special tickets'], ['soon', 'Coming up'], ['off', 'Not running now']] as const;
  const lastOptions = useMemo(() => [...new Set(banners.flatMap((b) => b.rerollable))].sort((a, b) => name(a).localeCompare(name(b))), [banners]); // eslint-disable-line

  return (
    <>
      <p className="sr" role="status">{said}</p>
      <section className="setup">
        <div className="fields">
          <label>Your seed
            <input id="seed" inputMode="numeric" autoComplete="off" value={s.seed || ''} aria-describedby="seedhelp"
              onChange={(e) => { const n = Number(e.target.value.replace(/\D/g, '')); if (n <= 4294967295) update({ seed: n, example: false, goal: null, goals: null }); }} />
          </label>
          <label>Last cat you rolled
            <select id="last" value={s.last} onChange={(e) => update({ last: e.target.value })}>
              <option value="">{isRare ? 'None, or not a rare' : 'None'}</option>
              {lastOptions.map((u) => <option key={u} value={u}>{name(u)}</option>)}
            </select>
          </label>
          <label>Look ahead
            <select id="count" value={s.count} onChange={(e) => update({ count: Number(e.target.value) })}>
              {[50, 100, 200, 300].map((n) => <option key={n} value={n}>{n} rolls</option>)}
            </select>
          </label>
          <button onClick={() => { undo(); setSaid('Went back one step.'); }} disabled={!s.history.length}>Undo last move</button>
        </div>
        <p id="seedhelp" className="hint">
          {s.example ? <b>This is an example seed. </b> : saved ? <b>Saved on this device, so you can pick up where you left off. </b> : <b>Your browser isn’t saving your seed, so write it down before you leave. </b>}
          {isRare ? <>Don’t know yours? <a href="https://bc-seek.godfat.org/seek">Find it with godfat’s seed seeker</a>. Your last cat matters because rolling the same rare twice in a row changes what you get.</> : 'Normal tickets use a different seed from rare tickets. Most items reroll if you get them twice in a row, but better ones on the item banners can repeat. Your routes already allow for this.'}
        </p>
      </section>
      <Fold {...fold('banners')} title="Banners" note={`${selected.length} on`}>
        <div className="banners">
          {groups.map(([when, title]) => {
            const list = banners.filter((b) => b.when === when);
            return list.length > 0 && (
              <fieldset key={when}><legend>{title}</legend>
                {list.map((b) => (
                  <label key={b.id} className={`pickb${isOn(b) ? ' on' : ''}${b.when === 'soon' || b.when === 'off' ? ' away' : ''}`}>
                    <input type="checkbox" checked={isOn(b)} onChange={() => update({ flipped: switchBanner(b.id, defaults(b), s.flipped) })} />
                    <Badge n={no(b)} /><span>{b.name}{b.live && <i className="live">On now</i>}{b.planner.guaranteed && <em>{isStepUp(b.planner.guaranteed.rolls) ? ' Step-up, 15th roll guaranteed' : ' 11th roll guaranteed'}</em>}<small>{b.detail}</small>{b.warning && <small>{b.warning}</small>}</span>
                  </label>
                ))}
              </fieldset>
            );
          })}
        </div>
      </Fold>

      {!s.seed || !active.length ? (
        <p className="empty">{!s.seed ? 'Enter your seed to see your rolls.' : 'Switch on at least one banner to see your rolls.'}</p>
      ) : (
        <>
          <div className="duo">
            <section id="route" tabIndex={-1} aria-labelledby="h-route">
              <h2 id="h-route">{s.goals ? `Route to ${s.goals.length > 1 ? `${s.goals.length} cats` : name(s.goals[0])}` : s.goal ? `Route to ${name(s.goal.unit)}` : 'Your route'}</h2>
              {!s.goal && !s.goals && <p className="hint">Tap any cat below to get step-by-step rolls that end on it. Want several? Star them, then plan one route to them all.</p>}
              {s.goal && !route && (
                <div className="lost" role="alert"><p><b>You can’t reach this one from here.</b> A different roll was made, or its banner is off.</p>
                  <p><button onClick={undo} disabled={!s.history.length}>Undo last move</button> <button onClick={() => aim({ goal: null, goals: null })}>Clear target</button></p></div>
              )}
              {trip && trip.missing.length > 0 && (
                <div className="lost" role="alert"><p><b>{trip.got.length ? 'Not on this route' : 'Out of reach'}: {listOf(trip.missing.map(name))}.</b> {trip.got.length ? 'No single route gets them all' : 'None of these come up'} in your next {input.count} rolls. Look further ahead or switch on another banner.</p>
                  {!trip.got.length && <p><button onClick={undo} disabled={!s.history.length}>Undo last move</button> <button onClick={() => aim({ goal: null, goals: null })}>Clear targets</button></p>}</div>
              )}
              {route && <Route route={route} targets={trip?.got} banners={active} no={no} name={name} onDone={done} onClear={() => aim({ goal: null, goals: null })} />}
            </section>
            <section aria-labelledby="h-next">
              <h2 id="h-next">Your very next roll</h2>
              <ul className="next">
                {next.map(({ on, o, safe, note }) => (
                  <li key={on[0].id} className={safe === false ? 'bad' : safe ? 'good' : ''}>
                    <span className="who">{on.map((b) => <Badge key={b.id} n={no(b)} name={b.name} />)}</span>
                    <span className="what"><span className={`tag ${o.tier}`}>{TAG[o.tier]}</span> <b>{name(o.unit)}</b>
                      {note && <small>{note}</small>}
                    </span>
                    <button onClick={() => done(o, [o.unit])}>I rolled this<span className="sr">: {name(o.unit)}</span></button>
                  </li>
                ))}
              </ul>
            </section>
          </div>
          <Fold {...fold('cats')} title="Best cats coming up">
          <Targets finds={finds} banners={active} all={banners} no={no} name={name} wanted={s.wanted} want={want} pick={pick} aims={aims.rolls} count={input.count} planStars={planStars} following={s.goals} />
          </Fold>
          {isRare && <Fold {...fold('sure')} title="Guaranteed uber preview" note={s.preview ? 'on' : 'off'}>
          <Preview result={result} banners={active} no={no} name={name} count={input.count} last={input.last} rolls={s.preview ?? 0} setRolls={(preview) => update({ preview })} />
          </Fold>}
          <Fold {...fold('tracks')} title="Every roll, side by side">
          <Tracks result={result} banners={active} no={no} name={name} count={input.count} pick={pick} aims={aims.keys} wanted={s.wanted} route={route} />
          </Fold>
          <nav className="jump" aria-label="Sections">
            {[['banners', 'Banners'], ['route', 'Route'], ['cats', 'Cats'], ['tracks', 'Tracks']].map(([to, text]) => (
              <a key={to} href={`#${to}`} onClick={(e) => { e.preventDefault(); jump(to); }}>{text}</a>
            ))}
          </nav>
        </>
      )}
    </>
  );
}

function Route({ route, targets, banners, no, name, onDone, onClear }: { route: Pick<Find, 'rolls' | 'legs' | 'path'>; targets?: string[]; banners: Banner[]; no: (b: Banner) => number; name: (u: string) => string; onDone: (o: Outcome, units: string[]) => void; onClear: () => void }) {
  let at = 0;
  const left = new Set(targets);
  const got = (x: Find['path'][number], j: number, total: number) => <span key={j} className={x.outcome.tier}>{name(x.outcome.unit)}{j < total - 1 ? ', ' : '.'}</span>;
  return (
    <>
      <p className="hint">{rollsText(route.rolls)} in total{route.legs.length > 1 ? `, changing banner ${times(route.legs.length - 1)}` : ' on one banner'}.</p>
      <ol className="legs">
        {route.legs.map((leg, i) => {
          const steps = route.path.slice(at, (at += leg.rolls)); const b = banners[leg.banner]; const end = steps[steps.length - 1].outcome;
          const gets = steps.map((x) => x.outcome.unit).filter((u) => left.delete(u));
          return (
            <li key={i}>
              <p><Badge n={no(b)} /> <b>{leg.guaranteed ? (isStepUp(leg.rolls) ? `Do all 3 step-up rolls (3, 5, then 7) on ${b.name}` : `Do one 11-roll on ${b.name}`) : `Roll ${times(leg.rolls)} on ${b.name}`}</b>{b.when !== 'now' && b.detail && <small> ({b.detail})</small>}</p>
              {b.warning && <p className="hint">{b.warning}.</p>}
              {leg.guaranteed && isStepUp(leg.rolls) && <p className="hint">Start from step 1 and don’t roll anything else in between, or you’ll lose this route.</p>}
              {gets.length > 0 && <p className="prize"><Star on /> Gets {listOf(gets.map(name))}</p>}
              {steps.length <= 12 ? <p className="gets">You’ll get {steps.map((x, j) => got(x, j, steps.length))}</p> : (
                <details className="gets"><summary>You’ll get {steps.length} cats, ending on {name(end.unit)}</summary>{steps.map((x, j) => got(x, j, steps.length))}</details>
              )}
              {i === 0 && <button className="main" onClick={() => onDone(end, steps.map((x) => x.outcome.unit))}>{leg.guaranteed && isStepUp(leg.rolls) ? `I did all ${leg.rolls} rolls` : 'I did this step'}</button>}
            </li>
          );
        })}
      </ol>
      <button className="link" onClick={onClear}>{targets ? 'Clear targets' : 'Clear target'}</button>
    </>
  );
}

type Row = [string, { rolls: number; pos: number; guaranteed: boolean; banner: number; outcome: Outcome }];
function Targets({ finds, banners, all, no, name, wanted, want, pick, aims, count, planStars, following }: { finds: Row[]; banners: Banner[]; all: Banner[]; no: (b: Banner) => number; name: (u: string) => string; wanted: string[]; want: (u: string) => void; pick: (k: string) => void; aims: Set<string>; count: number; planStars: (units: string[]) => void; following: string[] | null }) {
  const [text, setText] = useState(''); const [more, setMore] = useState(false);
  const units = useMemo(() => new Map([...new Set(all.flatMap((b) => b.units))].map((u) => [name(u).toLowerCase(), u])), [all]); // eslint-disable-line
  const add = (value: string) => { const u = units.get(value.trim().toLowerCase()); if (u) { if (!wanted.includes(u)) want(u); setText(''); } else setText(value); };
  const match = text.trim() && [...units.keys()].find((n) => n.includes(text.trim().toLowerCase()));
  const stars = wanted.filter((u) => units.has(name(u).toLowerCase()));
  const shown = more ? finds : finds.slice(0, 12);
  return (
    <>
      <p className="hint">Fewest rolls first, counting banner changes. Ubers, legends and anything you’ve starred.</p>
      <div className="wants">
        <form onSubmit={(e) => { e.preventDefault(); if (match) add(match); }}>
          <label>Star a cat you want
            <input id="want" list="units" value={text} placeholder="Type part of a name" autoComplete="off" aria-describedby="wanthelp" onChange={(e) => add(e.target.value)} />
          </label>
          <button disabled={!match}>Star</button>
          <p id="wanthelp" className="hint" role="status">{match ? name(units.get(match)!) : text.trim() ? 'No cat with that name on these banners.' : ''}</p>
        </form>
        <datalist id="units">{[...units.values()].map((u) => <option key={u} value={name(u)} />)}</datalist>
        {stars.map((u) => {
          const soon = finds.find(([, f]) => f.outcome.unit === u);
          const where = all.filter((b) => b.units.includes(u));
          return <p key={u} className="wish"><button className="star on" onClick={() => want(u)} aria-label={`Remove star from ${name(u)}`}><Star on /></button>
            <span><b>{name(u)}</b> {soon ? `in ${rollsText(soon[1].rolls)}` : where.some((b) => banners.includes(b)) ? `not in your next ${count} rolls` : `only on ${where.map((b) => b.name).join(', ')}, switched off`}</span></p>;
        })}
        {stars.length > 1 && !following && (
          <p className="all"><button className="main" onClick={() => planStars(stars.slice(0, MAX_TARGETS))}>Plan one route to {stars.length > MAX_TARGETS ? `the first ${MAX_TARGETS} stars` : `all ${stars.length} stars`}</button></p>
        )}
        {following && <p className="hint">Your route above covers your stars. {following.length >= MAX_TARGETS ? `It can hold ${MAX_TARGETS} cats at once.` : 'Star another cat to add it.'}</p>}
      </div>
      {!finds.length && <p className="empty">No ubers in your next {count} rolls. Look further ahead or switch on another banner.</p>}
      <ul className="finds">
        {shown.map(([key, f]) => (
          <li key={key} className={aims.has(rollId(f.outcome)) ? 'goal' : ''}>
            <button className={`star${wanted.includes(f.outcome.unit) ? ' on' : ''}`} aria-pressed={wanted.includes(f.outcome.unit)} aria-label={`Star ${name(f.outcome.unit)}`} onClick={() => want(f.outcome.unit)}><Star on={wanted.includes(f.outcome.unit)} /></button>
            <button className="find" onClick={() => pick(key)}>
              <b>{name(f.outcome.unit)}</b><span className={`tag ${f.outcome.tier}`}>{TAG[f.outcome.tier]}</span>
              <span className="from"><Badge n={no(banners[f.banner])} /> {banners[f.banner].name}{AWAY[banners[f.banner].when]}{f.guaranteed && (isStepUp(banners[f.banner].planner.guaranteed?.rolls) ? ', step-up' : ', 11-roll')}</span>
              <span className="n">{rollsText(f.rolls)}</span>
            </button>
          </li>
        ))}
      </ul>
      {finds.length > 12 && <button onClick={() => setMore(!more)}>{more ? 'Show fewer' : `Show all ${finds.length}`}</button>}
    </>
  );
}

type Plan = ReturnType<typeof plan>;
/** What a guaranteed uber would be on banners that may not have one. Kept out of the routes, so it can't affect them. */
const Preview = memo(function Preview({ result, banners, no, name, count, last, rolls, setRolls }: { result: Plan; last: string; banners: Banner[]; no: (b: Banner) => number; name: (u: string) => string; count: number; rolls: number; setRolls: (n: number) => void }) {
  const [more, setMore] = useState(false);
  const usable = banners.flatMap((b, i) => (b.planner.uberAt ? [{ b, i }] : []));
  const pretend = usable.filter(({ b }) => !b.planner.guaranteed);
  const cell = (pos: number) => usable.flatMap(({ b, i }) => {
    const first = b.planner.roll(result.seeds, pos, pos ? '' : last);
    const starts = [first];
    if (pos) { const again = b.planner.roll(result.seeds, pos, first.unit); if (again.replaced) starts.push(again); }
    // Only show places a real route can start from.
    return starts.filter((o) => result.best.has(findKey(i, pos, o))).flatMap((o) => {
      const o2 = previewUber(b.planner, b.planner.guaranteed?.rolls ?? rolls, result.seeds, pos, o.replaced ?? (pos ? '' : last));
      return o2 ? [{ b, o: o2, repeat: pos ? o.replaced : undefined }] : [];
    });
  });
  const draw = (pos: number) => (
    <td key={pos}>{cell(pos).map(({ b, o, repeat }) => (
      <span key={`${b.id}${repeat ?? ''}`} className="line sure"><Badge n={no(b)} name={b.name} /><span className="nm">{name(o.unit)}{repeat && <small> if {name(repeat)} repeats</small>}</span></span>
    ))}</td>
  );
  const length = more ? count : 10;
  return (
    <>
      <p className="hint">See which uber a guaranteed roll would end on, even when the banner doesn’t have one. Real guarantees show up in your routes by themselves.</p>
      <div className="fields"><label>Pretend banners have
        <select id="preview" value={rolls} onChange={(e) => setRolls(Number(e.target.value))}>
          <option value={0}>Nothing (off)</option>
          <option value={11}>A guaranteed 11-roll</option>
          <option value={STEP_UP_ROLLS}>A step-up (3 + 5 + 7)</option>
        </select>
      </label></div>
      {rolls > 0 && (usable.length ? <>
        <p className="notice"><b>{pretend.length ? 'These guarantees are pretend.' : 'These banners really are guaranteed.'}</b> {pretend.length > 0 && 'You only get this uber if the game says the banner is guaranteed. '}{pretend.length > 0 && pretend.length < usable.length && `Really guaranteed: ${listOf(usable.filter(({ b }) => b.planner.guaranteed).map(({ b }) => b.name))}. `}Your routes don’t use this list.</p>
        <p className="hint">Find where you’d start. You’re at 1A now. The cat is the last one you’d get if you did every roll on that banner.</p>
        <table>
          <thead><tr><th scope="col"><span className="sr">Start at roll</span></th><th scope="col">Start on track A</th><th scope="col">Start on track B</th></tr></thead>
          <tbody>{Array.from({ length }, (_, r) => <tr key={r}><th scope="row">{r + 1}</th>{draw(r * 2)}{draw(r * 2 + 1)}</tr>)}</tbody>
        </table>
        <p className="all"><button onClick={() => setMore(!more)}>{more ? 'Show fewer' : `Show all ${count} rolls`}</button></p>
      </> : <p className="empty">Switch on a regular banner to see its guaranteed ubers.</p>)}
    </>
  );
});

const Tracks = memo(function Tracks({ result, banners, no, name, count, pick, aims, wanted, route }: { result: Plan; banners: Banner[]; no: (b: Banner) => number; name: (u: string) => string; count: number; pick: (k: string) => void; aims: Set<string>; wanted: string[]; route: Pick<Find, 'path'> | null }) {
  const [big, setBig] = useState(false);
  const steps = useMemo(() => new Set(route?.path.map((p) => findKey(p.banner, p.pos, p.outcome, p.guaranteed))), [route]);
  const rows = useMemo(() => Array.from({ length: count }, (_, i) => [cell(i * 2), cell(i * 2 + 1)]), [result, banners, count]); // eslint-disable-line
  function cell(pos: number) {
    const lines = new Map<string, { o: Outcome; on: Banner[]; key: string; ok: boolean }>();
    banners.forEach((b, i) => {
      const raw = b.planner.roll(result.seeds, pos, '');
      const options = [raw];
      const again = b.planner.roll(result.seeds, pos, raw.unit);
      // Only show the reroll when a real route leads to it.
      if (again.replaced && result.best.has(findKey(i, pos, again))) options.push(again);
      for (const o of options) {
        const key = findKey(i, pos, o); const ok = result.best.has(key);
        const id = `${o.unit}${o.replaced ? '>' : ''}`; const held = lines.get(id);
        if (held) { held.on.push(b); if (ok && !held.ok) { held.ok = true; held.key = key; } } else lines.set(id, { o, on: [b], key, ok });
      }
    });
    return { pos, lines: [...lines.values()] };
  }
  const isBig = (l: { o: Outcome }) => l.o.tier === 'uber' || l.o.tier === 'legend' || wanted.includes(l.o.unit);
  const visible = big ? rows.filter((r) => r.some((c) => c.lines.some(isBig))) : rows;
  const draw = (c: (typeof rows)[number][number]) => (
    <td key={c.pos}>
      {c.lines.filter((l) => !big || isBig(l)).map((l) => {
        const body = <><span className={`dot ${l.o.tier}`} aria-hidden="true" /><span className="nm">{name(l.o.unit)}{isBig(l) && <span className="sr"> {TAG[l.o.tier]}</span>}{l.o.replaced && <small> if {name(l.o.replaced)} repeats</small>}</span>
          {(l.on.length < banners.length || c.lines.length > 1) && <span className="who">{l.on.map((b) => <Badge key={b.id} n={no(b)} name={b.name} />)}</span>}</>;
        const cls = `line ${isBig(l) ? l.o.tier : 'quiet'}${aims.has(l.key) ? ' target' : steps.has(l.key) ? ' step' : ''}`;
        return l.ok ? <button key={l.key} className={cls} onClick={() => pick(l.key)}>{body}</button> : <span key={l.key} className={`${cls} off`} title="No route here with these banners">{body}</span>;
      })}
    </td>
  );
  return (
    <>
      <p className="hint">You start at 1A. Rolling the same rare twice in a row moves you to the other track. Numbers show which banners give a cat; no number means they all do. Crossed-out cats can’t be reached.</p>
      <label className="check"><input id="big" type="checkbox" checked={big} onChange={(e) => setBig(e.target.checked)} /> Only show ubers, legends and starred cats</label>
      <table>
        <thead><tr><th scope="col"><span className="sr">Roll</span></th><th scope="col">Track A</th><th scope="col">Track B</th></tr></thead>
        <tbody>{visible.map((r) => <tr key={r[0].pos}><th scope="row">{positionLabel(r[0].pos).slice(0, -1)}</th>{r.map(draw)}</tr>)}</tbody>
      </table>
    </>
  );
});
