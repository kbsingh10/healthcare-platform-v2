#!/usr/bin/env bash
# Compressed PostgreSQL dump with retention. Usage: scripts/backup.sh <production|staging> [label]
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"
init_env "${1:-}"
LABEL="${2:-}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
DIR="$BACKUP_ROOT/$ENVIRONMENT"
FILE="$DIR/healthcare-$ENVIRONMENT-$(date +%Y%m%d-%H%M%S)${LABEL:+-$LABEL}.sql.gz"

mkdir -p "$DIR"
umask 077
log "Backing up $ENVIRONMENT database -> $FILE"
"${COMPOSE[@]}" exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --no-owner --clean --if-exists' | gzip > "$FILE.partial"
gzip -t "$FILE.partial"
[[ "$(gzip -dc "$FILE.partial" | wc -c)" -gt 1000 ]] || { rm -f "$FILE.partial"; die "Backup looks empty"; }
mv "$FILE.partial" "$FILE"

find "$DIR" -name 'healthcare-*.sql.gz' -mtime +"$RETENTION_DAYS" -delete
echo "Backup complete ($(du -h "$FILE" | cut -f1)); keeping $RETENTION_DAYS days."

# Optional off-site copy: set BACKUP_S3_URI=s3://bucket/path in the environment (needs the aws CLI).
if [[ -n "${BACKUP_S3_URI:-}" ]] && command -v aws >/dev/null; then
  aws s3 cp "$FILE" "$BACKUP_S3_URI/$ENVIRONMENT/" --only-show-errors && echo "Copied to $BACKUP_S3_URI/$ENVIRONMENT/"
fi
