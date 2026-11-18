# SharePlate

**SharePlate** is a community-driven food donation coordination platform connecting surplus food **Donors** (restaurants, households, event organizers, grocery stores) with verified **Recipients** and charitable organizations to reduce food waste and fight hunger.

---

## Features

- **Role-Based Dashboards**: Tailored experiences for **Donors**, **Recipients**, and **Administrators**.
- **Surplus Food Listings & Discovery**: Create, manage, and discover nearby food donations with geospatial filtering (PostGIS), dietary/allergen tags, pickup time windows, and privacy-preserving approximate locations.
- **Claims & Secure Handover**: End-to-end claim lifecycle (`claimed` → `accepted` → `collected` → `closed`), real-time claim messaging, pickup arrangement scheduling, and 6-digit handover verification codes.
- **Organization Verification**: Document upload and admin review workflow for recipient and donor organizations, complete with verified badges.
- **Impact Tracking**: Public and personal impact metrics calculating rescued food weight (kg) and estimated meals served.
- **Trust, Safety & Governance**: Mutual ratings, issue reporting with evidence uploads, reference data management, user moderation, and immutable admin audit logs.
- **Bilingual Support**: Instant switching between **English (`en`)** and **Bangla (`bn`)**.

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Monorepo & Runtime** | [Bun](https://bun.sh/) (`>=1.0.0`), [Turborepo](https://turbo.build/), TypeScript (`5.8+` strict mode) |
| **Frontend (`apps/web`)** | [Next.js 15](https://nextjs.org/) (App Router), React 19, Tailwind CSS v4, TanStack Query v5, Zustand, React Hook Form + Zod |
| **Backend (`apps/api`)** | [NestJS 11](https://nestjs.com/) (Fastify adapter, Modular Monolith), [Drizzle ORM](https://orm.drizzle.team/) (node-postgres), Swagger/OpenAPI (`/api/docs`), Helmet, Throttler |
| **Database & Auth (`supabase/`)** | [Supabase](https://supabase.com/) (PostgreSQL 15 + PostGIS, Auth, Storage, Row-Level Security, Realtime) |
| **Shared Packages (`packages/`)** | `@shareplate/validations` (Zod schemas & DTO types), `@shareplate/common` (enums, constants, utilities), `@shareplate/config` (shared TS configs) |
| **DevOps & Reverse Proxy** | Docker, Docker Compose, [Traefik v3.2](https://traefik.io/) (automatic Let's Encrypt HTTPS on AWS EC2), Husky + Commitlint |

---

## Monorepo Structure

```text
shareplate/
├── apps/
│   ├── api/                    # NestJS (Fastify) REST API — Modular Monolith
│   └── web/                    # Next.js 15 App Router Web Application
├── packages/
│   ├── common/                 # @shareplate/common — Shared enums, types, constants & utils
│   ├── validations/            # @shareplate/validations — Single source of truth Zod schemas
│   └── config/                 # @shareplate/config — Shared TypeScript configurations
├── supabase/
│   ├── migrations/             # Ordered SQL migrations (tables, PostGIS, indexes, RLS)
│   ├── seed.sql                # Reference seed data (categories, units, allergens, areas)
│   └── config.toml             # Supabase local CLI configuration
├── specs/                      # Architecture & feature specifications
├── docker-compose.yml          # Local Docker development (with live hot-reloading)
├── docker-compose.prod.yml     # Production Docker stack for AWS EC2 (with Traefik + SSL)
├── run.sh                      # Unified monorepo runner script
├── turbo.json                  # Turborepo pipeline configuration
└── package.json                # Root workspace configuration
```

---

## Getting Started

### 1. Prerequisites

- **[Bun](https://bun.sh/)** `>= 1.0.0` (e.g., `1.4+`)
- **[Node.js](https://nodejs.org/)** `>= 20.0.0`
- **Docker & Docker Compose** (optional for containerized dev or production deployment)
- A **Supabase** project (cloud or local via `supabase start`)

### 2. Install Dependencies

```bash
bun install
```

### 3. Configure Environment Variables

Copy the example environment files for both applications and fill in your Supabase credentials:

```bash
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env
```

#### Backend (`apps/api/.env`)
```env
NODE_ENV=development
PORT=4000
CORS_ORIGIN=http://localhost:3000

SUPABASE_URL=https://your-project-ref.supabase.co
SUPABASE_PUBLISHABLE_KEY=sb_publishable_your_key_here
SUPABASE_SECRET_KEY=sb_secret_your_key_here
SUPABASE_JWKS_URL=https://your-project-ref.supabase.co/auth/v1/.well-known/jwks.json

# Supabase Session Pooler connection string (IPv4 & IPv6 compatible)
DATABASE_URL=postgresql://postgres.your-project-ref:your-password@aws-0-region.pooler.supabase.com:5432/postgres
SENTRY_DSN=
```

#### Frontend (`apps/web/.env`)
```env
NEXT_PUBLIC_API_URL=http://localhost:4000/api/v1
NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_your_key_here
```

---

## Running the Project

You can use the included `./run.sh` helper script or run `bun` commands directly.

### Using `./run.sh` (Recommended)

```bash
# Start local development servers (builds shared packages + runs API & Web in watch mode)
./run.sh dev

# Run typecheck, lint, and unit tests across all workspaces
./run.sh check

# Build all packages and applications
./run.sh build

# Run unit tests across the monorepo
./run.sh test
```

### Local Endpoints

- **Web Application**: `http://localhost:3000`
- **Backend REST API**: `http://localhost:4000/api/v1`
- **Swagger API Docs**: `http://localhost:4000/api/docs`
- **Health Check**: `http://localhost:4000/api/v1/health`

### Test Accounts

Shared accounts in the development Supabase project, one for each role and verification state. Sign in with the email (web login page, or `POST /api/v1/auth/login` with it as `identifier`).

**Password for every account:** `Shareplate@2026`

| Role | Email | What to test |
| :--- | :--- | :--- |
| Admin | `admin@shareplate.test` | Verification queue at `/admin/verifications`: review, approve, reject or request info for Hope Foundation |
| Donor (individual) | `donor@shareplate.test` | Donor dashboard and profile, no organization |
| Donor (business) | `restaurant@shareplate.test` | Approved restaurant organization *Kacchi Bhai Dhanmondi* with the Verified badge |
| Recipient (verified) | `shelter@shareplate.test` | Approved shelter *Asha Shelter Home*: Claim Food is unlocked |
| Recipient (pending) | `ngo.pending@shareplate.test` | *Hope Foundation Bangladesh* awaiting review with a sample certificate: Claim Food is blocked |
| Recipient (new) | `kitchen.new@shareplate.test` | No organization yet: onboarding wizard at `/verification` |

To create the accounts in another Supabase project, or to reset them after testing (passwords, account statuses and organization states go back to the table above; Hope Foundation returns to pending):

```bash
cd apps/api && bun run seed:test-users
```

The script reads `SUPABASE_URL` and `SUPABASE_SECRET_KEY` from `apps/api/.env` and refuses to run with `NODE_ENV=production`. Never create these accounts in production: the password is public to anyone with access to this repository.

---

## Database Schema Changes

The SQL files in `supabase/migrations/` create the database (tables, indexes, RLS policies, triggers and storage policies) and are applied with the Supabase CLI. The API queries the database through Drizzle ORM, whose data model lives in `apps/api/src/database/schema/` (tables, typed models and relations).

When a migration adds or changes a table, column, constraint or index, update the Drizzle schema to match. `apps/api/test/database.spec.ts` builds one database from the migrations and one from the Drizzle schema (in-process Postgres with PostGIS via PGlite) and fails if they differ. The API tests run against the migrated database too, so no external Postgres is needed.

---

## Docker & AWS EC2 Deployment

### Local Development with Docker (Live Hot-Reload)

Runs `api` and `web` in development containers with source directories mounted as volumes so code changes reload automatically:

```bash
./run.sh docker:dev
# or: docker compose up --build
```

### Production Deployment (AWS EC2 + Traefik Reverse Proxy)

In production (`docker-compose.prod.yml`), **Traefik v3.2** sits in front of `api` and `web`, handling:
- Automatic HTTP (`80`) → HTTPS (`443`) redirection
- Automatic **Let's Encrypt** SSL certificate provisioning and renewal
- Routing `https://${DOMAIN}/api/*` (or `https://${API_DOMAIN}/*`) → `api:4000`
- Routing `https://${DOMAIN}/*` → `web:3000`

1. Populate `apps/api/.env.production` and `apps/web/.env.production` on your EC2 instance (set `DOMAIN`, `API_DOMAIN`, `ACME_EMAIL`, and production URLs).
2. Ensure ports `80` and `443` are open in your AWS EC2 Security Group.
3. Launch the production stack in detached mode:

```bash
# Build and start production containers in background
./run.sh prod

# Tail production container logs
./run.sh prod:logs

# Stop production containers
./run.sh prod:down
```

---

## Git Hooks & Code Quality

This repository uses **Husky** and **Commitlint** to keep the codebase clean before every commit:

- **`pre-commit` hook** (`.husky/pre-commit`): Automatically runs `bun run typecheck`, `bun run build`, `bun run lint`, and `bun run test`.
- **`commit-msg` hook** (`.husky/commit-msg`): Enforces [Conventional Commits](https://www.conventionalcommits.org/) (`feat:`, `fix:`, `chore:`, `docs:`, `refactor:`, `test:`, etc.).
