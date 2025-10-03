# services/worker/Dockerfile
FROM node:22-alpine AS builder
WORKDIR /app
COPY package.json pnpm-lock.yaml ./
COPY packages/ ./packages/
COPY services/worker/ ./services/worker/
RUN npm install -g pnpm && pnpm install
RUN cd services/worker && pnpm build

FROM node:22-alpine
WORKDIR /app
COPY --from=builder /app/services/worker/dist ./dist
COPY --from=builder /app/services/worker/package.json .
COPY --from=builder /app/packages/ ./packages/
RUN npm install -g pnpm && pnpm install --prod
USER node
CMD ["node", "dist/main.js"]