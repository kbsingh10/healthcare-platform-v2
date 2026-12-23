#!/usr/bin/env bash
# Lab/local shortcut: put a self-signed certificate where Let's Encrypt would put the real one,
# so the stack can start before (or without) Cloudflare credentials. Browsers will warn.
# Usage: scripts/dev-selfsigned-cert.sh <production|staging>
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"
init_env "${1:-}"
log "Creating self-signed certificate for $DOMAIN in volume hc-${ENVIRONMENT}_letsencrypt"
docker volume create "hc-${ENVIRONMENT}_letsencrypt" >/dev/null
docker run --rm --entrypoint sh -v "hc-${ENVIRONMENT}_letsencrypt:/etc/letsencrypt" alpine/openssl -c "
  mkdir -p /etc/letsencrypt/live/$DOMAIN &&
  openssl req -x509 -nodes -newkey rsa:2048 -days 90 -subj '/CN=$DOMAIN' -addext 'subjectAltName=DNS:$DOMAIN' \
    -keyout /etc/letsencrypt/live/$DOMAIN/privkey.pem -out /etc/letsencrypt/live/$DOMAIN/fullchain.pem"
echo "Done. Use CURL_INSECURE=1 for checks, e.g.  CURL_INSECURE=1 scripts/deploy.sh $ENVIRONMENT"
