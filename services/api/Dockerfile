# Multi-stage NestJS build
FROM node:22-alpine AS builder
WORKDIR /app

# Install deps
COPY package.json pnpm-lock.yaml ./
COPY pnpm-workspace.yaml ./
RUN corepack enable && corepack prepare pnpm@latest --activate
COPY . .
RUN CI=true pnpm install --frozen-lockfile

# Copy source & build
WORKDIR /app/services/api
RUN pnpm prisma generate
RUN pnpm build

# Runtime image
FROM node:22-alpine
WORKDIR /app
RUN addgroup -S app && adduser -S app -G app
COPY --from=builder /app/services/api/dist ./dist
COPY --from=builder /app/services/api/package.json ./
RUN npm install -g pnpm
COPY --from=builder /app/pnpm-lock.yaml ./
RUN pnpm install --prod --frozen-lockfile
USER app
EXPOSE 4000
CMD ["node", "dist/main.js"]
