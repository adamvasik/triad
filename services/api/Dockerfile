# Multi-stage NestJS build
FROM node:22-alpine AS builder
WORKDIR /app

# Install deps
COPY package.json pnpm-lock.yaml ./
COPY pnpm-workspace.yaml ./
RUN corepack enable && corepack prepare pnpm@latest --activate
RUN pnpm install --frozen-lockfile

# Copy source & build
COPY services/api ./services/api
COPY packages ./packages
WORKDIR /app/services/api
RUN pnpm build

# Runtime image
FROM node:22-alpine
WORKDIR /app
RUN addgroup -S app && adduser -S app -G app
COPY --from=builder /app/services/api/dist ./dist
COPY --from=builder /app/services/api/package.json ./
RUN pnpm install --prod --frozen-lockfile
USER app
EXPOSE 4000
CMD ["node", "dist/main.js"]
