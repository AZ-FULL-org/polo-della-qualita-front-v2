FROM node:24.22.1-alpine AS base
RUN corepack enable && corepack prepare pnpm@10.33.2 --activate
WORKDIR /app
FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/web/package.json apps/web/package.json
COPY apps/api-be/package.json apps/api-be/package.json
RUN pnpm install --frozen-lockfile
FROM deps AS builder
COPY apps/api-be ./apps/api-be
RUN pnpm --filter @azfull/api-be build && pnpm --filter @azfull/api-be deploy --prod --legacy --offline --frozen-lockfile /deploy
FROM node:24.22.1-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production PORT=3001
RUN addgroup -S -g 1001 nodejs && adduser -S -u 1001 -G nodejs nestjs
COPY --from=builder --chown=nestjs:nodejs /deploy/node_modules ./node_modules
COPY --from=builder --chown=nestjs:nodejs /app/apps/api-be/dist ./dist
USER nestjs
EXPOSE 3001
CMD ["node", "dist/main.js"]
