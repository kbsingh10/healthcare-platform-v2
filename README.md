<<<<<<< HEAD
# MediCare Healthcare Platform v2 (healthcare2)

React + Node.js/Express + **PostgreSQL**, run with **Docker Compose** behind **Nginx with HTTPS (Let's Encrypt)**, monitored by **Prometheus + Grafana**, deployed by **GitHub Actions** to separate **staging** and **production** environments with **automatic rollback**, backups and restore.

> All patient data is fictional. No real patient records are used.

This is the single-repo successor of v1 (`healthcare-backend` + `healthcare-frontend`, SQLite + systemd). This README is the complete implementation guide, from an empty Mac to a monitored HTTPS deployment.

**Contents**

1. [What v2 adds](#1-what-v2-adds)
2. [Architecture](#2-architecture)
3. [Repository layout](#3-repository-layout)
4. [Screenshot convention](#4-screenshot-convention)
5. [Step 1 — Create the VM](#5-step-1--create-the-vm)
6. [Step 2 — Push the repo to GitHub](#6-step-2--push-the-repo-to-github)
7. [Step 3 — Self-hosted runner](#7-step-3--self-hosted-runner)
8. [Step 4 — Prepare the VM](#8-step-4--prepare-the-vm-setup-vmsh)
9. [Step 5 — DNS and Cloudflare API token](#9-step-5--dns-and-cloudflare-api-token)
10. [Step 6 — HTTPS certificates](#10-step-6--https-certificates)
11. [Step 7 — Deploy staging](#11-step-7--deploy-staging)
12. [Step 8 — Deploy production](#12-step-8--deploy-production)
13. [Step 9 — Application walkthrough](#13-step-9--application-walkthrough-roles-booking-cancel-email)
14. [Step 10 — Monitoring](#14-step-10--monitoring-prometheus--grafana)
15. [Step 11 — Backup and restore](#15-step-11--backup-and-restore)
16. [Step 12 — Rollback](#16-step-12--rollback)
17. [Security measures](#17-security-measures)
18. [Test plan](#18-test-plan)
19. [Troubleshooting](#19-troubleshooting-problems-we-actually-hit)
20. [Local development](#20-local-development)
21. [Limits](#21-limits-worth-knowing)
22. [Screenshot checklist](#22-screenshot-checklist)

---

## 1. What v2 adds

| # | Feature | Where |
|---|---|---|
| 1 | Patient registration + login (bcrypt, JWT 8 h, rate-limited) | `backend/src/routes/auth.js`, `frontend/src/pages/Login.jsx`, `Register.jsx` |
| 2 | Role-based access (`patient`, `admin`) | `backend/src/auth.js`, `frontend/src/auth.jsx` |
| 3 | Appointment cancellation (patient: own only; admin: any) | `PATCH /api/appointments/:id/cancel` |
| 4 | Email confirmations (booked / confirmed / cancelled) | `backend/src/mailer.js` |
| 5 | Reminders (cron every 15 min, 24 h ahead, sent once, retried on failure) | `backend/src/reminders.js` |
| 6 | PostgreSQL 16 with SQL migrations; partial unique index prevents double booking | `backend/migrations/`, `backend/src/db.js` |
| 7 | Docker + Docker Compose | `docker-compose.yml`, `*/Dockerfile` |
| 8 | HTTPS via Let's Encrypt (DNS-01 through Cloudflare, auto-renew) | `scripts/init-letsencrypt.sh`, `certbot` service |
| 9 | Prometheus + Grafana with provisioned dashboard and alert rules | `docker-compose.monitoring.yml`, `monitoring/` |
| 10 | Database backup / restore (nightly cron, 14-day retention) | `scripts/backup.sh`, `scripts/restore.sh` |
| 11 | Automatic rollback on failed health check + manual rollback | `scripts/deploy.sh`, `scripts/rollback.sh`, `rollback.yml` |
| 12 | Separate staging and production | `docker-compose.staging.yml`, `env/*.example`, `deploy.yml` |

---

## 2. Architecture

```
Browser --HTTPS--> Nginx container (:443 production / :8443 staging)
                     |-- static React build (SPA fallback)
                     '-- /api/ --> backend:3000 (internal only) --> PostgreSQL (volume pgdata)

Prometheus --scrapes--> <env>-backend:3000/metrics (shared Docker network) --> Grafana :3001
Certbot (DNS-01 via Cloudflare) --> certificates shared with Nginx, auto-renewed

GitHub push: develop -> staging, main -> production
(self-hosted runner on the VM builds images tagged with the commit SHA)
```

Only Nginx publishes ports. The backend (3000) and PostgreSQL (5432) are never reachable from outside, and `/metrics` is not proxied by Nginx (returns 404 publicly).
=======
# MediCare Healthcare Platform v2

React + Node.js/Express + PostgreSQL, run with Docker Compose behind Nginx with HTTPS, monitored by Prometheus/Grafana, deployed by GitHub Actions to **staging** and **production** with automatic rollback.

> All patient data is fictional.

## What was added (and where)

| # | Feature | Where |
|---|---|---|
| 1 | Patient registration + login (bcrypt, JWT, rate-limited) | `backend/src/routes/auth.js`, `frontend/src/pages/Login.jsx`, `Register.jsx` |
| 2 | Role-based access (`patient`, `admin`) | `backend/src/auth.js`, route guards in `frontend/src/auth.jsx` |
| 3 | Appointment cancellation (patient: own only; admin: any) | `PATCH /api/appointments/:id/cancel` |
| 4 | Email confirmations (booked / confirmed / cancelled) | `backend/src/mailer.js` |
| 5 | Reminders (cron every 15 min, 24 h ahead, sent once, retried on failure) | `backend/src/reminders.js` |
| 6 | PostgreSQL 16 (SQL migrations, partial unique index prevents double booking) | `backend/migrations/`, `backend/src/db.js` |
| 7 | Docker + Compose | `docker-compose.yml`, `*/Dockerfile` |
| 8 | HTTPS with Let's Encrypt (DNS-01 via Cloudflare, auto-renewal) | `scripts/init-letsencrypt.sh`, `certbot` service, `frontend/nginx/` |
| 9 | Prometheus + Grafana (dashboard + alert rules provisioned) | `docker-compose.monitoring.yml`, `monitoring/` |
| 10 | Backup / restore (nightly cron, 14-day retention, safety backups) | `scripts/backup.sh`, `scripts/restore.sh` |
| 11 | Automatic rollback on failed health check + manual rollback | `scripts/deploy.sh`, `scripts/rollback.sh`, `.github/workflows/rollback.yml` |
| 12 | Staging + production side by side | `docker-compose.staging.yml`, `env/*.example`, `deploy.yml` |

## Architecture

```
Browser --HTTPS--> Nginx container (:443 prod / :8443 staging)
                     |-- static React build
                     '-- /api/ --> backend:3000 (internal only) --> PostgreSQL (volume pgdata)
Prometheus --scrapes--> <env>-backend:3000/metrics (shared Docker network)  -->  Grafana :3001
GitHub push: develop -> staging, main -> production  (self-hosted runner builds on the VM)
```

Only Nginx publishes ports. The backend (3000) and PostgreSQL (5432) are never reachable from outside; `/metrics` is not proxied by Nginx.
>>>>>>> origin/main

| | Production | Staging |
|---|---|---|
| Branch | `main` | `develop` |
<<<<<<< HEAD
| URL | `https://healthcare2.kbsingh.com.np` | `https://healthcare2.kbsingh.com.np:8443` |
| Compose project | `hc-production` | `hc-staging` |
| Database | own volume | own volume |
| Email | real SMTP | caught by Mailpit (`http://<VM>:8025`) |
| Config | `/etc/healthcare/production.env` | `/etc/healthcare/staging.env` |

> Both environments may share one domain name because they listen on different ports (443 vs 8443). With two DNS names you could use `staging-…` instead.

![Architecture diagram](docs/screenshots/v2-00-architecture.png)

> 📸 **Recommended image:** draw.io / Excalidraw diagram of the box above (Browser → Nginx → React / Backend → PostgreSQL; Certbot → Cloudflare; Prometheus → Grafana). Put the Docker network boundary around everything except the browser.

---

## 3. Repository layout

```
backend/            Express API, migrations/, tests/, Dockerfile
frontend/           React + Vite, nginx/ templates, Dockerfile
docker-compose.yml          db, backend, frontend (nginx), certbot
docker-compose.staging.yml  adds Mailpit
docker-compose.monitoring.yml  Prometheus, Grafana, node-exporter
monitoring/         prometheus.yml, alerts.yml, grafana dashboard
env/                *.env.example (real files live in /etc/healthcare/ on the VM only)
scripts/            setup-vm, init-letsencrypt, deploy, rollback, backup, restore, deploy-monitoring
.github/workflows/  ci.yml, deploy.yml, rollback.yml
```

---

## 4. Screenshot convention

Every step has an image placeholder and a note saying what to capture.

1. `mkdir -p docs/screenshots`
2. Capture (Mac: `Cmd+Shift+4`). Terminals: include the **command and its output**. Browsers: include the **address bar** (shows the padlock for HTTPS steps).
3. Save with the exact file name from the placeholder (PNG, under 500 KB).
4. `git add docs && git commit -m "docs: screenshots" && git push`

**Always hide:** Cloudflare API token, runner registration token, passwords from `/etc/healthcare/*.env`, SMTP passwords.

---

## 5. Step 1 — Create the VM

`Vagrantfile` (Ubuntu 22.04, 2 CPU, 4 GB RAM, 40 GB disk, bridged network):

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

```bash
vagrant up
vagrant ssh
df -h /            # about 39G
ip -4 -o addr show # note the bridged (LAN) IP, e.g. 192.168.1.87 on enp0s9
```

Use the **LAN address** (192.168.1.x), not a Docker address like `172.x`.

![vagrant up](docs/screenshots/v2-01-vagrant-up.png)

> 📸 **Capture:** terminal after `vagrant up` and `vagrant ssh`, plus `lsb_release -a`, `df -h /`, `free -h`.

![VM network](docs/screenshots/v2-02-vm-ip.png)

> 📸 **Capture:** `ip -4 -o addr show` with the LAN IP visible.

---

## 6. Step 2 — Push the repo to GitHub

One repo, two branches (`main` = production, `develop` = staging).

```bash
git config --global user.name  "Your Name"
git config --global user.email "you@example.com"
cd healthcare-platform
git init -b main
git add .
git status                      # confirm NO .env files, node_modules, keys
git commit -m "Healthcare platform v2"
git remote add origin git@github.com:<your-user>/healthcare-platform.git
git push -u origin main
git checkout -b develop && git push -u origin develop
```

Copy the code to the VM either with `git clone` (SSH agent forwarding is enabled in the Vagrantfile) or `rsync`/`scp` from the Mac.

![GitHub repo with two branches](docs/screenshots/v2-03-github-branches.png)

> 📸 **Capture:** GitHub repo page with the branch dropdown open showing `main` and `develop`.

---

## 7. Step 3 — Self-hosted runner

Runners are **per repository**, so v1 runners do not apply. GitHub → repo → **Settings → Actions → Runners → New self-hosted runner → Linux x64**. On the VM as `vagrant`:

```bash
mkdir -p ~/actions-runner && cd ~/actions-runner
curl -o actions-runner-linux-x64.tar.gz -L <URL shown by GitHub>
tar xzf actions-runner-linux-x64.tar.gz
./config.sh --url https://github.com/<your-user>/healthcare-platform --token <TOKEN>
sudo ./svc.sh install vagrant
sudo ./svc.sh start
```

> Run `scripts/setup-vm.sh` (next step) **before** the first deploy, then restart the runner so it picks up the `docker` group: `sudo ./svc.sh stop && sudo ./svc.sh start`.

![Runner idle](docs/screenshots/v2-04-runner-idle.png)

> 📸 **Capture:** GitHub → Settings → Actions → Runners, runner status **Idle**.

---

## 8. Step 4 — Prepare the VM (`setup-vm.sh`)

From the repo checkout on the VM:

```bash
sudo RUNNER_USER=vagrant bash scripts/setup-vm.sh
```

It installs Docker Engine + Compose, **stops the old v1 Nginx/systemd stack** (it would hold ports 80/443), creates `/etc/healthcare/` with generated secrets (`production.env`, `staging.env`, `monitoring.env`, `cloudflare.ini`), creates the shared Docker network `healthcare-shared`, sets up nightly backup cron and firewall rules.

Then edit the env files:

```bash
nano /etc/healthcare/production.env     # DOMAIN, LE_EMAIL, SMTP_* (production)
nano /etc/healthcare/staging.env        # DOMAIN, LE_EMAIL
sudo ls -l /etc/healthcare              # all files mode 600
docker compose version && docker ps
```

Restart the runner (docker group) and confirm Docker works without sudo: `newgrp docker` or log out/in, then `docker ps`.

![setup-vm finished](docs/screenshots/v2-05-setup-vm.png)

> 📸 **Capture:** end of `setup-vm.sh` output (Docker installed, env files created).

![Env file permissions](docs/screenshots/v2-06-etc-healthcare.png)

> 📸 **Capture:** `ls -l /etc/healthcare` showing mode `-rw-------`. **Do not** cat the files on screen.

---

## 9. Step 5 — DNS and Cloudflare API token

**DNS record** (Cloudflare → DNS → Add record):

| Type | Name | Content | Proxy |
|---|---|---|---|
| A | `healthcare2` | VM LAN IP (e.g. `192.168.1.87`) | **DNS only** (grey cloud) |

Check the spelling of the name — `healtcare2` (missing "h") will never resolve for the certificate or the site.

```bash
dig +short healthcare2.kbsingh.com.np @1.1.1.1
```

**API token** (needed for the DNS-01 challenge because the VM has a private IP):

1. Cloudflare → My Profile → **API Tokens → Create Token → "Edit zone DNS"** template.
2. Permissions: *Zone → DNS → Edit*; Zone Resources: *Include → Specific zone → kbsingh.com.np*. Optional: client IP filtering.
3. Copy the token **once** and store it on the VM with an editor (not `echo`, to avoid quote errors):

```bash
nano /etc/healthcare/cloudflare.ini
# dns_cloudflare_api_token = <TOKEN>
chmod 600 /etc/healthcare/cloudflare.ini
```

4. Verify the token (should print `"status":"active"`):

```bash
TOKEN=$(sed 's/.*= *//' /etc/healthcare/cloudflare.ini)
curl -s -H "Authorization: Bearer $TOKEN" https://api.cloudflare.com/client/v4/user/tokens/verify | head -c 300
```

> If the token was ever pasted in chat, an issue or a screenshot, **revoke it and create a new one**.

![Cloudflare DNS record](docs/screenshots/v2-07-cloudflare-dns.png)

> 📸 **Capture:** DNS table with the `healthcare2` A record (DNS only).

![Token permissions](docs/screenshots/v2-08-cloudflare-token.png)

> 📸 **Capture:** the token's permission summary page (Zone / DNS / Edit). **Never** capture the token value.

---

## 10. Step 6 — HTTPS certificates

```bash
scripts/init-letsencrypt.sh staging
scripts/init-letsencrypt.sh production
```

Certbot uses the Cloudflare DNS-01 challenge, so the VM does not need to be reachable from the internet. Certificates are stored in a Docker volume and renewed automatically by the `certbot` service; Nginx reloads on renewal (`nginx/40-cert-reload.sh`).

Tip: to test the flow without hitting Let's Encrypt rate limits, set `LE_STAGING=1` in the env file first, then switch back to `0` and re-run. No token yet? `scripts/dev-selfsigned-cert.sh <env>` creates a self-signed lab certificate (browser warning; deploy with `CURL_INSECURE=1`).

![Certificate issued](docs/screenshots/v2-09-certbot-success.png)

> 📸 **Capture:** certbot output "Successfully received certificate".

---

## 11. Step 7 — Deploy staging

Manually the first time (as `vagrant`):

```bash
scripts/deploy.sh staging
docker compose -p hc-staging ps
```

The script: checks the certificate → builds images tagged by commit SHA → takes a pre-deploy DB backup → `docker compose up -d --wait` → calls `https://<domain>:8443/api/health` through Nginx → **auto-rolls back** to the previous release if anything fails.

Afterwards pushes do it automatically:

```bash
git checkout develop
git commit --allow-empty -m "Deploy staging" && git push
```

![deploy.sh staging output](docs/screenshots/v2-10-deploy-staging.png)

> 📸 **Capture:** end of `deploy.sh staging` showing `Health check passed` and `Release <sha> is live on staging`.

![Staging containers](docs/screenshots/v2-11-docker-ps-staging.png)

> 📸 **Capture:** `docker compose -p hc-staging ps` — all containers **healthy** (db, backend, frontend, certbot, mailpit).

![Staging site with padlock](docs/screenshots/v2-12-staging-browser.png)

> 📸 **Capture:** `https://healthcare2.kbsingh.com.np:8443` in the browser with the padlock.

![Actions staging run](docs/screenshots/v2-13-actions-staging.png)

> 📸 **Capture:** GitHub Actions *Deploy* run for `develop` — all steps green.

---

## 12. Step 8 — Deploy production

```bash
scripts/deploy.sh production
docker compose -p hc-production ps
curl -I https://healthcare2.kbsingh.com.np/
curl -i https://healthcare2.kbsingh.com.np/metrics        # must be 404
```

Then:

```bash
git checkout main && git merge develop && git push        # production deploy via Actions
```

![Production site](docs/screenshots/v2-14-production-browser.png)

> 📸 **Capture:** `https://healthcare2.kbsingh.com.np` with the padlock (click it → certificate details by Let's Encrypt).

![Production containers](docs/screenshots/v2-15-docker-ps-production.png)

> 📸 **Capture:** `docker compose -p hc-production ps`.

![Metrics hidden](docs/screenshots/v2-16-metrics-404.png)

> 📸 **Capture:** `curl -i https://<domain>/metrics` returning 404, and `curl http://<VM-IP>:3000` failing (backend is not exposed).

![Actions production run](docs/screenshots/v2-17-actions-production.png)

> 📸 **Capture:** green *Deploy* run on `main`.

---

## 13. Step 9 — Application walkthrough (roles, booking, cancel, email)

**Admin** is created at first start from `ADMIN_EMAIL` / `ADMIN_PASSWORD` in the env file (view locally with `sudo cat /etc/healthcare/production.env` — don't screenshot it). **Patients** register themselves; they only see and cancel their own appointments. Admins see everything, change any status and cannot book.

Follow this order and capture each:

![Register](docs/screenshots/v2-18-register.png)

> 📸 **Register** page — a new fictional patient (and a weak-password error if you test it).

![Login](docs/screenshots/v2-19-login.png)

> 📸 **Login** page and the navbar after login (name + role).

![Doctors](docs/screenshots/v2-20-doctors.png)

> 📸 **Doctors** list filtered by a specialization.

![Booking](docs/screenshots/v2-21-booking.png)

> 📸 **Book Appointment** — email is read-only (from the account); confirmation message after booking.

![Duplicate slot](docs/screenshots/v2-22-duplicate-slot.png)

> 📸 Booking an already taken slot → error (HTTP 409).

![My appointments and cancel](docs/screenshots/v2-23-cancel.png)

> 📸 **My Appointments** — status badge, **Cancel** button, and the list after cancelling (status *Cancelled*).

![Rebook cancelled slot](docs/screenshots/v2-24-rebook.png)

> 📸 The cancelled slot becomes free again (shown free on the doctor's page).

![Admin dashboard](docs/screenshots/v2-25-admin.png)

> 📸 **Admin** — stats, *All Appointments*, status change Pending → Confirmed.

![Patient blocked from admin](docs/screenshots/v2-26-rbac-denied.png)

> 📸 Patient opening `/admin` is redirected / denied. API proof: `curl -i -H "Authorization: Bearer <patient token>" https://<domain>/api/stats` → 403.

![Emails in Mailpit](docs/screenshots/v2-27-mailpit.png)

> 📸 **Staging only:** Mailpit inbox (`http://<VM-IP>:8025`) with "booked", "cancelled" and "confirmed" emails. On production, capture a real email in your inbox (hide the address).

Reminders run every 15 minutes for appointments ~24 h ahead (`REMINDER_HOURS`). For the demo create an appointment for tomorrow and show the `reminder` email arriving, or the backend log line:

```bash
docker compose -p hc-staging logs backend | grep -i reminder
```

![Reminder email](docs/screenshots/v2-28-reminder.png)

> 📸 Reminder email in Mailpit (or the log line).

![Database rows](docs/screenshots/v2-29-psql.png)

> 📸 `docker exec -it $(docker compose -p hc-production ps -q db) psql -U healthcare healthcare` then `\dt` and `SELECT id,status FROM appointments LIMIT 5;`. Show that password hashes are not plain text: `SELECT email, left(password_hash,7) FROM users;` → `$2a$10$`/`$2b$…`.

---

## 14. Step 10 — Monitoring (Prometheus + Grafana)

```bash
scripts/deploy-monitoring.sh
docker ps --format 'table {{.Names}}\t{{.Status}}\t{{.Ports}}' | grep -E 'prometheus|grafana|node'
```

- **Grafana:** `http://<VM-IP>:3001`, user `admin`, password in `/etc/healthcare/monitoring.env`. Dashboard **Healthcare overview** is provisioned: request rate, p95 latency, status codes, appointments by status, bookings/cancellations, emails sent, memory, VM CPU.
- **Prometheus:** listens on `127.0.0.1:9090` only. From the Mac: `ssh -L 9090:127.0.0.1:9090 vagrant@<VM-IP>` then open `http://localhost:9090` → **Status → Targets** must show the backends **UP**.
- **Alert rules** (backend down, 5xx rate, slow requests, disk almost full) are in `monitoring/alerts.yml`. There is no Alertmanager, so nothing is emailed.

Generate some traffic for the graphs: `for i in $(seq 1 50); do curl -s https://<domain>/api/health >/dev/null; done`, and book/cancel a few appointments.

![Prometheus targets](docs/screenshots/v2-30-prometheus-targets.png)

> 📸 Prometheus **Status → Targets** all **UP**.

![Grafana dashboard](docs/screenshots/v2-31-grafana-dashboard.png)

> 📸 Grafana **Healthcare overview** with live data (set time range to last 15 min).

![Alert rules](docs/screenshots/v2-32-alert-rules.png)

> 📸 Prometheus **Alerts** page with the four rules (Inactive/green).

![Backend down alert](docs/screenshots/v2-33-alert-firing.png)

> 📸 *(optional, strong evidence)* `docker compose -p hc-staging stop backend`, wait ~1–2 min, capture **BackendDown** firing; then start it again.

---

## 15. Step 11 — Backup and restore

- **Nightly** at 02:00 (production) / 02:30 (staging) → `/var/backups/healthcare/<env>/`, 14-day retention (cron file `/etc/cron.d/healthcare-backup`).
- **Manual:** `scripts/backup.sh production`
- **Optional off-site copy:** set `BACKUP_S3_URI=s3://bucket/path` in the env file.
- **Restore:** `scripts/restore.sh production /var/backups/healthcare/production/<file>.sql.gz` — asks for confirmation, takes a **safety backup first**, stops the backend during the restore, restarts it.

Demo (on staging, with fictional data):

```bash
scripts/backup.sh staging
ls -lh /var/backups/healthcare/staging/
# delete or change something in the app (cancel an appointment / delete a row in psql)
scripts/restore.sh staging /var/backups/healthcare/staging/<file>.sql.gz
# reload the app: data is back
```

![Backup files](docs/screenshots/v2-34-backup-list.png)

> 📸 `scripts/backup.sh` output and `ls -lh /var/backups/healthcare/staging/`; also `cat /etc/cron.d/healthcare-backup`.

![Restore demo](docs/screenshots/v2-35-restore.png)

> 📸 Before (data damaged) → `restore.sh` confirmation + safety backup message → after (data back) in the browser.

---

## 16. Step 12 — Rollback

**Automatic:** a failed deploy (container unhealthy, health check fails) restores the previous release and exits non-zero, so the Actions run turns red. Demonstrate it on **staging**: introduce a deliberate failure, e.g. make `/api/health` return 500 in `backend/src/app.js`, push to `develop`, and watch the log say it is rolling back; revert the change afterwards.

**Manual:**

```bash
cat /var/lib/healthcare-deploy/staging.current /var/lib/healthcare-deploy/staging.previous
scripts/rollback.sh staging              # previous release
scripts/rollback.sh production <tag>     # a specific kept tag
```

or GitHub → Actions → **Rollback** → *Run workflow*. The last 5 image tags are kept.

Migrations are forward-only: keep them additive so the previous release still works; for an incompatible schema change restore a backup.

![Failed deploy auto-rollback](docs/screenshots/v2-36-auto-rollback.png)

> 📸 Deploy log lines showing the failed health check and "rolling back to <previous tag>", and the red Actions run.

![Manual rollback workflow](docs/screenshots/v2-37-manual-rollback.png)

> 📸 Actions → **Rollback** run (green) and `docker compose -p hc-staging ps` showing the old image tag.

---

## 17. Security measures

| Area | Implementation |
|---|---|
| Passwords | bcrypt hashes; 8–72 characters with at least one letter and one digit |
| Sessions | JWT (8 h), `JWT_SECRET` ≥ 32 chars required at start-up |
| Brute force | `express-rate-limit` on auth + Nginx `limit_req` on `/api/auth/` (returns 429) |
| Authorization | `requireRole` middleware; patients restricted to own appointments |
| Network | only Nginx publishes ports; backend and DB internal; `/metrics` returns 404 publicly; Prometheus bound to 127.0.0.1 |
| Transport | HTTPS only, HTTP→HTTPS redirect, HSTS |
| Secrets | `/etc/healthcare/*.env` and `cloudflare.ini` are `chmod 600`, exist only on the server; `.gitignore` blocks `.env`, keys, DB dumps |
| Containers | backend runs as non-root |
| SQL | parameterized queries; unique partial index prevents double booking even under concurrency |
| Data | fictional only; backups under `/var/backups` (mode 750) |

![Security headers](docs/screenshots/v2-38-security-headers.png)

> 📸 `curl -sI https://<domain>/` showing `Strict-Transport-Security`, `X-Content-Type-Options`, etc.; and `nmap`/`ss -tlnp` on the VM showing only 22, 80, 443, 8080, 8443, 3001 and 8025 open (the firewall rules from `setup-vm.sh`) — never 3000 or 5432.

---

## 18. Test plan

Automated results from the development build: **27 API tests** against real PostgreSQL (`cd backend && npm test`) and a **16-step browser end-to-end run** (register, booking, validation, cancel, rebook, RBAC denial, admin status update, mobile layout, no console errors). Run the manual table below on **your VM** and fill in the Result column.

| # | Test | Expected | Result |
|---|---|---|---|
| 1 | Open `https://<domain>` | Homepage loads over HTTPS | ☐ |
| 2 | Register new patient | Account created, logged in | ☐ |
| 3 | Login with wrong password | Error, no token | ☐ |
| 4 | View / search doctors | Filtered list | ☐ |
| 5 | Book appointment | Confirmation + "booked" email | ☐ |
| 6 | Incomplete form | Validation errors | ☐ |
| 7 | Past date / occupied slot | 400 / 409 | ☐ |
| 8 | My Appointments | Only own appointments | ☐ |
| 9 | Cancel appointment | Status Cancelled, email, slot free | ☐ |
| 10 | Patient opens `/admin` | Denied | ☐ |
| 11 | Admin updates status | Status changes, "confirmed" email | ☐ |
| 12 | `/metrics` from outside | 404 | ☐ |
| 13 | Prometheus targets | All UP | ☐ |
| 14 | Backup then restore | Data recovered | ☐ |
| 15 | Failed deploy | Auto-rollback, previous release serving | ☐ |
| 16 | Manual rollback workflow | Previous tag restored | ☐ |
| 17 | Push to `develop` / `main` | Staging / production auto-deploy | ☐ |
| 18 | Reboot VM | Containers back (`restart: unless-stopped`) | ☐ |

![Backend tests](docs/screenshots/v2-39-npm-test.png)

> 📸 `cd backend && npm test` — `pass 27`, `fail 0` (needs a local test PostgreSQL; see §20).

---

## 19. Troubleshooting (problems we actually hit)

| Symptom | Cause | Fix |
|---|---|---|
| `fatal: ... empty ident name` | Git identity missing | `git config --global user.name / user.email` |
| `git status` lists your whole home folder | `git init` in `~` | `rm -rf ~/.git`, init inside the project |
| `./config.sh: No such file` | Runner not downloaded/extracted | Run the `curl` + `tar` steps first |
| `permission denied ... docker.sock` in a workflow | Runner user not in `docker` group / runner not restarted | `sudo usermod -aG docker vagrant`; `sudo ./svc.sh stop && sudo ./svc.sh start` |
| Workflow fails: `docker: command not found` | Docker not installed | `sudo RUNNER_USER=vagrant bash scripts/setup-vm.sh` |
| Deploy says "No TLS certificate" | Certificate not issued for that env | `scripts/init-letsencrypt.sh <env>` first |
| `echo '…token = …` hangs at `>` prompt | Unclosed quote | Use `nano /etc/healthcare/cloudflare.ini` |
| certbot: "Invalid format for Authorization header" / authentication error | Token typo, extra spaces/quotes, or too few permissions | Re-create token (Zone → DNS → Edit), rewrite file with nano, re-verify (`"status":"active"`) |
| Name does not resolve (`Could not resolve host`) | Record misspelled (`healtcare2`) or wrong IP (a `172.x` Docker IP instead of the `192.168.x` LAN IP) | Fix record in Cloudflare; check with `dig +short <name> @1.1.1.1` |
| `dig` works on 1.1.1.1 but not on the router/VM | Router DNS-rebind protection or cached negative answer | Use `@1.1.1.1`, flush cache (`sudo resolvectl flush-caches` on Ubuntu; Mac: `sudo dscacheutil -flushcache; sudo killall -HUP mDNSResponder`), or add a hosts-file entry |
| `bind: address already in use` on 80/443 | Old v1 Nginx still running | `sudo systemctl disable --now nginx healthcare-backend` |
| `vagrant up` hangs / VM stuck "saving"; SSH port 2249 collision | VM left in saved state, port forwarding collision | `VBoxManage list vms`; `VBoxManage discardstate <vm-name>`; `vagrant up` |
| 502 from Nginx | Backend unhealthy | `docker compose -p hc-production logs backend`; previous release auto-restored on failed deploy |
| Backend restarts: "JWT_SECRET … required" | Env file missing/short secret | Fix `/etc/healthcare/<env>.env` (≥ 32 chars) |
| Staging has no email | By design | Open Mailpit `:8025` |
| Production has no email | SMTP not set/wrong | Check `SMTP_*` (Gmail needs an App Password); see `emails_total{result="error"}` |
| Phone cannot open the site | VM IP is LAN-only | Same Wi-Fi + bridged network, or Cloudflare Tunnel |

Useful commands:

```bash
docker compose -p hc-production ps
docker compose -p hc-production logs -f backend
docker exec -it $(docker compose -p hc-production ps -q db) psql -U healthcare healthcare
```

---

## 20. Local development

```bash
# API tests (needs a PostgreSQL database)
cd backend && npm ci
TEST_DATABASE_URL=postgres://user:pass@localhost:5432/healthcare_test npm test

# Run the API
DATABASE_URL=postgres://user:pass@localhost:5432/healthcare \
ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD=Admin12345 JWT_SECRET=$(openssl rand -hex 32) npm run dev

# Frontend (proxies /api to :3000)
cd frontend && npm ci && npm run lint && npm run dev
```

---

## 21. Limits worth knowing

- v1 SQLite data is not migrated; v2 starts with seeded doctors and no appointments.
- JWT is stored in `localStorage` (simple, but readable by an XSS bug). A real system should use httpOnly cookies.
- One VM runs both environments, so staging is not hardware-isolated from production.
- No Alertmanager: alerts are visible in Prometheus/Grafana but not sent anywhere.
- Let's Encrypt DNS-01 works with a private IP, but the site is only reachable from your own network.

---

## 22. Screenshot checklist

| Files | Proves |
|---|---|
| `v2-00-architecture` | Architecture |
| `v2-01`, `02` | VM and network |
| `v2-03`, `04` | GitHub branches, runner |
| `v2-05`, `06` | VM prepared, secrets protected |
| `v2-07`, `08`, `09` | DNS, token scope, certificate |
| `v2-10` … `13` | Staging deploy (script, containers, browser, Actions) |
| `v2-14` … `17` | Production deploy, `/metrics` hidden |
| `v2-18` … `29` | Register, login, book, duplicate, cancel, admin, RBAC, email, reminder, DB |
| `v2-30` … `33` | Prometheus, Grafana, alerts |
| `v2-34`, `35` | Backup and restore |
| `v2-36`, `37` | Automatic and manual rollback |
| `v2-38` | Security headers / closed ports |
| `v2-39` | Automated tests |
=======
| URL | `https://health.kbsingh.com.np` | `https://staging-health.kbsingh.com.np:8443` |
| Compose project | `hc-production` | `hc-staging` |
| Database | own volume | own volume |
| Email | real SMTP | caught by Mailpit at `http://<VM>:8025` |
| Config | `/etc/healthcare/production.env` | `/etc/healthcare/staging.env` |

## Accounts and roles

- **Admin** is created at first start from `ADMIN_EMAIL` / `ADMIN_PASSWORD` in the env file (generated by the setup script). View with `sudo cat /etc/healthcare/production.env`.
- **Patients** register themselves. Patients can only see and cancel their own appointments. Admins see everything, change any status, and cannot book.

## Setup on the VM (one time)

1. **Push this repo** to GitHub (one repo, branches `main` and `develop`). Register a self-hosted runner for it (repo → Settings → Actions → Runners), as the `vagrant` user, installed as a service. Runners are per repository, so the old runners don't apply.
2. **DNS (Cloudflare):** `A` records `health` and `staging-health` → the VM IP, **DNS only**.
3. **Cloudflare API token:** My Profile → API Tokens → Create → "Edit zone DNS" for your zone.
4. On the VM, from the repo checkout:
   ```bash
   sudo RUNNER_USER=vagrant bash scripts/setup-vm.sh
   ```
   Installs Docker, **stops the old Nginx/systemd stack**, creates `/etc/healthcare/*.env` with generated secrets, nightly backup cron, firewall rules.
5. Edit `/etc/healthcare/production.env` and `staging.env`: `LE_EMAIL`, and SMTP settings for production. Put the token in `/etc/healthcare/cloudflare.ini`:
   `dns_cloudflare_api_token = <token>`
6. Restart the runner service so it gets the `docker` group: `sudo ./svc.sh stop && sudo ./svc.sh start`.
7. Certificates and first deploy (as `vagrant`):
   ```bash
   scripts/init-letsencrypt.sh staging    && scripts/deploy.sh staging
   scripts/init-letsencrypt.sh production && scripts/deploy.sh production
   scripts/deploy-monitoring.sh
   ```
   No Cloudflare token yet? `scripts/dev-selfsigned-cert.sh <env>` gives a self-signed certificate for a lab test (browser warning; use `CURL_INSECURE=1 scripts/deploy.sh <env>`).

After that, `git push origin develop` deploys staging and `git push origin main` deploys production.

## Deployment, rollback, backups

- **Deploy** (`scripts/deploy.sh <env> [tag]`): checks the certificate, builds images tagged with the commit SHA, takes a pre-deploy database backup, starts the new release, waits for container health checks and calls `https://<domain>/api/health` through Nginx. If anything fails it **restarts the previous release automatically** and exits non-zero (the Actions run turns red).
- **Manual rollback:** Actions → *Rollback* → Run workflow, or `scripts/rollback.sh production [tag]`. The last 5 image tags are kept.
- Migrations are forward-only. Keep them additive so the previous release still works; if a schema change is incompatible, restore a backup.
- **Backups:** nightly 02:00 (production) / 02:30 (staging) to `/var/backups/healthcare/<env>/`, 14 days retention. Manual: `scripts/backup.sh production`. Optional off-site copy: set `BACKUP_S3_URI=s3://bucket/path`.
- **Restore:** `scripts/restore.sh production /var/backups/healthcare/production/<file>.sql.gz` (asks for confirmation, takes a safety backup first, stops the backend during the restore).

## Monitoring

- Grafana: `http://<VM-IP>:3001`, user `admin`, password in `/etc/healthcare/monitoring.env`. Dashboard **Healthcare overview** is pre-provisioned (request rate, p95 latency, status codes, appointments by status, bookings/cancellations, emails, memory, VM CPU).
- Prometheus listens on `127.0.0.1:9090` only: `ssh -L 9090:127.0.0.1:9090 vagrant@<VM>`.
- Alert rules (backend down, 5xx rate, slow requests, disk almost full) are visible in Prometheus/Grafana. There is no Alertmanager, so nothing is emailed yet.

## Local development

```bash
cd backend && npm ci && TEST_DATABASE_URL=postgres://user:pass@localhost:5432/healthcare_test npm test
# run the API: DATABASE_URL=... ADMIN_EMAIL=a@b.co ADMIN_PASSWORD=Admin12345 npm run dev
cd frontend && npm ci && npm run dev      # proxies /api to :3000
```

## Troubleshooting

| Symptom | Cause / fix |
|---|---|
| `permission denied ... docker.sock` in a workflow | Runner user not in the `docker` group, or runner not restarted after `setup-vm.sh` |
| Deploy says "No TLS certificate" | Run `scripts/init-letsencrypt.sh <env>` first |
| certbot: "Invalid request headers / authentication" | Wrong or under-scoped Cloudflare token in `/etc/healthcare/cloudflare.ini` |
| `bind: address already in use` on 80/443 | Old Nginx still running: `sudo systemctl disable --now nginx healthcare-backend` |
| 502 from Nginx | `docker compose -p hc-production logs backend`; the previous release is restored automatically if a deploy caused it |
| Backend restarts, "JWT_SECRET ... required" | Env file missing/short `JWT_SECRET` (needs 32+ characters) |
| No emails in staging | Open Mailpit on port 8025; staging never sends real mail |
| No emails in production | Check `SMTP_*` (Gmail needs an App Password); failures are logged and counted in `emails_total{result="error"}` |
| Phone can't open the site | VM IP is on your LAN only; use the same Wi-Fi or a Cloudflare Tunnel |

Useful commands: `docker compose -p hc-production ps`, `docker compose -p hc-production logs -f backend`, `docker exec -it $(docker compose -p hc-production ps -q db) psql -U healthcare healthcare`.

## Limits worth knowing

- Data from the v1 SQLite database is not migrated; v2 starts with the seeded doctors and an empty appointment list.
- Login tokens are stored in the browser's `localStorage` (simple, but readable by any XSS bug). Fine for this lab; use httpOnly cookies for a real system.
- One VM runs both environments, so staging is not a hardware-isolated copy of production.
>>>>>>> origin/main
