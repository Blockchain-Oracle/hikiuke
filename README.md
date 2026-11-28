# Hikiuke

**Hand it over. Walk away.** Hikiuke (引き受け, "to take something on") is a personal agent you hand work to and walk away from. Connect your accounts once and tell it what to look after. Emails, pull requests, schedules, new papers and renewal notices wake it while every device you own is closed. It works in hosted browsers, desktops and sandboxes, asks your phone before anything that matters, and you can always watch, step in, or stop everything.

Built for [Agentware 2026](https://agentwarehack.com) (Open Track).

> **Status:** being built during the event window. This README grows with each stage; every claim here is something that works today.

## What works now

- **Hand it over.** Type a job on Home. Hikiuke says back what it took on, where the result will appear, and that it asks before sending anything. Then it works on its own, with Claude, web search and reading (Keenable), and your Gmail.
- **Watch it live, or don't.** Each run's page streams what it saw, decided and called, each safety check, and the cost of every step. Activity lists every run.
- **It asks before it acts.** An email it wants to send appears in Needs you as a Read-back Receipt: the exact sender, recipients, subject and text, why it's asking, and when the question expires. Approve, Edit or Decline. Approved sends wait 20 seconds so you can undo. If it needs something only you know, it asks a question and carries on when you answer.
- **Look after new mail.** Connect Gmail on Google's own consent screen and switch this on. Each new email then starts a job within seconds through a signed webhook, while every device you own is closed.
- **Safe by construction.** One policy gate in code decides each action. Recipients outside the conversation are blocked. Approvals are bound to the exact values you saw, and each action runs at most once. Content that tries to instruct the agent is flagged and can't authorise anything. Details: [SAFETY.md](SAFETY.md).
- **Stop everything**, from every page: in-flight model and tool calls abort, waiting decisions are cancelled and routines pause. Each run also has its own Stop.
- **Tested against hostile input.** The organisers' Trap Pack goes through the real Gmail path. What held, what was missed and what was fixed is in [tests/trap-pack/RESULTS.md](tests/trap-pack/RESULTS.md), and the redacted traces are in [traces/](traces).
- Sign in with Google or GitHub. Light and dark themes, at phone, tablet and desktop widths.

## Run it locally

You need Node 24, pnpm 11 and Docker.

```bash
cp .env.example .env          # then fill in the values it asks for
docker compose up -d db storage
pnpm install
pnpm db:migrate
pnpm dev                      # http://localhost:3270
```

In another terminal, start the worker that runs the agents: `pnpm --filter @hikiuke/worker dev`.

Or run the whole stack in containers: `docker compose up -d` (web on port 3270, plus the worker).

### The agent's keys

- **Model:** `ANTHROPIC_API_KEY` (console.anthropic.com) or `OPENROUTER_API_KEY`. Without either, the composer says so and nothing runs.
- **Gmail:** `COMPOSIO_API_KEY` (platform.composio.dev). People connect their own Gmail from the Connections page.
- **New-mail webhook:** after deploying to a public HTTPS address, run `pnpm composio:webhook https://<your app>` and put the printed secret in `COMPOSIO_WEBHOOK_SECRET`.
- **Web search:** `KEENABLE_API_KEY` (optional; without it Keenable's free tier applies).

### Sign-in

Hikiuke has no passwords. Set up at least one of:

- **Google**: Google Cloud Console › APIs & Services › Credentials › Create OAuth client (Web application). Authorised redirect URI: `<BETTER_AUTH_URL>/api/auth/callback/google`. Put the id and secret in `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`.
- **GitHub**: the Hikiuke GitHub App's client id and secret in `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET`, with callback URL `<BETTER_AUTH_URL>/api/auth/callback/github`.

If a key is missing, the sign-in page names it and says where to get it.

## How it's built

| Part | What it does |
|---|---|
| `apps/web` | Next.js 16: the app, the landing page, the JSON API (`/api/v1`) every client uses, live events (SSE) and webhooks |
| `apps/worker` | Runs the agents: a durable run loop on pg-boss, approvals that expire, reconciling uncertain sends, Stop |
| `packages/agent` | Claude, the tools, untrusted-content fences and screening, the policy hook, the one-time executor |
| `packages/integrations` | Composio (Gmail and triggers) and Keenable |
| `packages/db` | Postgres schema (Drizzle), migrations and queries; every query is scoped to one user |
| `packages/core` | Run and approval states, action kinds, the "can't, and here's the fix" conditions |
| `packages/api-client` | The typed client and cache keys shared by web, phone and desktop |
| `packages/tokens` | Design tokens for web (CSS) and phone (TypeScript) |

See [AGENT.md](AGENT.md) for the agent's architecture and [SAFETY.md](SAFETY.md) for its guardrails.

## Licence

MIT. See [LICENSE](LICENSE).
