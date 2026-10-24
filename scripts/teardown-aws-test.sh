#!/usr/bin/env bash
set -euo pipefail
SCRIPT_DIR=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
source "$SCRIPT_DIR/aws-compose.sh"
case "${1:-backup}" in
  backup) bash "$SCRIPT_DIR/backup-postgres-s3.sh" ;;
  stop-only) ;;
  *) echo 'Usage: teardown-aws-test.sh [backup|stop-only]' >&2; exit 2 ;;
esac
# No volume or AWS deletion here; a failed requested backup prevents shutdown.
compose stop
echo '[teardown] Containers stopped; database volume retained. AWS billing may continue.'
echo 'After verifying restore, delete the stack explicitly from the owner workstation.'
echo 'The retained backup bucket and ECR repositories still incur storage charges.'
