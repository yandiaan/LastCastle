# LAST CASTLE — Task Split

Source of truth for scope and rules: [`PRD.md`](./PRD.md).

**Ownership rule:**
- **Dev A** owns everything that happens *inside the siege*: simulation, hero/villain behaviour, Phaser rendering, in-siege HUD, tutorial, and all character/map/castle art.
- **Dev B** owns the backend and everything *outside the siege*: server, Redis, daily system, Warlord, screens, UI kit, SFX, and submission.

Estimates are focused hours. Each developer has a budget of ≈ 40 h.

**Legend:**
- Tiers: **M** = Must · **S** = Should · **C** = Could.
- Dependencies are written as `A-03` / `B-02`.
- Deadline: **2026-12-08 18:00 PST**. Internal submit target: **2026-12-08 12:00 PST** (2026-12-09 03:00 WIB).

---

## Day 0 — Thu 4 Dec · Shared kickoff (both, ≈ 3 h)

| ID | Task | Owner | Est | Done when |
|----|------|-------|-----|-----------|
| X-01 | Scaffold from `devvit-template-phaser`; `devvit login`; create demo subreddit (public, < 200 members); reserve app name | B (A pairs) | 1 h | `devvit playtest` shows the template post in the demo subreddit |
| X-02 | Run the template on a **real phone** (iOS + Android) in inline and expanded mode | A | 0.5 h | Both modes load; load time noted as the baseline for S1/S2 |
| X-03 | **Freeze contracts** in `src/shared/types.ts`: `HeroId`, `VillainId`, `TraitId`, `ModifierId`, `Command`, `InputLog`, `WaveSpec`, `RaidSpec`, `DailySpec`, `RunResult`, API request/response types | A + B | 1.5 h | File merged; later changes need both devs to agree |

**Sync points:**
- Daily 15-minute check-ins: **09:00 WIB** and **21:00 WIB**.
- Contract changes go through a PR that both devs approve.

---

## Dev A — Game (≈ 40 h)

| ID | Task | Tier | Est | Day | Depends | Done when |
|----|------|------|-----|-----|---------|-----------|
| A-01 | `shared/content`: hero, villain, trait, fusion, and map data per PRD §2.4. **Publish unit ids + raid costs early** (B needs them) | M | 1.5 h | Fri AM | X-03 | Data compiles; B can import ids and costs |
| A-02 | Sim core: fixed 30 Hz tick, integer math, mulberry32, path following in milli-tiles, castle HP and leaks, wave runner, build phase + early-start bonus | M | 5 h | Fri | A-01 | Headless test runs 8 waves deterministically; no floats, trig, or `Date` |
| A-03 | Combat: targeting "first", projectiles, physical/magic, armor, air flag, ghost immunity, slow, burn, AoE/cleave | M | 3 h | Fri | A-02 | Unit tests for every damage rule |
| A-04 | Economy & commands: `build`/`promote`/`sell`/`startWave` via `sim.apply`, bounty, wave bonus, `replay(config, log)` | M | 2 h | Fri | A-02 | `replay` of a recorded log equals the live result |
| A-05 | Phaser siege scene: map render, slot hit areas, render-interpolated snapshot, 1×/2× speed, pause, portrait integer scaling | M | 4 h | Fri PM | A-02 | **Greybox playable end-to-end on a phone by Fri night** |
| A-06 | In-siege HUD + build/promote/sell radial (tap ≥ 44 px, icons for damage type and air) | M | 3 h | Sat AM | A-05 | All actions available with tap only |
| A-07 | Must-tier specials: Necromancer summon, traits Swift + Shielded | M | 2 h | Sat AM | A-03 | Raid with these units replays identically |
| A-08 | Tutorial run: wave 1 waits for first placement, pulsing hand, one-time promote tooltip | M | 2 h | Sat | A-06 | New player places a hero in ≤ 15 s without help (S6) |
| A-09 | **Art: Must roster.** 4 heroes (idle + promote palette), 5 villains + Necromancer (walk), map tileset, castle (3 states + flag) | M | 7 h | Sat–Sun | — | Placeholders replaced; one shared palette |
| A-10 | Juice/VFX: hit flash, death puff, squash/stretch, projectiles, castle shake, wave-8 Warlord banner, reduced-motion switch | M | 3 h | Sun | A-05 | Respects reduced-motion; ≥ 50 fps wave 8 on a mid-range Android |
| A-11 | Should units: Cleric aura, Rogue gold, Orc Shieldbearer, Slime split, Dark Priest heal, traits Armored + Regenerating (logic + art) | S | 3.5 h | Sat PM–Sun | A-03 | Each has a replay test |
| A-12 | **Fusion:** adjacency + recipe check, glow, tap-to-fuse, `fuse` command, 4 fused heroes (logic + sprite) | S | 4 h | Sun | A-11 | All 4 recipes work and replay identically |
| A-13 | Balance pass using B-11 results; final cost/HP tables | M | 1.5 h | Sun PM | B-11 | Median run 3–5 min; default raid is beatable |

**Dev A total ≈ 41.5 h** (Must ≈ 34 h; fusion is the first cut if behind).

---

## Dev B — Platform & Out-of-Siege (≈ 40 h)

