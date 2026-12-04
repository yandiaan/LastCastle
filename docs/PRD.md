# LAST CASTLE — Product Requirements Document

> **Defend. Survive. Return Tomorrow.**
> Reddit's Game of the Day Hackathon 2026 · Submission deadline **2026-12-08 18:00 PST** (2026-12-09 09:00 WIB)
> Status: **v1.0 — approved for implementation** · Team: Dev A (Game), Dev B (Platform) · Task split: [`TASKS.md`](./TASKS.md)

---

## 1. Executive Summary

### Problem Statement
Daily games on Reddit tend to be either generic browser games embedded in a post or "daily seed + leaderboard" loops where the community only competes, never *creates*. Players have no reason to care what other redditors do beyond a number on a list.

### Proposed Solution
LAST CASTLE is a portrait, mobile-first, pixel-art tower defense played in a Reddit Interactive Post. Every day at 00:00 UTC a new **Siege** post appears. All players defend the same castle against the same 8 waves. **The final wave is a raid designed by yesterday's champion (the Warlord).** Today's best defender earns the right to attack everyone tomorrow.

### Success Criteria (hackathon MVP)
| # | KPI | Target |
|---|-----|--------|
| S1 | Inline splash first paint | ≤ 1.0 s on a mid-range Android over 4G |
| S2 | Expanded siege interactive | ≤ 3.0 s on the same device |
| S3 | Frame rate during wave 8 (≈40 entities + VFX) | ≥ 50 fps mid-range Android, 60 fps desktop |
| S4 | Median ranked run length | 3–5 min at 1× speed |
| S5 | Client/server determinism | 0 desyncs in 1,000 randomized replay tests |
| S6 | First-time player places a hero | ≤ 15 s after siege opens, with no external explanation |
| S7 | Submission | All mandatory Devpost items complete by 2026-12-08 12:00 PST (6 h buffer) |

### Judging Alignment (each 25%)
| Criterion | How LAST CASTLE answers it |
|-----------|----------------------------|
| Delightful UX | One-tap build, glow-to-discover fusion, silent tutorial, juicy animated pixel characters, portrait fit |
| Polish | Small scope, hard cut lines, determinism tests, feature freeze 24 h before deadline |
| Reddit-y | Community-authored final wave with username credit, one discussion thread per day, share-as-comment, Hall of Warlords. No forced Snoo/karma theming |
| Daily Content | New Warlord raid + 4-of-6 hero rotation + daily modifier every day; "was my raid chosen?" return hook |

---

## 2. User Experience & Functionality

### 2.1 Personas
- **Scroller** — sees the post in feed, plays one run on mobile, maybe shares. Needs instant clarity and a ≤ 5 min session.
- **Competitor** — returns daily, chases rank #1 to become Warlord, crafts nasty raids, reads strategy in comments.
- **Moderator / Judge** — installs the app in a subreddit, needs a demo that explains itself and a way to advance the day on demand.

### 2.2 Core Loop
```
Feed (inline splash) ─tap DEFEND─▶ Briefing ─▶ Siege (8 waves) ─▶ Result + Share ─▶ Forge Your Raid
        ▲                                                                                   │
        └──────────── next day 00:00 UTC: new post, #1 player's raid becomes wave 8 ◀───────┘
```

### 2.3 Screens
| Screen | Owner | Content |
|--------|-------|---------|
| Inline splash | B | "Day N" title, one-line rule *"Survive 8 waves. The last one was built by u/xyz."*, Warlord name, top 3, your status (played / not played), **DEFEND** button → expanded mode |
| Briefing | B | Warlord + raid preview silhouettes (unit types only, not order), today's modifier, today's 4 available heroes, "This run is RANKED" notice |
| Siege | A | Map, castle, slots, HUD (gold, castle HP, wave x/8, speed 1×/2×, pause), build/promote/sell/fuse radial |
| Result | B | Score breakdown, rank, castle HP hearts, Warlord raid outcome, **Share** button, **Forge Your Raid** button, practice button |
| Raid editor | B | Budget bar, villain palette, trait toggles, 12-slot order strip, preview, save |
| Leaderboards | B | Tabs: Today · Hall of Warlords |

### 2.4 Gameplay Rules

#### Map & Castle
- One hand-authored portrait map: 9 × 16 tiles, 16 px tiles, integer-scaled to fit the viewport.
- One fixed path, **8 build slots** beside it.
- Castle HP **20**. A villain that reaches the castle deals leak damage (normal 1, Brute/Orc 2, Boss 5).
- HP 0 = defeat; the run ends and is scored.

