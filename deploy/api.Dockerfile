# The API, the worker and the deploy-time migrations: one image, different
# commands (docs/deployment.md §1). Build from the repository root:
#   docker build -f deploy/api.Dockerfile -t clinote-api .
FROM node:22-slim AS build
WORKDIR /repo
RUN corepack enable
COPY . .
RUN pnpm install --frozen-lockfile --filter "@clinote/api..."
RUN pnpm --filter @clinote/api build
# Production dependencies only, without the workspace around them.
RUN pnpm --filter @clinote/api deploy --prod --legacy /out

FROM node:22-slim
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /out/package.json ./
COPY --from=build /out/node_modules ./node_modules
COPY --from=build /repo/apps/api/dist ./dist
USER node
EXPOSE 3001
CMD ["node", "dist/server.js"]
