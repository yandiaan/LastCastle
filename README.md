# LAST CASTLE

> **Defend. Survive. Return Tomorrow.**

LAST CASTLE is a portrait, mobile-first, pixel-art tower defense that runs inside a Reddit Interactive Post (Devvit Web). Every day at 00:00 UTC a new **Siege** post appears. Everyone defends the same castle against the same 8 waves, with the same 4 heroes and the same daily modifier. **Wave 8 is a raid forged by yesterday's champion, the Warlord.** The top-ranked player who saves a raid attacks the whole community the next day, and is credited by username in the post title, splash, briefing and wave banner.

Built for Reddit's Game of the Day Hackathon 2026.

| | |
|---|---|
| App listing | https://developers.reddit.com/apps/last-castle |
| Public demo post | TODO: demo post URL (see [`docs/DEMO.md`](docs/DEMO.md)) |
| Demo video (< 1 min) | TODO: video URL |
| Playtest subreddit | r/last_castle_dev |
| Product spec | [`docs/PRD.md`](docs/PRD.md) · tasks: [`docs/TASKS.md`](docs/TASKS.md) · hackathon rules: [`docs/HACKATHON.md`](docs/HACKATHON.md) |

## How to play

Everything is tap-only.

1. **Splash (in the feed).** Shows the Day number, today's Warlord, the top 3 and your status. Tap **DEFEND** to open the game in expanded mode.
2. **Briefing.** See the Warlord and raid preview, today's modifier and today's 4 heroes. It says whether this run is ranked.
3. **Siege.** Gold starts at 120. Tap a build slot (8 beside the path) to place one of today's heroes. Tap a placed hero to **promote** it or **sell** it (70% refund of gold spent). Tap **Start Wave** early for bonus gold, otherwise each build phase lasts 15 s. Speed (1×/2×) and pause are on the HUD.
4. **Fuse.** Two promoted heroes in adjacent slots that match a recipe glow. Tap the glow and pay 60 gold to fuse them.
5. **Survive 8 waves.** Castle HP is 20. A villain that reaches the castle deals leak damage (1 for most, 2 for Skeleton Brute / Orc Shieldbearer, 5 for bosses). 0 HP ends the run.
6. **Result.** Score breakdown, rank, castle HP, **Share** (posts a comment as you, only after you tap and preview it), practice button.
7. **Forge Your Raid.** After a ranked run, spend a 30-point budget on up to 12 villains (max 1 boss) and traits, then save. Saving again overwrites your raid for the day.
8. **Tomorrow.** At rollover the best-ranked eligible player's raid becomes everyone's wave 8.

Your first-ever siege is an unranked tutorial: wave 1 waits until you place a hero.

### Daily rules

- **One ranked run per UTC day.** The server locks it when the run starts (`HSETNX`), so abandoning forfeits it. Further runs that day are **practice**: unlimited, same seed and raid, never scored. Logged-out viewers can only practice.
- **Same for everyone:** the seed is an FNV-1a hash of the date. It picks 4 of the 6 heroes, one modifier, and waves 1–7. Wave 4 always contains one seeded boss.
- **Wave budgets** (raid-cost points, waves 1–7): `6, 9, 12, 16, 18, 22, 26`. Wave 8 is the Warlord's raid (30 points max).
- **Score** (computed server-side by replaying your input log; the client score is advisory):

  ```
  score = castleHP × 1000 + goldRemaining + Σ(raidCost of killed villains) × 10
  ```

  Ties go to the earliest submission. Streak counts consecutive days with a ranked run.
- **Warlord selection at rollover:** walk the closing day's leaderboard from #1 down. The first player with a valid saved raid who was not Warlord the closing day wins. If nobody qualifies, the **default raid** is used (mod-configurable, otherwise a built-in raid).
- **Raid stats:** per day the server tracks runs, HP destroyed, castles breached and castles fallen. The **Hall of Warlords** ranks days by average HP destroyed per run.
- **Post title:** `Day N — u/name leads the horde`, or `Day N — The horde returns` when there is no Warlord.
- Share template:
  ```
  🏰 LAST CASTLE · Day 13
  Survived u/xyz's raid · ❤️❤️❤️🖤 18/20 HP
  Score 48,210 · Rank #4
  ```

