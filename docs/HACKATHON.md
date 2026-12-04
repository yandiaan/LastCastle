# Reddit's Game of the Day Hackathon 2026 — Reference

This is the team's single reference for the hackathon rules and how LAST CASTLE meets them.

> **Source of truth:** the official pages below. This file summarises the rules as verified on 2026-12-04. If anything here conflicts with the official pages, **the official pages win**. Re-check them before submitting.
>
> - Overview: https://redditgameofday2026.devpost.com/
> - Official rules: https://redditgameofday2026.devpost.com/rules
> - Devvit docs: https://developers.reddit.com/docs

---

## 1. Event at a Glance

| | |
|---|---|
| **Event** | Reddit's Game of the Day Hackathon 2026 |
| **Organizer** | Reddit |
| **Platform** | Reddit Developer Platform (Devvit / Devvit Web) |
| **Total prize pool** | $35,000 USD (see the Devpost page for the per-prize breakdown) |
| **Submission deadline** | **Mon 2026-12-08, 18:00 PST** |
| **Our internal deadline** | **Mon 2026-12-08, 12:00 PST** (6 h buffer) |

### Deadline in Other Time Zones
| Zone | Official deadline | Our internal deadline |
|------|-------------------|-----------------------|
| PST (UTC−8) | Mon 08 Dec, 18:00 | Mon 08 Dec, 12:00 |
| UTC | Tue 09 Dec, 02:00 | Mon 08 Dec, 20:00 |
| **WIB (UTC+7)** | **Tue 09 Dec, 09:00** | **Tue 09 Dec, 03:00** |

---

## 2. Mandatory Submission Requirements

Missing any of these risks failing the Stage One viability check.

| # | Requirement | What we deliver | Owner | Status |
|---|-------------|-----------------|-------|--------|
| R1 | A working project built on Reddit's Developer Platform | LAST CASTLE as a Devvit Web app | A + B | ☐ |
| R2 | The game must use **Reddit Interactive Posts** | Daily Siege post: inline splash + expanded game | B | ☐ |
| R3 | A **text description** of the game's features and functionality | Devpost description (adapted from `README.md`) | B | ☐ |
| R4 | A unique **app listing URL** `https://developers.reddit.com/apps/{app-name}` | `https://developers.reddit.com/apps/last-castle` (name TBC at setup) | B | ☐ |
| R5 | A **public demo post** running the game | Day post in our demo subreddit | B | ☐ |
| R6 | A **`README.md` in the repository root** explaining the game and how to play | [`README.md`](../README.md) | B | ☑ draft |

### Demo Subreddit Rules
- The demo subreddit must be **public** and have **fewer than 200 members**, so judges can access and test it.
- **Alternative:** install the **`devvit-dev-bot`** app in the subreddit so admins can join automatically.
- Our plan:
  - Create a dedicated demo subreddit, for example `r/LastCastleGame` (name TBC).
  - Keep it under 200 members.
  - Pre-seed it with Days 1–5 of history, so judges see real Warlord raids and leaderboards.

### Publishing
- The app does **not** need to be published to Reddit's App Directory.
- Reddit recommends **waiting until the hackathon ends** before publishing. We stay unpublished and run in the demo subreddit.
- The unpublished Redis limit is 100 MB per installation, which is ample for our data.

---

## 3. Optional Submission Items

| Item | Rules | Our plan | Owner |
|------|-------|----------|-------|
| **Demo video** | **Under 1 minute**. Must show the actual game running on its target platform. Hosted publicly on YouTube, Vimeo, Facebook Video, or Youku | Recorded on a phone inside Reddit: feed splash → siege → wave 8 raid → result → forge raid → mod **Advance to next day** → new post crediting the Warlord | B |
| **Public source repository** | — | `https://github.com/yandiaan/LastCastle` (make public before submitting; add a license) | A + B |
| **Developer Platform feedback survey** | — | Fill it in on submission day | B |

We do all three. They are cheap and strengthen the submission.

---

## 4. Judging