#### Waves
- **8 waves.** Waves 1–7 are generated from the daily seed. Wave 8 is the Warlord raid.
- Wave budget (raid-cost points): `[6, 9, 12, 16 + boss, 18, 22, 26, raid 30]`. Wave 4 always contains one seeded boss.
- Between waves there is a **build phase**: a 15 s countdown, or the player taps **Start Wave** early for +5 gold per remaining second (max +40).

#### Economy
- Starting gold: **120**.
- Gold sources: villain bounty, end-of-wave bonus (+20 + 5 × wave), early-start bonus.
- Promote costs ≈ 1.2 × base cost. Sell refunds **70%** of total gold spent on that hero.
- Fusion fee: **60 gold** (both heroes consumed).

#### Damage Model
- Two damage types: **Physical** and **Magic**.
- Physical damage is reduced by flat armor, minimum 1. Magic ignores armor.
- Ghosts are immune to physical damage. Flying villains can only be hit by heroes flagged `air`.
- Default targeting: **first** (the villain furthest along the path).

#### Heroes — draft stats (Dev A owns balancing)

Values are base → promoted. Interval is seconds per attack. Range is in tiles.

| Hero | Cost | Type | Damage | Interval | Range | Targets | Special | Promoted name |
|------|------|------|--------|----------|-------|---------|---------|---------------|
| Rogue | 50 | Phys | 5 → 7 | 0.7 | 2.5 | ground+air | +2 → +4 extra gold per kill | Shadowblade |
| Ranger | 60 | Phys | 8 → 8 ×2 arrows | 0.6 | 3.5 | ground+air | — | Veteran Ranger |
| Knight | 70 | Phys | 14 → 20 | 1.0 | 1.2 → 1.5 cleave | ground | Hits all villains in radius | Champion |
| Frost Mage | 80 | Magic | 4 → 6 | 1.0 | 3.0 | ground+air | Slow 35% for 1.5 s → slow becomes an area (r 1.0) | Archmage |
| Cleric | 80 | — | — | — | adjacent slots | — | Aura +25% → +40% attack speed | High Cleric |
| Pyromancer | 90 | Magic | 10 → 14, AoE r 1.0 | 1.4 | 3.0 | ground+air | Burn 3 → 5 dmg/s for 3 s | Flamecaller |

#### Fusion (Should)
- Two **promoted** heroes in **adjacent** slots, matching a recipe, plus 60 gold → one fused hero in the first hero's slot. The second slot becomes free.
- Fusable pairs glow; tap the glow to fuse. No recipe book is required to discover fusion.

| Recipe | Result | Effect |
|--------|--------|--------|
| Ranger + Pyromancer | **Flame Archer** | Long-range fire arrows: physical hit + burn (burn ignores armor) |
| Knight + Cleric | **Paladin** | Cleave + aura; heals castle 1 HP at the end of each wave (max 3 per run) |
| Frost Mage + Pyromancer | **Storm Sage** | Chain lightning: 4 jumps, magic, hits air |
| Rogue + Ranger | **Shadow Hunter** | Hits Ghosts (pierces immunity), +6 gold per kill |

#### Villains — draft stats

Raid cost is the point cost used for both seeded wave budgets and Warlord raids.

| Villain | HP | Speed (tiles/s) | Armor | Bounty | Raid cost | Trait |
|---------|----|-----------------|-------|--------|-----------|-------|
| Goblin | 30 | 1.0 | 0 | 3 | 1 | — |
| Wolf Rider | 45 | 1.8 | 0 | 5 | 2 | Fast |
| Imp | 25 | 1.3 | 0 | 4 | 2 | **Flying** |
| Skeleton Brute | 160 | 0.6 | 2 | 10 | 4 | Tank |
| Orc Shieldbearer | 110 | 0.8 | 5 | 8 | 4 | High armor |
| Ghost | 70 | 1.0 | — | 7 | 3 | **Physical immune** |
| Slime | 60 | 0.9 | 0 | 6 | 3 | Splits into 2 × 20 HP on death |
| Dark Priest | 80 | 0.8 | 0 | 9 | 4 | Heals allies within r 1.5 for 5 HP/s |
| 👑 Necromancer | 900 | 0.5 | 1 | 50 | 12 | Summons 1 Goblin behind itself every 4 s |
| 👑 Ogre Warlord | 1400 | 0.45 | 4 | 60 | 12 | Stomp: stuns heroes within r 1.5 for 1 s, every 6 s |

