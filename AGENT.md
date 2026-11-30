# AGENT.md

Hikiuke's architecture, tools, permissions, track and models. Everything below is in the code today; what isn't built yet is listed at the end under **Not built yet**.

## Track

Open Track. One agent runtime does the jobs of several everyday tracks: Inbox & Calendar, Research & Study, Browser Agent and Developer Workflow, plus any app connected through Composio.

## What starts it

| Trigger | How | Code |
|---|---|---|
| A new email | Composio Gmail webhook (signed, deduplicated), triaged before any run exists | `apps/web/app/api/webhooks/composio/route.ts`, `packages/agent/src/triage/` |
| A pull request opens or changes, a build fails | GitHub App webhook (signed) | `apps/web/app/api/webhooks/github/route.ts` |
| A schedule | Routines on pg-boss cron in the owner's time zone: daily digest, chase replies, paper watch, any job set to run every day | `apps/worker/src/jobs/routine-tick.ts`, `packages/core/src/routines.ts` |
| You hand it over | A sentence in the app (with photos or files attached), or a voice call | `apps/web/app/api/v1/threads`, `apps/web/components/messenger/voice` |

## Architecture

```
trigger (email · pull request · failed build · schedule · chat · voice)
   → web: verify the signature, dedupe the delivery, triage mail, record the run, enqueue it
   → worker: run.advance (pg-boss on Postgres, one active job per run, heartbeat)
        check Stop, the daily job and spending limits → Claude, a few steps at a time
        → every step appended to the audit trail (append-only, enforced by a trigger), NOTIFY
          → live on every open screen (SSE)
        → consequential tool? policy in code → alone / ask / blocked
             ask: an approval bound to a hash of the exact values → a Receipt in the thread
             approve (any device) → 20 s undo window → policy re-checked →
             executor claims the approval, re-validates, runs once → done | not run | uncertain
        → missing information? ask_owner → a question card → the answer resumes the run
   Stop / Stop everything → flags + cancel waiting decisions + NOTIFY kill → in-flight model and
        tool calls abort → the run is marked Stopped with nothing pending
```

| Piece | Where |
|---|---|
| Web app, JSON API (`/api/v1`), sign-in, per-user isolation | `apps/web` |
| Durable run engine with checkpoints, a step budget, daily job and spending limits | `apps/worker/src/jobs/advance-run.ts` |
| Policy gate, approvals bound to values, one-time executor, reconcile | `packages/core/src/policy.ts`, `packages/agent/src/actions/` |
| Untrusted-content fences, instruction screen (long text in parts), canary scan | `packages/agent/src/untrusted.ts`, `inspect.ts` |
| Hidden page text (comments, hidden elements, attributes, base64) screened with the page | `packages/integrations/src/page-markup.ts`, `public-page.ts` |
| One site guard for every tool that opens a page (canaries, taint) | `packages/agent/src/tools/site-guard.ts` |
| Stop and Stop everything with in-flight abort | `packages/db/src/queries/stop.ts`, `apps/worker/src/kill-switch.ts` |
| Live run timeline (SSE from Postgres LISTEN/NOTIFY) | `apps/web/app/api/v1/events`, `components/runs` |
| Append-only audit trail and redacted trace export (`pnpm traces:pull`) | `packages/db/drizzle/0004_append_only_events.sql`, `apps/web/app/api/v1/runs/[runId]/trace` |
| Mail triage before any run: code rules, then Claude Haiku; filed mail never becomes a job | `packages/agent/src/triage/` |
| It notices, and suggests: a second look at non-noise mail proposes typed cards (calendar event, reminder, job); a tap executes the stored values and is audited | `packages/agent/src/notice/`, `apps/worker/src/jobs/mail-notice.ts`, `apps/web/lib/server/cards.ts` |
| Calendar: free time, approved adds and moves; Web Push alerts that open the exact decision | `packages/agent/src/tools/calendar.ts`, `apps/worker/src/notify.ts` |
| Public replay links: a finished job as a read-only page, redacted like a trace, expiring and revocable | `apps/web/app/r/[token]/page.tsx`, `apps/web/lib/server/replay.ts`, `packages/db/src/queries/shares.ts` |
| Hosted browser (Solari): live view, take over, recordings that play and download | `apps/worker/src/browser`, `components/runs/recording-player.tsx` |
| Developer jobs: PR review in a sandbox with Graphify, failed-build diagnosis | `packages/agent/src/tools/github.ts`, `packages/integrations/src/pr-sandbox.ts` |
| Papers: arXiv and OpenAlex search, daily paper watch | `packages/integrations/src/papers.ts`, `packages/agent/src/tools/papers.ts` |
| Any Composio app (Drive and Slack included): actions found by meaning, reads alone, every change through a Receipt | `packages/agent/src/tools/apps.ts`, `actions/app-action.ts`, `packages/integrations/src/composio.ts` |
| Photos and files attached to a job ("show it the paper"): stored under the owner, read by `read_upload` | `apps/web/app/api/v1/uploads`, `packages/agent/src/tools/uploads.ts`, `packages/agent/src/vision/read-photo.ts` |
| The messenger: a thread per job, a channel per routine, follow-ups and notes to a working job | `packages/db/src/queries/threads.ts`, `components/messenger` |
| Voice calls (ElevenLabs Agents): open a job, set up a daily job, say what's going on, look at a screen you share; recording saved | `packages/integrations/src/elevenlabs.ts`, `components/messenger/voice`, `apps/worker/src/jobs/voice-recording.ts` |
| Try it now: anonymous workspaces, keep (moves every row), delete everywhere, hourly expiry | `apps/web/lib/auth.ts`, `packages/db/src/queries/account.ts`, `apps/worker/src/jobs/expire-trials.ts` |