### Stage One — Viability (pass/fail)
The project must:
- fit the challenge (a game for Reddit's Game of the Day), and
- reasonably use the required APIs/SDKs (Devvit, Interactive Posts).

### Stage Two — Criteria (each 25%)

| Criterion | What judges look for | How LAST CASTLE scores |
|-----------|---------------------|------------------------|
| **Delightful UX** | Intuitive, enjoyable, accessible gameplay | Tap-only controls; silent tutorial (first hero placed in ≤ 15 s); glow-to-discover fusion; portrait mobile-first; 44 px tap targets; icon-based info; sound and reduced-motion toggles |
| **Polish** | Stable, production-quality experience | Small scope with hard cut lines; feature freeze 24 h before deadline; hand-made pixel art with one palette; animated characters + juice; ≥ 50 fps on a mid-range phone; determinism test harness |
| **Reddit-y** | Strong use of Reddit's community and social features | Final wave authored by yesterday's champion and credited by username; one discussion thread per day; share result as a comment; Hall of Warlords; mod tools |
| **Daily Content** | Reasons to return every day | New Warlord raid, 4-of-6 hero rotation, and modifier every day; one ranked run per day; streaks; "was my raid chosen?" hook |

---

## 5. Explicit Anti-Patterns from Reddit — and Our Answers

| Anti-pattern | Reddit's warning | How we avoid it |
|--------------|------------------|-----------------|
| **AI slop** | Generic AI-looking UI, poor viewport fit, inaccessible interfaces, weak visual identity | All art hand-made pixel art in one palette; custom UI kit; portrait layout tested at 360 × 640; accessibility rules in PRD §4.9 |
| **Forced Reddit theming** | Adding karma, Snoo, or subreddit references doesn't make a game Reddit-native | No Snoo, no fake karma. The Reddit layer is structural: community-authored waves, daily threads, username credit, comment sharing |
| **Common ideas** | Generic shooters, clones, basic platformers, collaborative storytelling, trivia without meaningful differentiation | Tower defense is the vehicle. The differentiator is **Champion's Raid**: each day's hardest wave is designed by a real player. Plus fusion, daily rotation, and modifiers |
| **Not running on Reddit** | External browser-only games don't qualify | The game runs entirely inside a Reddit Interactive Post via Devvit Web. There is no external site |

---

## 6. Platform Facts That Affect Us (from Devvit docs)

| Topic | Fact | Impact |
|-------|------|--------|
| View modes | **Inline:** loads in the feed; taps and clicks only; no scroll traps. **Expanded:** larger modal or fullscreen; must be opened by a user click via `requestExpandedMode(event, entry)` | Splash is inline; the siege is expanded |
| Shared state | Inline and expanded views don't share memory. Use the server/Redis or `postData` (≤ 2 KB) | `postData` holds only `{ day, seed }` |
| Server limits | Max request time 30 s · max payload 4 MB · max response 10 MB · HTML/CSS/JS only | Input logs are a few KB; replay runs in milliseconds |
| Redis | No pipelining · 100 MB (unpublished) · ≤ 20 concurrent transactions with a 5 s timeout | Compact hashes and sorted sets; minimal transactions |
| Scheduler | Cron tasks in `devvit.json`, endpoint must be `/internal/...` | Daily rollover at `0 0 * * *` (UTC) |
| User actions | `runAs: 'USER'` for `submitComment` / `submitPost` requires `asUser` permissions in `devvit.json` | Share-as-comment, triggered only by an explicit tap |
| Identity | `getCurrentUsername()` returns `undefined` for logged-out viewers | Logged-out users get practice mode only |
| Templates | Official starters include Phaser, Three.js, React, Unity, GameMaker | We use `devvit-template-phaser` |

---

## 7. Final Submission Checklist

Do this on Monday, 2026-12-08, and finish by **12:00 PST / Tue 03:00 WIB**.

**Build & deploy**
- [ ] Final build uploaded with `devvit upload` (or the template's deploy script). App installed in the demo subreddit
- [ ] App listing URL opens: `https://developers.reddit.com/apps/{app-name}`
- [ ] Scheduler rollover verified at least once (or Advance-day tested) on the final build

**Demo subreddit**
- [ ] Public, fewer than 200 members (or `devvit-dev-bot` installed)
- [ ] Today's Siege post live and playable; Days 1–5 history present
- [ ] Tested logged in and logged out, on iOS, Android, and desktop

**Repository**
- [ ] `README.md` in root is accurate (setup commands verified, how to play, features)
- [ ] License added; repo set to public; third-party asset credits listed (if any)

**Devpost form**
- [ ] Project title, tagline, and description of features and functionality
- [ ] App listing URL
- [ ] Demo post URL
- [ ] Repository URL
- [ ] Video URL (< 1 min, public on YouTube or Vimeo)
- [ ] Screenshots (splash, siege, wave-8 Warlord banner, raid editor, leaderboard)
- [ ] Team members added on Devpost
- [ ] Developer Platform feedback survey submitted

**Final sanity**
- [ ] No debug overlays, test buttons, or placeholder art visible
- [ ] No console errors on load
- [ ] Submission confirmed on Devpost **before 12:00 PST**

---

## 8. Open Items
- App name availability (`last-castle` proposed).
- Demo subreddit name.
- Per-prize breakdown and any bonus categories: check the Devpost overview page and add them here.
- Exact submission form fields: confirm on Devpost when opening the submission.
