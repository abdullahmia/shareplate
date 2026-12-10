#!/usr/bin/env bash
# ==============================================================================
# Write the production env files from AWS Secrets Manager.
#
# Each secret is a JSON object of KEY -> value, e.g. {"DATABASE_URL":"...", ...}
#   ${SECRET_PREFIX}/api  ->  apps/api/.env.production   (API runtime config)
#   ${SECRET_PREFIX}/web  ->  apps/web/.env.production   (Web runtime config)
#
# Paths are relative to the directory above this script (the deploy directory on the
# server, e.g. /opt/shareplate). Credentials come from the EC2 instance's IAM role, so no
# access keys live on the box. Requires the AWS CLI v2 and jq.
#
# Run by .github/workflows/deploy.yml before every restart; also usable by hand:
#   AWS_REGION=ap-south-1 SECRET_PREFIX=shareplate/production bash deploy/pull-env.sh
# ==============================================================================
set -euo pipefail

: "${AWS_REGION:?AWS_REGION is required}"
SECRET_PREFIX="${SECRET_PREFIX:-shareplate/production}"

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

for cmd in aws jq; do
  command -v "$cmd" >/dev/null || { echo "ERROR: '$cmd' is not installed" >&2; exit 1; }
done

# New files are readable by the deploy user only
umask 077

# Fetch one secret and write it as KEY='value' lines. The file is replaced atomically, so a
# failed fetch leaves the previous env file in place and the deploy stops before restarting.
pull() {
  local secret_id="$1" target="$2" tmp
  mkdir -p "$(dirname "$target")"
  tmp="$(mktemp "${target}.XXXXXX")"

  echo "-> ${secret_id} -> ${target}"
  if ! aws secretsmanager get-secret-value \
    --region "$AWS_REGION" \
    --secret-id "$secret_id" \
    --query SecretString \
    --output text |
    jq -r --arg q "'" '
      if type != "object" then error("secret must be a JSON object of KEY -> value") else . end
      | to_entries[]
      | if (.key | test("^[A-Za-z_][A-Za-z0-9_]*$") | not) then
          error("invalid variable name: \(.key)")
        else . end
      | (.value | tostring) as $v
      | if ($v | contains($q) or contains("\n")) then
          error("value of \(.key) contains a single quote or newline, which env files cannot hold")
        else
          # Single-quoted so Docker Compose keeps the value literal (no $ interpolation)
          "\(.key)=\($q)\($v)\($q)"
        end
    ' >"$tmp"; then
    rm -f "$tmp"
    echo "ERROR: failed to load ${secret_id}" >&2
    exit 1
  fi

  mv "$tmp" "$target"
  echo "   $(wc -l <"$target" | tr -d ' ') variables"
}

pull "${SECRET_PREFIX}/api" apps/api/.env.production
pull "${SECRET_PREFIX}/web" apps/web/.env.production

echo "-> Env files updated."
