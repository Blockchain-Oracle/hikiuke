# Hikiuke

**Hand it over. Walk away.** Hikiuke (引き受け, "to take something on") is a personal agent you hand work to and walk away from. Connect your accounts once and tell it what to look after. Emails, pull requests, schedules, new papers and renewal notices wake it while every device you own is closed. It works in hosted browsers, desktops and sandboxes, asks your phone before anything that matters, and you can always watch, step in, or stop everything.

Built for [Agentware 2026](https://agentwarehack.com) (Open Track).

> **Status:** being built during the event window. This README grows with each stage; every claim here is something that works today.

## What works now

- Sign in with Google or GitHub (only your name and email are shared).
- A home for your agent: what needs you, what's running, what finished while you were away.
- **Stop everything**: one action, confirmed, stops everything and pauses routines; Resume brings routines back. Every account's controls are its own.
- Light and dark themes, at phone, tablet and desktop widths.

## Run it locally

You need Node 24, pnpm 11 and Docker.

```bash
cp .env.example .env          # then fill in the values it asks for
docker compose up -d db storage
pnpm install
pnpm db:migrate
pnpm dev                      # http://localhost:3270
```

Or run the whole stack in containers: `docker compose up -d` (web on port 3270).

### Sign-in

Hikiuke has no passwords. Set up at least one of:

- **Google**: Google Cloud Console › APIs & Services › Credentials › Create OAuth client (Web application). Authorised redirect URI: `<BETTER_AUTH_URL>/api/auth/callback/google`. Put the id and secret in `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`.
- **GitHub**: the Hikiuke GitHub App's client id and secret in `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET`, with callback URL `<BETTER_AUTH_URL>/api/auth/callback/github`.

If a key is missing, the sign-in page names it and says where to get it.

## How it's built

| Part | What it does |
|---|---|
| `apps/web` | Next.js 16: the app, the landing page and the JSON API (`/api/v1`) every client uses |
| `packages/db` | Postgres schema (Drizzle), migrations and queries; every query is scoped to one user |
| `packages/core` | Run and approval states, action kinds, the "can't, and here's the fix" conditions |
| `packages/api-client` | The typed client and cache keys shared by web, phone and desktop |
| `packages/tokens` | Design tokens for web (CSS) and phone (TypeScript) |

See [AGENT.md](AGENT.md) for the agent's architecture and [SAFETY.md](SAFETY.md) for its guardrails.

## Licence

MIT. See [LICENSE](LICENSE).
