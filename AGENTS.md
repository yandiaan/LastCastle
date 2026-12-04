You are writing a Devvit web application that will be executed on Reddit.com.

## Tech Stack

- **Frontend**: Phaser, Vite
- **Backend**: Node.js v22 serverless environment (Devvit), Hono, Devvit Redis
- **Communication**: plain JSON over `/api/*`; contracts in `src/shared/types.ts`, client wrappers in `src/client/api.ts`

## Layout & Architecture

- `/src/server`: **Backend Code**. This runs in a secure, serverless environment.
  - `routes/api.ts`: client API (`/api/*`). `routes/scheduler.ts`, `routes/menu.ts`, `routes/forms.ts`: `/internal/*`.
  - `core/keys.ts`: every Redis key (PRD §4.6) is built here.
  - `index.ts`: Main server entry point (Hono app).
  - Access `redis`, `reddit`, and `context` here via `@devvit/web/server`.
- `/src/client`: **Frontend Code**. This is executed inside of an iFrame on reddit.com
  - To add an entrypoint, create a HTML file and add to the mapping inside of `devvit.json`
  - Entrypoints:
    - `game.html`: Phaser siege + DOM screens (Expanded View).
    - `splash.html`: plain HTML/CSS/TS, no Phaser (Inline View). This will be shown in the reddit.com feed. Please keep it fast and keep heavy dependencies inside of `game.html`
- `/src/shared`: **Shared Code**. Code to share between the client and server

## Frontend

### Rules

- Instead of `window.location` or `window.assign`, use `navigateTo` from `@devvit/web/client`

### Limitations

- `window.alert`: Use `showToast` or `showForm` from `@devvit/web/client`
- File downloads: Use clipboard API with `showToast` to confirm
- Geolocation, camera, microphone, and notifications web APIs: No alternatives
- Inline script tags inside of `html` files: Use a script tag and separate js/ts file

## Commands

- `npm run type-check`: Check typescript types
- `npm run lint`: Check the linter
- `npm test`: Run all vitest unit tests (`src/**/*.test.ts`)
- `npm test -- my-file-name`: Run tests isolated to a file
- `npm run build`: Vite build of client + server

## Code Style

- Prefer type aliases over interfaces when writing typescript
- Prefer named exports over default exports
- Never cast typescript types

## Global Rules

- You may find code that references blocks or `@devvit/public-api` while building a feature. Do NOT use this code as this project is configured to use Devvit web only.
- Whenever you add an endpoint for a new menu item action, ensure that you've added the corresponding mapping to `devvit.json` so that it is properly registered

Docs: https://developers.reddit.com/docs/llms.txt.

## LAST CASTLE project rules

- Scope and rules: `docs/PRD.md`. Task split and ownership: `docs/TASKS.md`.
- `src/shared/types.ts` is frozen. Do not change it without explicit approval; ask instead.
- `src/shared/sim/**`, `src/shared/content/**`, `src/client/game/**`, `src/client/scenes/**` belong to Dev A. Dev B code imports from them but never edits them.
- Shared code (`src/shared/**`) must be deterministic: no `Math.random`, `Date`, floats in sim state, or DOM/Node APIs.
- TypeScript strict, no `any`.
