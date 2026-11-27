# Hikiuke

A personal agent workspace for jobs that continue after you close the app. Each person signs in to their own workspace and connects selected repositories. The first routine follows incoming pull requests, examines their changed files and the test check on the head commit, and prepares a review with a GitHub receipt.

## Run locally

Use Node 24, PostgreSQL 16 or newer, and npm. Copy `.env.example` to `.env`, set `DATABASE_URL` to a dedicated database, set `BETTER_AUTH_URL` to the origin you will open, and generate a random authentication secret of at least 32 bytes. Install dependencies with `npm ci` and create the schema with `npm run migrate`. Run `npm run dev` and `npm run worker` in separate terminals. The example points the web app to port 3270.

Register a GitHub App with Contents read, Checks read, Pull requests write and pull request events. Its webhook is `/api/github/webhook`. Set its setup URL and OAuth callback to `/api/github/return` on your public HTTPS origin. For personal SaaS installations select **Any account**. You can run `node --env-file=.env scripts/register-github.mjs` locally to use GitHub’s manifest flow. Keep its returned credentials private. Restart the service after supplying credentials.

Create an account and open **Routines**. Connect your GitHub account, choose a repository and enable the review routine. The repository must run a GitHub Actions test check on new PRs. Set `GITHUB_TEST_CHECK` to its exact job name (default `Agentware tests`). Work shows each triggered run. If approval is enabled, open **Needs you**, inspect the review and commit, then approve or decline. Open the posted review on GitHub to verify the outcome.

## Repository installation

The example in `integrations/github-actions` runs Node tests with read-only permissions. An optional separate review workflow operates with GitHub Actions' repository token and checks out trusted default-branch code. Copy the two workflows to `.github/workflows`, and preserve `scripts/repository-review.mjs` and `packages/core/review-body.mjs` at the same paths in the consenting repository. Use either this standalone review writer or the hosted routine for a repository to avoid duplicate writers. The standalone runner has no SaaS approval inbox.

## Current boundaries

The review describes the actual file changes and test outcome. The worker checks the PR revision again before posting, saves a decision before requesting a push, and reconciles review receipts with GitHub. A waiting test can be stopped inside Hikiuke. Tests running in the repository's own CI remain under its owner's GitHub controls. GitHub App credentials and an installed repository are required for hosted reviews. A test check must run against the proposed head commit.
