#!/usr/bin/env bash
# Explicit paths and project name keep scripts independent of the working directory.
APP_DIR="${APP_DIR:-/opt/anlyzr}"
compose() {
  docker compose --project-name anlyzr --project-directory "$APP_DIR" \
    --env-file "$APP_DIR/.env" --env-file "$APP_DIR/deployment.env" \
    -f "$APP_DIR/docker-compose.aws-test.yml" "$@"
}
postgres_id() {
  local id
  id=$(compose ps -q postgres)
  [ -n "$id" ] || { echo '[postgres] No running database container.' >&2; return 1; }
  printf '%s' "$id"
}
backup_bucket() {
  if [ -n "${BACKUP_S3_BUCKET:-}" ]; then printf '%s' "$BACKUP_S3_BUCKET"; return; fi
  sed -n 's/^BACKUP_S3_BUCKET=\([a-z0-9.-]*\)$/\1/p' "$APP_DIR/deployment.env" | head -n 1
}
