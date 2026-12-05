# Home Hub Integration Notes (for Dev B)

## Exports (`src/client/home/index.ts`)
- `createHomeScreen(options: HomeScreenOptions): HTMLElement`
- `HomeLevel = { level: number; progressPct: number }`
- `HomeScreenOptions`:
  - `today: TodayResponse`
  - `level?: HomeLevel` — **placeholder prop** (optional). Omit `level` until server/progression XP exists; the header automatically hides the level badge and XP bar when `level === undefined`.
  - `onStart: () => void`
  - `onLeaderboard: () => void`
  - `onWiki: () => void`
  - `onForgeRaid: () => void`
  - `onSettings: () => void`

## Map Architecture (Single-Screen World View <-> Region View)
- **World View (default)**: Single-screen top-down continent showing 5 biome regions separated by water channels (`Greenvale`, `Frostpeak`, `Emberforge`, `Shadowfen`, `Sunscar Dunes`). Only `Greenvale` is unlocked; tapping it opens Region View in place. Tapping a locked region opens a popup (`Locked - clear <previous region> to unlock (coming soon)`).
- **Region View**: Close-up of `Greenvale` with a Back button (`World`) and all 20 level nodes (`Day 1..20`, wrapping `((dayIndex - 1) % 20) + 1`) in a compact 4x5 snake fitting one screen with no scroll. Tapping today's node or the bottom `DEFEND` button calls `onStart`.

## Router Wiring (`src/client/screens/router.ts`)
1. Add `'home'` and `'wiki'` to `Route`:
   - `| { name: 'home' }`
   - `| { name: 'wiki' }`
   - Update `leaderboard` `from` union to include `'home'` (e.g., `from: 'home' | 'briefing' | 'result'`).
2. Update `loading` completion:
   - `if (id === navId) go({ name: 'home' });` (flow: `loading -> home -> briefing -> siege -> result`).
3. Render `home`:
   ```ts
   case 'home': {
     if (today === null) return go({ name: 'loading' });
     show(
       createHomeScreen({
         today,
         // level omitted until XP progression is wired
         onStart: () => go({ name: 'briefing' }),
         onLeaderboard: () => go({ name: 'leaderboard', from: 'home' }),
         onWiki: () => go({ name: 'wiki' }),
         onForgeRaid: () => go({ name: 'raid' }),
         onSettings: () => { /* open settings overlay or route */ },
       }),
     );
     return;
   }
   ```
4. Render `wiki`:
   ```ts
   case 'wiki': {
     show(createWikiScreen({ onBack: () => go({ name: 'home' }) }));
     return;
   }
   ```
5. Note on `onForgeRaid` & `onSettings`:
   - `raid` currently navigates back to `'result'`; update `raid` route with `from: 'home' | 'result'` if opened from Home.
   - `createSettingsRow()` in `src/client/screens/settings.ts` already toggles sound and reduced motion (`applyReducedMotion`). `createHomeScreen` reads `isReducedMotion()` on mount and responds to `html.reduced-motion` and `@media (prefers-reduced-motion: reduce)` via CSS.