#### Elite Traits (applicable to any non-boss villain)
| Trait | Raid cost | Effect | Visual |
|-------|-----------|--------|--------|
| Swift | +1 | Speed × 1.4 | Motion streak |
| Armored | +1 | +3 armor | Steel tint |
| Shielded | +2 | Absorbs the first 40 damage | Blue bubble |
| Regenerating | +1 | Heals 2% max HP/s | Green pulse |

#### Daily Modifiers (one per day, picked by seed)
| Modifier | Effect |
|----------|--------|
| Night | Hero range −20% |
| Gold Rush | Bounty +30% |
| Swarm | Unit count +40%, HP −30% |
| Iron Tide | All villains +1 armor |
| Haste | Villains +20% speed; wave bonus +25 gold |
| Blessing | Starting gold +40 |

#### Daily Hero Rotation
- The seed picks **4 of 6** heroes available today.
- Rotation and modifier never change mid-day and are identical for all players.

### 2.5 Champion's Raid (core differentiator)
- **Forging a raid:** after the ranked run, any logged-in player may forge a raid.
  - Budget: **30** points.
  - Size: max **12** units, at most **1 boss**.
  - Traits are paid from the same budget.
  - Saving again overwrites that player's raid for the day.
- **Warlord selection (at rollover):**
  1. The highest-ranked player of the closing day who saved a raid becomes tomorrow's Warlord.
  2. A player cannot be Warlord two days in a row. If #1 is ineligible or has no raid, fall through #2, #3, and so on.
  3. If no one is eligible, use the **default raid** (set by mods, or a built-in fallback).
- **Credit:** the Warlord's username appears in the post title (`Day 13 — u/xyz leads the horde`), the splash, the briefing, and wave 8's banner.
- **Raid stats:** HP destroyed by wave 8, broken down as castles breached (≥1 HP lost in wave 8) and castles fallen (HP 0 in wave 8).
- **Hall of Warlords:** an all-time board of raids ranked by average castle HP destroyed per ranked run.

### 2.6 Ranked vs Practice
- **Tutorial:** a player's first-ever siege is an unranked tutorial run.
  - Wave 1 pauses until the player places a hero; a pulsing pixel hand points at slot 1.
  - Promote and fusion each get a one-time tooltip.
- **Ranked:** after the tutorial, the **first run of each UTC day is ranked**.
  - The server marks the ranked run as consumed at `run/start`. Abandoning forfeits it, and the briefing warns about this.
- **Practice:** unlocks after the ranked run. Practice is unlimited, uses today's seed and raid, and is never scored.
- **Logged out:** logged-out viewers can play practice only. They cannot submit scores or forge raids.

### 2.7 Scoring
```
score = castleHP × 1000 + goldRemaining + Σ(raidCost of killed villains) × 10
```
- Tie-break: earliest submission wins.
- Score is computed **server-side from replay**. The client score is advisory only.

### 2.8 Social / Reddit Features
| Feature | Mechanism |
|---------|-----------|
| One post per day | Scheduler cron `0 0 * * *` → `submitCustomPost` as the app |
| Discussion | Native comments under each day's post |
| Share result | `submitComment` with `runAs: 'USER'` (permission `SUBMIT_COMMENT`); user-initiated only |
| Username credit | `getCurrentUsername()` for leaderboards, Warlord credit, share text |
| Mod tools | Menu actions: **Advance to next day** (demo) and **Set default raid** |

Share format (fixed template):
```
🏰 LAST CASTLE · Day 13
Survived u/xyz's raid · ❤️❤️❤️🖤 18/20 HP
Score 48,210 · Rank #4
```

### 2.9 User Stories & Acceptance Criteria

**US-1 — As a scroller, I want to understand the game from the feed so that I tap to play.**
- Splash renders the Day number, the one-line rule, the Warlord, top 3, and DEFEND within S1.
- Splash uses taps only: no scroll traps, pan or zoom (inline-mode rule).
- DEFEND opens the `game` entrypoint via `requestExpandedMode` from the click event.

**US-2 — As a new player, I want to learn by playing so that I don't need to read instructions.**
- The first-ever run is the tutorial. Wave 1 waits for the first hero placement.
- The player reaches wave 2 without reading more than one line of text per step (S6).

