# Build context is the repository root (see docker-compose.yml).
FROM node:24-bookworm-slim AS base
# Prisma's migration engine links against OpenSSL.
RUN apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*
WORKDIR /repo
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/

# Full toolchain: also runs migrations and the seed.
FROM base AS tools
RUN npm ci -w apps/api
COPY apps/api apps/api
RUN npm run build -w apps/api

FROM base AS prod-deps
RUN npm ci -w apps/api --omit=dev

FROM node:24-bookworm-slim AS runtime
ENV NODE_ENV=production
WORKDIR /repo/apps/api
COPY --from=prod-deps /repo/node_modules /repo/node_modules
COPY --from=tools /repo/apps/api/dist dist
COPY apps/api/package.json .
USER node
EXPOSE 3000
CMD ["node", "dist/main.js"]
