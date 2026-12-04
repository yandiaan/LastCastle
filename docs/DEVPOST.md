# LAST CASTLE — Devpost submission text

Copy each section into the Devpost form. Items marked TODO need a value before submitting.

## Links

| Field | Value |
|---|---|
| App listing URL | https://developers.reddit.com/apps/last-castle |
| Public demo post URL | TODO: demo post URL |
| Demo subreddit | TODO: demo subreddit (playtest subreddit is r/last_castle_dev) |
| Repository | https://github.com/yandiaan/LastCastle (TODO: make public, confirm license) |
| Video (< 1 min) | TODO: YouTube/Vimeo URL |
| Team | TODO: Devpost team members |

## Tagline (< 140 chars)

Defend a pixel castle from a raid designed by yesterday's best player. Beat it, and tomorrow your army attacks everyone.

## Inspiration

Daily games on Reddit are usually a shared seed plus a leaderboard: the community competes but never creates. We wanted the daily puzzle itself to be authored by players. Tower defense gave us a vehicle everyone understands in seconds on a phone, and "the last wave is built by a real redditor" gave us the reason to care what other people did yesterday.

## What it does

LAST CASTLE is a portrait, tap-only pixel-art tower defense played inside a Reddit Interactive Post.

- **A new Siege post every day at 00:00 UTC.** Everyone gets the same seed: 4 of 6 heroes, one daily modifier, and seven generated waves with a seeded boss on wave 4.
- **Wave 8 is the Champion's Raid.** The highest-ranked player of the closing day who saved a raid becomes the Warlord (not two days in a row). Their raid is everyone's final wave, and their username is in the post title, splash, briefing and wave banner.
- **Build, promote, sell, fuse.** Six heroes, a promote tier, and four fusion recipes that glow when two promoted heroes are adjacent. Ghosts are immune to physical damage, Imps fly, Orcs and Brutes carry armor, so hero choice matters.
- **One ranked run per day**, plus unlimited practice. The server replays your input log to compute the score, so the leaderboard can't be faked.
- **Forge Your Raid** after your run: spend a 30-point budget on villains and elite traits (Swift, Shielded) in a 12-slot order strip.
- **Reddit layer:** a discussion thread per day, share-your-result as a comment (only after you tap and preview it), a Hall of Warlords ranked by average castle HP destroyed, and moderator tools including **Advance to next day**.

## How we built it

- **Devvit Web** with an inline splash (plain HTML/CSS/TS, no Phaser, to keep the feed fast) and an expanded Phaser + DOM game. Hono server, Devvit Redis, scheduler cron for the daily rollover, `submitCustomPost` for the daily post, `submitComment` as the user for sharing.
- **A deterministic shared simulation.** Fixed 30 ticks/s, integer-only state, seeded mulberry32, no `Date` or `Math.random`. The phone plays it live and logs inputs; the server replays the log and stores the replayed score. A determinism harness replays randomized logs to catch desyncs.
- **Pure daily generation.** The date hashes to a seed that yields the hero rotation, modifier and waves 1–7, identical on every device.
- **Idempotent rollover.** The cron and the mod menu run the same code, so re-running it for the same day is a no-op.
- **Balance simulator.** A headless batch runner (`tools/balance`) plays strategies against seeded days and raids, and reports win rate, HP lost and run length, which we used to tune costs and wave budgets.
- **Hand-made pixel art** in one shared palette, with a custom UI kit.

## Challenges

- Keeping the client and server simulations bit-identical across JS engines, which pushed us to integer math (milli-tiles, basis points) everywhere.
- Designing a player-authored wave that can't break the game: a point budget, a unit cap, one boss, and server-side re-validation of every raid.
- Making the daily cycle visible to judges who see a single day, which led to the Advance-day mod action and a seeded demo subreddit.
- Fitting a readable siege, HUD and raid editor into a 360 × 640 portrait viewport with 44 px tap targets.

## Accomplishments

- A real loop where yesterday's player shapes today's game, with the author credited on screen.
- Server-verified scores from replayed input logs.
- The same pure code runs on the phone and on the server.
- TODO: add measured numbers if verified (first paint, wave-8 fps on a mid-range phone, determinism run count).

## What we learned

- Determinism is a design constraint from day one, not something to bolt on.
- Constraints on user-generated content (budget, caps, validation) matter more than the editor UI.
- Inline and expanded Devvit views share no memory, so server state and a tiny `postData` are the contract.

## What's next

- Second map, Ogre Warlord boss, and music.
- Enable the remaining content already in the data (Orc Shieldbearer, Slime, Dark Priest, Armored and Regenerating traits).
- Raid of the week, seasonal Hall of Warlords, publishing to the App Directory and multi-subreddit installs.

## Built with

Reddit Developer Platform (Devvit Web), Interactive Posts, Devvit Redis, Devvit Scheduler, Hono, Phaser, TypeScript, Vite, Vitest, Node.js.

## Judging criteria mapping

Criteria per `docs/HACKATHON.md` §4 (each 25%).

| Criterion | Where to see it |
|---|---|
| **Delightful UX** | Tap-only controls. Silent tutorial: wave 1 waits for your first hero. Fusion is discovered by tapping a glow, no recipe book. Portrait layout designed for 360 × 640, 44 px tap targets, icon-based info, sound and reduced-motion toggles. |
| **Polish** | One hand-made pixel palette and UI kit. Hit flash, death puff and screen effects with a reduced-motion switch. Server replay verification, unit tests, a determinism harness and a balance simulator. |
| **Reddit-y** | The final wave is authored by a real player and credited in the post title (`Day N — u/name leads the horde`), splash, briefing and wave banner. One post and discussion thread per day, share-as-comment, Hall of Warlords, mod menu (Advance day, Set default raid, Create today's post). No Snoo or fake karma theming. |
| **Daily Content** | Every day brings a new seed: 4-of-6 hero rotation, a modifier, new waves 1–7 and a new Warlord raid. One ranked run per day, streaks, and the "was my raid chosen?" reason to come back. |

Stage One viability: runs entirely inside a Reddit Interactive Post built on Devvit Web; no external site.
