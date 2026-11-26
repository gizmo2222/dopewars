# Backlog

Built 2026-11-25 from the overhaul's deferred list (`docs/overhaul-state.md`), the unfixed items in
`docs/overhaul-findings.md`, the top ten in `docs/overhaul-summary.md` and the ranked features in
`docs/research.md` section 6 (R-numbers). Every item applies to both games unless it says otherwise.
Every new saved field needs a `cleanSave` / `loadScores` check (see `CLAUDE.md` Conventions).
Balance changes run `tools\balance.ps1` before and after.

Size: S under an hour, M a session, L several sessions. Value: 3 high, 1 low.

**Nick's decisions (2026-11-25):** strike nothing, keep this order, split B18 when it is reached.
**Do not push.** Pushing `main` deploys the live site, so batches merge into `main` locally and stop there;
Nick pushes when he chooses (for example with `/land` at the end). This overrides the backlog skill's push step.

| id | item | source | size | value | status |
|---|---|---|---|---|---|
| B1 | High scores per theme and difficulty, showing the end title (new saved score fields) | R2, summary 3, findings Phase 7 | S | 3 | done 2026-11-25: scores save `theme`, `diff` (easy/medium/hard/custom, custom = any setting off-preset) and `title`, checked in `loadScores`; top 10 kept per theme+difficulty. Modal has theme and difficulty selects (incl. "all"), game over captions its list. Choice: old scores without a theme show under every theme, difficulty inferred from days/cash/debt/interest. Helpers `filterScores`, `currentDiff`, `scoreDiff` for B16 highlight. |
| B2 | End-of-game report card: profit by item, interest paid, busts and muggings, best trade | R3, summary 4 | S | 3 | done 2026-11-25: `G.stats` tracks profit per item (sale price minus `avgCost`), best single sale, interest charged, busts (units lost), muggings ($) and shark takes; checked in `cleanSave`, old saves get `freshStats()`. Game over shows a report card under Play Again (`reportCard()`, `REPORT_LABELS` per theme). For B6: `shStash` deletes `avgCost`, so goods back from the safehouse count as full profit. |
| B3 | Debt projection and borrow warning ("at this rate you owe $X on day N") | R5, summary 5, findings Phase 7 | S | 3 | done 2026-11-25: `projectDebt(debt)` compounds once per trip left (rounded like `travel`); `#debtProjection` under the debt stat shows "$X by day N" (hidden at no debt / last day). Borrow and repay dialogs get a live `#inputHint` ("At this rate you owe $X on day N", "That clears your debt."); the borrow log line adds it. Choice: warn on every borrow rather than only above a threshold; `screens.js` gains an `input-borrow` screen. |
| B4 | Muggings and shark losses scale with cash carried (Taipan style); re-run balance | R4, summary 6, findings Phase 7 | S | 3 | done 2026-11-25: a mugging takes max(flat $300-1,500, `MUG_CASH_SHARE` 20% of cash carried); the shark's reminder is its 10-25% of max(debt, cash carried); the bank stays safe. Balance (seeds 2): trader medium 5.4M unchanged, trader median mugged $822 -> $765k; new `banker` bot (trader that banks) is back at baseline (easy 20.2M, hard 4.1M); `leverage` is hit hard (shark 3.3M -> 9.8M, easy median 10.8M -> 923k), left as is since banking avoids it - revisit if players find it harsh. Also added `tools\docmap.ps1`/`.js`: after editing either HTML run `node tools\docmap.js`, or `tests\docmap.test.js` fails on a stale CLAUDE.md doc map. |
| B5 | Seeded RNG: seed shown on game over, "replay this seed", `?seed=` link (13 `Math.random` calls per file) | R1, summary 2 | M | 3 | done 2026-11-25: every roll goes through `rand()` (mulberry32 over `G.rngState`); `G.seed`/`G.rngState` are saved and checked in `cleanSave` (old saves get a fresh seed). `?seed=N` (1..4294967295) seeds the next game START begins; a save in progress still resumes first. Game over shows the seed, a link field, REPLAY THIS SEED and COPY LINK (clipboard, else select). For B9: call `startSeeded(seed)` (current settings, skips the modal) or set `pendingSeed`; `parseSeed`/`isSeed` exist. Tests: `tests\seed.test.js`; the harness now wraps the game's `rand` for `rig`. Game-over controls not yet checked in a real browser. |
| B6 | Safehouse: sell it in `UPGRADES` with rent and a theft risk, build the Candy Wars UI, test it, re-run balance | R12, summary 1, findings Phase 2/5/7, Nick's call at /land | M | 3 | done 2026-11-25: Safe House (Candy Wars "Secret Treehouse") is a $4,000 shop upgrade; $200 rent/upkeep and a 5% break-in (25-50% of one stored item) only on day-advancing trips with goods stored; button by Your Stash, full UI in both files. `G.safeCost` keeps the cost basis of stored goods (checked in `cleanSave`). Stored goods count for nothing at game over and END GAME warns about them; balance bots skip it (trader medium 3.8M either way). Leftovers: two safehouse tests in `tests/ui.test.js` cover Dope Wars only; `cleanSave` does not type-check the `has*` flags (pre-existing). |
| B7 | Short game lengths: add 10 and 15 days to the Game Length setting | R7, summary 9 | S | 2 | done 2026-11-25: Game Length gains 10 (Sprint) and 15 (Quick) days in both games; they score as Custom. New `lateDay()` = min(15, half the game) starts late events and the escalating shark halfway through a short game; 30/60/90-day games are unchanged, so balance was not re-run. Tests in `ui` and `travel-shop`; help and README updated. |
| B8 | Export and import string for saves, scores and stats (storage eviction) | R13 | S | 2 | done 2026-11-25: High scores modal has BACKUP & RESTORE: EXPORT writes JSON `{backup, v:1, scores, game?, settings?}` to a box and copies it; IMPORT checks it with `cleanScores`/`cleanSettings`/`cleanSave`, merges scores (deduped, `keepTop` top 10 per bucket) and restores the game, asking for a second press over a game past day 1. A fresh browser has to press START before SCORES to reach it (a restore entry in Settings could be a later item); help modal and `screens.js` not updated; not checked in a real browser. `copySeedLink` is now the shared `copyField(input, msg, what)`. Tests: `tests\backup.test.js`. |
| B9 | Daily Deal: UTC date as seed, copyable result text with a clipboard fallback (needs B5) | R6, summary 9 | M | 2 | done 2026-11-25 (done directly, not with a worker: the seed and copy helpers were already in view): DAILY DEAL button in Settings runs `startDaily()`: seed = UTC date as YYYYMMDD, Medium preset, the player's theme; `G.daily` ('YYYY-MM-DD') is saved and checked in `cleanSave`. A daily game over shows a four-line result (date, title, net worth, place and days; no names or links) with COPY RESULT through `copyField`. Not enforced: Replay this seed plays it again as an ordinary game; no daily streaks or stats yet. Not checked in a real browser. Tests: `tests\daily.test.js`; README and help updated. |
| B10 | Make cheap items matter: bulk-order or specialty events that pay only in volume | R8, summary 10, findings Phase 7 | M | 2 | todo |
| B11 | Price memory: last seen price per item per city, "N days ago", gated by the info upgrade | R9, summary 10 | M | 2 | todo |
| B12 | Upgrades with trade-offs and rising cost (coat already doubles; extend to the other four) | R10, summary 10, findings Phase 7 | M | 2 | todo |
| B13 | Local achievements (clear debt by day 10, profit from a cheap item, no busts) | R11 | M | 2 | todo |
| B14 | Candy Wars daily demand forecast / "why prices moved" hint (Candy Wars only) | R14 | S | 1 | todo |
| B15 | Self-host the fonts and drop Google from the CSP | summary, findings Phase 5 | S | 1 | todo |
| B16 | Phase 6 low polish: game-over `.loss` styling, preset highlight, screen-reader glyphs, qty input contrast, GOT IT at the top of help too, centred score rows, a reason on disabled BUY/MAX, Candy Wars name wrapping, current-run highlight in high scores (new saved field) | findings Phase 6 | M | 1 | todo |
| B17 | Move inline `onclick` handlers to `addEventListener`, then tighten the CSP to a hash | findings Phase 4/5 | M | 1 | todo |
| B18 | Bust as a choice: pay, run or fight (Dope Wars); pay or run from a hall monitor (Candy Wars) | R15 | L | 1 | todo |
| B19 | Deploy and server, Nick's manual items: SFTP password to a deploy key limited to the web root, rotate the password once, check the server for leftover Flask files, decide on a history rewrite for the old `.claude/settings.local.json` (no secrets); optional `actions/checkout` v5 to v7 with a new SHA pin | findings Phase 4, deferred 7 | S | 2 | manual (Nick) |

Not listed on purpose: the unused score `debt` field (Nick chose at /land to leave it, since dropping it
changes the score format for no player gain); merging the two forks (against the single-file convention);
everything in `docs/research.md` section 7 (ads, in-app purchases, accounts, online leaderboards, chat,
tracking, PWA). The phase 2 "old save missing field" hardening was done at /land (`cleanSave` defaults).

## How the L items split

**B18 Bust as a choice.** (1) Dope Wars only: replace the automatic bust with a pay / run modal. Run is
a roll weighted by cargo and coat count, and failure costs more than paying did. Add tests and run the
balance check. (2) Add "fight" behind a weapon upgrade (a new `UPGRADES` row and saved field), with its
own odds and losses, then run the balance check again. (3) Port pay / run to Candy Wars as the hall
monitor, with themed copy, tests and a balance run. Stop after step 1 if the balance numbers get worse.
