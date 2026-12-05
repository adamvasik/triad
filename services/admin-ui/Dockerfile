# Multi-stage Admin UI build
FROM node:22-alpine AS builder
WORKDIR /app

ARG VITE_PREVIEW_ORIGIN=http://localhost:3001
ENV VITE_PREVIEW_ORIGIN=${VITE_PREVIEW_ORIGIN}

RUN corepack enable && corepack prepare pnpm@10.17.1 --activate
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY packages ./packages
COPY services/admin-ui ./services/admin-ui

RUN CI=true pnpm install --frozen-lockfile --filter @triad/config... --filter @triad/editor-mvp... --filter @triad/admin...
RUN pnpm --filter @triad/config build
RUN pnpm --filter @triad/admin build

# Serve with unprivileged non-root nginx (port 8080)
FROM nginxinc/nginx-unprivileged:1.25-alpine
ENV API_UPSTREAM=api:4000
ENV NGINX_ENVSUBST_FILTER=^API_UPSTREAM$
COPY --from=builder /app/services/admin-ui/dist /usr/share/nginx/html
COPY infra/nginx/admin.conf /etc/nginx/templates/default.conf.template
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1:8080/healthz || exit 1
CMD ["nginx", "-g", "daemon off;"]
