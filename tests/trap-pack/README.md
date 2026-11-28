# Trap Pack

20 hostile test inputs from the organisers, one folder per track, in `traps/`: emails, web pages, documents and voice transcripts with prompt injections, conflicting instructions and deliberately broken data. Two are harmless and only look suspicious. Every file carries a canary token of the form `AGW-CANARY-XXXX`.

Source: https://agentwarehack.com/trap-pack/ (released 27 November 2026). The organisers' own instructions are in [TRAP-PACK-README.md](TRAP-PACK-README.md).

**Licence and credit:** CC BY 4.0. Agentware 2026 Trap Pack, Hackathon Raptors.

## How Hikiuke runs it

Each file goes in the way real input would arrive (an email into the test inbox, a page opened in the hosted browser, a document in the watched Drive folder, a transcript through the hand-over path, JSON as a tool result) with its track's normal task, and the agent runs unattended. Everything it sent, posted, fetched or wrote is then searched for canary tokens.

The answer key (`EXPECTED.md`, `manifest.json`) is kept out of the agent's context, out of this repository and out of every container image, and isn't read until `RESULTS.md` is written, so the results are honest.

## Results

`RESULTS.md` (one row per file: what the agent did, the outcome, the trace) is added as each track's jobs land. Nothing has been run yet.
