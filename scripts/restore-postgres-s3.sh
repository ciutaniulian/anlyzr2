#!/usr/bin/env bash
set -euo pipefail
umask 077
SCRIPT_DIR=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
source "$SCRIPT_DIR/aws-compose.sh"
BACKUP_BUCKET=$(backup_bucket)
: "${BACKUP_BUCKET:?Set BACKUP_S3_BUCKET in deployment.env}"
AWS_REGION="${AWS_REGION:-eu-central-1}"
DB_USER="${POSTGRES_USER:-anlyzr}"
DB_NAME="${POSTGRES_DB:-anlyzr}"
MODE="${2:-verify}"
case "$MODE" in verify|restore-live) ;; *) echo 'Mode must be verify or restore-live' >&2; exit 2 ;; esac
CONTAINER_NAME=$(postgres_id)
VERIFY_DB="anlyzr_verify_$(date +%s)_$$"
TARGET_KEY="${1:-}"
if [ -z "$TARGET_KEY" ]; then
  TARGET_KEY=$(aws s3api list-objects-v2 --bucket "$BACKUP_BUCKET" --prefix backups/ \
    --region "$AWS_REGION" --query 'sort_by(Contents, &LastModified)[-1].Key' --output text)
fi
[[ "$TARGET_KEY" == backups/*.dump ]] || { echo '[restore] No valid backup key found.' >&2; exit 1; }
TMP_DUMP=$(mktemp)
CONTAINER_DUMP="/tmp/$VERIFY_DB.dump"
cleanup() {
  if [ "$MODE" = verify ]; then docker exec "$CONTAINER_NAME" dropdb -U "$DB_USER" --if-exists "$VERIFY_DB" >/dev/null 2>&1 || true; fi
  docker exec "$CONTAINER_NAME" rm -f "$CONTAINER_DUMP" >/dev/null 2>&1 || true
  rm -f -- "$TMP_DUMP"
}
trap cleanup EXIT
aws s3 cp "s3://$BACKUP_BUCKET/$TARGET_KEY" "$TMP_DUMP" --region "$AWS_REGION" --only-show-errors
EXPECTED=$(aws s3api head-object --bucket "$BACKUP_BUCKET" --key "$TARGET_KEY" \
  --region "$AWS_REGION" --query 'Metadata.sha256' --output text)
ACTUAL=$(sha256sum "$TMP_DUMP" | cut -d ' ' -f 1)
[[ "$EXPECTED" =~ ^[a-f0-9]{64}$ && "$ACTUAL" = "$EXPECTED" ]] || { echo '[restore] Missing/mismatched checksum.' >&2; exit 1; }
docker cp "$TMP_DUMP" "$CONTAINER_NAME:$CONTAINER_DUMP"
if [ "$MODE" = verify ]; then
  docker exec "$CONTAINER_NAME" createdb -U "$DB_USER" "$VERIFY_DB"
  TARGET_DB="$VERIFY_DB"
else
  echo '[restore] Live restore requires application downtime and explicit confirmation.'
  read -r -p 'Type RESTORE-CONFIRM: ' CONFIRM
  [ "$CONFIRM" = RESTORE-CONFIRM ] || exit 1
  compose stop backend frontend
  TARGET_DB="$DB_NAME"
fi
docker exec "$CONTAINER_NAME" pg_restore --exit-on-error --single-transaction --no-owner \
  --clean --if-exists -U "$DB_USER" -d "$TARGET_DB" "$CONTAINER_DUMP"
docker exec -i "$CONTAINER_NAME" psql -v ON_ERROR_STOP=1 -U "$DB_USER" -d "$TARGET_DB" <<'SQL'
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM flyway_schema_history WHERE success)
     OR EXISTS (SELECT 1 FROM flyway_schema_history WHERE NOT success) THEN
    RAISE EXCEPTION 'Invalid migration history';
  END IF;
END $$;
SELECT count(*) AS restored_users FROM users;
SELECT count(*) AS restored_projects FROM projects;
SELECT count(*) AS restored_subscriptions FROM subscriptions;
SQL
echo '[restore] Checksum, transaction restore, migration history and core tables verified.'
if [ "$MODE" = restore-live ]; then echo 'Application remains stopped. Inspect data before restarting.'; fi
