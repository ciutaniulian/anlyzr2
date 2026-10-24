#!/usr/bin/env bash
set -euo pipefail
APP_DIR="${APP_DIR:-/opt/anlyzr}"
[ "$(id -u)" -eq 0 ] || { echo 'Run with sudo.' >&2; exit 1; }
[ "$APP_DIR" = /opt/anlyzr ] || { echo 'Host units require /opt/anlyzr.' >&2; exit 1; }
chown -R root:root "$APP_DIR/scripts" "$APP_DIR/docker-compose.aws-test.yml" "$APP_DIR/deployment.env"
chmod -R go-w "$APP_DIR/scripts"
chmod 0600 "$APP_DIR/deployment.env"
chmod 0755 "$APP_DIR"/scripts/*.sh
bash "$APP_DIR/scripts/aws-metadata-firewall.sh"
mkdir -p /etc/systemd/system/docker.service.d
cat > /etc/systemd/system/docker.service.d/anlyzr-metadata.conf <<'UNIT'
[Service]
# Reapply firewall before Docker restores containers on every daemon start.
ExecStartPre=/bin/bash /opt/anlyzr/scripts/aws-metadata-firewall.sh
UNIT
cat > /etc/systemd/system/anlyzr.service <<'UNIT'
[Unit]
Description=Private Anlyzr deployment
Requires=docker.service
After=docker.service network-online.target
Wants=network-online.target
[Service]
Type=oneshot
RemainAfterExit=yes
WorkingDirectory=/opt/anlyzr
EnvironmentFile=/opt/anlyzr/deployment.env
ExecStart=/bin/bash /opt/anlyzr/scripts/aws-deploy.sh
ExecStop=/bin/bash /opt/anlyzr/scripts/teardown-aws-test.sh stop-only
[Install]
WantedBy=multi-user.target
UNIT
cat > /etc/systemd/system/anlyzr-backup.service <<'UNIT'
[Unit]
Description=Anlyzr PostgreSQL backup to private S3
Requires=docker.service
After=docker.service
[Service]
Type=oneshot
EnvironmentFile=/opt/anlyzr/deployment.env
ExecStart=/bin/bash /opt/anlyzr/scripts/backup-postgres-s3.sh
UNIT
cat > /etc/systemd/system/anlyzr-backup.timer <<'UNIT'
[Unit]
Description=Anlyzr six-hourly backup
[Timer]
OnCalendar=*-*-* 00,06,12,18:00:00
Persistent=true
[Install]
WantedBy=timers.target
UNIT
systemctl daemon-reload
systemctl enable anlyzr.service anlyzr-backup.timer
echo 'Units installed. Start anlyzr.service, then verify restore before enabling testers.'
