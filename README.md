# MindTag

1v1 multiplayer word conversation game. Free-text Q&A with alternating roles, server-authoritative turns, 60-second timer.

**Status:** MVP 1.0 (local-ready)  
**Locale:** Bulgarian UI

## Spec

See [`docs/`](./docs/) — especially [`GAME_RULES.md`](./docs/GAME_RULES.md) and [`ARCHITECTURE.md`](./docs/ARCHITECTURE.md).

## Core loop

1. Both players ready → host starts → secret words assigned (you see the opponent’s word).
2. Asker sends **one** question and waits.
3. Opponent answers → **roles swap** (they become asker).
4. Repeat until correct guess or max turns (draw).
5. History unlocks after the game ends.

UI phases: `ask` → `wait` → `answer` → …  
Conversation lives in a fixed chat box (scrollable).

## Stack

| Layer | Tech |
|-------|------|
| Web | Next.js + Tailwind |
| Game server | Node.js + Socket.IO |
| DB | PostgreSQL + Prisma |
| Shared | types, Zod, socket events, game-logic |

## Prerequisites

- Node.js ≥ 20 (see `.nvmrc`)
- pnpm 9+
- Docker Desktop (for local Postgres)

## Setup

```bash
pnpm bootstrap
```

Creates env files from `.env.example`, installs deps, starts Docker Postgres (waits until ready), pushes schema, seeds ~500 Bulgarian words, and builds workspace packages.

> Do **not** use `pnpm setup` — that is a built-in pnpm command, not this project.

From a dirty tree (wipe installs, builds, env, DB volume):

```bash
pnpm fresh
```

## Develop

```bash
pnpm dev
```

Turbo first builds workspace packages (`shared`, `game-logic`, `database`), then starts web + game-server.

- Web: http://localhost:3000  
- Game server: http://localhost:4001/health  

For remote testing (e.g. Cloudflare quick tunnels), expose **both** `:3000` and `:4001`, set `NEXT_PUBLIC_GAME_SERVER_URL` / `CLIENT_ORIGIN` to the public URLs, and keep `allowedDevOrigins` for `*.trycloudflare.com`.

## Two-browser checklist

1. Open two windows (or normal + private).
2. On each: **Започни игра** (guest) or register / login.
3. Window A: **Създай стая** → copy code.
4. Window B: **Присъедини се** with the code.
5. Both mark **Готов съм** (Custom mode: enter a word for the opponent).
6. Host clicks **Старт**.
7. Play: one question → answer → roles swap; guess on your ask phase; 60s timer.
8. Correct guess → results + unlocked history.
9. Profile shows W/L/D after finished games.

## Scripts

| Command | Description |
|---------|-------------|
| `pnpm bootstrap` | Env + install + DB + package builds |
| `pnpm clean` | Wipe node_modules, builds, env, Docker volume |
| `pnpm fresh` | `clean` then `bootstrap` |
| `pnpm dev` | Web + game-server |
| `pnpm build` | Build all |
| `pnpm test` | Unit / engine tests |
| `pnpm typecheck` | TypeScript |
| `pnpm format` | Prettier write |
| `pnpm db:up` | `docker compose up -d --wait` |
| `pnpm db:wait` | Poll until Postgres accepts TCP |
| `pnpm db:down` | Stop Postgres and remove volume |
| `pnpm db:push` | Prisma db push |
| `pnpm db:seed` | Seed words |
| `pnpm db:setup` | up + wait + push + seed |

## Critical tests covered

- Off-turn question rejected; second question in same turn rejected  
- Answer advances turn to the other player  
- Wrong / correct guess  
- Duplicate client event id  
- Skip / timer expiry advances turn  
- Max turns → draw  
- Own word hidden mid-game; unlocked after finish  
- Word crypto round-trip  

## Out of scope (for later)

Production deploy (Vercel/VPS), Redis adapter, 3+ players, rate limiting / CSRF hardening.