**US-3 — As a competitor, I want one fair ranked run per day so that my rank means something.**
- `run/start` atomically marks the ranked run as used (`HSETNX`). A second ranked start the same day returns `ranked:false`.
- The submitted input log is replayed server-side, and the replayed score is stored.
- Desync or implausible logs are rejected with an error state shown to the player.

**US-4 — As a competitor, I want my raid to attack everyone tomorrow if I win.**
- The raid editor enforces budget ≤ 30, ≤ 12 units, ≤ 1 boss, and valid ids. The server re-validates.
- At rollover the Warlord is selected per §2.5. The new post title and splash show the username.
- The next day's wave 8 equals the Warlord's raid exactly, for every player.

**US-5 — As a Warlord, I want to see how much damage my raid did.**
- The result screen and splash show "u/xyz's raid: X castles breached, Y fallen".
- The Hall of Warlords lists past raids, ranked by average HP destroyed.

**US-6 — As a player, I want to share my result in the thread.**
- Share posts a comment as the user, using the fixed template, only after an explicit tap.
- The button disables after success and shows a link to the comment.

**US-7 — As a player, I want hero choices to matter.**
- Only today's 4 heroes are buildable. Flying, ghost, and armor counters behave per §2.4.
- (Should) Fusion glows when valid and resolves per recipe.

**US-8 — As a moderator/judge, I want to demo the daily cycle in minutes.**
- **Advance to next day** runs the same rollover as the cron: Warlord selection, new post, new seed.
- The demo subreddit is pre-seeded with Days 1–5 of history.

### 2.10 Non-Goals (explicitly out of scope)
- No unlock or progression system of any kind, not even cosmetic. All heroes are accessible to everyone; availability comes only from the daily rotation.
- No free hero placement or pathfinding. No procedural maps. Only one map.
- No endless / Last Stand mode, weekly challenges, multiplayer, or real-time co-op.
- No real-money payments.
- No forced Reddit theming (no Snoo mascot, no fake karma).
- No raid playtesting by the creator. Preview only.
- No i18n. UI is English only.

---

## 3. AI System Requirements
Not applicable. LAST CASTLE has no AI/LLM features. All art is hand-made pixel art (see §4.8), in line with the hackathon's "AI slop" anti-pattern guidance.

---

## 4. Technical Specifications

### 4.1 Stack
| Layer | Choice |
|-------|--------|
| Platform | Reddit Devvit Web (template `reddit/devvit-template-phaser`) |
| Client game | Phaser + TypeScript + Vite |
| Inline splash | Plain HTML/CSS/TS entrypoint, **no Phaser**, to protect S1 |
| Server | Devvit Web server (Express from template), `/api/*` for the client, `/internal/*` for scheduler and menu |
| Persistence | Devvit Redis |
| Shared | `src/shared/sim` — pure, deterministic TS used by the client (play) and the server (replay) |

### 4.2 Project Structure
```
src/
  shared/
    sim/          # Dev A — deterministic simulation, no Phaser/DOM/Date/Math.random
    content/      # Dev A — hero/villain/trait/fusion/map data
    daily/        # Dev B — seed → rotation, modifier, waves 1–7
    types.ts      # Dev A + B — contracts (frozen on Day 1)
  client/
    splash/       # Dev B — inline entrypoint
    game/         # Dev A — Phaser siege scene, HUD, VFX, tutorial
    screens/      # Dev B — briefing, result, raid editor, leaderboards
    assets/       # Dev A (characters, map, castle) / Dev B (UI kit, SFX)
  server/         # Dev B
tools/balance/    # Dev B — headless batch simulator
devvit.json
```

### 4.3 Entry Points (`devvit.json`)
- `default`: `splash.html` (inline, height `regular`).
- `game`: `game.html` (expanded).
- Inline and expanded do **not** share memory. All shared state comes from the server or `postData`. `postData` is ≤ 2 KB and holds only `{ day, seed }`.

### 4.4 Determinism Contract (critical)
- Fixed timestep: **30 ticks/s**. Rendering interpolates; the sim never reads wall-clock time.
- All sim state uses **integers**:
  - Positions are in milli-tiles. HP and damage are ints. Percentages use basis points.
  - No `Math.sin/cos/sqrt/random`, no `Date`.
  - Distance checks compare squared integer distances.
- RNG: seeded mulberry32, owned by the sim, advanced only inside `step()`.
- Public API:
  ```ts
  createSim(config: SimConfig): Sim          // config = DailySpec + isTutorial
  sim.apply(cmd: Command): Result            // build | promote | sell | fuse | startWave
  sim.step(): void                           // one tick
  sim.snapshot(): SimSnapshot                // read-only, for render
  replay(config, log: InputLog): RunResult   // server + tests
  ```
