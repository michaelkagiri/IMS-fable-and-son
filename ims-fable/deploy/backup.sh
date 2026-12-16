#!/bin/bash
# Daily backup script for Internet Management System
# Run via cron: 0 2 * * * /path/to/backup.sh

set -euo pipefail

# Configuration
BACKUP_DIR="/opt/internet-mgmt/backups"
MONGO_URI="${MONGODB_URI:-mongodb://localhost:27017/internet-mgmt}"
RETENTION_DAYS=30
DATE=$(date +%Y%m%d-%H%M%S)
BACKUP_NAME="internet-mgmt-${DATE}"

# Create backup directory
mkdir -p "${BACKUP_DIR}"

echo "Starting backup: ${BACKUP_NAME}"

# MongoDB dump
echo "Dumping MongoDB..."
mongodump --uri="${MONGO_URI}" --out="${BACKUP_DIR}/${BACKUP_NAME}" --gzip

if [ $? -ne 0 ]; then
    echo "ERROR: mongodump failed"
    exit 1
fi

# Create tar.gz archive
echo "Creating archive..."
cd "${BACKUP_DIR}"
tar -czf "${BACKUP_NAME}.tar.gz" "${BACKUP_NAME}"
rm -rf "${BACKUP_NAME}"

# Verify backup
if [ ! -f "${BACKUP_DIR}/${BACKUP_NAME}.tar.gz" ]; then
    echo "ERROR: Backup file not created"
    exit 1
fi

BACKUP_SIZE=$(du -h "${BACKUP_DIR}/${BACKUP_NAME}.tar.gz" | cut -f1)
echo "Backup created: ${BACKUP_NAME}.tar.gz (${BACKUP_SIZE})"

# Clean old backups
echo "Cleaning backups older than ${RETENTION_DAYS} days..."
find "${BACKUP_DIR}" -name "internet-mgmt-*.tar.gz" -mtime +${RETENTION_DAYS} -delete

# List remaining backups
echo "Remaining backups:"
ls -lh "${BACKUP_DIR}"/internet-mgmt-*.tar.gz 2>/dev/null || echo "No backups found"

echo "Backup completed successfully"