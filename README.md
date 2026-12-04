# 🏰 LAST CASTLE

> **Defend. Survive. Return Tomorrow.**

LAST CASTLE is a daily pixel-art tower defense game that runs inside **Reddit Interactive Posts**, built on the Reddit Developer Platform (Devvit Web) for **Reddit's Game of the Day Hackathon 2026**.

Every day at **00:00 UTC** a new **Siege** post appears in the subreddit. Everyone defends the same castle against the same eight waves, and **the final wave is a raid designed by yesterday's champion: the Warlord.** Play well today, and tomorrow your army marches on every castle in the community.

> **Status:** in development for the hackathon (deadline 2026-12-08 18:00 PST).
> Product spec: [`docs/PRD.md`](docs/PRD.md) · Team task split: [`docs/TASKS.md`](docs/TASKS.md)

---

## Table of Contents
- [Why LAST CASTLE?](#why-last-castle)
- [How to Play](#how-to-play)
- [The Daily Siege](#the-daily-siege)
- [Champion's Raid & the Warlord](#champions-raid--the-warlord)
- [Heroes](#heroes)
- [Fusion](#fusion)
- [Villains](#villains)
- [Elite Traits](#elite-traits)
- [Daily Modifiers](#daily-modifiers)
- [Scoring](#scoring)
- [Reddit Integration](#reddit-integration)
- [Accessibility](#accessibility)
- [Tech Stack & Architecture](#tech-stack--architecture)
- [Fair Play: Deterministic Replay](#fair-play-deterministic-replay)
- [Getting Started (Development)](#getting-started-development)
- [Project Structure](#project-structure)
- [Contributing](#contributing)
- [Team](#team)
- [Credits & License](#credits--license)

---

## Why LAST CASTLE?

Most daily games only let a community **compete**. LAST CASTLE also lets it **create**. Each day's hardest wave is written by a real redditor, credited by username, and discussed in that day's comment thread. Every day you get three things:

- **A new puzzle:** a new Warlord raid, a new set of 4 available heroes, and a new daily modifier.
- **One fair shot:** a single ranked run per day, so a rank actually means something.
- **A reason to come back:** *"Did my raid get chosen? How many castles did it break?"*

---

## How to Play

1. **Find today's Siege post** in the subreddit and tap **DEFEND**. The game opens in expanded view.
2. **Read the briefing:** who the Warlord is, which units are coming, today's modifier, and which 4 heroes you can use.
3. **Place heroes:** tap an empty **build slot** beside the path and choose a hero. Heroes cost gold.
4. **Start the wave:** villains walk the path toward your castle and heroes attack automatically. Tap **Start Wave** early for bonus gold.
5. **Spend gold between waves:**
   - **Build** a new hero on an empty slot.
   - **Promote** a hero for a stronger version with a new look.
   - **Sell** a hero for 70% of the gold you spent on it.
   - **Fuse** two compatible promoted heroes that sit next to each other. They glow when a fusion is possible.
6. **Survive all 8 waves.** Wave 8 is the Warlord's raid.
7. **Finish:** see your score and rank, **share** your result in the thread, then **Forge Your Raid** for a chance to become tomorrow's Warlord.

### Controls
| Action | Mobile | Desktop |
|--------|--------|---------|
| Build / Promote / Sell / Fuse | Tap slot or hero → tap option | Click slot or hero → click option |
| Start next wave early | Tap **Start Wave** | Click **Start Wave** |
| Speed 1× / 2× | Tap speed button | Click speed button |
| Pause | Tap pause | Click pause |

Everything is **tap-only**. No drag, pinch, or keyboard is required.

### Your Castle
- The castle has **20 HP**.
- Each villain that reaches it deals leak damage: normal villains 1, heavy villains 2, bosses 5.
- At 0 HP the siege ends.

### First Time Playing?
Your very first siege is an **unranked tutorial**. Wave 1 waits until you place your first hero, and a small pointer shows you where. After that, the **first siege of each day is your ranked run**. Practice is unlimited after the ranked run but never scored.

---

## The Daily Siege

| | |
|---|---|
| **Reset** | Every day at 00:00 UTC (07:00 WIB · 16:00 PST) |
| **Same for everyone** | Map, waves 1–7, hero rotation, modifier, and the Warlord raid |
| **Waves 1–7** | Generated from the daily seed with a rising difficulty budget; wave 4 always brings a boss |
| **Wave 8** | The Warlord's raid |
| **Hero rotation** | 4 of the 6 heroes are available each day |
| **Ranked runs** | **1 per day** (the first run you start). Leaving mid-run forfeits it, and the briefing warns you |
| **Practice** | Unlimited after your ranked run, unscored |

---

## Champion's Raid & the Warlord

After your ranked run you can **forge a raid**:

- **Budget:** 30 points.
- **Size:** up to 12 units, including at most 1 boss.
- **Traits:** elite traits can be added to units; they are paid from the same budget.
- **Changes:** saving again replaces your raid for that day.

At the daily reset, the **highest-ranked player who saved a raid becomes the next Warlord.** Their raid becomes wave 8 for everyone, and their username appears on the post title, the splash screen, and the wave-8 banner:

> **Day 13 — u/xyz leads the horde**

Selection rules:
- Nobody can be Warlord **two days in a row**. If #1 is ineligible, the title falls to #2, then #3, and so on.
- If no eligible raid exists, a default raid is used.

The **Hall of Warlords** ranks every past raid by how much castle HP it destroyed on average. You can win the day as a defender, or go down in history as an attacker.

---

## Heroes

Two damage types:
- **Physical** damage is reduced by armor.
- **Magic** damage ignores armor.

Ghosts are immune to physical damage. Flying villains can only be hit by heroes that target air.

Numbers are launch values and may be rebalanced.

| Hero | Cost | Type | Role | Hits air | Promote → |
|------|------|------|------|:--------:|-----------|
| 🗡️ **Rogue** | 50 | Physical | Cheap fighter that earns extra gold per kill | ✅ | Shadowblade |
| 🏹 **Ranger** | 60 | Physical | Long range, fast single-target | ✅ | Veteran Ranger (2 arrows) |
| 🛡️ **Knight** | 70 | Physical | Short-range cleave that hits everything near it | ❌ | Champion |
| ❄️ **Frost Mage** | 80 | Magic | Slows enemies | ✅ | Archmage (area slow) |
| ✨ **Cleric** | 80 | Support | Adjacent heroes attack faster | — | High Cleric |
| 🔥 **Pyromancer** | 90 | Magic | Area blasts + burn | ✅ | Flamecaller |

**Economy:**
- You start with 120 gold.
- You earn gold from villain bounties, an end-of-wave bonus, and starting waves early.
- Promoting costs about 1.2× the hero's base price.

---

## Fusion

Two **promoted** heroes in **adjacent** slots that match a recipe will **glow**. Tap the glow and pay 60 gold to fuse them into one legendary hero. The fused hero frees up a slot.

| Recipe | Result | Effect |
|--------|--------|--------|
| Ranger + Pyromancer | 🔥🏹 **Flame Archer** | Long-range fire arrows that burn through armor |
| Knight + Cleric | ⚜️ **Paladin** | Cleave + aura; heals the castle after each wave (max 3 per run) |
| Frost Mage + Pyromancer | ⚡ **Storm Sage** | Chain lightning that jumps between 4 targets, hits air |
| Rogue + Ranger | 🌑 **Shadow Hunter** | Pierces Ghost immunity, big gold per kill |

The daily hero rotation decides which fusions are even possible today.

---

## Villains

| Villain | Raid cost | What to know |
|---------|:---------:|--------------|
| **Goblin** | 1 | Weak, arrives in crowds |
| **Wolf Rider** | 2 | Very fast on the ground |
| **Imp** | 2 | **Flying**: Knights can't reach it |
| **Skeleton Brute** | 4 | Huge HP, slow, light armor |
| **Orc Shieldbearer** | 4 | Heavy armor. Bring magic or burn |
| **Ghost** | 3 | **Immune to physical damage** |
| **Slime** | 3 | Splits into two small slimes when killed |
| **Dark Priest** | 4 | Heals nearby villains. Kill it first |
| 👑 **Necromancer** | 12 | Boss. Raises goblins behind it |
| 👑 **Ogre Warlord** | 12 | Boss. Stomps and stuns nearby heroes |

---

## Elite Traits

Traits can be added to any non-boss villain, by the daily generator or by a Warlord's raid.

| Trait | Raid cost | Effect |
|-------|:---------:|--------|
| 💨 **Swift** | +1 | 40% faster |
| 🛡️ **Armored** | +1 | +3 armor |
| 🔵 **Shielded** | +2 | A bubble absorbs the first 40 damage |
| 💚 **Regenerating** | +1 | Heals 2% of max HP per second |

---

## Daily Modifiers

One modifier applies to everyone each day:

| Modifier | Effect |
|----------|--------|
| 🌙 **Night** | Hero range −20% |
| 💰 **Gold Rush** | Bounties +30% |
| 🐜 **Swarm** | 40% more villains, 30% less HP each |
| ⚙️ **Iron Tide** | All villains +1 armor |
| ⏩ **Haste** | Villains 20% faster, wave bonus +25 gold |
| 🙏 **Blessing** | +40 starting gold |

---

## Scoring

```
score = castle HP × 1000  +  gold remaining  +  (raid cost of every villain killed × 10)
```

- Protecting the castle matters most. Spending efficiently and killing tough villains break the ties.
- Equal scores are ranked by earliest submission.
- Scores are **calculated by the server** by replaying your run. See [Fair Play](#fair-play-deterministic-replay).

---

## Reddit Integration

LAST CASTLE is built around Reddit's own social features instead of decorating a generic game with Reddit branding.

| Feature | How it works |
|---------|--------------|
| **Interactive Posts** | Each day is a post. The inline splash shows the Warlord, top 3, and your status; the full game opens in expanded view |
| **Daily post** | Created automatically by the Devvit Scheduler at 00:00 UTC |
| **Discussion thread** | Each day's comments become the strategy thread for that day's raid |
| **Community-made content** | The final wave is authored by a redditor and credited by username |
| **Share as comment** | One tap posts your result card as a comment from your account, always after you confirm |
| **Leaderboards** | Today's ranking + the all-time Hall of Warlords |
| **Moderator tools** | *Advance to next day* (great for demos) and *Set default raid* |

Example share comment:
```
🏰 LAST CASTLE · Day 13
Survived u/xyz's raid · ❤️❤️❤️🖤 18/20 HP
Score 48,210 · Rank #4
```

---

## Accessibility

- Designed **portrait-first** for phones. On desktop the same layout is centred.
- Tap targets are at least 44 × 44 px. Every action is tap-only.
- Damage types and air/ghost rules are shown with **icons**, not only colour.
- **Sound toggle** and **reduced-motion toggle**. The reduced-motion toggle turns off screen shake and flashes.
- Hand-drawn pixel art with one shared palette, for high readability at small sizes.

---

## Tech Stack & Architecture

| Layer | Technology |
|-------|-----------|
| Platform | [Reddit Devvit Web](https://developers.reddit.com/docs) (Interactive Posts) |
| Game client | [Phaser](https://phaser.io/) + TypeScript + Vite |
| Inline splash | Lightweight HTML/CSS/TS (no game engine) for an instant first paint |
| Server | Devvit Web server: `/api/*` endpoints for the client, `/internal/*` for scheduler and mod menu |
| Persistence | Devvit Redis (sorted sets for leaderboards, hashes for runs, raids, and users) |
| Shared logic | `src/shared/sim`: one deterministic TypeScript simulation used by both the client and the server |

```
 Reddit feed                      Expanded view                      Devvit server
┌──────────────┐  DEFEND   ┌───────────────────────┐   fetch   ┌──────────────────────────┐
│ Inline splash │ ───────▶ │ Briefing → Siege       │ ────────▶ │ /api/today  /api/run/*   │
│ (HTML/CSS)    │          │ (Phaser + shared/sim)  │           │ /api/raid   /api/share   │
└──────────────┘          │ → Result → Raid editor  │ ◀──────── │ replay(shared/sim) ─▶ Redis│
                           └───────────────────────┘            │ Scheduler 00:00 UTC:     │
                                                                │  pick Warlord, new post  │
                                                                └──────────────────────────┘
```

---

## Fair Play: Deterministic Replay

Leaderboards are only fun if they're honest:

- The simulation runs at a **fixed 30 ticks per second**.
- It uses **integer math only**: no floating-point trigonometry and no wall-clock time.
- It uses a **seeded random number generator**.
- During a run the client records only your **inputs** (build, promote, sell, fuse, start wave) and the tick they happened on.
- On submit, the **server replays those inputs** through the exact same simulation code and computes the score itself. A tampered or impossible log is rejected.
- The ranked run is locked at start, so refreshing doesn't give you another try.
- A determinism test harness replays thousands of randomized runs to guarantee the client and server always agree.

---

## Getting Started (Development)

> Commands below follow the official Devvit Web Phaser template. They will be finalised once the project is scaffolded (task X-01 in [`docs/TASKS.md`](docs/TASKS.md)).

### Prerequisites
- [Node.js](https://nodejs.org/) LTS (22.x recommended)
- A Reddit account with access to the [Reddit Developer Platform](https://developers.reddit.com/)
- A test subreddit you moderate (for judging: **public, fewer than 200 members**, or with `devvit-dev-bot` installed)

### Setup
```bash
git clone https://github.com/yandiaan/LastCastle.git
cd LastCastle
git checkout dev
npm install
npx devvit login        # one-time Reddit authentication
```

### Run on Reddit (playtest)
```bash
npm run dev             # builds and starts a Devvit playtest in your test subreddit
```
Open the playtest link, create a Siege post from the subreddit menu, and play it in the browser or the Reddit mobile app.

### Useful scripts (planned)
| Script | Purpose |
|--------|---------|
| `npm run dev` | Playtest on Reddit with live reload |
| `npm run build` | Production build of client + server |
| `npm run test` | Unit tests for the simulation |
| `npm run test:determinism` | Replay 1,000 randomized runs and fail on any desync |
| `npm run balance` | Headless balance simulator report |

---

## Project Structure

```
LastCastle/
├── docs/
│   ├── PRD.md               # Product requirements (source of truth)
│   └── TASKS.md             # Task split for the two-person team
├── src/
│   ├── shared/
│   │   ├── sim/             # Deterministic game simulation (client + server)
│   │   ├── content/         # Hero, villain, trait, fusion, and map data
│   │   ├── daily/           # Seed → hero rotation, modifier, waves 1–7
│   │   └── types.ts         # Shared contracts
│   ├── client/
│   │   ├── splash/          # Inline entry (no Phaser)
│   │   ├── game/            # Phaser siege scene, HUD, VFX, tutorial
│   │   ├── screens/         # Briefing, result, raid editor, leaderboards
│   │   └── assets/          # Sprites, tiles, UI kit, SFX
│   └── server/              # API, scheduler rollover, mod menu actions
├── tools/
│   └── balance/             # Headless batch simulator
├── devvit.json              # Devvit app configuration
└── README.md
```

---

## Contributing

- **Branches:** `dev` is the integration branch. Work on feature branches (`feat/<area>-<short-name>`) and open a PR into `dev`.
- **Contracts:** `src/shared/types.ts` is frozen. Changes need approval from both devs.
- **Determinism:** any change touching `src/shared/sim` must pass `npm run test:determinism`.
- **Definition of Done:** strict TypeScript, tested on at least one real phone via playtest, and reviewed by the other dev.

---

## Team

| Role | Responsibilities |
|------|------------------|
| **Dev A — Game** | Simulation, heroes and villains, Phaser rendering, HUD, tutorial, character/map/castle art, balancing |
| **Dev B — Platform** | Server, Redis, daily system, Warlord rollover, leaderboards, splash and screens, raid editor, UI kit, SFX, submission |

---

## Credits & License

- All pixel art and animation are hand-made by the team.
- Built with [Reddit Devvit](https://developers.reddit.com/) and [Phaser](https://phaser.io/).
- Third-party assets, if any, will be listed here with their licenses.
- License: TBD.

*Made for Reddit's Game of the Day Hackathon 2026.*
