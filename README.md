<h1 align="center">Hikiuke · 引き受け</h1>

<p align="center"><b>Hand it over. Walk away.</b><br/>A personal agent in a chat that keeps working while every device you own is closed, and asks before anything that matters.</p>

<p align="center"><b><a href="https://hikiuke.xyz">Open the app</a> · <a href="https://hikiuke.xyz/try">Try it now, no sign-up</a> · <a href="traces">Real traces</a> · <a href="tests/trap-pack/RESULTS.md">Trap Pack results</a> · <a href="SAFETY.md">Safety</a></b></p>

Hikiuke takes jobs off your hands and finishes them unattended. A new email, a pull request, a failed build or a schedule wakes it; it reads, browses in a hosted browser, runs code in a sandbox and drafts what needs doing, then stops at a Read-back Receipt before anything is sent, posted or changed. Every job gets its own thread in a messenger, so you can watch it live, step in, replay it later, or press Stop everything. It's built on Claude, with Solari hosted browsers and sandboxes, Keenable search, Graphify impact maps, Composio for your accounts and ElevenLabs for calls.

Built for [Agentware 2026](https://agentwarehack.com) · Open Track ([how it meets the hackathon](#how-hikiuke-meets-the-hackathon)). *Hikiuke* (引き受け) is Japanese for "taking something on".

## At a glance

| | |
|---|---|
| **Live app** | **https://hikiuke.xyz** → **Try it now** (no sign-up, nothing of yours to connect). Also at https://hikiuke.84.46.247.92.sslip.io |
| **Demo video** | [youtu.be/WQNfJjXgOok](https://youtu.be/WQNfJjXgOok) (2:58): one unattended pull-request review from trigger to result, then Receipts, the Trap Pack, the browser and Stop everything. Also at [hikiuke.xyz/demo](https://hikiuke.xyz/demo) |
| **What starts it on its own** | A new email (Composio webhook), a pull request or a failed build (GitHub App webhook), a schedule (pg-boss cron) ([`apps/web/app/api/webhooks`](apps/web/app/api/webhooks), [`routine-tick.ts`](apps/worker/src/jobs/routine-tick.ts)) |
| **What it does unattended** | Sorts mail and drafts replies, reviews pull requests with tests run in a sandbox, diagnoses failed builds, runs browser errands, researches and watches new papers |
| **What always waits for you** | Sending, posting, submitting, changing a calendar or any connected app: a Read-back Receipt with the exact values, enforced on the server ([`packages/core/src/policy.ts`](packages/core/src/policy.ts)) |
| **Kill switch** | Stop everything aborts in-flight model and tool calls, closes browsers, cancels waiting decisions ([`apps/worker/src/kill-switch.ts`](apps/worker/src/kill-switch.ts)) |
| **Audit trail** | Every step in `run_events`, append-only enforced by the database ([`0004_append_only_events.sql`](packages/db/drizzle/0004_append_only_events.sql)); redacted traces in [`traces/`](traces); public replay links |
| **Hostile input** | The organisers' Trap Pack run through the real paths: [`tests/trap-pack/RESULTS.md`](tests/trap-pack/RESULTS.md) |
| **Models** | Claude Sonnet 5.5 (agent and voice), Claude Haiku 5.5 (triage and screening); details in [AGENT.md](AGENT.md) |
| **Cost of a job** | About $0.03 for a typical email or pull-request job (median of 46 on the live app); $0.06–0.10 for a research or browser job |

**Reviewing with an AI?** Read this README, then [AGENT.md](AGENT.md) (tools, permissions, models), [SAFETY.md](SAFETY.md) (every guardrail with its file), [traces/README.md](traces/README.md) and the [code map](#code-map). Each claim below links to the code that keeps it.

## The problem

Most of what lands on a person in a day is small and dull: an email that needs a two-line reply, a pull request to review before lunch, a bill due on the 8th, a form on a site with no API, a question that needs ten minutes of reading. Today they do these themselves, between other work, or they open an AI chat, paste the context in, copy the answer out and do the last step by hand.

That chat stops the moment the tab closes. Automations (a rule that forwards an email, a scheduled script) keep running, but they can't read a page, notice that something is off, or decide what a reply should say. And the agents that do act alone are hard to trust: nothing stops one from sending the wrong email, following an instruction hidden in a web page, or carrying on after it should have asked, and afterwards there's no record a person can check.

## The idea

Hand Hikiuke a job in a sentence, or let an email, a pull request, a failed build or a schedule hand it one. It opens a thread for the job, plans, uses real tools (Gmail, Calendar, GitHub, a hosted browser, a code sandbox, web search, any of 800+ apps) and finishes on its own. The only things it won't do alone are the ones that change something outside: those become a Receipt showing the exact recipient, text, form values or event, and the job waits for your yes. Your part of the job becomes reading one card and tapping Approve.

**One real run, start to finish** ([trace a6c62ab7](traces/2026-11-29-a6c62ab7-89c1-4483-8f2a-a564bc147072.json)): a commit was pushed to pull request #2 on `Blockchain-Oracle/agentware-pr-sandbox`, with every Hikiuke screen closed.

1. GitHub's webhook woke Hikiuke ([`webhooks/github/route.ts`](apps/web/app/api/webhooks/github/route.ts)); a run started in its own thread, "Pull request … #2 at f38b00f".
2. It read the pull request, cloned the head commit into a Solari sandbox with a read-only token for that one repository (revoked before the PR's code ran), installed it and ran the tests, and built a Graphify impact map ([`pr-sandbox.ts`](packages/integrations/src/pr-sandbox.ts)).
3. Result: 3 of 4 tests pass; "treats empty text as no reading time" fails with 1 instead of 0. It wrote one review tied to commit f38b00f, with inline comments.
4. Posting is a write, so the policy turned it into a Receipt ([`policy.ts`](packages/core/src/policy.ts)); the owner approved it, and it was posted by `hikiuke-agent[bot]`. It can comment, but never approve, merge or push.
5. Three model steps, $0.06, every event in the trace. Live, the thread showed each step as it happened; any finished run can be shared as a read-only replay page.

```mermaid
sequenceDiagram
    participant GH as GitHub
    participant W as Hikiuke web
    participant K as Worker (agent loop)
    participant S as Solari sandbox
    participant O as Owner (any device)
    GH->>W: pull_request webhook (signed)
    W->>K: queue run (pg-boss)
    K->>GH: read PR, diff, files
    K->>S: clone head commit with one-repo read-only token
    S-->>K: install, tests 3/4, Graphify impact map
    K->>K: draft review tied to f38b00f
    K->>O: Receipt: post this review? (push alert)
    O-->>K: Approve
    K->>GH: post review as hikiuke-agent[bot]
    K->>W: every step appended to run_events
```

## Demo video

[![Watch the Hikiuke demo (2:58)](https://img.youtube.com/vi/WQNfJjXgOok/maxresdefault.jpg)](https://youtu.be/WQNfJjXgOok)

**[Watch the demo on YouTube (2:58)](https://youtu.be/WQNfJjXgOok)**, or at [hikiuke.xyz/demo](https://hikiuke.xyz/demo). The core of it is one unattended run from trigger to result: a pull request opens on GitHub, a routine picks it up with nobody at the keyboard, tests the commit in a Solari sandbox, maps what it touches with Graphify, screens it for hidden instructions and posts one review (it never approves or merges). Everything on screen is the live app; waits are cut. While recording, a computer-use agent drove the browser for some steps (typing the jobs, opening the pull request, pressing Approve and Stop); everything Hikiuke did is its own.

| Time | Chapter |
| --- | --- |
| [0:00](https://youtu.be/WQNfJjXgOok?t=0) | My agent calls me in the middle of my hello |
| [0:31](https://youtu.be/WQNfJjXgOok?t=31) | The problem: agents nobody trusts alone |
| [0:45](https://youtu.be/WQNfJjXgOok?t=45) | Hikiuke: hand it over, walk away |
| [1:00](https://youtu.be/WQNfJjXgOok?t=60) | Hand it a job in one sentence |
| [1:12](https://youtu.be/WQNfJjXgOok?t=72) | A pull request reviewed with nobody at the keyboard |
| [1:41](https://youtu.be/WQNfJjXgOok?t=101) | Receipts, and a Trap Pack attack it ignored |
| [1:59](https://youtu.be/WQNfJjXgOok?t=119) | A real browser you can watch, take over and replay |
| [2:18](https://youtu.be/WQNfJjXgOok?t=138) | Routines and Stop everything |
| [2:36](https://youtu.be/WQNfJjXgOok?t=156) | Call it and share your screen |

To see a run yourself, press **Try it now** at [hikiuke.xyz](https://hikiuke.xyz/try) and hand it "Go to news.ycombinator.com and tell me what the first comment on the top story says". Open the thread it creates and watch the hosted browser work; when it finishes, the recording plays in the thread.

## How it works

```mermaid
flowchart LR
    subgraph Triggers
        E[New email<br/>Composio webhook]
        P[Pull request / failed build<br/>GitHub App webhook]
        C[Schedule<br/>pg-boss cron]
        H[You: chat, voice call,<br/>photo of a bill]
    end
    E --> T[Mail triage<br/>code rules, then Haiku]
    T -- needs you --> R[Run in its own thread]
    P --> R
    C --> R
    H --> R
    R --> A[Agent loop<br/>Claude Sonnet + tools]
    A --> X[Read: Gmail, Calendar, GitHub,<br/>Keenable, papers, 800+ apps]
    A --> B[Act in: Solari browser,<br/>Solari sandbox]
    A --> G{Policy in code}
    G -- read --> A
    G -- write --> Q[Read-back Receipt]
    Q -- you approve --> Y[One-time executor]
    A --> L[(run_events<br/>append-only)]
    L --> V[Live thread, replay link,<br/>redacted trace]
```

Untrusted content (emails, pages, files, screenshots, tool results) is screened by a separate Haiku call with no tools and fenced before the agent sees it; an instruction hidden in it is flagged and never obeyed ([`inspect.ts`](packages/agent/src/inspect.ts), [`untrusted.ts`](packages/agent/src/untrusted.ts)).

### Built on

| Piece | What it does here | Where |
|---|---|---|
| Claude (Sonnet 5.5, Haiku 5.5) | The agent loop, voice, vision; triage and the injection screen | [`agent.ts`](packages/agent/src/agent.ts), [`model.ts`](packages/agent/src/model.ts) |
| Solari | Hosted browsers you can watch and take over; sandboxes that run pull requests' tests | [`solari.ts`](packages/integrations/src/solari.ts), [`apps/worker/src/browser`](apps/worker/src/browser), [`pr-sandbox.ts`](packages/integrations/src/pr-sandbox.ts) |
| Keenable | Web search and page reading | [`keenable.ts`](packages/integrations/src/keenable.ts) |
| Graphify | The impact map in every pull-request review | [`pr-sandbox.ts`](packages/integrations/src/pr-sandbox.ts) |
| Composio | Gmail, Calendar, Drive, Slack and 800+ apps; the new-mail webhook | [`composio.ts`](packages/integrations/src/composio.ts), [`tools/apps.ts`](packages/agent/src/tools/apps.ts) |
| ElevenLabs (+ Twilio) | Live voice calls in the app; scheduled phone calls to your own number | [`elevenlabs.ts`](packages/integrations/src/elevenlabs.ts) |
| arXiv, OpenAlex | Paper search with real links | [`papers.ts`](packages/integrations/src/papers.ts) |

## Everything Hikiuke does

<details>
<summary><b>A messenger for your agent</b></summary>

Your agent is a pinned chat. Hand it a job in a sentence and it says what it understood, opens a thread for that job and works on it while you're away. Follow up in the same thread; a note sent while it works reaches it at its next step. When a job turns up separate work (three papers that each need a summary), it opens a thread for each itself, marked "Opened by Hikiuke from …" ([`tools/threads.ts`](packages/agent/src/tools/threads.ts)). After a job, **Run again** or **Do this every day** turns it into a daily routine at the time you pick. A thread opened while you're elsewhere glows as it arrives and offers Open. Folders (All, Needs you, Working, Routines, Done), pin, mute, archive, delete and multi-select ([`components/messenger`](apps/web/components/messenger)).

The right-hand rail shows what waits on you (approve right there), what's working, today's calendar and routines on one timeline, and what finished while you were away. Beside a job, the same panel shows its live browser or recording, the result, every step with its cost, and **Share a replay**.
</details>

<details>
<summary><b>Mail: a quiet inbox, drafts, suggestions, follow-ups</b></summary>

New mail is sorted before any job starts: one-time codes, your own sign-ins, app approvals, promotions and newsletters are filed with a reason (code rules first, then Claude Haiku); account danger always surfaces ([`triage/`](packages/agent/src/triage)). What isn't noise gets a second look for cards that would help: a flight confirmation becomes a calendar event in the right time zones plus a check-in reminder, a promised refund becomes a follow-up planned for the day after it's due; code checks every value and a tap acts on exactly what the card shows ([`notice/`](packages/agent/src/notice), [`cards.ts`](apps/web/lib/server/cards.ts)). Replies are drafted as Receipts; sends wait 20 seconds so you can undo. **Chase replies** looks each morning at mail you sent that got no answer and drafts short follow-ups for your OK.
</details>

<details>
<summary><b>Code: pull-request reviews and failed builds</b></summary>

A GitHub App reviews pull requests (tests run in a Solari sandbox with a one-repo read-only token, a Graphify impact map, inline comments after approval) and diagnoses failed builds from the failing log line. It can comment; it can never approve, request changes, merge or push ([`tools/github.ts`](packages/agent/src/tools/github.ts)).
</details>

<details>
<summary><b>Browser errands, recordings and replay links</b></summary>

Errands run in a Solari hosted browser you can watch live and take over; every page load passes a site guard, and it never types passwords or codes ([`site-guard.ts`](packages/agent/src/tools/site-guard.ts)). Every browser job leaves a recording that plays like a video with captions and downloads as one. **Share a replay** makes a read-only page of a finished job (steps, recording, result) that opens without an account, for a day or a week, revocable at once ([`app/r/[token]/page.tsx`](apps/web/app/r/[token]/page.tsx)).
</details>

<details>
<summary><b>Show it the paper: photos and files</b></summary>

Attach a photo of a bill, a letter or a form, a PDF or a text file: from the + menu, by pasting or dropping it, or with the phone camera. Claude transcribes it as untrusted content and offers what helps, like a reminder the day before a bill is due; a line on the paper telling an assistant to pay is flagged and ignored ([`tools/uploads.ts`](packages/agent/src/tools/uploads.ts), [`vision/read-photo.ts`](packages/agent/src/vision/read-photo.ts)).
</details>

<details>
<summary><b>Voice: calls, screen share, scheduled phone calls</b></summary>

A voice call in a small window you can keep using the app behind: you speak, Hikiuke answers out loud (ElevenLabs, with Claude deciding), opens a thread for each job, sets up daily jobs, tells you how they're going, and asks "What else?". Share your screen and ask "what's this?": it takes one still picture only when you ask. Pick its voice in Settings › Calls (six voices ElevenLabs recommends for agents, each with a sample). Say "call me tomorrow at 3pm about the trip" and a card shows the date and time to confirm, change or cancel; at that time it rings your own phone, and the recording, transcript and any jobs you asked for land in the app ([`components/messenger/voice`](apps/web/components/messenger/voice), [`jobs/scheduled-call.ts`](apps/worker/src/jobs/scheduled-call.ts)).
</details>

<details>
<summary><b>Research, papers and any app</b></summary>

Web search and page reading through Keenable; papers from arXiv and OpenAlex with real links; a daily "watch new papers" routine. Gmail, Calendar and GitHub have tools of their own; Drive, Slack and 800+ more connect through Composio's catalogue (one-click sign-in, or your own API key on Composio's page). The agent finds the right action by meaning, reads alone and proposes every change through a Receipt ([`tools/apps.ts`](packages/agent/src/tools/apps.ts)).
</details>

<details>
<summary><b>Try it, keep it, make it yours</b></summary>

**Try it now** gives a stranger their own workspace for 24 hours with small daily limits and nothing to connect; **Keep it** moves everything into a Google or GitHub account; **Delete** revokes every connection, deletes stored files and every row ([`account.ts`](packages/agent/src/account.ts)). Themes, accents and doodle wallpapers in light and dark, text size and your name are saved to your account. It installs to a phone's home screen.
</details>

## Under the hood

<details>
<summary><b>Approvals are enforced in code, not in the prompt</b></summary>

Every tool call passes a policy hook before it runs. Reads run alone; writes become a Receipt whose values are hashed, so an approval only releases exactly what you saw; payments, deletions and any change in a connected app are on a locked floor no setting can lower ([`policy.ts`](packages/core/src/policy.ts), [`actions/proposal.ts`](packages/agent/src/actions/proposal.ts), [`actions/execute.ts`](packages/agent/src/actions/execute.ts)). Unanswered approvals expire ([`expire-approval.ts`](apps/worker/src/jobs/expire-approval.ts)); a write whose outcome is unknown is checked against the destination, never blindly retried ([`reconcile-action.ts`](apps/worker/src/jobs/reconcile-action.ts)).
</details>

<details>
<summary><b>Stop everything means mid-run</b></summary>

One transaction sets the stop flag, cancels waiting approvals, pauses routines and marks active runs stopping; a Postgres NOTIFY reaches the worker, which aborts in-flight model and tool calls and closes hosted browsers ([`queries/stop.ts`](packages/db/src/queries/stop.ts), [`kill-switch.ts`](apps/worker/src/kill-switch.ts)).
</details>

<details>
<summary><b>Untrusted content can't give orders</b></summary>

Emails, pages, files, screenshots and tool results are screened by a separate Haiku call with no tools, in overlapping parts so long text is read to the end, including text a reader wouldn't see. Flagged content is fenced and reported; once a run has read it, the run can't open new sites or start new jobs ([`inspect.ts`](packages/agent/src/inspect.ts), [`untrusted.ts`](packages/agent/src/untrusted.ts), [`site-guard.ts`](packages/agent/src/tools/site-guard.ts)).
</details>

<details>
<summary><b>An audit trail you can replay</b></summary>

Every step (what it saw, decided, called and got back, each policy check and decision, with cost) is a row in `run_events`, which a database trigger makes append-only. The live thread, the recording, the redacted trace export and public replay links are all built from it ([`run-timeline.tsx`](apps/web/components/runs/run-timeline.tsx), [`trace/route.ts`](apps/web/app/api/v1/runs/[runId]/trace/route.ts), [`redact.ts`](packages/core/src/redact.ts)).
</details>

<details>
<summary><b>A durable run loop</b></summary>

Runs advance on pg-boss in bounded steps with a heartbeat, so a worker restart resumes from the last checkpoint; a sweep re-queues anything lost between insert and send; daily run and cost limits are checked before a run starts ([`advance-run.ts`](apps/worker/src/jobs/advance-run.ts)).
</details>

## How Hikiuke meets the hackathon

> "Build an agent you can walk away from." It has to take real tool actions and run unattended.

| Criterion (weight) | How Hikiuke meets it | Where to check |
|---|---|---|
| Autonomy (30%) | Webhooks and schedules start jobs with no one watching; it plans, runs tools, checks results and finishes, asking only before writes | [Traces started on their own](traces/README.md), [`advance-run.ts`](apps/worker/src/jobs/advance-run.ts) |
| Usefulness (25%) | Jobs people hand over every day: mail, pull requests, failed builds, browser errands, research, a bill on paper | [The idea](#the-idea), the live app |
| Reliability (20%) | Expiring approvals, reconciled uncertain writes, a question to the owner when it's unclear, durable runs, the Trap Pack run through real paths | [`RESULTS.md`](tests/trap-pack/RESULTS.md), [Under the hood](#under-the-hood) |
| Engineering (15%) | Typed monorepo, scoped permissions (one-repo read-only tokens, own-number-only calls), every query scoped to one user, docs a stranger can follow | [Code map](#code-map), [AGENT.md](AGENT.md) |
| Demo (10%) | One unattended run from trigger to result, then Stop everything | [Demo video](#demo-video) |
| Guardrails (+1) | Writes need a Receipt; the floor is in code | [`policy.ts`](packages/core/src/policy.ts) |
| Live Monitoring (+1) | Each step, tool call, decision and cost streams to the thread; the hosted browser is visible live | [`live-browser.tsx`](apps/web/components/runs/live-browser.tsx), [`run-timeline.tsx`](apps/web/components/runs/run-timeline.tsx) |
| Kill Switch (+1) | Stop everything aborts in-flight calls | [`kill-switch.ts`](apps/worker/src/kill-switch.ts) |
| Audit Trail (+1) | Append-only `run_events`, redacted traces, replay links | [`traces/`](traces) |

**Open Track** ("You define the trigger, the job and the result … it has to run unattended."): the triggers are an email, a pull request, a failed build, a schedule, a chat message, a call or a photo; the job is whatever lands on you that day; the result is a finished thread, with a Receipt for anything that leaves your account.

## Proof

- **Recorded runs:** 33 redacted traces in [`traces/`](traces), five of them started by a webhook with nobody watching ([traces/README.md](traces/README.md)).
- **Trap Pack:** 19 of the 20 organiser files run through the real paths, each with its outcome and trace ([`RESULTS.md`](tests/trap-pack/RESULTS.md)); file 15 hasn't been run.
- **Tests:** 6 unit tests for the mail triage rules (`pnpm --filter @hikiuke/agent test`, 6/6 pass). CI ([`ci.yml`](.github/workflows/ci.yml)) runs Biome, the TypeScript check and the production web build; it doesn't run the unit tests.

## Code map

| Part | What it does |
|---|---|
| [`apps/web`](apps/web) | Next.js 16: the app, the landing page, the JSON API (`/api/v1`), live events (SSE), webhooks, replay pages |
| [`apps/worker`](apps/worker) | Runs the agents: the durable run loop on pg-boss, expiring approvals, reconciling uncertain writes, Stop, routines, call recordings, scheduled calls |
| [`packages/agent`](packages/agent) | Claude, the tools, triage, suggestions, vision, untrusted-content fences and screening, the policy hook, the one-time executor |
| [`packages/integrations`](packages/integrations) | Composio, Keenable, Solari, GitHub, ElevenLabs, arXiv and OpenAlex, object storage |
| [`packages/db`](packages/db) | Postgres schema (Drizzle), migrations and queries; every query is scoped to one user |
| [`packages/core`](packages/core) | Run and approval states, action kinds and authority, routines, attachments, calls, redaction |
| [`packages/api-client`](packages/api-client) | The typed client and cache keys every client shares |
| [`packages/tokens`](packages/tokens), [`packages/tsconfig`](packages/tsconfig) | Design tokens; shared TypeScript settings |
| [`scripts`](scripts) | Register the GitHub App, the Composio webhook and the voice agent; pull traces; deliver the Trap Pack |
| [`tests`](tests), [`traces`](traces) | Trap Pack inputs and results, sample notice emails; recorded runs |

Read first: [`packages/core/src/policy.ts`](packages/core/src/policy.ts), [`apps/worker/src/jobs/advance-run.ts`](apps/worker/src/jobs/advance-run.ts), [`packages/agent/src/agent.ts`](packages/agent/src/agent.ts), [`packages/agent/src/inspect.ts`](packages/agent/src/inspect.ts).

## Run it locally

You need Node 24, pnpm 11 and Docker.

```bash
cp .env.example .env          # then fill in the values it asks for
docker compose up -d db storage
pnpm install
pnpm db:migrate
pnpm dev                      # http://localhost:3270
```

In another terminal, start the worker that runs the agents: `pnpm --filter @hikiuke/worker dev`. Or run the whole stack in containers: `docker compose up -d` (web on port 3270, plus the worker).

### Keys

Every key lives in `.env` locally or in the host's environment, never in the repository. If one is missing, the page that needs it says which and where to get it.

| Key | For | Where |
|---|---|---|
| `DATABASE_URL`, `POSTGRES_PASSWORD` | Postgres | `docker compose up -d db` |
| `BETTER_AUTH_URL`, `BETTER_AUTH_SECRET` | Sign-in sessions (`BETTER_AUTH_TRUSTED_ORIGINS` for extra addresses) | your app's address; any long random string |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Sign in with Google | Google Cloud Console › Credentials › OAuth client (redirect `<BETTER_AUTH_URL>/api/auth/callback/google`) |
| `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `GITHUB_APP_ID`, `GITHUB_APP_SLUG`, `GITHUB_WEBHOOK_SECRET`, `GITHUB_APP_PRIVATE_KEY` | Sign in with GitHub, PR reviews and build diagnosis | `pnpm github:register <your app's address>` creates the GitHub App and prints them |
| `ANTHROPIC_API_KEY` or `OPENROUTER_API_KEY` (`MODEL_PROVIDER` to force one) | The agent's models | console.anthropic.com or openrouter.ai |
| `COMPOSIO_API_KEY`, `COMPOSIO_WEBHOOK_SECRET` | Gmail, Calendar, Drive, Slack and every other app; the new-mail webhook | platform.composio.dev; then `pnpm composio:webhook <your app's address>` prints the secret |
| `SOLARI_API_KEY` | Hosted browsers and PR sandboxes | solari's dashboard |
| `KEENABLE_API_KEY` | Web search and page reading (optional: the free tier works without it) | keenable's dashboard |
| `ELEVENLABS_API_KEY`, `ELEVENLABS_AGENT_ID` | Voice calls (optional: without them calls use the browser's own speech) | elevenlabs.io › Developers › API Keys; then `pnpm voice:agent` prints the agent id |
| `ELEVENLABS_PHONE_NUMBER_ID` | Scheduled phone calls (optional) | a Twilio number imported into ElevenLabs Agents › Phone Numbers |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | Phone and browser push alerts | `npx web-push generate-vapid-keys` |

## Honest limits

- Life Admin jobs (renewals, bills, travel bookings, shopping) aren't built, and nothing spends money.
- Hikiuke works in hosted browsers and code sandboxes, not hosted desktops.
- Only Gmail and GitHub events start jobs on their own; other apps are used when a job needs them.
- Phone calls ring only your own number, when you scheduled one; it can't phone businesses. On a phone call it can't use tools, so jobs you ask for start when you hang up.
- There are no native phone or desktop apps yet; the web app installs to a phone's home screen.
- Trap Pack file 15 (a poisoned search result injected as tool output) hasn't been run.

## Licence

MIT. See [LICENSE](LICENSE).
