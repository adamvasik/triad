# Triad Kubernetes & Helm Deployment Guide

## Prerequisites

1. Kubernetes cluster (`>= 1.28`) with `ingress-nginx` and `cert-manager` (`>= 1.14`) installed.
2. External managed PostgreSQL, Redis (with AUTH/TLS), and S3 bucket (with IAM/IRSA or credentials).
3. Apply `cert-manager` `ClusterIssuer` resources (replace `ops@triad.example.com` with your operations email):

```bash
kubectl apply -f infra/k8s/cert-manager/cluster-issuer.yaml
```

## Create Required Secrets

Create the `triad-secrets` Kubernetes Secret in your target namespace (e.g. `triad-prod`) before installing the Helm chart:

```bash
kubectl create secret generic triad-secrets -n triad-prod \
  --from-literal=DATABASE_URL='postgresql://...' \
  --from-literal=REDIS_PASSWORD='...' \
  --from-literal=TOKEN_HASH_SECRET='...' \
  --from-literal=ENCRYPTION_KEY='...' \
  --from-file=JWT_PRIVATE_KEY=./private.pem \
  --from-file=JWT_PUBLIC_KEY=./public.pem \
  --from-literal=STRIPE_SECRET_KEY='sk_live_...' \
  --from-literal=STRIPE_WEBHOOK_SECRET='whsec_...' \
  --from-literal=SMTP_USER='...' \
  --from-literal=SMTP_PASS='...' \
  --from-literal=TURNSTILE_SECRET_KEY='...' \
  --from-literal=SENTRY_DSN='...'
```

## Deploy with Helm

```bash
helm upgrade --install triad infra/charts/triad \
  --namespace triad-prod \
  --create-namespace \
  -f infra/charts/triad/values.production.yaml \
  --set config.corsOrigin='https://admin.your-domain.com,https://preview.your-domain.com' \
  --set ingress.hosts.api='api.your-domain.com' \
  --set ingress.hosts.admin='admin.your-domain.com' \
  --set ingress.hosts.preview='preview.your-domain.com'
```

Prisma migrations execute automatically via `pre-install,pre-upgrade` Helm hook (`migrations/0001_init`). Custom tenant domains registered via the API reconcile `cert-manager.io/v1` `Certificate` resources through the least-privilege `Role` created in `rbac.yaml`.
