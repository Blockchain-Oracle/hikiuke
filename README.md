# Hikiuke

**Hand it over. Walk away.** Hikiuke (引き受け, "to take something on") is a personal agent in a chat. Every job gets its own thread. Connect your accounts once and tell it what to look after. Emails, pull requests, schedules, new papers and renewal notices wake it while every device you own is closed. It works in hosted browsers, desktops and sandboxes, asks your phone before anything that matters, and you can always watch, step in, or stop everything.

Built for [Agentware 2026](https://agentwarehack.com) (Open Track).

> **Status:** being built during the event window. This README grows with each stage; every claim here is something that works today.

## What works now

**Try it with no sign-up:** open the app and press **Try it now**. You get your own workspace for 24 hours; **Keep it** moves everything to your Google or GitHub account, and **Delete** removes it everywhere.

- **A messenger for your agent.** Your agent is a pinned chat. Hand it a job in a sentence and it says what it understood, opens a thread for that job and works on it while you're away. Follow up in the same thread; a note sent while it works reaches it at its next step. Folders (All, Needs you, Working, Routines, Done), pin, mute, archive, delete and select several at once.
- **Your day, beside it.** The right-hand rail shows what waits on you (approve right there), what's working, today's calendar and scheduled routines on one timeline, and what finished while you were away. Beside a job, the same panel shows its live browser or recording, the result on a paper sheet, every step and its cost.
- **It asks before it acts.** Anything that sends, submits, books or changes something becomes a Read-back Receipt in the thread: the exact recipients and text, the form values, or the app and every field. Approve, Edit or Decline; sends wait 20 seconds so you can undo. Enforced on the server by one policy gate.
- **Watch it browse, replay it later.** Errands run in a Solari hosted browser you can watch live and take over. Every browser job leaves a recording that plays like a video with captions, and downloads as one.
- **A quiet inbox.** New mail is sorted before any job starts: one-time codes, your own sign-ins and app approvals, promotions and newsletters are filed with a reason (a code rule first, then Claude Haiku). Account danger always surfaces. Only what needs you becomes a thread; filed mail is one quiet line a day.
- **Any app.** Gmail, Calendar, Drive, Slack and GitHub, plus hundreds more through Composio's catalogue (Notion, Linear, HubSpot, Outlook…), each with its real logo and one-click sign-in. The agent reads with read-only actions and proposes every change through a Receipt.
- **Talk to it.** The mic beside the composer starts a voice call: you speak, Hikiuke answers out loud, opens a thread for each job, says where the result will be, and offers to hang up after a silence. The transcript lands in your agent's thread.
- **Code.** A GitHub App reviews pull requests (tests run in a Solari sandbox with a one-repo read-only token, a Graphify impact map, inline comments after approval) and diagnoses failed builds from the failing log line.
- **Stop everything** from the top of the list: in-flight model and tool calls abort, browsers close, waiting decisions are cancelled, routines pause, and it says what it stopped.
- **Tested against hostile input.** The organisers' Trap Pack goes through the real paths. Results in [tests/trap-pack/RESULTS.md](tests/trap-pack/RESULTS.md), redacted traces in [traces/](traces).
- **Make it yours.** Themes, accents and doodle wallpapers (light and dark), message text size, saved to your account. Phone, tablet and desktop widths.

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
| `packages/integrations` | Composio (Gmail, Calendar, triggers and the app catalogue), Keenable, Solari, GitHub, storage |
| `packages/db` | Postgres schema (Drizzle), migrations and queries; every query is scoped to one user |
| `packages/core` | Run and approval states, action kinds, the "can't, and here's the fix" conditions |
| `packages/api-client` | The typed client and cache keys shared by web, phone and desktop |
| `packages/tokens` | Design tokens for web (CSS) and phone (TypeScript) |

See [AGENT.md](AGENT.md) for the agent's architecture and [SAFETY.md](SAFETY.md) for its guardrails.

## Licence

MIT. See [LICENSE](LICENSE).
