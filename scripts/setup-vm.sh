#!/usr/bin/env bash
# One-time VM preparation (Ubuntu 22.04/24.04).  sudo RUNNER_USER=vagrant bash scripts/setup-vm.sh
# Safe to re-run: existing env files and secrets are never overwritten.
set -euo pipefail
[[ $EUID -eq 0 ]] || { echo "Run with sudo" >&2; exit 1; }

RUNNER_USER="${RUNNER_USER:-vagrant}"      # the user that owns the GitHub Actions runner
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
id -u "$RUNNER_USER" >/dev/null || { echo "User $RUNNER_USER does not exist" >&2; exit 1; }

echo "==> Docker Engine + Compose plugin"
if ! docker compose version >/dev/null 2>&1; then
  apt-get update -y
  apt-get install -y ca-certificates curl gnupg rsync cron
  install -m 0755 -d /etc/apt/keyrings
  curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
  chmod a+r /etc/apt/keyrings/docker.asc
  echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo "$VERSION_CODENAME") stable" \
    > /etc/apt/sources.list.d/docker.list
  apt-get update -y
  apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
fi
systemctl enable --now docker
usermod -aG docker "$RUNNER_USER"          # the runner needs Docker; restart the runner service afterwards

echo "==> Retiring the old systemd/Nginx deployment (it would hold ports 80/443)"
for svc in healthcare-backend nginx; do
  systemctl list-unit-files "$svc.service" >/dev/null 2>&1 && systemctl disable --now "$svc" 2>/dev/null || true
done

echo "==> Directories"
install -d -o "$RUNNER_USER" -g "$RUNNER_USER" -m 750 /etc/healthcare /var/lib/healthcare-deploy /var/backups/healthcare
install -d -o "$RUNNER_USER" -g "$RUNNER_USER" -m 755 /opt/healthcare
docker network inspect healthcare-shared >/dev/null 2>&1 || docker network create healthcare-shared >/dev/null

echo "==> Environment files (secrets generated once)"
rand() { openssl rand -hex 24; }
for e in production staging; do
  f="/etc/healthcare/$e.env"
  if [[ ! -e "$f" ]]; then
    sed -e "s/^POSTGRES_PASSWORD=__GENERATE__/POSTGRES_PASSWORD=$(rand)/" \
        -e "s/^JWT_SECRET=__GENERATE__/JWT_SECRET=$(rand)$(rand)/" \
        -e "s/^ADMIN_PASSWORD=__GENERATE__/ADMIN_PASSWORD=Adm-$(rand)/" \
        "$HERE/env/$e.env.example" > "$f"
    echo "   created $f"
  fi
  chown "$RUNNER_USER:$RUNNER_USER" "$f"; chmod 600 "$f"
done
f=/etc/healthcare/monitoring.env
[[ -e "$f" ]] || sed "s/^GRAFANA_ADMIN_PASSWORD=__GENERATE__/GRAFANA_ADMIN_PASSWORD=$(rand)/" "$HERE/env/monitoring.env.example" > "$f"
chown "$RUNNER_USER:$RUNNER_USER" "$f"; chmod 600 "$f"
if [[ ! -e /etc/healthcare/cloudflare.ini ]]; then
  echo "dns_cloudflare_api_token = PASTE_CLOUDFLARE_API_TOKEN_HERE" > /etc/healthcare/cloudflare.ini
  chown "$RUNNER_USER:$RUNNER_USER" /etc/healthcare/cloudflare.ini
fi
chmod 600 /etc/healthcare/cloudflare.ini

echo "==> Nightly backups (02:00 production, 02:30 staging)"
cat > /etc/cron.d/healthcare-backup <<CRON
0 2  * * * $RUNNER_USER /opt/healthcare/scripts/backup.sh production >> /var/log/healthcare-backup.log 2>&1
30 2 * * * $RUNNER_USER /opt/healthcare/scripts/backup.sh staging    >> /var/log/healthcare-backup.log 2>&1
CRON
chmod 644 /etc/cron.d/healthcare-backup
touch /var/log/healthcare-backup.log && chown "$RUNNER_USER" /var/log/healthcare-backup.log

echo "==> Firewall (backend 3000 and PostgreSQL 5432 are never opened)"
if command -v ufw >/dev/null; then
  ufw allow OpenSSH >/dev/null
  for p in 80 443 8080 8443 3001 8025; do ufw allow "$p/tcp" >/dev/null; done
  ufw --force enable >/dev/null
fi

cat <<MSG

Done. Next steps:
  1. Edit /etc/healthcare/production.env and staging.env: SMTP_*, LE_EMAIL (secrets are already generated).
  2. Put your Cloudflare API token in /etc/healthcare/cloudflare.ini (Zone > DNS > Edit).
  3. Restart the GitHub runner services so they pick up the docker group:  sudo ./svc.sh stop && sudo ./svc.sh start
  4. Issue certificates:  scripts/init-letsencrypt.sh production ; scripts/init-letsencrypt.sh staging
  5. First deploy:       scripts/deploy.sh staging ; scripts/deploy.sh production
  6. Admin login: see ADMIN_EMAIL / ADMIN_PASSWORD in /etc/healthcare/production.env
MSG
