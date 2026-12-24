# Battle Cats roll planner

Compare every active Battle Cats banner on your seed at once, pick the cat you want and follow the route to it.

Inspired by [godfat's Battle Cats Rolls](https://bc.godfat.org/) and [Ampuri's Normal Seed Tracker](https://ampuri.github.io/bc-normal-seed-tracking/) for normal (silver) tickets.

## Why

Existing trackers show one banner at a time, so comparing them is slow and it's easy to miss a roll. This one:

- shows all active banners side by side and switches them on or off instantly
- finds the fewest rolls to every uber, including routes that change banner partway
- plans one shortest route to several cats you’ve starred
- warns you when your next roll would lose the cat you're aiming for
- keeps your seed, last cat and undo history in your browser

## How it works

Everything runs in the browser. There is no backend or database.

| Part | Where |
| --- | --- |
| Rare and normal roll rules | `src/lib/rare.ts`, `src/lib/normal.ts` |
| Route search | `src/lib/planner.ts` |
| Page | `src/App.tsx` |
| Game data converter | `scripts/build-data.mjs` |

The planner walks forward through the seed track and keeps the cheapest way to reach each position, remembering the last cat so duplicate rerolls (which switch tracks) are always counted. Tests replay every route it finds and compare results with known answers from godfat's tracker.

A GitHub Action checks for new banner data every three hours, from godfat's repo and the live event list on his site. To check right away, open **Actions**, then **Update banners**, then **Run workflow**. If a download looks incomplete or a test fails, the site keeps its last good data and shows its date.

## Run it

```bash
npm install
npm run dev
npm test
```

## Hosting

Live at https://battle-cats-planner.pages.dev on Cloudflare Pages, deployed on every push to `main`. Build command `npm run build`, output folder `dist`.

The code is under the [MIT licence](LICENSE). Game data and fonts have their own terms: see [NOTICE.md](NOTICE.md) for those and credits.
