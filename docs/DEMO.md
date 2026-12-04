# LAST CASTLE — Demo runbook

Seeding the public demo subreddit, recording the < 1 min video, and the submission checklist. Deadline: **Mon 2026-12-08 18:00 PST** (internal target 12:00 PST).

## 1. How "Advance to next day" works (read first)

From `src/server/routes/menu.ts`, `src/server/core/day.ts`, `src/server/core/post.ts`:

- Menu item label: **LAST CASTLE: Advance to next day** (subreddit menu, moderators only).
- It runs `rollover()` then `ensureDayPost()`, then navigates you to the new post. On failure it shows the toast "Failed to advance to next day".
- Rollover closes the **active day** `d`, picks the Warlord from `d`'s leaderboard (valid saved raid, not Warlord the previous day), builds the spec for `nextDay(d)`, creates the post, updates the Hall of Warlords for `d`, and sets the active day. It is idempotent per target day.
- **The "day" is a calendar date.** On first load with empty Redis the active day bootstraps to **today's UTC date** (`getActiveDay`). "Day N" is the number of days since launch day `2026-12-04` (Day 1). Each Advance moves the date forward by exactly one day.
- Post title: `Day N — u/<warlord> leads the horde`, or `Day N — The horde returns` when there is no Warlord.
- The cron (`0 0 * * *`, 00:00 UTC) calls the same rollover from the active day, so it continues from wherever Advance left it.

Consequences to plan for:

- The first post is the real date's day. Installed on 2026-12-05 the first post is **Day 2**, not Day 1. You cannot create a Day 1 post unless the app is first used on 2026-12-04 UTC. TODO: decide if "Days 1–5 of history" can instead mean five consecutive posts (e.g. Day 2–6), or whether the day bootstrap needs a code change (not in this task's scope).
- Advancing past today's real date puts the demo "in the future". The scheduler then advances from that future date, so the next midnight cron will move to the day after it. Decide the final state before the deadline and do not advance after the final seeding.
- Only players play for Warlords: a Warlord needs a ranked run **and** a saved raid on the closing day, from a logged-in account. With no eligible player the built-in or mod default raid is used.

## 2. Prerequisites

- [ ] Demo subreddit is **public**, has **fewer than 200 members** (or install `devvit-dev-bot`).
- [ ] The final build is uploaded (`npx devvit upload`) and installed in the demo subreddit (`npx devvit install <subreddit>`). Installing creates the active day's post (`on-app-install` trigger).
- [ ] You have 2–3 test Reddit accounts, plus the mod account. Warlords need different usernames on consecutive days (no back-to-back Warlord).
- [ ] A phone with Reddit installed, logged in, for recording.
- [ ] Optional: set a good default raid via **LAST CASTLE: Set default raid** (JSON, budget ≤ 30, ≤ 12 units, ≤ 1 boss).

## 3. Seed Days 1–5

Repeat for each closing day. Use two accounts alternately (A, B) so each can be Warlord every other day.

| Step | Day | Do |
|---|---|---|
| 0 | first day | Install or open the app. The first post is created for the active day (UTC today). Note its Day number. |
| 1 | day 1 | Account A: open the post, tap DEFEND, finish the tutorial run (unranked). Play a ranked run. Tap **Forge Your Raid** and save a raid. |
| 2 | day 1 | Account B: tutorial, ranked run (score lower than A is fine), save a raid. |
| 3 | day 1 → 2 | Mod account: subreddit menu → **LAST CASTLE: Advance to next day**. The new post title should read `Day N+1 — u/<A> leads the horde`. |
| 4 | day 2 | Account B (A is Warlord next only if they top the board; A cannot be Warlord twice in a row): ranked run, beat A's score, save a raid. Account A: ranked run, save a raid. |
| 5 | day 2 → 3 | Advance. Expect B as Warlord (A is skipped if A was Warlord on the closing day). |
| 6 | days 3–5 | Repeat steps 4–5, alternating the top account. Add a few score entries for each day so leaderboards look alive. |
| 7 | final | Leave the active day as the last seeded post and do **not** advance again. |

After seeding, verify:

- [ ] Each post title shows the right Warlord.
- [ ] Today tab and Hall of Warlords have entries (the Hall only gains an entry when the closing day had a Warlord and at least one run).
- [ ] The latest splash shows the Warlord and top 3.
- [ ] A fresh account sees the tutorial; a logged-out viewer can practice only.

Tip: a tutorial run is unranked and does not use up the ranked slot, so a brand-new account needs two runs on a day before it has a ranked score.

## 4. Video shot list (< 1 min, public on YouTube or Vimeo)

Record on a phone, inside the Reddit app, with real gameplay. Speed up the build phases (Start Wave) rather than editing.

| Time | Shot |
|---|---|
| 0:00–0:05 | Feed scroll, stop on the Day N post: splash with the Warlord name and top 3. Tap **DEFEND**. |
| 0:05–0:12 | Briefing: Warlord, raid silhouettes, modifier, 4 heroes, ranked notice. Tap start. |
| 0:12–0:28 | Siege: place 2–3 heroes, promote one, show the fuse glow and fuse. Use 2× speed. |
| 0:28–0:38 | Wave 8: the Warlord banner, the raid hitting the castle. |
| 0:38–0:45 | Result: score, rank, castle HP, Share. Then **Forge Your Raid**: add villains and traits, save. |
| 0:45–0:55 | Rollover: mod menu → **LAST CASTLE: Advance to next day**. The new post appears crediting the Warlord. |
| 0:55–1:00 (max) | Title card: LAST CASTLE · Defend. Survive. Return Tomorrow. |

Keep under 60 s. No debug overlays. Hand-held audio on, SFX only.

## 5. PRD §5.5 submission checklist — status and what's left

Status as known from the repo on 2026-12-05. Owner column follows `docs/TASKS.md` (B = platform/submission, A + B = both).

| Item | Status | Left to do | Owner |
|---|---|---|---|
| Working Devvit app using Interactive Posts | Code in repo, app name `last-castle` in `devvit.json` | Final `devvit upload`, install in demo subreddit, verify on iOS, Android, desktop | A + B |
| Text description (Devpost) | Drafted in `docs/DEVPOST.md` | Fill TODO links, paste into the form, add screenshots | B |
| App listing URL | `https://developers.reddit.com/apps/last-castle` | Confirm the URL opens after upload | B |
| Public demo post | Not done | Create demo subreddit (public, < 200 members), seed per §3, copy the post URL into README and Devpost | B |
| `README.md` in repo root | Rewritten | Fill TODOs (demo URL, video URL, team, asset credits); re-verify commands on a clean clone | B |
| Demo video (optional) | Not done | Record per §4, upload as public, add the URL | B |
| Public source repository (optional) | Repo at `https://github.com/yandiaan/LastCastle` | Make it public; LICENSE exists (BSD-3-Clause) | A + B |
| Developer Platform feedback survey (optional) | Not done | Fill it in on submission day | B |

Also from `docs/HACKATHON.md` §7: verify the scheduler rollover (or Advance-day) on the final build, test logged in and logged out, no console errors on load, no debug overlays or placeholder art, and **confirm the Devpost submission before 12:00 PST**.
