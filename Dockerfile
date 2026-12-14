FROM node:22-alpine AS base
RUN corepack enable && corepack prepare pnpm@10.10.0 --activate
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages ./packages
COPY apps ./apps
RUN pnpm install --frozen-lockfile
COPY tsconfig.base.json ./

FROM base AS web-build
RUN pnpm --filter @check-cx/web build

FROM node:22-alpine AS web
WORKDIR /app
ENV NODE_ENV=production
ENV HOSTNAME=0.0.0.0
ENV PORT=3000
COPY --from=web-build /app/apps/web/.next/standalone ./
COPY --from=web-build /app/apps/web/.next/static ./apps/web/.next/static
EXPOSE 3000
CMD ["node", "apps/web/server.js"]

FROM base AS migrate
ENV NODE_ENV=production
CMD ["pnpm", "--filter", "@check-cx/migrate", "start"]

FROM base AS worker
ENV NODE_ENV=production
CMD ["pnpm", "--filter", "@check-cx/worker", "start"]
