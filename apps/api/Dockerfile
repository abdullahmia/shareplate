FROM oven/bun:1-alpine AS base
WORKDIR /app

FROM base AS deps
COPY package.json bun.lock* turbo.json ./
COPY packages/config/package.json ./packages/config/
COPY packages/common/package.json ./packages/common/
COPY packages/validations/package.json ./packages/validations/
COPY apps/api/package.json ./apps/api/
RUN bun install

FROM deps AS dev
COPY packages ./packages
COPY apps/api ./apps/api
RUN bun --filter "@shareplate/common" build && \
    bun --filter "@shareplate/validations" build
WORKDIR /app/apps/api
EXPOSE 4000
CMD ["bun", "run", "dev"]

FROM deps AS builder
COPY packages ./packages
COPY apps/api ./apps/api
RUN bun --filter "@shareplate/common" build && \
    bun --filter "@shareplate/validations" build && \
    bun --filter "@shareplate/api" build

FROM oven/bun:1-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
COPY --from=builder --chown=bun:bun /app/node_modules ./node_modules
COPY --from=builder --chown=bun:bun /app/packages ./packages
# Bun's isolated installs link each workspace's dependencies from its own node_modules
COPY --from=builder --chown=bun:bun /app/apps/api/node_modules ./apps/api/node_modules
COPY --from=builder --chown=bun:bun /app/apps/api/dist ./apps/api/dist
COPY --from=builder --chown=bun:bun /app/apps/api/package.json ./apps/api/package.json
USER bun
EXPOSE 4000
CMD ["bun", "apps/api/dist/main.js"]