## Roster

Generated from `src/shared/content/index.ts`. Distances in tiles, intervals in seconds (30 ticks/s). Damage shown as base → promoted.

### Heroes

| Hero | Cost | Promote cost | Role | Damage | Interval | Range | Hits air | Special | Promoted name |
|---|---|---|---|---|---|---|---|---|---|
| Rogue | 50 | 60 | Physical, fast single target | 5 → 7 | 0.7 | 2.5 | yes | +2 → +4 gold per kill | Shadowblade |
| Ranger | 60 | 72 | Physical, ranged | 8 | 0.6 | 3.5 | yes | 1 → 2 arrows | Veteran Ranger |
| Knight | 70 | 84 | Physical, melee cleave | 14 → 20 | 1.0 | 1.2 → 1.5 | no | Hits all villains in radius | Champion |
| Frost Mage | 80 | 96 | Magic, control | 4 → 6 | 1.0 | 3.0 | yes | Slow 35% for 1.5 s; promoted slow is an area (r 1.0) | Archmage |
| Cleric | 80 | 96 | Support | none | — | adjacent slots | — | Aura +25% → +40% attack speed | High Cleric |
| Pyromancer | 90 | 108 | Magic, AoE | 10 → 14 | 1.4 | 3.0 | yes | AoE r 1.0, burn 3 → 5 dmg/s for 3 s | Flamecaller |

Physical damage is reduced by flat armor (minimum 1). Magic ignores armor. Burn ignores armor.

### Fusion recipes (fee 60 gold, both heroes must be promoted and adjacent)

| Recipe | Result | Damage | Interval | Range | Effect |
|---|---|---|---|---|---|
| Ranger + Pyromancer | Flame Archer | 16 phys | 0.6 | 4.0 | Fire arrows: hit + burn 5 dmg/s for 3 s |
| Knight + Cleric | Paladin | 26 phys | 1.0 | 1.5 | Cleave + aura +40% attack speed; heals castle 1 HP at the end of each wave (max 3 per run) |
| Frost Mage + Pyromancer | Storm Sage | 12 magic | 1.0 | 3.0 | Chain lightning, 4 jumps, hits air |
| Rogue + Ranger | Shadow Hunter | 14 phys | 0.6 | 3.5 | Pierces Ghost immunity, +6 gold per kill |

A fusion needs both heroes in today's rotation of 4.

### Villains

| Villain | HP | Speed (tiles/s) | Armor | Bounty | Raid cost | Leak dmg | Trait | In daily waves and raid editor |
|---|---|---|---|---|---|---|---|---|
| Goblin | 30 | 1.0 | 0 | 3 | 1 | 1 | — | yes |
| Wolf Rider | 45 | 1.8 | 0 | 5 | 2 | 1 | Fast | yes |
| Imp | 25 | 1.3 | 0 | 4 | 2 | 1 | Flying | yes |
| Skeleton Brute | 160 | 0.6 | 2 | 10 | 4 | 2 | Tank | yes |
| Ghost | 70 | 1.0 | 0 | 7 | 3 | 1 | Physical immune | yes |
| Orc Shieldbearer | 110 | 0.8 | 5 | 8 | 4 | 2 | High armor | content only, not enabled |
| Slime | 60 | 0.9 | 0 | 6 | 3 | 1 | Splits into 2 × 20 HP | content only, not enabled |
| Dark Priest | 80 | 0.8 | 0 | 9 | 4 | 1 | Heals allies r 1.5 for 5 HP/s | content only, not enabled |
| Necromancer (boss) | 900 | 0.5 | 1 | 50 | 12 | 5 | Summons a Goblin every 4 s | yes |
| Ogre Warlord (boss) | 1400 | 0.45 | 4 | 60 | 12 | 5 | Stomp: stuns heroes r 1.5 for 1 s every 6 s | content only, not enabled |

"Enabled" follows `ENABLED_VILLAINS`, `ENABLED_BOSSES`, `ENABLED_TRAITS` in `src/shared/daily/index.ts`.

