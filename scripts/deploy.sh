#!/usr/bin/env bash
# Build, back up, deploy and verify. Rolls back automatically if the new release is unhealthy.
# Usage: scripts/deploy.sh <production|staging> [image-tag]
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"
init_env "${1:-}"
TAG="${2:-$(git -C "$ROOT" rev-parse --short=8 HEAD 2>/dev/null || date +%Y%m%d%H%M%S)}"
PREVIOUS="$(state_get current)"

log "Deploying $TAG to $ENVIRONMENT (currently running: ${PREVIOUS:-nothing})"

# TLS certificate must exist before Nginx can start.
if ! "${COMPOSE[@]}" run --rm -T --no-deps --entrypoint sh certbot -c "test -s /etc/letsencrypt/live/$DOMAIN/fullchain.pem" >/dev/null 2>&1; then
  die "No TLS certificate for $DOMAIN yet. Run: scripts/init-letsencrypt.sh $ENVIRONMENT  (or scripts/dev-selfsigned-cert.sh $ENVIRONMENT for a lab test)"
fi

log "Building images"
APP_TAG="$TAG" "${COMPOSE[@]}" build backend frontend

# Keep the operational copy (cron backups, manual rollback) in step with this release.
if [[ "$ROOT" != "$OPS_DIR" && -d "$OPS_DIR" && -w "$OPS_DIR" ]]; then
  rsync -a --delete --exclude 'backend' --exclude 'frontend' --exclude '.git' --exclude '.github' \
    "$ROOT"/docker-compose*.yml "$ROOT"/scripts "$ROOT"/monitoring "$ROOT"/env "$OPS_DIR"/ 2>/dev/null || \
    { cp -a "$ROOT"/docker-compose*.yml "$OPS_DIR"/ && cp -a "$ROOT"/scripts "$ROOT"/monitoring "$ROOT"/env "$OPS_DIR"/; }
fi

if "${COMPOSE[@]}" ps --status running --services 2>/dev/null | grep -qx db; then
  log "Pre-deploy database backup"
  "$ROOT/scripts/backup.sh" "$ENVIRONMENT" "pre-deploy-$TAG" || die "Backup failed; aborting deployment (nothing was changed)"
fi

log "Starting release $TAG"
if start_release "$TAG" && verify_stack; then
  state_set previous "$PREVIOUS"
  state_set current "$TAG"
  log "Release $TAG is live on $ENVIRONMENT"
  # Keep the 5 newest image tags (never the ones either environment can roll back to).
  protected="$(cat "$STATE_DIR"/*.current "$STATE_DIR"/*.previous 2>/dev/null || true)"
  for repo in healthcare-backend healthcare-frontend; do
    docker image ls "$repo" --format '{{.Tag}}' | tail -n +6 | while read -r t; do
      grep -qx "$t" <<<"$protected" || docker image rm "$repo:$t" >/dev/null 2>&1 || true
    done
  done
  exit 0
fi

echo "!! Release $TAG failed health checks. Recent logs:" >&2
"${COMPOSE[@]}" logs --tail=40 backend frontend >&2 || true

if [[ -z "$PREVIOUS" ]]; then
  die "First deployment failed and there is no earlier release to roll back to."
fi
log "Rolling back to $PREVIOUS"
if start_release "$PREVIOUS" && verify_stack; then
  log "Rollback to $PREVIOUS succeeded. Release $TAG was NOT deployed."
else
  echo "!! Rollback to $PREVIOUS also failed. Manual intervention needed (see README: Troubleshooting)." >&2
fi
exit 1
