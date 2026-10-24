#!/usr/bin/env bash
set -euo pipefail
umask 077
SCRIPT_DIR=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
source "$SCRIPT_DIR/aws-compose.sh"
BACKUP_BUCKET=$(backup_bucket)
: "${BACKUP_BUCKET:?Set BACKUP_S3_BUCKET in deployment.env}"
AWS_REGION="${AWS_REGION:-us-east-1}"
CONTAINER_NAME=$(postgres_id)
DB_USER="${POSTGRES_USER:-anlyzr}"
DB_NAME="${POSTGRES_DB:-anlyzr}"
TMP_BACKUP=$(mktemp)
trap 'rm -f -- "$TMP_BACKUP"' EXIT
docker exec "$CONTAINER_NAME" pg_dump -U "$DB_USER" -d "$DB_NAME" -Fc > "$TMP_BACKUP"
[ -s "$TMP_BACKUP" ] || { echo '[backup] Empty dump; refusing upload.' >&2; exit 1; }
DIGEST=$(sha256sum "$TMP_BACKUP" | cut -d ' ' -f 1)
KEY="backups/anlyzr_$(date -u +%Y%m%d_%H%M%S)_$(cat /proc/sys/kernel/random/uuid).dump"
aws s3 cp "$TMP_BACKUP" "s3://$BACKUP_BUCKET/$KEY" --region "$AWS_REGION" \
  --sse AES256 --metadata "sha256=$DIGEST" --only-show-errors
echo "[backup] Uploaded $KEY with SHA-256 metadata; restore verification is separate."
