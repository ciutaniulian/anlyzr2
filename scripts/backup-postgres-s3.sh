#!/usr/bin/env bash
set -euo pipefail
umask 077
SCRIPT_DIR=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
source "$SCRIPT_DIR/aws-compose.sh"
BACKUP_BUCKET=$(backup_bucket)
: "${BACKUP_BUCKET:?Set BACKUP_S3_BUCKET in deployment.env}"
AWS_REGION="${AWS_REGION:-eu-central-1}"
CONTAINER_NAME=$(postgres_id)
DB_USER="${POSTGRES_USER:-anlyzr}"
DB_NAME="${POSTGRES_DB:-anlyzr}"
TMP_BACKUP=$(mktemp)
ALERT_TOPIC_ARN="${ALERT_TOPIC_ARN:-$(sed -n 's/^ALERT_TOPIC_ARN=\(.*\)$/\1/p' "$APP_DIR/deployment.env" 2>/dev/null | head -n 1)}"
publish_backup_status() {
  local rc=$?
  rm -f -- "$TMP_BACKUP"
  if [ "$rc" -eq 0 ]; then
    aws cloudwatch put-metric-data --namespace Anlyzr/Operations --metric-name BackupSuccess --value 1 --unit Count --region "$AWS_REGION" >/dev/null 2>&1 || true
  else
    aws cloudwatch put-metric-data --namespace Anlyzr/Operations --metric-name BackupSuccess --value 0 --unit Count --region "$AWS_REGION" >/dev/null 2>&1 || true
    if [ -n "${ALERT_TOPIC_ARN:-}" ]; then
      aws sns publish --topic-arn "$ALERT_TOPIC_ARN" --subject "Anlyzr PostgreSQL backup failed" \
        --message "PostgreSQL backup to s3://$BACKUP_BUCKET failed with exit code $rc" --region "$AWS_REGION" >/dev/null 2>&1 || true
    fi
  fi
}
trap publish_backup_status EXIT
docker exec "$CONTAINER_NAME" pg_dump -U "$DB_USER" -d "$DB_NAME" -Fc > "$TMP_BACKUP"
[ -s "$TMP_BACKUP" ] || { echo '[backup] Empty dump; refusing upload.' >&2; exit 1; }
DIGEST=$(sha256sum "$TMP_BACKUP" | cut -d ' ' -f 1)
BACKUP_UUID=$(cat /proc/sys/kernel/random/uuid 2>/dev/null || uuidgen 2>/dev/null || date +%s%N)
KEY="backups/anlyzr_$(date -u +%Y%m%d_%H%M%S)_${BACKUP_UUID}.dump"
aws s3 cp "$TMP_BACKUP" "s3://$BACKUP_BUCKET/$KEY" --region "$AWS_REGION" \
  --sse AES256 --metadata "sha256=$DIGEST" --only-show-errors
echo "[backup] Uploaded $KEY with SHA-256 metadata; restore verification is separate."
