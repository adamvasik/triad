# Multi-stage NestJS API build
FROM node:22-alpine AS builder
WORKDIR /app

RUN corepack enable && corepack prepare pnpm@10.17.1 --activate
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY packages ./packages
COPY services/api ./services/api

RUN CI=true pnpm install --frozen-lockfile --filter @triad/config... --filter @triad/utils... --filter @triad/api...
RUN pnpm --filter @triad/config build && pnpm --filter @triad/utils build
RUN pnpm --filter @triad/api exec prisma generate
RUN pnpm --filter @triad/api build

# Runtime image
FROM node:22-alpine
WORKDIR /app/services/api
RUN addgroup -S app && adduser -S app -G app

COPY --from=builder /app/node_modules /app/node_modules
COPY --from=builder /app/packages/config/package.json /app/packages/config/package.json
COPY --from=builder /app/packages/config/dist /app/packages/config/dist
COPY --from=builder /app/packages/utils/package.json /app/packages/utils/package.json
COPY --from=builder /app/packages/utils/dist /app/packages/utils/dist
COPY --from=builder /app/services/api/node_modules ./node_modules
COPY --from=builder /app/services/api/dist ./dist
COPY --from=builder /app/services/api/package.json ./package.json
COPY --from=builder /app/services/api/prisma ./prisma

ENV NODE_ENV=production
RUN chown -R app:app /app
USER app
EXPOSE 4000
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD wget -qO- http://127.0.0.1:4000/health || exit 1
CMD ["node", "dist/main.js"]
