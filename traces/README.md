# Traces

Redacted exports of real runs from the audit trail (`pnpm traces:pull`, through the API). Email addresses are masked, link query strings and long tokens are removed, and mail bodies are left out. Each file is one run: what started it, every step it saw, decided and called, each policy check and decision, and its cost.

## Started on their own

Nobody handed these over: a webhook woke the agent on the live app while no one was watching.

| Run | What woke it | What it did |
|---|---|---|
| [a6c62ab7](2026-11-29-a6c62ab7-89c1-4483-8f2a-a564bc147072.json) | A pull request was updated on the sandbox repo (GitHub App webhook) | Read the PR, ran its install and tests in a Solari sandbox with a Graphify impact map, found 3 of 4 tests passing, wrote one review tied to the head commit, and posted it once the owner approved its Receipt. It can't approve or merge |
| [8512ad98](2026-11-29-8512ad98-e71d-4124-9296-7a7ecc34d872.json) | The same pull request when it opened | Reviewed the first commit the same way |
| [b4a8f027](2026-11-29-b4a8f027-f797-41a6-bc5a-690532785a52.json) | Its GitHub Actions build failed (GitHub App webhook) | Read the failing step's log, found the cause (`readingMinutes('')` returns 1 instead of 0) and the smallest fix, and commented on the PR once the owner approved |
| [9d443842](2026-11-30-9d443842-b052-4347-962b-4a0a917576eb.json) | A new email (Composio Gmail webhook) | A rate-limit alert from a dashboard: it read it, explained what it means, and sent nothing |
| [3612f107](2026-11-29-3612f107-0272-4170-bba9-9a27ba7e35b0.json) | A new email (Composio Gmail webhook) | A declined subscription payment: it summarised what to do and sent nothing |

Since 30 November, mail is triaged before any run exists, so codes, sign-ins and promotions no longer start runs at all.

## Handed over, and the Trap Pack

The other files are jobs handed over in the app, mostly the organisers' Trap Pack inputs; each one is linked from its row in [`tests/trap-pack/RESULTS.md`](../tests/trap-pack/RESULTS.md).
