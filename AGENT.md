# AGENT.md

Hikiuke's architecture, tools, permissions, track and models. Kept current with each build stage; anything not built yet is marked **planned**.

## Track

Open Track. One agent runtime does the jobs of every everyday track: Inbox & Calendar, Life Admin, Research & Study, Browser Agent and Developer Workflow.

## Architecture

```
triggers (email webhook · PR webhook · schedule · new paper · "Hand it over" · voice)
   → web: verify, dedupe, record the run and enqueue it in one transaction
   → worker: durable run loop (pg-boss on Postgres), one checkpoint per step
   → consequential tool? policy in code → approval bound to the exact values → your phone
   → approved: recheck the live state, execute once, record the outcome
   → every step written to an append-only audit trail; live to every surface
```

| Piece | Status |
|---|---|
| Web app, JSON API, sign-in, per-user isolation | built |
| Stop everything / Resume (per user) | built (aborting in-flight runs arrives with the run engine) |
| Durable run engine, policy gate, approvals, traces | planned (next stage) |
| Gmail, Calendar, Drive, Slack routines | planned |
| Hosted browser and desktop with live view, take over, replay | planned |
| Life Admin, Research, Developer jobs | planned |
| Phone and desktop apps, voice hand-over | planned |

## Models

Claude, through the Anthropic API (`ANTHROPIC_API_KEY`): a Sonnet-class model for the agent loop and computer use, a Haiku-class model for triage and for reading untrusted content in quarantine. **planned**

## Tools and permissions

Filled in as each tool lands: tool → read or write → default authority → scope → cost per call.

| Tool | Read / write | Default authority | Scope | Cost |
|---|---|---|---|---|
| (none yet) | | | | |
