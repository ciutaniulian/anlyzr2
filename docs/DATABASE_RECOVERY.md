# Local database backup and recovery

Requires Python 3. Run from the repository root with the Compose `postgres` service running. The script uses the container's PostgreSQL 16 tools and its `POSTGRES_USER`, `POSTGRES_PASSWORD`, and `POSTGRES_DB` environment variables. Passwords are never added to PostgreSQL command arguments.

```powershell
New-Item -ItemType Directory -Force backups
python scripts/database-recovery.py backup backups/local-20261002.dump
python scripts/database-recovery.py restore backups/local-20261002.dump
```

Use a different archive name for each backup. Existing files are refused. Failed backups remove their incomplete output; successful backups are preserved. Native Unix backups are created with owner-only permissions; on Windows, protect the destination folder with your account's access controls. Protect the archive as sensitive application data and keep a copy outside the database volume. These are database archives, not cluster/role backups.

Restore creates a unique `anlyzr_recovery_*` database by default and prints its name. An optional `--database anlyzr_recovery_example` selects a new target. **All existing databases are refused**, including empty ones; there is no destructive restore mode. The application continues using its configured database until you deliberately change `DATABASE_URL` to the recovered database and restart the backend. Do not point an active application at the recovery target during the restore.

Restore validates the archive before creating the target and applies it in one transaction, stopping on errors. If it fails after creating the target, the new empty database remains for inspection; retry with a fresh name. Archive ownership and grants are omitted so restored objects belong to the connection user. That user needs permission to create databases and any extensions required by the archive.

## Native PostgreSQL / Ubuntu WSL

Install matching PostgreSQL 16 client tools on the command PATH. `--native` uses standard `PGHOST`, `PGPORT`, `PGUSER`, and `PGPASSWORD` environment variables (or a PostgreSQL password file). Set credentials in your environment; do not put passwords in the command line. `PGDATABASE` or `--database` must identify the source for backup.

```bash
export PATH=/usr/lib/postgresql/16/bin:$PATH
export PGHOST=127.0.0.1 PGPORT=5433 PGUSER=anlyzr
# Set PGPASSWORD securely in this shell, or use ~/.pgpass with mode 0600.
python3 scripts/database-recovery.py --native backup /path/to/new-backup.dump --database source_database
python3 scripts/database-recovery.py --native restore /path/to/new-backup.dump
```

The runnable check initializes and stops a private PostgreSQL 16 cluster using a private Unix socket with TCP disabled. It never connects to existing clusters. It retains its backup, data directory, server log and report under a uniquely named directory in your home directory:

```powershell
wsl -d Ubuntu -- bash -lc 'cd /mnt/d/anlyzr2 && python3 scripts/test-database-recovery.py'
```

This checks schema/data round-trip, Unicode, a view, an identity sequence, archive preservation, refusal to overwrite a backup, refusal to restore into an existing database, and refusal of an invalid archive before creating a target. Run as a regular Linux user; `initdb` refuses root. Docker Compose invocations remain unverified on this host while Docker Desktop cannot start.

On 2026-10-02 this command passed against PostgreSQL 16.15 in Ubuntu WSL. A subsequent run also checked owner-only archive permissions; its evidence is retained at `/home/ciuta/anlyzr-recovery-check-wdop1lk_/report.txt`, with `roundtrip.dump` and `server.log` alongside it. The private test cluster was stopped after verification. The earlier round-trip report remains at `/home/ciuta/anlyzr-recovery-check-lq85iy9m/report.txt`.

