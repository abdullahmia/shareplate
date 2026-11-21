#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT_DIR"

MODE="${1:-dev}"

echo "=================================================="
echo " SharePlate Monorepo Runner"
echo " Mode: $MODE"
echo "=================================================="

ensure_env_files() {
  local suffix="$1"
  local api_env="apps/api/.env${suffix}"
  local web_env="apps/web/.env${suffix}"

  if [ ! -f "$api_env" ] && [ -f "apps/api/.env.example" ]; then
    echo "-> Creating $api_env from apps/api/.env.example..."
    cp apps/api/.env.example "$api_env"
  fi

  if [ ! -f "$web_env" ] && [ -f "apps/web/.env.example" ]; then
    echo "-> Creating $web_env from apps/web/.env.example..."
    cp apps/web/.env.example "$web_env"
  fi
}

ensure_local_deps() {
  if [ ! -d "node_modules" ]; then
    echo "-> Installing dependencies with Bun..."
    bun install
  fi
  echo "-> Building shared packages (@shareplate/common, @shareplate/validations)..."
  bun --filter "@shareplate/common" --filter "@shareplate/validations" build
}

case "$MODE" in
  dev)
    ensure_env_files ""
    ensure_local_deps
    echo "-> Starting Local Development (API: http://localhost:4000/api/v1 | Web: http://localhost:3000)..."
    bun run dev
    ;;

  docker:dev)
    ensure_env_files ""
    echo "-> Starting Docker Compose (Development)..."
    docker compose --env-file apps/web/.env -f docker-compose.yml up --build
    ;;

  prod|docker:prod)
    ensure_env_files ".production"
    echo "-> Starting Docker Compose (Production on EC2) in detached mode..."
    docker compose --env-file apps/web/.env.production -f docker-compose.prod.yml up -d --build
    echo "-> Running containers:"
    docker compose --env-file apps/web/.env.production -f docker-compose.prod.yml ps
    ;;

  prod:down|docker:down)
    echo "-> Stopping Docker Compose containers..."
    docker compose --env-file apps/web/.env.production -f docker-compose.prod.yml down
    ;;

  prod:logs|docker:logs)
    docker compose --env-file apps/web/.env.production -f docker-compose.prod.yml logs -f
    ;;

  build)
    ensure_local_deps
    echo "-> Building all apps and packages..."
    bun run build
    ;;

  check)
    ensure_local_deps
    echo "-> Running typecheck, lint, and tests..."
    bun run typecheck
    bun run lint
    bun run test
    ;;

  test)
    ensure_local_deps
    echo "-> Running tests across monorepo..."
    bun run test
    ;;

  *)
    echo "Usage: ./run.sh [command]"
    echo ""
    echo "Commands:"
    echo "  dev          Run local development servers via Bun + Turborepo (default)"
    echo "  docker:dev   Run development containers via docker-compose.yml"
    echo "  prod         Build & run production containers in background (docker-compose.prod.yml)"
    echo "  prod:logs    Tail logs from production containers"
    echo "  prod:down    Stop production containers"
    echo "  build        Build all packages and applications locally"
    echo "  check        Run typecheck, lint, and tests"
    echo "  test         Run unit tests"
    exit 1
    ;;
esac
