#!/usr/bin/env bash
# Restore a dump. Takes a safety backup first. Usage: scripts/restore.sh <production|staging> <file.sql.gz> [--yes]
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"
init_env "${1:-}"
FILE="${2:-}"
[[ -f "$FILE" ]] || die "Usage: $0 <env> <backup.sql.gz> [--yes]. Existing backups: $(ls "$BACKUP_ROOT/$ENVIRONMENT" 2>/dev/null | tail -5 | tr '\n' ' ')"
gzip -t "$FILE" || die "$FILE is not a valid gzip file"

if [[ "${3:-}" != "--yes" ]]; then
  read -r -p "This REPLACES the $ENVIRONMENT database with $FILE. Type '$ENVIRONMENT' to continue: " answer
  [[ "$answer" == "$ENVIRONMENT" ]] || die "Cancelled"
fi

log "Safety backup of the current database"
"$(dirname "${BASH_SOURCE[0]}")/backup.sh" "$ENVIRONMENT" pre-restore || die "Safety backup failed; not restoring"

log "Stopping the backend"
"${COMPOSE[@]}" stop backend
log "Restoring"
gzip -dc "$FILE" | "${COMPOSE[@]}" exec -T db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v ON_ERROR_STOP=1 --single-transaction -q' >/dev/null
log "Starting the backend"
"${COMPOSE[@]}" start backend
verify_stack
log "Restore complete"
