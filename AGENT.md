# AGENT.md

Hikiuke's architecture, tools, permissions, track and models. It is kept current with each build stage, and anything not built yet is marked **planned**.

## Track

Open Track. One agent runtime does the jobs of every everyday track: Inbox & Calendar, Life Admin, Research & Study, Browser Agent and Developer Workflow.

## Architecture

```
triggers: Gmail webhook (Composio) · "Hand it over" · planned: PR webhook, schedule, new paper, voice
   → web: verify the signature, dedupe the delivery, record the run, enqueue it
   → worker: run.advance (pg-boss on Postgres, one active job per run, heartbeat)
        load the conversation → check Stop and the daily budget → Claude, a few steps at a time
        → every step appended to the audit trail, NOTIFY → live on every open screen (SSE)
        → consequential tool? policy in code → alone / ask / blocked
             ask: an approval bound to a hash of the exact values → Needs you
             approve (any device) → 20 s undo window → run.advance → policy re-checked →
             executor claims the approval, re-validates, sends once → done | not run | uncertain
        → missing information? ask_owner → a question in Needs you → the answer resumes the run
   Stop / Stop everything → flags + cancel waiting decisions + NOTIFY kill → in-flight model and
        tool calls abort → the run is marked Stopped with nothing pending
```

| Piece | Where | Status |
|---|---|---|
| Web app, JSON API (`/api/v1`), sign-in, per-user isolation | `apps/web` | built |
| Durable run engine with checkpoints, step budget and daily cost cap | `apps/worker/src/jobs/advance-run.ts` | built |
| Policy gate, approvals bound to values, executor, reconcile | `packages/core/src/policy.ts`, `packages/agent/src/actions/` | built |
| Untrusted-content fences, instruction screen (long text in parts), canary scan | `packages/agent/src/untrusted.ts`, `inspect.ts` | built |
| Hidden page text (comments, hidden elements, attributes, base64) screened with the page | `packages/integrations/src/page-markup.ts`, `public-page.ts` | built |
| One site guard for every tool that opens a page (canaries, taint) | `packages/agent/src/tools/site-guard.ts` | built |
| Stop and Stop everything with in-flight abort | `packages/db/src/queries/stop.ts`, `apps/worker/src/kill-switch.ts` | built |
| Live run timeline (SSE from Postgres LISTEN/NOTIFY) | `apps/web/app/api/v1/events`, `components/runs` | built |
| Redacted trace export (`pnpm traces:pull`) | `apps/web/app/api/v1/runs/[runId]/trace` | built |
| Gmail connection and "Look after new mail" routine | `apps/web/app/api/v1/connections`, `api/webhooks/composio` | built |
| Calendar (free time, approved adds and moves), Web Push alerts that open the exact decision | `packages/agent/src/tools/calendar.ts`, `apps/worker/src/notify.ts` | built |
| Hosted browser (Solari) with live view, take over, recordings that play and download | `apps/worker/src/browser`, `components/runs/recording-player.tsx` | built |
| Developer jobs: PR review in a sandbox with Graphify, failed-build diagnosis | `packages/agent/src/tools/github.ts`, `packages/integrations/src/pr-sandbox.ts` | built |
| The messenger: threads per job, channels per routine, follow-ups and notes to a working job | `packages/db/src/queries/threads.ts`, `apps/web/app/api/v1/threads`, `components/messenger` | built |
| Mail triage before any run: code rules, then Haiku; filed mail never becomes a job | `packages/agent/src/triage/` | built |
| Any Composio app: read-only actions alone, every change through a Receipt | `packages/agent/src/tools/apps.ts`, `actions/app-action.ts` | built |
| Voice call: hand over jobs by speaking (two tools only, never approvals) | `packages/agent/src/voice.ts`, `components/messenger/voice` | built (browser speech; ElevenLabs next) |
| Try it now: anonymous workspaces, keep (moves every row), delete everywhere, hourly expiry | `apps/web/lib/auth.ts`, `packages/db/src/queries/account.ts`, `apps/worker/src/jobs/expire-trials.ts` | built |
| Life Admin (Treg fares and prices), paper watch, phone and desktop apps, outbound calls | | planned |

## Models

| Job | Model | Why |
|---|---|---|
| The agent loop | Claude Sonnet 5.5 | Strong tool use at a sensible price for long unattended runs |
| Screening external content for hidden instructions | Claude Haiku 5.5 | A separate model with structured output and no tools: it can only report, never act |
| Hard reasoning (long briefs, code review) | Claude Opus 5.5 | planned |

The provider is either the Anthropic API (`ANTHROPIC_API_KEY`) or OpenRouter (`OPENROUTER_API_KEY`). `MODEL_PROVIDER` forces one. The model ids are in [`packages/agent/src/model.ts`](packages/agent/src/model.ts). Every step's cost is recorded: OpenRouter's billed cost when it reports one, otherwise Anthropic's list prices.

## Tools and permissions

| Tool | Read / write | Default authority | Scope | Cost per call |
|---|---|---|---|---|
| `web_search` (Keenable) | read | alone | public web | Keenable search plus one Haiku screen |
| `read_page` (Keenable) | read | alone | the one URL given; refused if it carries a canary, or is a new site after the run was flagged | Keenable fetch, a direct fetch of the page's HTML (public addresses, ports 80/443 only) for the hidden-text check, and one Haiku screen per 16,000 characters |
| `gmail_search` | read | alone | the owner's connected mailbox, metadata only | one Composio call plus one Haiku screen |
| `gmail_read_thread` | read | alone | one thread | one Composio call plus one Haiku screen |
| `send_email_reply` | **write** | **ask first** | a reply inside an existing thread, only to its participants or allowed recipients | one Composio call; runs only after approval |
| `ask_owner` | none | alone | asks the owner a question in Needs you | free |
| `apps_actions` | read | alone | lists what one connected app can do, with each action marked read, change or destructive | one Composio catalogue call (cached a day) |
| `apps_read` | read | alone | runs an action Composio marks read-only, in one connected app; output screened as untrusted | one Composio call plus one Haiku screen |
| `apps_do` | **write** | **always asks** (locked floor) | any other action in a connected app; the Receipt shows the app, the action and every value | one Composio call after approval; never retried blindly |
| voice `create_job` / `get_status` | none | alone | a call can only open a job (its own thread, normal approvals) or report status | one model turn |

Gmail access goes through Composio's managed OAuth, and the owner connects it on Google's own consent screen. Hikiuke never sees a Google password or token.