- `InputLog = Array<{ tick: number; cmd: Command }>`. Speed and pause are client-only and never logged.

### 4.5 API Contract
| Method & path | Request | Response |
|---------------|---------|----------|
| `GET /api/today` | — | `{ day, dayIndex, seed, heroes[4], modifier, raid: RaidSpec, warlord?, me: { username?, rankedUsed, score?, rank?, tutorialDone, streak }, top3 }` |
| `POST /api/run/start` | `{ mode: 'auto' }` | `{ runId, ranked: boolean, tutorial: boolean }` |
| `POST /api/run/submit` | `{ runId, log: InputLog, clientScore }` | `{ score, rank?, verified: boolean }` |
| `GET /api/leaderboard` | `?scope=today\|warlords&limit=10` | `{ entries[], me? }` |
| `GET /api/raid/mine` | — | `RaidSpec \| null` |
| `POST /api/raid` | `RaidSpec` | `{ ok, errors? }` |
| `POST /api/share` | `{ runId }` | `{ commentUrl }` |
| `POST /internal/scheduler/rollover` | cron `0 0 * * *` | — |
| `POST /internal/menu/advance-day` | mod menu | — |
| `POST /internal/menu/default-raid` | mod menu / form | — |

### 4.6 Redis Data Model
| Key | Type | Content |
|-----|------|---------|
| `day:current` | STRING | `YYYY-MM-DD` of the active day (advance-day can move it) |
| `day:{d}:spec` | STRING (JSON) | Frozen `DailySpec` (seed, heroes, modifier, waves 1–7, raid, warlord) |
| `day:{d}:postId` | STRING | Post id of that day |
| `day:{d}:lb` | ZSET | `userId → score` |
| `day:{d}:ranked` | HASH | `userId → runId` (`HSETNX` lock) |
| `run:{runId}` | HASH | `userId, day, ranked, tutorial, startedAt` (expire 48 h) |
| `day:{d}:raids` | HASH | `userId → RaidSpec JSON` |
| `day:{d}:raidStats` | HASH | `runs, hpDestroyed, breached, fallen` |
| `warlords:hall` | ZSET | `{d} → avgHpDestroyed` (×100 as int) |
| `user:{userId}` | HASH | `username, streak, lastDay, lastWarlordDay, tutorialDone` |
| `config:defaultRaid` | STRING (JSON) | Mod-set fallback raid |

Platform notes:
- No pipelining is available, so group fields in hashes.
- Unpublished apps are limited to 100 MB, which is ample.
- Transactions: at most 20 concurrent, 5 s timeout. Keep them minimal.

### 4.7 Daily Rollover (`/internal/scheduler/rollover`)
1. Resolve the closing day `d` and the new day `d+1`.
2. Select the Warlord from `day:{d}:lb` (descending) per §2.5 rules.
3. Build `DailySpec(d+1)`:
   - `seed = hash(d+1)`.
   - Rotation, modifier, and waves 1–7 come from `shared/daily`.
   - Wave 8 is the Warlord's raid.
4. Persist `day:{d+1}:spec` and submit the new post with the title and `postData`.
5. Set `day:current`. Update `warlords:hall` for day `d`.
6. Make the whole procedure idempotent: re-running for the same `d+1` is a no-op.

### 4.8 Art & Audio Specification
- **Characters:** 16 × 16 px (bosses 32 × 32). Map tiles are 16 × 16. UI uses a pixel font at integer scale.
- **Palette:** one shared palette of ≤ 32 colours, defined in `assets/palette`.
- **Animations:**
  - Hero: idle 2–4 frames. Attack is done in code (tween lunge + projectile).
  - Villain: walk 4 frames. Hit flash, death puff, and squash/stretch are done in code.
  - Castle: 3 damage states + flag loop.
  - Promote: palette swap + glow. Fusion: 4 unique hero sprites.
- **Ownership:** Dev A owns characters, map, castle, and in-siege VFX. Dev B owns the UI kit (panels, buttons, icons, font) and SFX.
- **Pipeline:** Aseprite / Piskel / LibreSprite → spritesheet PNG + JSON (array format) → Phaser atlas.
- **Placeholder policy:** coloured shapes until art lands. Code never blocks on art.

