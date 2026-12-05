# Multi-stage NestJS Worker build
FROM node:22-alpine AS builder
WORKDIR /app

RUN corepack enable && corepack prepare pnpm@10.17.1 --activate
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY packages/config ./packages/config
COPY services/worker ./services/worker

RUN CI=true pnpm install --frozen-lockfile --filter @triad/config... --filter @saas/worker...
RUN pnpm --filter @triad/config build
RUN pnpm --filter @saas/worker build

# Runtime image
FROM node:22-alpine
WORKDIR /app/services/worker
RUN apk add --no-cache fontconfig ttf-dejavu

COPY --from=builder /app/node_modules /app/node_modules
COPY --from=builder /app/packages/config/package.json /app/packages/config/package.json
COPY --from=builder /app/packages/config/dist /app/packages/config/dist
COPY --from=builder /app/services/worker/node_modules ./node_modules
COPY --from=builder /app/services/worker/dist ./dist
COPY --from=builder /app/services/worker/package.json ./package.json

ENV NODE_ENV=production
USER node
EXPOSE 9091
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD wget -qO- http://127.0.0.1:9091/health || exit 1
CMD ["node", "dist/main.js"]
