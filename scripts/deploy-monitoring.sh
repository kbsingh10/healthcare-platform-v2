#!/usr/bin/env bash
# Start (or update) Prometheus + Grafana.  Usage: scripts/deploy-monitoring.sh
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ENV_FILE="${ENV_FILE:-/etc/healthcare/monitoring.env}"
[[ -r "$ENV_FILE" ]] || { echo "Missing $ENV_FILE (run scripts/setup-vm.sh)" >&2; exit 1; }
docker network inspect healthcare-shared >/dev/null 2>&1 || docker network create healthcare-shared >/dev/null
docker compose -p hc-monitoring --env-file "$ENV_FILE" -f "$HERE/docker-compose.monitoring.yml" up -d
echo "Grafana:    http://<VM-IP>:$(grep -E '^GRAFANA_PORT=' "$ENV_FILE" | cut -d= -f2- || true)  (login: see $ENV_FILE)"
echo "Prometheus: http://127.0.0.1:9090 on the VM (use: ssh -L 9090:127.0.0.1:9090 <vm>)"