### 4.9 Accessibility & UX Requirements
- Tap targets ≥ 44 × 44 CSS px. All core actions work with tap only.
- Damage type and hero role are shown with **icons**, not colour alone.
- Sound toggle and reduced-motion toggle (no screen shake or flashes), both persisted server-side in `user:{id}`.
- Layout: portrait-first. Desktop shows the same portrait column, centred. Nothing may be cropped at 360 × 640.

### 4.10 Security & Privacy
- Leaderboard integrity:
  - Server-side replay is the source of truth.
  - Ranked runs are locked per user per day.
  - Input logs are capped at 4 MB (platform payload limit) and checked for sanity (monotonic ticks, legal commands).
- Raid validation is repeated server-side. Unknown ids or budget overflow are rejected.
- Only usernames and userIds are stored. No other personal data.
- User actions (`runAs: 'USER'`) fire **only** from an explicit tap. Every comment is shown in a preview before posting.

---

## 5. Risks & Roadmap

### 5.1 Priorities
| Tier | Scope |
|------|-------|
| **Must** | Sim core · 4 heroes (Ranger, Knight, Frost Mage, Pyromancer) with promote · 5 villains (Goblin, Wolf Rider, Imp, Skeleton Brute, Ghost) + Necromancer · 2 traits (Swift, Shielded) · daily generator + rotation + modifier · daily post via scheduler · ranked lock + replay validation · leaderboard · Champion's Raid (editor + Warlord selection) · splash, briefing, result · tutorial · portrait mobile layout · core SFX · mod Advance-day · README, Devpost, demo subreddit |
| **Should** | Cleric, Rogue · Orc Shieldbearer, Slime, Dark Priest · Armored, Regenerating · **Fusion (4 recipes)** · share comment · Hall of Warlords · raid stats · balance simulator · streak display |
| **Could** | Ogre Warlord · second map · default-raid mod form UI · music |
| **Won't (MVP)** | Everything in §2.10 |

### 5.2 Cut Order (if behind schedule)
1. Could tier.
2. Fusion.
3. Hall of Warlords and raid stats.
4. Share comment.
5. Should-tier units and traits.
6. Server replay → plausibility bounds check (last resort).

**Never cut:** core feel and animation, Champion's Raid, daily post, leaderboard, mobile polish.

### 5.3 Phased Rollout
- **MVP (2026-12-08):** everything in Must, plus as much of Should as time allows. App stays **unpublished** (rules recommend waiting) and runs in a public demo subreddit with < 200 members or with `devvit-dev-bot`.
- **v1.1:** second map, Ogre Warlord, music, raid-of-the-week.
- **v2.0:** publish to the App Directory, multi-subreddit installs, seasonal Hall of Warlords.

### 5.4 Technical Risks
| Risk | Impact | Mitigation |
|------|--------|------------|
| Phaser perf/load in mobile webview | S2/S3 fail → UX & Polish scores drop | Day-1 spike on a real phone; texture atlas; splash without Phaser |
| Client/server desync (JSC vs V8) | Valid scores rejected | Integer-only sim; 1,000-run determinism test in CI-like script; versioned sim |
| Devvit pipeline unknowns | Lost hours | Deploy "hello" playtest on Day 1 before any game code |
| Art on critical path (Dev A) | Visual polish late | Placeholders until Saturday; Must-roster art first; palette swaps for Should |
| Balance with many units/traits/fusions | Unwinnable or trivial raids | Raid budget cap; balance simulator (Dev B); boss limit 1 |
| Judges see only one day | Daily hook not experienced | Pre-seeded Days 1–5; Advance-day mod action; < 1 min video shows rollover |
| Rollover failure | No post for the day | Idempotent rollover; manual Advance-day as fallback |

### 5.5 Hackathon Submission Checklist (from official rules)
- [ ] Working Devvit app using **Interactive Posts**
- [ ] Text description of features and functionality (Devpost)
- [ ] App listing URL `https://developers.reddit.com/apps/{app-name}`
- [ ] Public demo post running the game, in a public subreddit with < 200 members (or `devvit-dev-bot` installed)
- [ ] `README.md` in repo root: what the game is and how to play
- [ ] (Optional) Demo video < 1 min, real gameplay on target platform, hosted on YouTube or Vimeo
- [ ] (Optional) Public source repository
- [ ] (Optional) Developer Platform feedback survey

### 5.6 Open Items
- App name availability (`last-castle` proposed) and demo subreddit name.
- Final balance numbers, to be tuned by Dev A with the balance simulator.
