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

## Hosting

Cloudflare Pages project `battle-cats-planner`, at https://battle-cats-planner.pages.dev. Pushing to `main` builds and deploys it. Other branches don't get previews.

## Map

- `src/lib/prng.ts`, `rare.ts`, `normal.ts`: roll rules, carried over from the older `battle-cats-seed-tracker` repo
- `src/lib/planner.ts`: route search. `src/lib/data.ts`: JSON to banners. `src/lib/session.ts`: saved state
- `src/App.tsx`, `src/styles.css`: the page
- `scripts/build-data.mjs`, `scripts/merge.mjs`, `scripts/events.mjs`, `.github/workflows/update-banners.yml`: banner data

## Rules that are easy to break

- Silver (normal) roll rules come only from Ampuri. godfat doesn't do silver rolls; we only read Catfruit and Catseye times from his copy of the game's event files (`scripts/events.mjs`). The other four are always on.
- Banners that aren't running stay visible, but must be clearly marked. If the dates are unknown, don't claim either way.
- All six silver pools match Ampuri's data (last changed 2023). If the game's rates stop matching ours, the data script flags the banner and the page warns.
- Positions are half steps: 0 = 1A, 1 = 1B, 2 = 2A. A roll moves 2. Each duplicate reroll step moves 1 more, which switches tracks.
- "Enter this seed next" is the last seed used, not the next one.
- Only a repeated **rare** rerolls on rare banners, and the last cat carries over between banners.
- Pool order and repeated ids in the data matter, because the slot number picks the cat. Never sort or dedupe pools.
- A guaranteed 11-roll is 10 normal rolls, then an uber picked with the next position's rarity seed. It moves 1 half step.
- A step-up is 15 rolls (3 + 5 + 7) that must be done back to back: 14 normal rolls, then an uber picked the same way. If a banner is also marked guaranteed, 11 wins, as in godfat's code.
- The guaranteed uber preview (`previewUber`, `Preview` in `App.tsx`) pretends banners are guaranteed. It's off by default and must stay out of `plan` and `planAll`, or "Keeps your route" could be wrong. Banners that really are guaranteed keep their own roll count in it.
- Platinum and legend tickets are only allowed as the last roll of a route.
- `planAll` finds one route to several starred cats (up to `MAX_TARGETS`): most cats first, then fewest rolls, then fewest banner changes. A test compares it with trying every possible route, so keep that test when changing its shortcuts.
- A shared route lives in `goals` in the session. It replans after every roll, and undo puts collected cats back.
- Banner choices are stored as changes from the default (`flipped`), so new banners switch on by themselves. `+id` means switched on by hand, so a banner switched on early stays on when it starts.
- Event times use a fixed UTC-5 clock all year (`instant` in `scripts/events.mjs`): 1100 is 11am Eastern in winter and 12pm in summer, as the owner sees in game. `bc-en.yaml` drops the times, so they come from the event files. A few banners end at midnight. The page shows times in the visitor's own zone and switches banners while open.
- Keep the localStorage keys (`bcp.rare.v1`, `bcp.normal.v1`) working for people who already have saved seeds. `?seed=` in a link is removed after it's read, so a reload keeps the newest seed. `bcp.mode.v1` holds the last ticket tab.

## Checking against godfat

`https://bc.godfat.org/tracks?seed=<seed>&event=<banner id>&count=10`, with `&force_guaranteed=11` for guaranteed rolls. Banner ids are the `id` values in `public/data/banners.json`. Checked so far: seed 2263031574 on `2019-11-27_377` (rerolls and guaranteed, in the tests) and seed 1008806155 on `2025-10-23_939` (first 20 raw rolls, by hand).

If the site can't be reached, clone `https://gitlab.com/godfat/battle-cats-rolls` and run its engine (`lib/battle-cats-rolls/gacha.rb`) with its own `build/bc-en.yaml`. Step-ups were checked this way at commit `c509d5d`: all 91 English step-up banners, 67,876 guaranteed results, no differences. A sample is in the tests. On 2026-12-24 all 417 English 11-roll banners (58,689 results) and the preview on every current banner (44,432 results) matched too.

The **Update banners** action checks every three hours and can be run by hand from the Actions tab. Its 2026-12-23 run matched godfat's list. GitHub skipped the scheduled run on 2026-12-24, which is why it no longer runs just once a day.

Banner data has two parts. **Which banners run and when** comes from the event files in godfat's repo. `npm run data:live` also reads the live event list his site passes on, which can be there before he commits it. His site answers GitHub's servers with a 403 (seen 2026-12-24), so the scheduled job doesn't use it. Don't work around that; ask him first. **Which cats are in a banner** comes from the game app, through his `bc-en.yaml`. A banner whose cats we don't have is left out with a warning, never guessed. If the live list can't be read, the repo is enough. `LIVE_FILE=<file.tsv>` tests a local live list. `rareEvents` matched godfat's own reading on 2,208 of 2,209 banners; the other is from 2018.

## Known gaps

- [ ] `src/lib/series.ts` is a hand-kept name list. An unknown series uses godfat's banner name from the data, then the game's ad text.
- [ ] Lucky Ticket (`lt`) and Lucky Ticket G (`ltg`) repeat items in their pools. When a reroll needs a second try, Ampuri's method (used here) can land on a slot it already removed; godfat's method removes it properly. They differ on about 3% of `ltg` rerolls and 0.1% of `lt` rerolls. The owner thinks Ampuri is right, so his method stays. Needs a real in-game roll to settle, so those banners show a caution. The other four normal banners give the same result either way.

## Style

- Plain, short wording. Works at 360px, in light and dark, and by keyboard. Keep axe at 0 violations.
- Under 800px a fixed bottom bar jumps between Banners, Route, Cats and Tracks. Banners, Cats and Tracks fold (saved in `bcp.closed.v1`). Route and next roll never fold, because they hold the warnings.
- Six colour themes, Ocean by default, each with light and dark, plus Light, Dark and Auto (`useTheme`, saved in `bcp.theme.v1`). A theme only sets the variables at the top of `styles.css`. Check every new one with axe in both shades. Warning and rarity colours are the same in all of them.
- No game art, logos or characters. Text only.
- Keep the credits in `NOTICE.md` and the footer.
