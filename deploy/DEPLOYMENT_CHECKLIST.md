# Prime Aluminium (Pvt) Ltd. — Ubuntu VPS Production Deployment Checklist

Target stack: **Ubuntu 24.04 LTS**, **Nginx**, **PHP 8.4-FPM + Laravel 11**, **MySQL 8.0**, **Node.js 22 LTS + Next.js 15 (PM2)**, **Certbot (Let's Encrypt SSL)**.

---

## 1. Server Hardening & Firewall
- [ ] Create non-root deploy user (`deploy`) with SSH key authentication; disable root SSH password login in `/etc/ssh/sshd_config` (`PermitRootLogin no`, `PasswordAuthentication no`).
- [ ] Enable UFW firewall allowing only SSH, HTTP, and HTTPS:
  ```bash
  sudo ufw allow OpenSSH
  sudo ufw allow 'Nginx Full'
  sudo ufw enable
  ```
- [ ] Set server timezone to Sri Lanka (`Asia/Colombo`) and enable `unattended-upgrades`:
  ```bash
  sudo timedatectl set-timezone Asia/Colombo
  sudo apt install -y unattended-upgrades fail2ban
  ```

## 2. Install Runtime Packages
- [ ] Install Nginx, MySQL 8, PHP 8.4-FPM (with required extensions: `mysql`, `bcmath`, `mbstring`, `xml`, `curl`, `zip`, `intl`), Composer, Node.js 22 LTS, PM2, and Certbot:
  ```bash
  sudo apt update
  sudo apt install -y nginx mysql-server php8.4-fpm php8.4-mysql php8.4-bcmath \
    php8.4-mbstring php8.4-xml php8.4-curl php8.4-zip php8.4-intl unzip git certbot python3-certbot-nginx
  sudo npm install -g pm2
  ```

## 3. MySQL Setup & Least-Privilege Credentials
- [ ] Run `sudo mysql_secure_installation` and ensure MySQL binds strictly to `127.0.0.1`.
- [ ] Create production database and dedicated app user (never use `root` for Laravel):
  ```sql
  CREATE DATABASE prime_aluminium CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
  CREATE USER 'prime_app'@'127.0.0.1' IDENTIFIED BY '<STRONG_RANDOM_PASSWORD>';
  GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, INDEX, REFERENCES ON prime_aluminium.* TO 'prime_app'@'127.0.0.1';
  FLUSH PRIVILEGES;
  ```
- [ ] Create read-only backup user (`prime_backup`) for daily dumps:
  ```sql
  CREATE USER 'prime_backup'@'127.0.0.1' IDENTIFIED BY '<STRONG_BACKUP_PASSWORD>';
  GRANT SELECT, LOCK TABLES, SHOW VIEW, TRIGGER, EVENT ON prime_aluminium.* TO 'prime_backup'@'127.0.0.1';
  FLUSH PRIVILEGES;
  ```

## 4. Deploy Backend (`/var/www/prime-aluminium/backend`)
- [ ] Clone repository to `/var/www/prime-aluminium` and install production PHP dependencies:
  ```bash
  cd /var/www/prime-aluminium/backend
  composer install --no-dev --optimize-autoloader --no-interaction
  ```
- [ ] Configure `backend/.env` (`chmod 600`):
  ```dotenv
  APP_NAME="Prime Aluminium"
  APP_ENV=production
  APP_DEBUG=false
  APP_URL=https://app.primealuminium.lk

  DB_CONNECTION=mysql
  DB_HOST=127.0.0.1
  DB_PORT=3306
  DB_DATABASE=prime_aluminium
  DB_USERNAME=prime_app
  DB_PASSWORD=<STRONG_RANDOM_PASSWORD>

  SESSION_DRIVER=database
  SESSION_LIFETIME=120
  SESSION_ENCRYPT=true
  SESSION_SECURE_COOKIE=true
  SESSION_HTTP_ONLY=true
  SESSION_SAME_SITE=lax
  SESSION_DOMAIN=app.primealuminium.lk

  FRONTEND_URL=https://app.primealuminium.lk
  SANCTUM_STATEFUL_DOMAINS=app.primealuminium.lk
  ```
- [ ] Generate key, run migrations, cache config/routes/views, and set permissions:
  ```bash
  php artisan key:generate
  php artisan migrate --force
  php artisan config:cache
  php artisan route:cache
  php artisan view:cache
  sudo chown -R www-data:www-data storage bootstrap/cache
  sudo chmod -R 775 storage bootstrap/cache
  ```
- [ ] **Do NOT run `DatabaseSeeder` in production** with default test passwords. Create real company accounts (`owner`, `accountant`, `estimator`) via `php artisan tinker` using strong unique passwords.

## 5. Build & Start Frontend (`/var/www/prime-aluminium/frontend`)
- [ ] Set `frontend/.env.production.local`:
  ```dotenv
  NEXT_PUBLIC_API_URL=https://app.primealuminium.lk
  ```
- [ ] Install dependencies, build production bundle, and start via PM2:
  ```bash
  cd /var/www/prime-aluminium/frontend
  npm ci
  npm run build
  sudo mkdir -p /var/log/pm2 && sudo chown $USER:$USER /var/log/pm2
  pm2 start /var/www/prime-aluminium/deploy/ecosystem.config.js
  pm2 save
  pm2 startup systemd
  ```

## 6. Configure Nginx & Let's Encrypt SSL (Certbot)
- [ ] Point DNS `A` record for `app.primealuminium.lk` to the VPS public IP.
- [ ] Obtain initial certificate (before enabling HTTPS-only server block, or via Certbot nginx plugin):
  ```bash
  sudo mkdir -p /var/www/certbot
  sudo certbot certonly --webroot -w /var/www/certbot -d app.primealuminium.lk
  ```
- [ ] Copy `deploy/nginx.conf` to `/etc/nginx/sites-available/prime-aluminium.conf`, update `server_name`, symlink to `sites-enabled`, test, and reload:
  ```bash
  sudo cp /var/www/prime-aluminium/deploy/nginx.conf /etc/nginx/sites-available/prime-aluminium.conf
  sudo ln -sf /etc/nginx/sites-available/prime-aluminium.conf /etc/nginx/sites-enabled/
  sudo nginx -t && sudo systemctl reload nginx
  ```
- [ ] Verify automatic SSL renewal dry run:
  ```bash
  sudo certbot renew --dry-run
  ```

## 7. Automated Daily MySQL Backups
- [ ] Create `/root/.my.cnf` (`chmod 600`):
  ```ini
  [client]
  host=127.0.0.1
  user=prime_backup
  password=<STRONG_BACKUP_PASSWORD>
  ```
- [ ] Install backup script & test immediately:
  ```bash
  sudo cp /var/www/prime-aluminium/deploy/backup-mysql.sh /usr/local/bin/prime-aluminium-backup.sh
  sudo chmod 700 /usr/local/bin/prime-aluminium-backup.sh
  sudo /usr/local/bin/prime-aluminium-backup.sh
  ```
- [ ] Schedule daily 02:00 AM LKT cron job (`sudo crontab -e`):
  ```cron
  0 2 * * * /usr/local/bin/prime-aluminium-backup.sh >> /var/log/prime-mysql-backup.log 2>&1
  ```
- [ ] Configure off-site backup sync (e.g., `rclone sync /var/backups/prime-aluminium/mysql remote:prime-aluminium-backups`) and test a full restore into a staging database monthly.

## 8. Post-Deployment Security Verification
- [ ] Verify HTTPS & security headers:
  ```bash
  curl -I https://app.primealuminium.lk/login
  ```
  Confirm `Strict-Transport-Security`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, and NO `X-Powered-By` header.
- [ ] Verify `.env` is blocked: `curl -I https://app.primealuminium.lk/.env` returns `404`.
- [ ] Verify Sanctum login cookie attributes in browser DevTools → Application → Cookies: `HttpOnly=✓`, `Secure=✓`, `SameSite=Lax`, and `localStorage` contains zero auth tokens.
- [ ] Verify RBAC live:
  - Sign in as `estimator`: confirm `/api/v1/dashboard` and `/api/v1/audit-logs` return `403`, and `/api/v1/projects` omits `net_profit`.
  - Sign in as `accountant`: confirm `/dashboard` loads, `/api/v1/audit-logs` returns `403`.
  - Sign in as `owner`: confirm `/dashboard` and `/audit-logs` load.
- [ ] Verify `POST /api/v1/login` rate limit returns `429 Too Many Requests` after 5 failed attempts.
