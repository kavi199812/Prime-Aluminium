#!/usr/bin/env bash
# =============================================================================
# Prime Aluminium (Pvt) Ltd. — Daily Automated MySQL Backup Script
# Install to: /usr/local/bin/prime-aluminium-backup.sh (chmod 700)
# Credentials: /root/.my.cnf (chmod 600) — NEVER put DB password on the CLI.
# Cron (02:00 LKT daily):
#   0 2 * * * /usr/local/bin/prime-aluminium-backup.sh >> /var/log/prime-mysql-backup.log 2>&1
# =============================================================================
set -euo pipefail

DB_NAME="prime_aluminium"
BACKUP_DIR="/var/backups/prime-aluminium/mysql"
RETENTION_DAYS=30
TIMESTAMP="$(date -u +%Y-%m-%d_%H-%M-%S)"
OUT_FILE="${BACKUP_DIR}/${DB_NAME}_${TIMESTAMP}.sql.gz"

umask 077
mkdir -p "${BACKUP_DIR}"

echo "[$(date -Is)] Starting MySQL backup for ${DB_NAME}..."

# --single-transaction produces a consistent InnoDB snapshot without locking tables
mysqldump \
  --defaults-extra-file=/root/.my.cnf \
  --single-transaction \
  --quick \
  --routines \
  --triggers \
  --hex-blob \
  "${DB_NAME}" | gzip -9 > "${OUT_FILE}"

# Verify archive integrity before pruning old backups
gzip -t "${OUT_FILE}"
sha256sum "${OUT_FILE}" > "${OUT_FILE}.sha256"

# Prune backups older than RETENTION_DAYS
find "${BACKUP_DIR}" -type f \( -name "${DB_NAME}_*.sql.gz" -o -name "${DB_NAME}_*.sql.gz.sha256" \) -mtime "+${RETENTION_DAYS}" -delete

echo "[$(date -Is)] Backup complete: ${OUT_FILE} ($(du -h "${OUT_FILE}" | cut -f1))"
