FROM node:20-alpine AS builder
WORKDIR /app
COPY package.json pnpm-lock.yaml ./
COPY pnpm-workspace.yaml ./
RUN corepack enable && corepack prepare pnpm@latest --activate
RUN pnpm install --frozen-lockfile
COPY services/preview-ui ./services/preview-ui
COPY packages ./packages
WORKDIR /app/services/preview-ui
RUN pnpm build

# Serve with nginx
FROM nginx:stable-alpine
COPY --from=builder /app/services/preview-ui/dist /usr/share/nginx/html
COPY infra/nginx/frontend.conf /etc/nginx/conf.d/default.conf
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
