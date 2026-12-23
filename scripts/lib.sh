#!/usr/bin/env bash
# Shared helpers. Usage in other scripts:
#   source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"; init_env "$1"
set -euo pipefail

STATE_DIR="${STATE_DIR:-/var/lib/healthcare-deploy}"
BACKUP_ROOT="${BACKUP_ROOT:-/var/backups/healthcare}"
CONFIG_DIR="${CONFIG_DIR:-/etc/healthcare}"
OPS_DIR="${OPS_DIR:-/opt/healthcare}"

log() { echo "==> $*"; }
die() { echo "ERROR: $*" >&2; exit 1; }

# Value of KEY from the environment file (compose-style, so values may contain spaces).
env_get() {
  local v
  v="$(grep -E "^$1=" "$ENV_FILE" | tail -n1 | cut -d= -f2- || true)"
  v="${v%\"}"; v="${v#\"}"
  echo "${v:-${2:-}}"
}

init_env() {
  ENVIRONMENT="${1:-}"
  case "$ENVIRONMENT" in production|staging) ;; *) die "environment must be 'production' or 'staging'" ;; esac
  ROOT="${COMPOSE_DIR:-$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)}"
  ENV_FILE="${ENV_FILE:-$CONFIG_DIR/$ENVIRONMENT.env}"
  [[ -r "$ENV_FILE" ]] || die "cannot read $ENV_FILE (run scripts/setup-vm.sh first)"
  COMPOSE=(docker compose -p "hc-$ENVIRONMENT" --env-file "$ENV_FILE" -f "$ROOT/docker-compose.yml")
  [[ "$ENVIRONMENT" == staging ]] && COMPOSE+=(-f "$ROOT/docker-compose.staging.yml")
  DOMAIN="$(env_get DOMAIN)"
  [[ -n "$DOMAIN" ]] || die "DOMAIN is not set in $ENV_FILE"
  mkdir -p "$STATE_DIR" 2>/dev/null || true
}

state_get() { cat "$STATE_DIR/$ENVIRONMENT.$1" 2>/dev/null || true; }
state_set() { printf '%s\n' "$2" > "$STATE_DIR/$ENVIRONMENT.$1"; }

# Calls /api/health through the real Nginx + TLS stack (works even if public DNS is not reachable from the VM).
verify_stack() {
  local port insecure=() body
  port="$(env_get HTTPS_PORT 443)"
  { [[ "$(env_get LE_STAGING 0)" == 1 ]] || [[ -n "${CURL_INSECURE:-}" ]]; } && insecure=(-k)
  for _ in $(seq 1 "${HEALTH_RETRIES:-20}"); do
    if body="$(curl -fsS --max-time 5 "${insecure[@]}" --resolve "$DOMAIN:$port:127.0.0.1" "https://$DOMAIN:$port/api/health" 2>/dev/null)" \
       && grep -q '"status":"ok"' <<<"$body"; then
      echo "Health check passed: $body"
      return 0
    fi
    sleep "${HEALTH_INTERVAL:-3}"
  done
  echo "Health check failed for https://$DOMAIN:$port/api/health" >&2
  return 1
}

# Starts the stack for a given image tag and waits until every container is healthy.
start_release() {
  APP_TAG="$1" "${COMPOSE[@]}" up -d --remove-orphans --wait --wait-timeout 120
}
