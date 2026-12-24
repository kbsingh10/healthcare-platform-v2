#!/usr/bin/env bash
# Issue the first Let's Encrypt certificate using the DNS-01 challenge through Cloudflare.
# DNS-01 proves domain ownership with a TXT record, so it works even when the VM has a private IP.
# Usage: scripts/init-letsencrypt.sh <production|staging>
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"
init_env "${1:-}"
EMAIL="$(env_get LE_EMAIL)"
INI="$(env_get CLOUDFLARE_INI /etc/healthcare/cloudflare.ini)"
[[ -n "$EMAIL" ]] || die "Set LE_EMAIL in $ENV_FILE"
[[ -r "$INI" ]] || die "Create $INI containing:  dns_cloudflare_api_token = <Cloudflare API token with Zone:DNS:Edit>"
chmod 600 "$INI"

flags=()
[[ "$(env_get LE_STAGING 0)" == 1 ]] && { flags+=(--staging); log "Using the Let's Encrypt STAGING CA (certificate will not be trusted by browsers)"; }

log "Requesting certificate for $DOMAIN"
"${COMPOSE[@]}" run --rm -T --no-deps --entrypoint certbot certbot certonly \
  --dns-cloudflare --dns-cloudflare-credentials /run/secrets/cloudflare.ini \
  --dns-cloudflare-propagation-seconds 30 \
  -d "$DOMAIN" --email "$EMAIL" --agree-tos --no-eff-email --non-interactive "${flags[@]}"
log "Certificate issued. Deploy with: scripts/deploy.sh $ENVIRONMENT"