| ID | Task | Tier | Est | Day | Depends | Done when |
|----|------|------|-----|-----|---------|-----------|
| B-01 | `devvit.json`: entrypoints (`default` splash inline, `game` expanded), permissions (`SUBMIT_COMMENT` asUser), scheduler task, mod menu items | M | 1 h | Fri AM | X-01 | Config validates; playtest boots both entrypoints |
| B-02 | `shared/daily`: `seed = hash(date)` → 4-of-6 rotation, modifier, waves 1–7 from budget curve, boss on wave 4, assembled `DailySpec` | M | 4 h | Fri | X-03, A-01 | Same date → identical spec; budgets match PRD |
| B-03 | Server core: `GET /api/today`, `POST /api/run/start` (HSETNX ranked lock, tutorial flag), `user:{id}` hash, streak update | M | 3 h | Fri | B-02 | Second ranked start the same day returns `ranked:false` |
| B-04 | `POST /api/run/submit`: replay via `shared/sim`, log sanity checks, `day:{d}:lb` ZADD, raid stats update | M | 2 h | Sat AM | A-04, B-03 | Server score equals the client score for valid logs; tampered log is rejected |
| B-05 | **Determinism harness:** 1,000 randomized input logs replayed twice and across client/server builds | M | 2 h | Sat | A-04 | 0 desyncs (S5); script runnable with one command |
| B-06 | Rollover: `/internal/scheduler/rollover` + **Advance-day** mod action; Warlord selection (no back-to-back, fall-through, default raid); idempotent; new post via `submitCustomPost` with title + `postData` | M | 4 h | Sat | B-02, B-07 | Running it twice is a no-op; post title shows the Warlord |
| B-07 | Raid API + validation: `POST /api/raid`, `GET /api/raid/mine`, server re-validates budget / ≤ 12 units / ≤ 1 boss | M | 1.5 h | Fri PM | A-01 | Invalid raids rejected with readable errors |
| B-08 | **Splash (inline entrypoint, no Phaser):** Day N, one-line rule, Warlord, top 3, my status, DEFEND → `requestExpandedMode(event, 'game')` | M | 2.5 h | Sat | B-03 | First paint ≤ 1 s (S1); tap-only, no scroll trap |
| B-09 | Screens in expanded view: Briefing (Warlord, raid silhouettes, modifier, heroes, ranked warning) and Result (score breakdown, rank, hearts, practice button) | M | 3.5 h | Sat–Sun | B-03, B-04 | Flow splash → briefing → siege (A) → result works on a phone |
| B-10 | **Raid editor (Forge Your Raid):** budget bar, villain palette, trait toggles, 12-slot strip, preview, save | M | 4.5 h | Sun AM | B-07, A-01 | Can build, save, and reload a raid on a phone with tap only |
| B-11 | **Balance simulator** (`tools/balance`): batch-run seeds × strategies × raids headless and output win rate, HP lost, and run length | S | 3 h | Sat PM | A-04 | Report table consumed by A-13 |
| B-12 | Leaderboards: `GET /api/leaderboard?scope=today` (M) and **Hall of Warlords** (S) with UI tabs | M/S | 2.5 h | Sun | B-04, B-06 | Top 10 + my rank; Hall sorted by avg HP destroyed |
| B-13 | Share comment: `POST /api/share`, preview → `submitComment` with `runAs: 'USER'`, link back | S | 1.5 h | Sun | B-04 | Comment appears only after an explicit tap |
| B-14 | UI kit + SFX: pixel font, panels, buttons, icons (damage type, air, ghost), sound + reduced-motion toggles; ~12 SFX (build, hit, death, leak, wave start, win, lose, fuse…) | M | 4 h | Sat–Sun | — | Shared by A's HUD and B's screens; same palette as A-09 |
| B-15 | Submission package: `README.md` (what + how to play), Devpost text, < 1 min video showing rollover, demo subreddit seeded with Days 1–5 | M | 4 h | Mon | all | Checklist PRD §5.5 fully ticked |

**Dev B total ≈ 44 h of listed work.** Several Sunday tasks overlap with Monday QA, so the effective load is ≈ 40 h. B also leads QA on Monday.

---

## Schedule Overview

| Day (WIB) | Dev A | Dev B | Milestone |
|-----------|-------|-------|-----------|
| **Thu 4** | X-02, X-03 | X-01, X-03 | Pipeline proven on a real phone; contracts frozen |
| **Fri 5** | A-01 → A-05 | B-01, B-02, B-03, B-07 | **Greybox siege playable on a phone; `/api/today` live** |
| **Sat 6** | A-06, A-07, A-08, start A-09, A-11 | B-04, B-05, B-06, B-08, B-11, start B-14 | Full daily loop end-to-end in Reddit (ranked → leaderboard → raid → rollover) |
| **Sun 7** | A-09, A-10, A-12, A-13 | B-09, B-10, B-12, B-13, B-14 | **Feature freeze 22:00 WIB** |
| **Mon 8** | Bug fixing, perf on phones | B-15, QA lead | Submitted by 12:00 PST (Tue 9 03:00 WIB) |

## Cut Line (apply in this order if a milestone slips)
1. Could tier (Ogre Warlord, second map, music).
2. A-12 Fusion.
3. B-12 Hall of Warlords + raid stats.
4. B-13 Share comment.
5. A-11 Should units/traits.
6. B-04 replay → plausibility bounds (last resort).

**Never cut:** siege feel and animation, Champion's Raid (B-06/B-10), daily post, leaderboard, mobile layout.

## Definition of Done (every task)
- TypeScript strict, no `any` in shared code.
- Works in `devvit playtest` on at least one real phone.
- Sim-touching changes pass the determinism harness (B-05).
- Merged to `dev` through a PR that the other dev has skimmed.
