FROM oven/bun:1-alpine AS base
WORKDIR /app

FROM base AS deps
COPY package.json bun.lock* turbo.json ./
COPY packages/config/package.json ./packages/config/
COPY packages/common/package.json ./packages/common/
COPY packages/validations/package.json ./packages/validations/
COPY apps/web/package.json ./apps/web/
RUN bun install

FROM deps AS builder
COPY packages ./packages
COPY apps/web ./apps/web
RUN bun --filter "@shareplate/common" build && \
    bun --filter "@shareplate/validations" build && \
    bun --filter "@shareplate/web" build

FROM oven/bun:1-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/packages ./packages
COPY --from=builder /app/apps/web/.next ./apps/web/.next
COPY --from=builder /app/apps/web/package.json ./apps/web/package.json
WORKDIR /app/apps/web
EXPOSE 3000
CMD ["bun", "run", "start"]
