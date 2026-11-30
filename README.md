# Hikiuke

**Hand it over. Walk away.** Hikiuke (引き受け, "to take something on") is a personal agent in a chat. Every job gets its own thread. Connect your accounts once and tell it what to look after: new emails, pull requests, failed builds and schedules wake it while every device you own is closed. It works in hosted browsers and code sandboxes, asks before anything that matters, and you can always watch, step in, or stop everything.

Built for [Agentware 2026](https://agentwarehack.com) (Open Track).

## At a glance

| | |
|---|---|
| **Live app** | **https://hikiuke.xyz** → **Try it now** (no sign-up, nothing of yours to connect). Also at https://hikiuke.84.46.247.92.sslip.io |
| **What starts it on its own** | A new email (Composio webhook), a pull request or a failed build (GitHub App webhook), a schedule (pg-boss cron) |
| **What it does unattended** | Sorts mail and drafts replies, reviews pull requests with tests run in a sandbox, diagnoses failed builds, runs browser errands, researches and watches new papers |
| **What always waits for you** | Sending, posting, submitting, changing a calendar or any connected app: a Read-back Receipt with the exact values, enforced on the server ([`packages/core/src/policy.ts`](packages/core/src/policy.ts)) |
| **Kill switch** | Stop everything at the top of the thread list aborts in-flight model and tool calls ([`apps/worker/src/kill-switch.ts`](apps/worker/src/kill-switch.ts)) |
| **Audit trail** | Every step in `run_events`, append-only enforced by the database; redacted traces in [`traces/`](traces) |
| **Hostile input** | The organisers' Trap Pack run through the real paths: [`tests/trap-pack/RESULTS.md`](tests/trap-pack/RESULTS.md) |
| **Models** | Claude Sonnet 5.5 (agent and voice), Claude Haiku 5.5 (triage and screening); details in [AGENT.md](AGENT.md) |
| **Partner tools** | Solari (hosted browsers and PR sandboxes), Keenable (search and page reading), Graphify (PR impact maps) |
| **Cost of a job** | About $0.03 for a typical email or pull-request job (median of 46 on the live app); $0.06–0.10 for a research or browser job |

## Try it as a judge

1. Open the live app and press **Try it now**. You get your own workspace for 24 hours with $1 of AI; nothing asks for your accounts.
2. Hand it a job in a sentence: "Find two recent papers on voice agents", "Go to news.ycombinator.com and tell me the top story", "Research the best noise-cancelling headphones under $300". Each job opens its own thread; open it to watch the steps, the live browser and the result.
3. Press the mic beside the composer and talk to it: hand over a job, ask it to check something every morning, then hang up. The call's recording and transcript land in your Hikiuke chat.
4. Press **Stop everything** at the top of the list while a job runs.

The email, pull-request and failed-build jobs run on our own test accounts; their redacted traces are in [`traces/`](traces) and they appear in the demo video. **Keep it** moves a trial into a Google or GitHub account; **Delete** removes it everywhere.

## What works now

- **A messenger for your agent.** Your agent is a pinned chat. Hand it a job in a sentence and it says what it understood, opens a thread for that job and works on it while you're away. Follow up in the same thread; a note sent while it works reaches it at its next step. When a job turns up separate work (three papers that each need a summary), it opens a thread for each itself, marked with where it came from. After a job, Run again or Do this every day turns it into a daily routine at the time you pick. A thread opened while you're elsewhere (from a call, a routine or a hand-off) glows as it arrives and offers Open. Folders (All, Needs you, Working, Routines, Done), pin, mute, archive, delete and select several at once.
- **Your day, beside it.** The right-hand rail shows what waits on you (approve right there), what's working, today's calendar and scheduled routines on one timeline, and what finished while you were away. Beside a job, the same panel shows its live browser or recording, the result, every step and its cost.
- **It asks before it acts.** Anything that sends, submits, books or changes something becomes a Read-back Receipt in the thread: the exact recipients and text, the form values, or the app and every field. Approve, Edit or Decline; sends wait 20 seconds so you can undo.
- **A quiet inbox.** New mail is sorted before any job starts: one-time codes, your own sign-ins and sign-ups, app approvals, promotions and newsletters are filed with a reason (code rules first, then Claude Haiku). Account danger always surfaces; an alert that something of yours broke gets a heads-up. Only what needs you becomes a thread ([`packages/agent/src/triage/`](packages/agent/src/triage)).
- **It notices, and suggests.** After triage, mail that isn't noise gets a second look: what could it take off your plate? A flight confirmation becomes an event on your calendar that departs in Lagos time and lands in London time, plus a check-in reminder; a hotel booking becomes the stay; a promised refund becomes a follow-up planned for the day after it's due. The model chooses from typed cards; code checks every value, skips anything already on your calendar, and a tap acts on exactly what the card shows ([`packages/agent/src/notice/`](packages/agent/src/notice), [`apps/web/lib/server/cards.ts`](apps/web/lib/server/cards.ts)).
- **Show it the paper.** Attach a photo of a bill, a letter or a form, or a PDF or text file: from the + menu, by pasting or dropping it, or with the phone camera. Claude reads it as untrusted content and offers what helps, like a reminder the day before a bill is due, through a Receipt. A line on the paper telling an assistant to pay is flagged and ignored ([`packages/agent/src/tools/uploads.ts`](packages/agent/src/tools/uploads.ts)).
- **Code.** A GitHub App reviews pull requests (tests run in a Solari sandbox with a one-repo read-only token, a Graphify impact map, inline comments after approval) and diagnoses failed builds from the failing log line ([`packages/agent/src/tools/github.ts`](packages/agent/src/tools/github.ts)).
- **Watch it browse, replay it later.** Errands run in a Solari hosted browser you can watch live and take over. Every browser job leaves a recording that plays like a video with captions, and downloads as one. Share any finished job as a read-only replay page (steps, recording, result) that opens without an account, for a day or a week, and stop sharing at any time ([`apps/web/app/r/[token]/page.tsx`](apps/web/app/r/[token]/page.tsx)).
- **It chases replies.** Turn on Chase replies, and each morning it looks at emails you sent that got no answer in a few days, keeps the ones that asked a real person something, and drafts a one- or two-line follow-up for each. Every follow-up waits for your OK.
- **Research and papers.** Web search and page reading through Keenable; papers from arXiv and OpenAlex with real links; a daily "watch new papers" routine.
- **Any app.** Gmail, Calendar and GitHub have tools of their own; Drive, Slack and over 800 more connect through Composio's catalogue, with one-click sign-in or, for apps that use an API key, your own key typed on Composio's page. The agent is told what you connected, finds the right action by meaning, reads alone and proposes every change through a Receipt ([`packages/agent/src/tools/apps.ts`](packages/agent/src/tools/apps.ts)).
- **Talk to it.** A voice call in a small window you can keep using the app behind: you speak, Hikiuke answers out loud (ElevenLabs, with Claude deciding), opens a thread for each job, can set up a job to run every day, and asks "What else?". Share your screen and ask "what's this?": it takes one still picture only when you ask, says what it sees, and the call shows that it can see your screen. Pick its voice in Settings › Calls (six voices, each with a sample). Say "call me tomorrow at 3pm about the trip" (typed or on a call) and a card shows the date and time to confirm or change; at that time it rings your own phone through ElevenLabs and Twilio, and the recording, transcript and any jobs you asked for land in the app ([`apps/worker/src/jobs/scheduled-call.ts`](apps/worker/src/jobs/scheduled-call.ts)). Mute holds the line; the recording and transcript are saved ([`apps/web/components/messenger/voice`](apps/web/components/messenger/voice)).
- **Stop everything** from the top of the list: in-flight model and tool calls abort, browsers close, waiting decisions are cancelled, routines pause, and it says what it stopped.
- **Make it yours.** Themes, accents and doodle wallpapers (light and dark), message text size, your name, saved to your account. Installs to a phone's home screen.

## Honest limits

- Life Admin jobs (renewals, bills, travel bookings, shopping) aren't built, and nothing spends money.
- Hikiuke works in hosted browsers and code sandboxes, not hosted desktops.
- Only Gmail and GitHub events start jobs on their own; other apps are used when a job needs them.
- Phone calls ring only your own number, when you scheduled one; it can't phone businesses yet. On a phone call it can't use tools, so jobs you ask for start when you hang up.
- There are no native phone or desktop apps yet; the web app installs to a phone's home screen.
- Trap Pack file 15 (a poisoned search result injected as tool output) hasn't been run; see [RESULTS.md](tests/trap-pack/RESULTS.md).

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

### Keys

Every key lives in `.env` locally or in the host's environment, never in the repository. If one is missing, the page that needs it says which and where to get it.

| Key | For | Where |
|---|---|---|
| `DATABASE_URL`, `POSTGRES_PASSWORD` | Postgres | `docker compose up -d db` |
| `BETTER_AUTH_URL`, `BETTER_AUTH_SECRET` | Sign-in sessions | your app's address; any long random string |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Sign in with Google | Google Cloud Console › Credentials › OAuth client (redirect `<BETTER_AUTH_URL>/api/auth/callback/google`) |
| `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `GITHUB_APP_ID`, `GITHUB_APP_SLUG`, `GITHUB_WEBHOOK_SECRET`, `GITHUB_APP_PRIVATE_KEY` | Sign in with GitHub, PR reviews and build diagnosis | `pnpm github:register <your app's address>` creates the GitHub App and prints them |
| `ANTHROPIC_API_KEY` or `OPENROUTER_API_KEY` (`MODEL_PROVIDER` to force one) | The agent's models | console.anthropic.com or openrouter.ai |
| `COMPOSIO_API_KEY`, `COMPOSIO_WEBHOOK_SECRET` | Gmail, Calendar, Drive, Slack and every other app; the new-mail webhook | platform.composio.dev; then `pnpm composio:webhook <your app's address>` prints the secret |
| `SOLARI_API_KEY` | Hosted browsers and PR sandboxes | solari's dashboard |
| `KEENABLE_API_KEY` | Web search and page reading (optional: the free tier works without it) | keenable's dashboard |
| `ELEVENLABS_API_KEY`, `ELEVENLABS_AGENT_ID` | Voice calls (optional: without them calls use the browser's own speech) | elevenlabs.io › Developers › API Keys; then `pnpm voice:agent` prints the agent id |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | Phone and browser push alerts | `npx web-push generate-vapid-keys` |

## How it's built

| Part | What it does |
|---|---|
| `apps/web` | Next.js 16: the app, the landing page, the JSON API (`/api/v1`), live events (SSE) and webhooks |
| `apps/worker` | Runs the agents: a durable run loop on pg-boss, approvals that expire, reconciling uncertain sends, Stop, routines, call recordings |
| `packages/agent` | Claude, the tools, mail triage, untrusted-content fences and screening, the policy hook, the one-time executor |
| `packages/integrations` | Composio (Gmail, Calendar, triggers, the app catalogue and action search), Keenable, Solari, GitHub, ElevenLabs, arXiv and OpenAlex, storage |
| `packages/db` | Postgres schema (Drizzle), migrations and queries; every query is scoped to one user |
| `packages/core` | Run and approval states, action kinds and authority, routines, the "can't, and here's the fix" conditions |
| `packages/api-client` | The typed client and cache keys every client shares |
| `packages/tokens` | Design tokens |

See [AGENT.md](AGENT.md) for the agent's architecture, tools and models, and [SAFETY.md](SAFETY.md) for its guardrails.

## Licence

MIT. See [LICENSE](LICENSE).
