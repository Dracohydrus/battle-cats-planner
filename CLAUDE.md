# Battle Cats roll planner

A static page that compares every active Battle Cats banner on one seed and finds the fewest rolls to a chosen cat. No backend, by design.

## Goals, in order

1. **Never wrong.** A wrong result costs someone a rare ticket. Check rule changes against godfat's tracker before shipping.
2. **Hard to make a mistake.** Show when a roll would lose the target, and keep undo working.
3. **Fast.** Switching a banner should feel instant (about 30ms today).
4. **Several banners at once.** This is the reason the project exists.

## Commands

- `npm run dev`, `npm run build` (type-checks first), `npm test`
- `npm run data` fetches current banners. `node scripts/build-data.mjs <file.yaml> <YYYY-MM-DD>` uses a local file and pretends it is that day.

## Map

- `src/lib/prng.ts`, `rare.ts`, `normal.ts`: roll rules, carried over from the older `battle-cats-seed-tracker` repo
- `src/lib/planner.ts`: route search. `src/lib/data.ts`: JSON to banners. `src/lib/session.ts`: saved state
- `src/App.tsx`, `src/styles.css`: the page
- `scripts/build-data.mjs`, `.github/workflows/update-banners.yml`: daily data

## Rules that are easy to break

- Positions are half steps: 0 = 1A, 1 = 1B, 2 = 2A. A roll moves 2. Each duplicate reroll step moves 1 more, which switches tracks.
- "Enter this seed next" is the last seed used, not the next one.
- Only a repeated **rare** rerolls on rare banners, and the last cat carries over between banners.
- Pool order and repeated ids in the data matter, because the slot number picks the cat. Never sort or dedupe pools.
- A guaranteed 11-roll is 10 normal rolls, then an uber picked with the next position's rarity seed. It moves 1 half step.
- Platinum and legend tickets are only allowed as the last roll of a route.
- Banner choices are stored as changes from the default (`flipped`), so new banners switch on by themselves.
- Keep the localStorage keys (`bcp.rare.v1`, `bcp.normal.v1`) working for people who already have saved seeds.

## Checking against godfat

`https://bc.godfat.org/tracks?seed=<seed>&event=<banner id>&count=10`, with `&force_guaranteed=11` for guaranteed rolls. Banner ids are the `id` values in `public/data/banners.json`. Checked so far: seed 2263031574 on `2019-11-27_377` (rerolls and guaranteed, in the tests) and seed 1008806155 on `2025-10-23_939` (first 20 raw rolls, by hand).

## Known gaps

- [ ] The committed banner data is from October 2025. Run the **Update banners** action and confirm it works; the download has never been run for real.
- [ ] Step-up banners are flagged in the data (`stepUp`) but treated as normal rolls. godfat counts them as 15 rolls (3 + 5 + 7) with a guaranteed uber.
- [ ] Banners switch by calendar date in the visitor's time zone. The game's exact switch time isn't used.
- [ ] `src/lib/series.ts` is a hand-kept name list. An unknown series falls back to the game's ad text.
- [ ] Not deployed. Plan: Cloudflare Pages, build `npm run build`, output `dist`.
- [ ] No licence chosen for this code. Pick one before making the repo public.

## Style

- Plain, short wording. Works at 360px, in light and dark, and by keyboard. Keep axe at 0 violations.
- No game art, logos or characters. Text only.
- Keep the credits in `NOTICE.md` and the footer.
