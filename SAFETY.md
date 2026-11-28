# SAFETY.md

How Hikiuke keeps an agent you walk away from under control. Every item says whether it is built and where it lives in the code. Nothing here is a prompt instruction: the guardrails are enforced by the server.

## Kill switch: Stop everything

- **Built.** One action in every page header (and in the ⌘K menu), with one confirmation. It records the stop for your account and pauses every routine (`packages/db/src/queries/controls.ts`, `apps/web/components/shell/stop-everything.tsx`).
- While stopped, every page says so and offers Resume. Resume brings routines back; stopped runs stay stopped.
- Each account's stop is its own: stopping one account never touches another.
- **Planned (run engine):** the stop also aborts in-flight tool calls, releases hosted browsers and sandboxes, and reports a verified count ("Stopped. 0 actions pending.").

## Guardrails

- **Planned.** Consequential actions (send, pay, book, push, post, delete) go through one policy gate in code: do it alone / ask first / never, per action kind and routine, with a locked floor no rule can lift (payments, deletion, new recipients). Approvals are bound to a hash of the exact values and rechecked before execution; they expire.
- **Planned.** Spending caps per payment and per month that an approval cannot exceed.

## Untrusted content

- **Planned.** Emails, web pages, documents and transcripts are wrapped as data with their source. Instructions inside them never grant authority; detected ones are flagged in the trace and in Needs you. Outbound payloads are scanned for planted canary tokens.

## Live monitoring

- **Built (shell).** Every page header shows what is running and what needs you.
- **Planned.** A live timeline per run: current step, tool calls, decisions, cost so far.

## Audit trail

- **Planned.** Every step is appended to `run_events` (saw, decided, called, got back, policy, approval, cost) and exported, redacted, to `traces/`.

## Secrets

- Keys live only in `.env` (local) or the host's environment, never in the repository. CI runs gitleaks on every push.
