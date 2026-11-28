# Hikiuke web app (Next.js standalone) built from the pnpm + Turborepo monorepo.
# Pattern: Turborepo's Docker guide (turbo prune --docker, then install, build, copy standalone).

FROM node:24-alpine AS base
RUN apk add --no-cache libc6-compat
RUN npm install --global pnpm@11.24.0 turbo@2.11.13
WORKDIR /app

# A partial monorepo with only what the web app needs, and a pruned lockfile.
FROM base AS prune
COPY . .
RUN turbo prune @hikiuke/web --docker

FROM base AS build
COPY --from=prune /app/out/json/ .
RUN pnpm install --frozen-lockfile
COPY --from=prune /app/out/full/ .
ENV NEXT_TELEMETRY_DISABLED=1
RUN pnpm --filter @hikiuke/db bundle
RUN pnpm --filter @hikiuke/web build

FROM node:24-alpine AS run
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
RUN addgroup --system --gid 1001 nodejs && adduser --system --uid 1001 nextjs
COPY --from=build --chown=nextjs:nodejs /app/apps/web/.next/standalone ./
COPY --from=build --chown=nextjs:nodejs /app/apps/web/.next/static ./apps/web/.next/static
COPY --from=build --chown=nextjs:nodejs /app/apps/web/public ./apps/web/public
# The migrator is one bundled file plus the SQL migrations; it runs before the server starts.
COPY --from=build --chown=nextjs:nodejs /app/packages/db/dist/migrate.mjs ./migrate/dist/migrate.mjs
COPY --from=build --chown=nextjs:nodejs /app/packages/db/drizzle ./migrate/drizzle
USER nextjs
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=5s --start-period=30s --retries=5 \
  CMD wget -qO- http://127.0.0.1:3000/api/health >/dev/null || exit 1
CMD ["sh", "-c", "node migrate/dist/migrate.mjs && exec node apps/web/server.js"]
