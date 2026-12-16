#!/bin/bash
# Restore script for Internet Management System
# Usage: ./restore.sh <backup-file.tar.gz>

set -euo pipefail

if [ $# -ne 1 ]; then
    echo "Usage: $0 <backup-file.tar.gz>"
    echo "Available backups:"
    ls -lh /opt/internet-mgmt/backups/internet-mgmt-*.tar.gz 2>/dev/null || echo "No backups found"
    exit 1
fi

BACKUP_FILE="$1"
MONGO_URI="${MONGODB_URI:-mongodb://localhost:27017/internet-mgmt}"
TEMP_DIR="/tmp/internet-mgmt-restore-$$"

if [ ! -f "${BACKUP_FILE}" ]; then
    echo "ERROR: Backup file not found: ${BACKUP_FILE}"
    exit 1
fi

echo "Restoring from: ${BACKUP_FILE}"

# Extract backup
mkdir -p "${TEMP_DIR}"
echo "Extracting..."
tar -xzf "${BACKUP_FILE}" -C "${TEMP_DIR}"

# Find the extracted directory
EXTRACTED_DIR=$(find "${TEMP_DIR}" -maxdepth 1 -type d -name "internet-mgmt-*" | head -1)
if [ -z "${EXTRACTED_DIR}" ]; then
    echo "ERROR: Could not find extracted backup directory"
    rm -rf "${TEMP_DIR}"
    exit 1
fi

echo "Restoring MongoDB..."
mongorestore --uri="${MONGO_URI}" --gzip --drop "${EXTRACTED_DIR}"

if [ $? -ne 0 ]; then
    echo "ERROR: mongorestore failed"
    rm -rf "${TEMP_DIR}"
    exit 1
fi

# Cleanup
rm -rf "${TEMP_DIR}"

echo "Restore completed successfully"
echo "You may need to restart the backend: docker compose restart backend"