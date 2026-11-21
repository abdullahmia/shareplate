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
| **Backend (`apps/api`)** | [NestJS 11](https://nestjs.com/) (Fastify adapter, Modular Monolith), Swagger/OpenAPI (`/api/docs`), Helmet, Throttler |
| **Database & Auth (`supabase/`)** | [Supabase](https://supabase.com/) (PostgreSQL 15 + PostGIS, Auth, Storage, Row-Level Security, Realtime) |
| **Shared Packages (`packages/`)** | `@shareplate/validations` (Zod schemas & DTO types), `@shareplate/common` (enums, constants, utilities), `@shareplate/config` (shared TS configs) |
| **DevOps & Reverse Proxy** | Docker, Docker Compose, [Traefik v3.6](https://traefik.io/) (automatic Let's Encrypt HTTPS on AWS EC2), Husky + Commitlint |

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

Shared accounts for trying out every role and verification state. All of them use the password **`Shareplate@2026`**.

| Role | Email | Use it to test |
| --- | --- | --- |
| Admin | `admin@shareplate.test` | Admin console, verification queue, moderation, audit log |
| Donor (individual) | `donor@shareplate.test` | Posting listings as a person, no organization |
| Donor (business, approved) | `restaurant@shareplate.test` | Kacchi Bhai Dhanmondi, has the verified badge |
| Donor (business, pending) | `grocery.pending@shareplate.test` | Fresh Basket Gulshan, waiting for admin review |
| Recipient (approved) | `shelter@shareplate.test` | Asha Shelter Home, can claim food |
| Recipient (pending) | `ngo.pending@shareplate.test` | Hope Foundation Bangladesh, blocked from claiming until approved |
| Recipient (no organization) | `kitchen.new@shareplate.test` | Registering an organization from scratch |

To create these accounts, or reset them to the states above after testing, run this from `apps/api`. It uses `SUPABASE_URL` and `SUPABASE_SECRET_KEY` from `apps/api/.env` and refuses to run when `NODE_ENV=production`:

```bash
bun run seed:test-users
```

---

## Docker & AWS EC2 Deployment

### Local Development with Docker (Live Hot-Reload)

Runs `api` and `web` in development containers with source directories mounted as volumes so code changes reload automatically:

```bash
./run.sh docker:dev
# or: docker compose up --build
```

### Production Deployment (AWS EC2 + Traefik Reverse Proxy)

In production (`docker-compose.prod.yml`), **Traefik v3.6** sits in front of `api` and `web`, handling:
- Automatic HTTP (`80`) → HTTPS (`443`) redirection
- Automatic **Let's Encrypt** SSL certificate provisioning and renewal
- Routing `https://${DOMAIN}/api/*` → `api:4000` (same address as the site, so the browser calls `/api/v1`)
- Routing `https://${DOMAIN}/*` → `web:3000`

1. Populate `apps/api/.env.production` and `apps/web/.env.production` on your EC2 instance (set `DOMAIN`, `ACME_EMAIL`, and production URLs).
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

`./run.sh prod` builds the images on the server itself. For day-to-day releases, use the GitHub Actions pipeline below instead, which builds in CI and only pulls on the server.

### Continuous Deployment (GitHub Actions → GHCR → EC2)

[`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) runs on every push to `main`:

1. **check**: typecheck, lint and unit tests.
2. **build**: builds the `api` and `web` images (the web build signs in to AWS to read its public `NEXT_PUBLIC_*` values from the web secret), then pushes them to GitHub Container Registry as `ghcr.io/<owner>/shareplate-{api,web}`, tagged with the commit SHA and `latest`.
3. **deploy**: connects to the EC2 host over SSH. It rewrites the env files from **AWS Secrets Manager** and pulls that exact image tag. It restarts with `docker compose up --wait`, which fails the deploy if a container never becomes healthy, then smoke-tests `https://<DOMAIN>`, with `DOMAIN` read from the web secret.

The server only needs Docker, the AWS CLI and `jq`. It never builds code, never needs access to the repository, and holds no long-lived credentials: secrets are read with the instance's IAM role.

#### 1. Prepare the EC2 instance (once)

- **Instance:** Ubuntu 24.04. A `t3.small` (2 GB) is enough, since nothing is built on it.
- **Address:** attach an **Elastic IP** and point a DNS `A` record for `DOMAIN` at it. Without a domain, use `<ip-with-dashes>.sslip.io` (e.g. `13-234-5-6.sslip.io`), which already resolves to that IP.
- **Security group:** allow inbound `80` and `443` from anywhere. Allow `22` for SSH; the deploy user accepts key-only logins.

```bash
# Docker Engine with the Compose plugin, plus the AWS CLI and jq for loading secrets
curl -fsSL https://get.docker.com | sudo sh
sudo apt-get install -y jq
sudo snap install aws-cli --classic

# Dedicated deploy user that can run Docker (docker group membership is root-equivalent)
sudo adduser --disabled-password --gecos "" deploy
sudo usermod -aG docker deploy

# Deployment directory: the workflow uploads docker-compose.prod.yml and deploy/pull-env.sh here
sudo mkdir -p /opt/shareplate/apps/api /opt/shareplate/apps/web
sudo chown -R deploy:deploy /opt/shareplate
```

#### 2. Store the runtime secrets in AWS Secrets Manager (once)

Every deploy runs [`deploy/pull-env.sh`](deploy/pull-env.sh) on the server. It turns two secrets into the env files Docker Compose reads, with `600` permissions. If a secret can't be read, the deploy stops before any container is touched.

| Secret name | Becomes | Keys |
| --- | --- | --- |
| `shareplate/production/api` | `apps/api/.env.production` | Everything from `apps/api/.env.example` with production values: `CORS_ORIGIN=https://<DOMAIN>`, `WEB_APP_URL=https://<DOMAIN>`, the Supabase keys, `DATABASE_URL` (Session pooler: EC2 has no IPv6 by default), `EMAIL_DRIVER=resend`, `RESEND_API_KEY`. `AUTH_DEV_OTP_CODE` only together with `AUTH_DEV_OTP_ALLOW_IN_PRODUCTION=true`, and only while testers are the only users: no verification emails are sent while it's set. |
| `shareplate/production/web` | `apps/web/.env.production` | `DOMAIN` and `ACME_EMAIL` for Traefik and Let's Encrypt, plus the web build values `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` and `NEXT_PUBLIC_SUPPORT_EMAIL` (read by GitHub Actions at build time, see step 4) |

Each secret is a JSON object of `KEY → value` (plaintext type in the console, *"Other type of secret"*). Values can contain anything except a single quote or a newline. An existing `.env` file can be converted with `jq`:

```bash
# KEY=value lines → JSON (skips comments and blank lines; values must not be quoted)
jq -Rn '[inputs | select(test("^[A-Za-z_][A-Za-z0-9_]*=")) | capture("^(?<key>[^=]+)=(?<value>.*)$")] | from_entries' \
  apps/api/.env.production > api.json

aws secretsmanager create-secret --region <AWS_REGION> \
  --name shareplate/production/api --secret-string file://api.json
shred -u api.json   # don't leave the plaintext copy around
```

Give the instance read access to just these two secrets. Create an IAM role for EC2 with the policy below, then attach it under **EC2 → Instance → Actions → Security → Modify IAM role**:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": "secretsmanager:GetSecretValue",
      "Resource": "arn:aws:secretsmanager:<AWS_REGION>:<ACCOUNT_ID>:secret:shareplate/production/*"
    }
  ]
}
```

If the secrets use a customer-managed KMS key, also allow `kms:Decrypt` on that key; the default `aws/secretsmanager` key needs nothing extra. To check from the server, run `sudo -u deploy aws secretsmanager get-secret-value --region <AWS_REGION> --secret-id shareplate/production/web`.

#### 3. Create a deploy key (once)

```bash
# On your machine: a key used only by GitHub Actions
ssh-keygen -t ed25519 -C "github-actions-deploy" -f shareplate_deploy -N ""

# On the server: authorise it for the deploy user (paste the contents of shareplate_deploy.pub)
sudo -u deploy mkdir -p -m 700 /home/deploy/.ssh
echo "ssh-ed25519 AAAA... github-actions-deploy" | sudo -u deploy tee -a /home/deploy/.ssh/authorized_keys
sudo chmod 600 /home/deploy/.ssh/authorized_keys

# On your machine: the server's host key, for EC2_SSH_KNOWN_HOSTS (check the fingerprint
# against the one in the EC2 console's system log)
ssh-keyscan -t ed25519 <EC2_HOST>
```

#### 4. Let GitHub Actions read the web secret (once)

`next build` writes the `NEXT_PUBLIC_*` values into the browser JavaScript, and the build runs on GitHub, so the build job reads them from `shareplate/production/web`. It signs in with OpenID Connect: AWS trusts this repository directly, and no AWS keys are stored in GitHub.

1. **IAM → Identity providers → Add provider**: type *OpenID Connect*, provider URL `https://token.actions.githubusercontent.com`, audience `sts.amazonaws.com`.
2. **IAM → Roles → Create role → Custom trust policy**, and paste (replace `<ACCOUNT_ID>`):

   ```json
   {
     "Version": "2012-10-17",
     "Statement": [
       {
         "Effect": "Allow",
         "Principal": { "Federated": "arn:aws:iam::<ACCOUNT_ID>:oidc-provider/token.actions.githubusercontent.com" },
         "Action": "sts:AssumeRoleWithWebIdentity",
         "Condition": {
           "StringEquals": {
             "token.actions.githubusercontent.com:aud": "sts.amazonaws.com",
             "token.actions.githubusercontent.com:sub": "repo:abdullahmia/shareplate:ref:refs/heads/main"
           }
         }
       }
     ]
   }
   ```

   Only builds of `main` in this repository can use the role.
3. Give the role this permission policy, which reads the web secret only (the `-*` matches the random suffix AWS adds to secret ARNs). Name the role e.g. `shareplate-github-build` and copy its ARN:

   ```json
   {
     "Version": "2012-10-17",
     "Statement": [
       {
         "Effect": "Allow",
         "Action": "secretsmanager:GetSecretValue",
         "Resource": "arn:aws:secretsmanager:<AWS_REGION>:<ACCOUNT_ID>:secret:shareplate/production/web-*"
       }
     ]
   }
   ```

#### 5. Configure GitHub (once)

Under **Settings → Environments**, create an environment named **`production`**. Limit *Deployment branches* to `main`, and optionally add required reviewers to approve each deploy. Add these **environment secrets** to it:

| Secret | Value |
| --- | --- |
| `EC2_HOST` | Elastic IP or DNS name of the instance |
| `EC2_USER` | `deploy` |
| `EC2_SSH_KEY` | Contents of the private key `shareplate_deploy` |
| `EC2_SSH_KNOWN_HOSTS` | Output of the `ssh-keyscan` command above |

Under **Settings → Secrets and variables → Actions → Variables**, add these **repository variables**. Every app setting lives in Secrets Manager; these only tell the workflow where to find it:

| Variable | Example |
| --- | --- |
| `AWS_REGION` | Region of the secrets, e.g. `ap-south-1` |
| `AWS_ROLE_ARN` | ARN of the role from step 4, e.g. `arn:aws:iam::123456789012:role/shareplate-github-build` |
| `DEPLOY_PATH` *(optional)* | Defaults to `/opt/shareplate` |
| `SECRETS_PREFIX` *(optional)* | Defaults to `shareplate/production` |
| `DOCKER_PLATFORM` *(optional)* | `linux/arm64` for Graviton (`t4g`) instances; defaults to `linux/amd64` |

Images are pushed with the workflow's own token, so no registry password is needed. The server pulls with a short-lived read-only token for each deploy.

#### 6. Deploy, roll back, inspect

- **Deploy:** merge or push to `main`.
- **Change a secret:** edit it in Secrets Manager. It takes effect on the next deploy. To apply it without a new release, run the workflow with `image_tag` set to the SHA that is already deployed: Compose recreates only the containers whose env changed. A `NEXT_PUBLIC_*` value is baked into the web image, so it needs a new build instead: push to `main`, or run the workflow with `image_tag` left empty.
- **Roll back:** **Actions → Deploy → Run workflow**, with `image_tag` set to an earlier commit SHA. Check and build are skipped, and that image is redeployed.
- **On the server:** `cat /opt/shareplate/.deployed-tag` shows the running version. For logs, run `docker compose --env-file apps/web/.env.production -f docker-compose.prod.yml logs -f` from `/opt/shareplate`.
- **Database migrations** in `supabase/migrations` are **not** applied by the workflow. Apply them before merging a change that depends on them.

---

## Git Hooks & Code Quality

This repository uses **Husky** and **Commitlint** to keep the codebase clean before every commit:

- **`pre-commit` hook** (`.husky/pre-commit`): Automatically runs `bun run typecheck`, `bun run build`, `bun run lint`, and `bun run test`.
- **`commit-msg` hook** (`.husky/commit-msg`): Enforces [Conventional Commits](https://www.conventionalcommits.org/) (`feat:`, `fix:`, `chore:`, `docs:`, `refactor:`, `test:`, etc.).
