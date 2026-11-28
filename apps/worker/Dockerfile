# Hikiuke worker: runs agents, expires approvals, reconciles uncertain writes.
# Workspace packages ship TypeScript source, so the worker runs it through tsx (esbuild) at start.

FROM node:24-alpine AS base
RUN apk add --no-cache libc6-compat
RUN npm install --global pnpm@11.24.0 turbo@2.11.13
WORKDIR /app

FROM base AS prune
COPY . .
RUN turbo prune @hikiuke/worker --docker

FROM base AS install
COPY --from=prune /app/out/json/ .
RUN pnpm install --frozen-lockfile --prod
COPY --from=prune /app/out/full/ .

FROM node:24-alpine AS run
WORKDIR /app
ENV NODE_ENV=production
RUN addgroup --system --gid 1001 nodejs && adduser --system --uid 1001 worker
COPY --from=install --chown=worker:nodejs /app ./
USER worker
WORKDIR /app/apps/worker
# Direct node as PID 1 so SIGTERM reaches the worker, which aborts runs for a clean retry.
CMD ["node", "--import", "tsx", "src/main.ts"]