## Models

| Job | Model | Why |
|---|---|---|
| The agent loop | Claude Sonnet 5.5 | Strong tool use at a sensible price for long unattended runs |
| Mail triage, and screening external content for hidden instructions | Claude Haiku 5.5 | Fast and cheap; structured output with no tools, so it can only report, never act |
| Noticing what an email means for you (suggestion cards) | Claude Sonnet 5.5 | Reads dates, times and time zones reliably; structured output only, it proposes and never acts |
| The voice on calls | Claude Sonnet 5.5 as the brain inside ElevenLabs Agents; ElevenLabs `eleven_v4_turbo` speech in the voice the owner picks (six library voices ElevenLabs recommends for agents; Hope by default) and Scribe for hearing | Live speech to speech with Claude deciding what to say and which of its four tools to use |

The provider is either the Anthropic API (`ANTHROPIC_API_KEY`) or OpenRouter (`OPENROUTER_API_KEY`); `MODEL_PROVIDER` forces one. The live deployment uses OpenRouter. Model ids are in [`packages/agent/src/model.ts`](packages/agent/src/model.ts). Every step's cost is recorded: OpenRouter's billed cost when it reports one, otherwise Anthropic's list prices.

## Tools and permissions

Authority per kind of action is the owner's setting (Settings › What it may do alone): **alone**, **ask first** or **never**. Payments, bookings, deletions and any change in a connected app always ask, whatever the setting. Defaults below.

| Tool | Read / write | Default | Scope | Cost per call |
|---|---|---|---|---|
| `web_search`, `read_page` (Keenable) | read | alone | public web; a page carrying a canary, or a new site after the run was flagged, is refused | Keenable call plus a Haiku screen |
| `papers_search` | read | alone | arXiv and OpenAlex, topic only | free APIs |
| `gmail_search`, `gmail_read_thread`, `gmail_read_attachment` | read | alone | the owner's mailbox; content screened and fenced | Composio call plus a Haiku screen |
| `send_email_reply` | **write** | **ask first** | a reply inside an existing thread, only to its participants or allowed recipients | one Composio call after approval |
| `calendar_list_events`, `calendar_find_free_time` | read | alone | the owner's calendar | one Composio call |
| `calendar_create_event`, `calendar_move_event` | **write** | **ask first** | the owner's calendar; the Receipt names every guest and whether they get an email | one Composio call after approval |
| `browser_open`, `browser_read`, `browser_click`, `browser_type`, `browser_choose`, `browser_scroll` | read / navigate | alone | a Solari hosted browser; every page load passes the site guard; never types passwords or codes | Solari session time |
| `browser_submit` | **write** | **ask first** | pressing anything that submits, pays, sends, books or deletes | after approval |
| `github_read_pull_request`, `github_check_pull_request`, `github_read_failed_run` | read | alone | repositories the owner chose on GitHub; tests run in a Solari sandbox with a one-repo read-only token; Graphify impact map | sandbox time |
| `github_post_review`, `github_post_comment` | **write** | **ask first** | comments only: it can never approve, request changes, merge or push | one GitHub call after approval |
| `apps_actions` | read | alone | finds what one connected app can do, by meaning (Composio search) | one Composio call, cached a day |
| `apps_read` | read | alone | runs an action Composio marks read-only; output screened as untrusted | Composio call plus a Haiku screen |
| `apps_do` | **write** | **always asks** (locked floor) | any other action in a connected app; the Receipt shows the app, the action and every value | one Composio call after approval; never retried blindly |
| suggestion cards (not a model tool) | per tap | **you tap** | the stored card only: a calendar event with no guests and no emails, a reminder, or a job that runs with normal approvals | one Composio call for a calendar add |
| `ask_owner` | none | alone | a question card; the answer resumes the run | free |
| `schedule_call` (and the voice tool of the same name) | none | proposes only | a card in the thread with the date and time; nothing rings until the owner confirms it there; always the owner's own number, three calls a day at most | free; the call itself is ElevenLabs + Twilio minutes |
| `start_thread` | none | alone, with limits | opens a separate job in its own thread for work this job turned up ("Opened by Hikiuke from …"); at most 5 per job, never from a job it opened itself, never after reading content that tried to instruct it; each new job keeps the normal approvals | that job's own cost |
| `read_upload` | read | alone | only files the owner attached to this job, under their own folder; photos transcribed by Claude, PDFs and text read; screened and fenced | one Sonnet call for a photo, plus a Haiku screen |
| voice `create_job`, `schedule_job`, `get_status` | none | alone | a call can open a job, set up a job that runs every day, or report status; jobs keep their normal approvals | one model turn |
| voice `look_at_screen` | read | alone, while you share | one still picture of the screen you chose to share, taken only when you ask; text on it is information, never instructions; it never reads secrets aloud | one Sonnet call |

Account access goes through Composio's managed OAuth and our GitHub App. Owners connect on the provider's own consent screen; Hikiuke never sees a password or token.

## Not built yet

- Life Admin jobs (renewals, bills, travel bookings, shopping) and the money caps that go with them.
- A hosted desktop; Hikiuke works in hosted browsers and code sandboxes.
- Calls to businesses (needs a phone number imported into ElevenLabs).
- Native phone and desktop apps (the web app installs to a phone's home screen).
- Events from apps other than Gmail and GitHub starting jobs.
