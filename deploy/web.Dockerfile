# The app as static files behind nginx, which also proxies /api so that both
# share an origin (docs/deployment.md §9). Build from the repository root:
#   docker build -f deploy/web.Dockerfile \
#     --build-arg NUXT_PUBLIC_STORAGE_ORIGIN=https://s3.example.com -t clinote-web .
FROM node:22-slim AS build
WORKDIR /repo
RUN corepack enable
# Devices upload backups straight to object storage, so its origin has to be in
# the Content Security Policy, and that is fixed at build time.
ARG NUXT_PUBLIC_STORAGE_ORIGIN=
ENV NUXT_PUBLIC_STORAGE_ORIGIN=$NUXT_PUBLIC_STORAGE_ORIGIN NODE_ENV=production
COPY . .
# `--prod=false`: NODE_ENV=production would otherwise leave out the build tools.
RUN pnpm install --frozen-lockfile --prod=false --filter "@clinote/web..."
RUN pnpm --filter @clinote/web generate

FROM nginx:1.28-alpine
COPY deploy/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /repo/apps/web/.output/public /usr/share/nginx/html
EXPOSE 80
