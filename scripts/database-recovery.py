"""Back up local PostgreSQL and restore only into a new database (Python 3)."""

import argparse
import os
from pathlib import Path
import re
import subprocess
import sys
import uuid


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--native", action="store_true", help="Use installed PostgreSQL tools and PG* environment variables")
    commands = parser.add_subparsers(dest="action", required=True)
    backup = commands.add_parser("backup", help="Write a new custom-format archive")
    backup.add_argument("archive", type=Path)
    backup.add_argument("--database", help="Source database; defaults to POSTGRES_DB in Compose or PGDATABASE with --native")
    restore = commands.add_parser("restore", help="Restore to a fresh database; existing targets are refused")
    restore.add_argument("archive", type=Path)
    restore.add_argument("--database", default="anlyzr_recovery_" + uuid.uuid4().hex[:12], help="New target name; defaults to a unique anlyzr_recovery_* database")
    args = parser.parse_args()
    if args.database and not re.fullmatch(r"[a-z][a-z0-9_]{0,62}", args.database):
        parser.error("Database name must start with a lowercase letter and contain only lowercase letters, digits or underscores (max 63 characters).")

    def command(tool, *options, database=None):
        if args.native:
            result = [tool, "--no-password", *options]
            return result + (["--dbname", database] if database else [])
        # Keep the password inside the container environment, never in command arguments.
        script = 'export PGPASSWORD="$POSTGRES_PASSWORD"; exec "$@" --username "$POSTGRES_USER"'
        if tool == "pg_dump" and not database:
            script += ' --dbname "$POSTGRES_DB"'
        return ["docker", "compose", "exec", "-T", "postgres", "sh", "-c", script, "recovery", tool, "--no-password", *options] + (["--dbname", database] if database else [])

    if args.action == "backup":
        database = args.database or (os.environ.get("PGDATABASE") if args.native else None)
        if args.native and not database:
            parser.error("Native backup requires --database or PGDATABASE.")
        # Exclusive creation prevents accidentally replacing a previous backup.
        with os.fdopen(os.open(args.archive, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), "wb") as archive:
            try:
                subprocess.run(command("pg_dump", "--format=custom", database=database), stdout=archive, check=True)
                archive.flush()
                os.fsync(archive.fileno())
            except BaseException:
                archive.close()
                args.archive.unlink()
                raise
        print(f"Backup saved: {args.archive.resolve()}")
    else:
        with args.archive.open("rb") as archive:
            subprocess.run(command("pg_restore", "--list"), stdin=archive, stdout=subprocess.DEVNULL, check=True)
            archive.seek(0)
            # createdb is the guard: it fails atomically if the target already exists.
            subprocess.run(command("createdb", "--template=template0", args.database), check=True)
            subprocess.run(command("pg_restore", "--single-transaction", "--exit-on-error", "--no-owner", "--no-acl", database=args.database), stdin=archive, check=True)
        print(f"Restored to new database: {args.database}")


if __name__ == "__main__":
    try:
        main()
    except (OSError, subprocess.CalledProcessError) as error:
        print(f"Recovery failed: {error}", file=sys.stderr)
        sys.exit(1)
