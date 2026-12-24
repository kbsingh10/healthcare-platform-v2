#!/usr/bin/env bash
# Manually roll back to the previous release (or a specific image tag).
# Usage: scripts/rollback.sh <production|staging> [tag]
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"
init_env "${1:-}"
CURRENT="$(state_get current)"
TARGET="${2:-$(state_get previous)}"

available() { docker image ls healthcare-backend --format '{{.Tag}}' | grep -v '^latest$' | tr '\n' ' '; }
[[ -n "$TARGET" ]] || die "No previous release recorded. Pass a tag. Available: $(available)"
[[ "$TARGET" != "$CURRENT" ]] || die "$TARGET is already the running release"
for repo in healthcare-backend healthcare-frontend; do
  docker image inspect "$repo:$TARGET" >/dev/null 2>&1 || die "Image $repo:$TARGET not found (pruned?). Available: $(available)"
done

log "Rolling $ENVIRONMENT back: $CURRENT -> $TARGET"
if start_release "$TARGET" && verify_stack; then
  state_set previous "$CURRENT"
  state_set current "$TARGET"
  log "Now running $TARGET. Database migrations are forward-only; if the schema changed incompatibly, restore a backup (scripts/restore.sh)."
else
  die "Release $TARGET did not become healthy. Check: docker compose -p hc-$ENVIRONMENT logs"
fi
