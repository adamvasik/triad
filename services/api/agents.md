## Working with the `services/api`

When running the `docker compose` command, you may encounter a Docker Hub pull rate limit. To work around this, use the public ECR mirrors for the images in `infra/docker-compose.yml`.

Specifically, change the following images:

- `postgres:15-alpine` to `public.ecr.aws/docker/library/postgres:15-alpine`
- `redis:7-alpine` to `public.ecr.aws/docker/library/redis:7-alpine`
- `minio/minio` to `quay.io/minio/minio`
- `nginx:1.25-alpine` to `public.ecr.aws/docker/library/nginx:1.25-alpine`