### Elite traits (raid editor and seeded waves)

| Trait | Raid cost | Effect | Enabled |
|---|---|---|---|
| Swift | +1 | Speed × 1.4 | yes |
| Shielded | +2 | Absorbs the first 40 damage | yes |
| Armored | +1 | +3 armor | content only |
| Regenerating | +1 | Heals 2% max HP/s | content only |

Bosses cannot take traits.

### Daily modifiers (one per day)

| Modifier | Effect |
|---|---|
| Night | Hero range −20% |
| Gold Rush | Bounty +30% |
| Swarm | Unit count +40%, HP −30% |
| Iron Tide | All villains +1 armor |
| Haste | Villains +20% speed, wave bonus +25 gold |
| Blessing | Starting gold +40 |

### Economy

Starting gold 120 · end-of-wave bonus `20 + 5 × wave` · early start +5 gold per remaining second (max +40) · promote ≈ 1.2 × cost · sell refunds 70% of gold spent · fusion fee 60.

## Moderator tools

Subreddit menu items from `devvit.json` (moderators only):

| Menu item | What it does |
|---|---|
| **LAST CASTLE: Advance to next day** | Runs the same rollover as the cron: picks the Warlord, builds the next day's spec, creates the post, then navigates to it. |
| **LAST CASTLE: Set default raid** | Opens a form to save the fallback raid JSON used when no Warlord is eligible (budget ≤ 30, ≤ 12 units, ≤ 1 boss). |
| **LAST CASTLE: Create today's post** | Creates, or navigates to, the post for the active day. |

The app also creates the active day's post on install, and a scheduler task (`daily-rollover`, cron `0 0 * * *`) advances the day at 00:00 UTC.

## Tech stack and architecture

- **Platform:** Reddit Devvit Web (`@devvit/web`), inline splash plus expanded game entrypoint, Devvit Redis, scheduler, `submitCustomPost`, `submitComment` as the user.
- **Client:** Phaser (siege scene) plus plain DOM screens (briefing, result, raid editor, leaderboards), Vite. The inline splash is plain HTML/CSS/TS with no Phaser.
- **Server:** Hono under `/api/*` (client) and `/internal/*` (scheduler, menu, forms, triggers).
- **Deterministic shared sim** (`src/shared/sim`): fixed 30 ticks/s, integer-only state (milli-tiles, basis points), seeded mulberry32, no `Date` or `Math.random`. The client plays it live and logs inputs; the server **replays the input log** to compute and verify the score. Daily content (`src/shared/daily`) is also pure: the same date always yields the same spec.
- **Redis:** keys are all built in `src/server/core/keys.ts`.

```
src/shared/   types (frozen contracts), sim, content, daily, share template
src/server/   api/, core/, lifecycle/ (Warlord selection, parsing), routes/
src/client/   splash.*, game.*, scenes/, game/ (siege HUD, VFX), screens/, ui/, audio/
tools/        balance/ (headless balance simulator), determinism/ (replay harness)
devvit.json   entrypoints, permissions, scheduler, menu, forms, triggers
```

## Development

Requires Node 24+ and a Reddit developer account (`npm run login`).

| Command | Purpose |
|---|---|
| `npm install` | Install dependencies |
| `npm run dev` | `devvit playtest` against the playtest subreddit (`r/last_castle_dev`) |
| `npm run build` | Vite build of client and server |
| `npm test` | Vitest unit tests |
| `npm run type-check` | TypeScript project build |
| `npm run lint` | ESLint |
| `npm run balance -- --days 14` | Headless balance simulator; see `tools/balance/run.ts` for `--strategies`, `--raids`, `--json`, `--md` |
| `npm run determinism -- --count N` | Replays randomized input logs twice and reports desyncs |
| `npx devvit upload` | Upload a new app version (`npm run deploy` runs type-check and lint first) |
| `npx devvit install <subreddit>` | Install the app in a subreddit |

## Team

TODO: team names and Reddit usernames (Dev A: game / Dev B: platform per `docs/TASKS.md`).

## License

BSD-3-Clause. See [`LICENSE`](LICENSE). Third-party asset credits: TODO confirm none beyond the open-source dependencies.
