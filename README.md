# MediCare Healthcare Platform v2

Full-stack appointment management platform built with **React + Node.js/Express + PostgreSQL**, deployed via **Docker Compose** behind **Nginx (HTTPS / Let's Encrypt)**, monitored with **Prometheus + Grafana**, and deployed to **staging** and **production** using **GitHub Actions** (with automatic rollback, backups, and restore).

> All patient data is fictional.

## Stack & Environments

|  | Production | Staging |
| --- | --- | --- |
| Branch | `main` | `develop` |
| URL | `https://healthcare2.kbsingh.com.np` | `https://healthcare2.kbsingh.com.np:8443` |
| Compose project | `hc-production` | `hc-staging` |
| Email | Real SMTP | Mailpit (`http://<VM-IP>:8025`) |
| Config file | `/etc/healthcare/production.env` | `/etc/healthcare/staging.env` |

*Only Nginx publishes ports (`443` / `8443`). Backend (`3000`), PostgreSQL (`5432`), and `/metrics` are internal only.*

![home page](screenshots/pic1.png)

## Roles

* **Admin:** Created on first start from `ADMIN_EMAIL` / `ADMIN_PASSWORD` in `/etc/healthcare/<env>.env`. Views all appointments, updates statuses, cannot book.
* **Patient:** Self-registers. Can only view and cancel own appointments.

---

## Setup & Deployment Steps

### 1. Create the VM

Create a `Vagrantfile` (Ubuntu 22.04, 2 CPU, 4 GB RAM, 40 GB disk, bridged network):

```ruby
Vagrant.configure("2") do |config|
  config.vm.box = "ubuntu/jammy64"
  config.vm.hostname = "node1"
  config.vm.network "private_network", ip: "192.168.56.20"
  config.vm.network "public_network"
  config.vm.disk :disk, size: "40GB", primary: true
  config.ssh.forward_agent = true
  config.vm.provider "virtualbox" do |vb|
    vb.cpus = 2
    vb.memory = 4096
  end
  config.vm.provision "shell", inline: <<-SHELL
    apt-get update -y
    apt-get install -y git curl unzip rsync openssl cron
    timedatectl set-timezone Asia/Kathmandu
  SHELL
end
```

Boot and note your LAN IP (e.g., `192.168.1.x`, not `172.x`):

```bash
vagrant up && vagrant ssh
ip -4 -o addr show
```

### 2. Push Repo to GitHub

```bash
git config --global user.name "Your Name"
git config --global user.email "you@example.com"
git init -b main
git add . && git status   # confirm no .env, node_modules, or keys
git commit -m "Healthcare platform v2"
git remote add origin git@github.com:<your-user>/healthcare-platform.git
git push -u origin main
git checkout -b develop && git push -u origin develop
```

### 3. Register Self-Hosted Runner

In GitHub: **Settings → Actions → Runners → New self-hosted runner (Linux x64)**. On the VM as `vagrant`:

```bash
mkdir -p ~/actions-runner && cd ~/actions-runner
curl -o actions-runner-linux-x64.tar.gz -L <URL_FROM_GITHUB>
tar xzf actions-runner-linux-x64.tar.gz
./config.sh --url https://github.com/<your-user>/healthcare-platform --token <TOKEN>
sudo ./svc.sh install vagrant
sudo ./svc.sh start
```
![home page](screenshots/pic2.png)

### 4. Prepare the VM

From the repo checkout on the VM:

```bash
sudo RUNNER_USER=vagrant bash scripts/setup-vm.sh
```

This installs Docker, stops old v1 Nginx/systemd services, creates `/etc/healthcare/` with generated secrets (`chmod 600`), creates the `healthcare-shared` network, and sets up firewall rules and nightly backup cron.

Edit the env files (`DOMAIN`, `LE_EMAIL`, and `SMTP_*` for production):

```bash
sudo nano /etc/healthcare/production.env
sudo nano /etc/healthcare/staging.env
```

Restart the runner so it picks up the `docker` group:

```bash
cd ~/actions-runner && sudo ./svc.sh stop && sudo ./svc.sh start
```

### 5. DNS & Cloudflare API Token

1. In Cloudflare DNS, add an **A record** (DNS only / grey cloud):
   * Name: `healthcare2` (or your subdomain)
   * Content: `<VM-LAN-IP>`
2. Verify resolution:

   ```bash
   dig +short healthcare2.kbsingh.com.np @1.1.1.1
   ```
3. Create a Cloudflare API Token (**Edit zone DNS** template → *Zone: DNS: Edit* for your zone).
4. Save it on the VM:

   ```bash
   sudo nano /etc/healthcare/cloudflare.ini
   # Add: dns_cloudflare_api_token = <TOKEN>
   sudo chmod 600 /etc/healthcare/cloudflare.ini
   ```
5. Verify token (`"status":"active"`):

   ```bash
   TOKEN=$(sudo sed 's/.*= *//' /etc/healthcare/cloudflare.ini)
   curl -s -H "Authorization: Bearer $TOKEN" https://api.cloudflare.com/client/v4/user/tokens/verify
   ```

### 6. Issue HTTPS Certificates

Uses Let's Encrypt DNS-01 challenge (works on private LAN IPs) with auto-renewal:

```bash
scripts/init-letsencrypt.sh staging
scripts/init-letsencrypt.sh production
```

*(Optional: set `LE_STAGING=1` in the env file to test first, or use `scripts/dev-selfsigned-cert.sh <env>` for a self-signed lab cert.)*

### 7. Deploy Staging

```bash
scripts/deploy.sh staging
docker compose -p hc-staging ps
```
![home page](screenshots/deploy.png)
![home page](screenshots/docker-c-ps.png)

Future pushes to `develop` deploy automatically via GitHub Actions.

### 8. Deploy Production

```bash
scripts/deploy.sh production
docker compose -p hc-production ps
curl -I https://healthcare2.kbsingh.com.np/
curl -i https://healthcare2.kbsingh.com.np/metrics   # should return 404
```
![home page](screenshots/pic3.png)
![home page](screenshots/admin.png)
![home page](screenshots/doctors.png)
![home page](screenshots/departments.png)
![home page](screenshots/sign-up.png)
![home page](screenshots/appoinments.png)



Future merges/pushes to `main` deploy automatically via GitHub Actions.

### 9. Deploy Monitoring (Prometheus + Grafana)

```bash
scripts/deploy-monitoring.sh
```

* **Grafana:** `http://<VM-IP>:3001` (user `admin`, password in `/etc/healthcare/monitoring.env`).
* **Prometheus:** SSH tunnel from your Mac (`ssh -L 9090:127.0.0.1:9090 vagrant@<VM-IP>`), then open `http://localhost:9090`.

![home page](screenshots/prometheous.png)
![home page](screenshots/grafana.png)


---

## Day-2 Operations

### Backup & Restore

Nightly backups run automatically via `/etc/cron.d/healthcare-backup` (02:00 prod / 02:30 staging, 14-day retention) to `/var/backups/healthcare/<env>/`.

```bash
# Manual backup
scripts/backup.sh production

# Restore (takes a safety backup first, stops backend during restore)
scripts/restore.sh staging /var/backups/healthcare/staging/<file>.sql.gz
```

### Rollback

Failed health checks trigger an **automatic rollback**. For a manual rollback:

```bash
scripts/rollback.sh staging              # revert to previous release
scripts/rollback.sh production <tag>     # revert to a specific SHA tag
```

Or trigger **Actions → Rollback → Run workflow** in GitHub.

### Local Development & Tests

```bash
# Backend tests (requires local PostgreSQL)
cd backend && npm ci
TEST_DATABASE_URL=postgres://user:pass@localhost:5432/healthcare_test npm test

# Backend dev server
DATABASE_URL=postgres://user:pass@localhost:5432/healthcare \
ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD=Admin12345 \
JWT_SECRET=$(openssl rand -hex 32) npm run dev

# Frontend dev server
cd frontend && npm ci && npm run lint && npm run dev
```

---

## Quick Troubleshooting

| Symptom | Fix |
| --- | --- |
| `permission denied ... docker.sock` | `sudo usermod -aG docker vagrant` and restart runner (`sudo ./svc.sh stop && sudo ./svc.sh start`) |
| `bind: address already in use` (80/443) | `sudo systemctl disable --now nginx healthcare-backend` |
| `Could not resolve host` | Check Cloudflare A record spelling/IP; run `sudo resolvectl flush-caches` |
| Certbot auth error | Recreate token with *Zone → DNS → Edit* and edit `/etc/healthcare/cloudflare.ini` with `nano` |
| `502 Bad Gateway` | Check `docker compose -p hc-production logs backend` |
| `vagrant up` stuck/saved state | `VBoxManage discardstate <vm-name>` then `vagrant up` |
| Useful DB check | `docker exec -it $(docker compose -p hc-production ps -q db) psql -U healthcare healthcare` |
