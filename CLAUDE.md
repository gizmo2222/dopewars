# Dope Wars & Candy Wars

Two single-file browser trading games with the same mechanics and different themes. `dopewars.html`
(adult, gritty street theme) and `candywars.html` (kid-safe candy theme). No build step, no
dependencies, no server: each file holds its own CSS, HTML and one inline `<script>`. State lives in
`localStorage`. Design direction for both themes is in `.impeccable.md`; player-facing rules in `README.md`.

## Run

Open the file in a browser:

```powershell
Start-Process .\dopewars.html
```

```powershell
Start-Process .\candywars.html
```

For browser tooling that needs http, serve the folder (Python 3 and Node 24 are installed), then open
`http://localhost:8080/dopewars.html`:

```powershell
python -m http.server 8080
```

## Test

The suite is the inline-script syntax check plus `node:test` regression tests (Node 24, no npm
packages). Run all of it:

```powershell
powershell -File tools\test.ps1 -Quiet
```

`tests\harness.js` loads a game's inline `<script>` into `node:vm` with a small DOM
(`tests\dom.js`, which parses the real HTML and `innerHTML`). `loadGame(name, {seed, storage})`
boots a game; `newGame(name, settingsOverrides)` starts one past the settings modal. In a test,
`game.run('G.cash')` evaluates code in the game's scope, `game.rig([0.1, 0.9])` fixes the next
`rand()` rolls (the game's seeded stream; `Math.random` only picks fresh seeds), `game.flushTimers()` runs queued `setTimeout`s. Name tests
`<game>: <behaviour>` and loop over `GAMES` so each check covers both files.

`tests\smoke.test.js` covers boot and a random walk; `tests\bugs.test.js` has one regression test per fixed bug.
The module tests are `trade` (market, buy, sell, supplier), `events` (random, late-game, headlines, bulk orders),
`travel-shop` (travel, coat offer, upgrades), `safehouse` (store, take, rent, theft, save), `money-save` (bank, loans, save, scores, game over), `achievements` (unlock checks, last-day rule, storage, backup), `seed`
(seeded stream, `?seed=`, replay), `backup` (export / import), `daily` (Daily Deal seed and share text) and `ui` (settings, themes, render, trays), each `tests\<module>.test.js`; `tests\security.test.js` covers save,
settings and score validation and the CSP; `tests\balance.test.js` runs the balance bots once on each
file. `docs\coverage.md` lists what is still untested.

Coverage and mutation testing (node's own `--experimental-test-coverage` misreads the HTML files, so use these):

```powershell
powershell -File tools\coverage.ps1 -Out $env:TEMP\coverage.md
```

```powershell
powershell -File tools\mutate.ps1 -Game dopewars -Lines 1218-1298
```

`mutate.ps1` edits a temp copy one operator or number at a time and lists the edits no test catches;
a full run of one game is about 600 mutants and several minutes.

Balance and screenshots (phase 7 and phase 6 tools): `balance.ps1` has bots play whole games headless
(`node tools\balance.js --seeds 1 --out $env:TEMP\bal` is a 192-game check in about 4 minutes);
`screens.ps1` drives headless Chrome over CDP for every screen at phone, tablet and desktop widths.

```powershell
powershell -File tools\balance.ps1 -Seeds 3 -Out $env:TEMP\balance
```

```powershell
powershell -File tools\screens.ps1 -Out $env:TEMP\screens
```

Scripts are indexed in `tools\README.md`.

## Deploy

Pushing to `main` deploys: `.github/workflows/deploy.yml` SFTPs both HTML files to the metacrystal.com
web root (host keys pinned in `.github/known_hosts`). Do not push to `main` without meaning to deploy.

## The two files are forks of each other

`candywars.html` is a re-theme of `dopewars.html`; code is near-identical, with internal names still
drug-flavoured (`buyDrug`, `G.hasGun`, `G.coat`, `corneredDrug`). A fix in one file almost always
needs the same fix in the other. Known drift:
- The **safehouse** is a shop upgrade in both (`UPGRADES` id `safehouse`, flag `G.hasSafehouse`): Dope Wars
  "Safe House", Candy Wars "Secret Treehouse" (rent = "upkeep", STORE = "HIDE").
- Candy Wars names: coat offer = "bag offer", fire sale = "going-home sale".

## Doc map

Line numbers are for `dopewars.html` / `candywars.html` (refresh them with `node tools\docmap.js` after an edit). Functions sit at
two-space indent inside the one `<script>`, so `Select-String -Pattern '^  function name' .\dopewars.html`
finds any of them if these drift.

| Area | dopewars.html | candywars.html | Key symbols |
|---|---|---|---|
| CSS | 8-432 | 8-437 | theme vars at top of `<style>` |
| Header, main layout (travel, market, stats, stash, log) | 433-518 | 438-522 | `#cityDisplay`, `#headerSub`, `#log` |
| Event / coat (bag) / fire-sale modals | 519-564 | 523-555 | `#eventOverlay`, `#coatOverlay`, `#fireSaleOverlay` |
| Safehouse modal | 565-584 | 556-575 | `#safehouseOverlay` |
| Settings / help / high-score modals | 585-751 | 576-739 | `#settingsOverlay`, `#helpOverlay`, `#helpTiers`, `#highScoresOverlay` |
| Amount input dialog, game-over screen, toast | 752-795 | 740-783 | `#inputOverlay`, `#gameOver`, `#toast` |
| Data: themes (cities, items, prices, upgrade names, headlines, copy) | 796-1004 | 784-993 | `DRUGS`, `THEMES` |
| Data: random events | 1005-1016 | 994-1005 | `EVENTS` |
| State, modal open/close, settings, presets, theme switch | 1017-1174 | 1006-1160 | `G`, `SETTINGS`, `SETTING_KEYS`, `PRESETS` (1106/1092), `applyPreset`, `themeOf`, `applyTheme`, `readSettings`, `startFromSettings` |
| Helpers | 1175-1260 | 1161-1246 | `rnd`, `fmt`, `gameInProgress`, `carried`, `citySpecialty`, `rand` (seeded stream on `G.seed`/`G.rngState`), `parseSeed`, `pendingSeed`, `startSeeded`, `startDaily`, `dailyText`, `copyField`, `copySeedLink` |
| New game / state shape | 1261-1304 | 1247-1299 | `newGame` (the `G` object fields) |
| Market generation | 1305-1384 | 1300-1378 | `generateMarket` |
| Random events, END GAME confirm | 1385-1571 | 1379-1510 | `maybeEvent`, `applyEvent`, `showEvent`, `confirmEndGame`, `dismissEvent` |
| Buy / sell / supplier | 1572-1663 | 1511-1602 | `calcMaxQty`, `addStock`, `executeBuy`, `readQty`, `buyDrug`, `buyMax`, `supplierBuy`, `sellUnits`, `sellDrug` |
| Late-game events (after day 15) | 1664-1742 | 1603-1677 | `maybeLateEvent`, `leBurnedContact`, `leFireSale`, `leMarketCornered`, `leTipOff` |
| Bulk / party orders | 1743-1788 | 1678-1723 | `ORDER_CHANCE`, `maybeOrder`, `expireOrder`, `canFillOrder`, `fillOrder`, `renderOrder` (`G.order`) |
| Headlines | 1789-1814 | 1724-1750 | `applyHeadline` (headlines carry an `item:` tag) |
| Travel (day tick, interest, events) | 1815-1884 | 1751-1816 | `travel`, `CAR_FREE_TRIPS`, `DAILY_BORROW_LIMIT` |
| Coat / bag offer | 1885-1926 | 1817-1858 | `COAT_OFFERS`, `maybeCoatOffer`, `acceptCoatOffer` |
| Upgrades shop | 1927-2004 | 1859-1935 | `UPGRADES`, `coatUpgradePrice`, `renderShop`, `buyUpgrade`, `buyCoatUpgrade` |
| Safehouse | 2005-2078 | 1936-2009 | `SAFEHOUSE_RENT`, `safehouseTheft`, `openSafehouse`, `shStash`, `shRetrieve` |
| Amount input (bank, borrow, repay) | 2079-2158 | 2010-2089 | `inputBlocked`, `openInput`, `confirmInput`, `payDebt`, `payAllLoan`, `withdrawAll` |
| Persistence and save validation | 2159-2249 | 2090-2177 | `saveGame`, `esc`, `cleanSettings`, `cleanSave`, `loadSavedGame`; keys `dopewars_game` / `_settings` / `_scores` (`candywars_*`) |
| High scores | 2250-2371 | 2178-2299 | `loadScores`, `cleanScores`, `keepTop`, `saveScore`, `exportBackup`, `importBackup`, `renderHighScores` |
| Achievements | 2372-2429 | 2300-2357 | `ACHIEVEMENTS`, `cleanAchievements`, `loadAchievements`, `unlockAchievements`, `achievementBlock`, `renderAchievements`; keys `dopewars_achievements` / `candywars_achievements` |
| Game over | 2430-2491 | 2358-2417 | `titleTiers`, `endGame` |
| Log, render | 2492-2680 | 2418-2605 | `addLog` (`'bad'` also toasts), `renderAll`, `syncTopSections`, `renderMarket`, `renderStash`, `renderCities` |
| Trays, keyboard, start-up | 2681-2749 | 2606-2674 | `closeTray`, `toggleTray`, keydown handler, start block |

## Conventions

- Keep each game a single self-contained HTML file with no external resources: the fonts (OFL) are
  base64 woff2 `@font-face` rules at the top of `<style>`.
- Update `README.md` (and the in-game help modal) with any rule or balance change.
- `SETTINGS.interest` is a multiplier (1.10 = 10%/day); `SETTINGS.events` is a per-trip probability.
- Saved data is untrusted: `loadSavedGame` resumes a save only if `cleanSave` and `cleanSettings` pass
  (theme item and city names only, finite numbers), and `loadScores` drops malformed entries. Any new
  saved field needs a check there, and saved text reaching `innerHTML` goes through `esc`.
- Each file has a CSP `<meta>` (inline styles, `font-src data:`, nothing remote); a new external resource
  must be added to it.
- The CSP allows the one inline `<script>` only by its sha256 hash, so no inline `on...=` handlers:
  a button names its action in `data-act` (arguments in `data-arg` / `data-arg2`, data through `esc`)
  and one click delegate calls it from the `ACTIONS` list. Any script edit changes the hash;
  `node tools\docmap.js` rewrites it (`tools\csphash.ps1 -Check` only checks).
- Overhaul: progress in `docs/overhaul-state.md`, results and the top ten next steps in
  `docs/overhaul-summary.md`, deferred items in `docs/overhaul-findings.md`, ranked features in
  `docs/research.md`.
