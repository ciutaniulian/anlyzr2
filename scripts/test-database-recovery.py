"""Runnable round-trip check using a fresh isolated native PostgreSQL 16 cluster."""

import os
from pathlib import Path
import subprocess
import sys
import tempfile


def main():
    root = Path(tempfile.mkdtemp(prefix="anlyzr-recovery-check-", dir=Path.home()))
    tools = Path(os.environ.get("POSTGRES_BIN", "/usr/lib/postgresql/16/bin"))
    env = dict(os.environ, PATH=str(tools) + os.pathsep + os.environ["PATH"], PGHOST=str(root), PGPORT="55439", PGUSER=os.environ.get("USER", "postgres"), PGDATABASE="postgres")
    script = Path(__file__).with_name("database-recovery.py")

    def run(*command, **kwargs):
        return subprocess.run(command, env=env, check=True, text=True, capture_output=True, **kwargs).stdout.strip()

    def sql(database, statement):
        return run("psql", "--no-password", "--dbname", database, "-XAt", "--set", "ON_ERROR_STOP=1", "--command", statement)

    run(str(tools / "initdb"), "-D", str(root / "data"), "--auth=trust", "--no-locale", "--encoding=UTF8")
    # A private Unix socket and no TCP listener keep this separate from existing clusters.
    run(str(tools / "pg_ctl"), "-D", str(root / "data"), "-l", str(root / "server.log"), "-o", f"-k {root} -p 55439 -c listen_addresses=''", "-w", "start")
    try:
        run("createdb", "--template=template0", "source")
        sql("source", "CREATE TABLE recovery_probe (id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY, value text NOT NULL); INSERT INTO recovery_probe(value) VALUES ('first'), ('O''Brien — Unicode ✓'); CREATE VIEW recovery_view AS SELECT * FROM recovery_probe;")
        archive = root / "roundtrip.dump"
        run(sys.executable, str(script), "--native", "backup", str(archive), "--database", "source")
        assert archive.stat().st_mode & 0o077 == 0, "Backup is accessible to other OS users"
        original = archive.read_bytes()
        refused = subprocess.run([sys.executable, str(script), "--native", "backup", str(archive), "--database", "source"], env=env, capture_output=True)
        assert refused.returncode != 0 and archive.read_bytes() == original, "Backup overwrite was not refused"
        run(sys.executable, str(script), "--native", "restore", str(archive), "--database", "recovered")
        assert sql("source", "SELECT * FROM recovery_view ORDER BY id") == sql("recovered", "SELECT * FROM recovery_view ORDER BY id"), "Round-trip data/view mismatch"
        assert sql("recovered", "INSERT INTO recovery_probe(value) VALUES ('after restore') RETURNING id") == "3\nINSERT 0 1", "Identity sequence was not restored"
        before = sql("recovered", "SELECT * FROM recovery_probe ORDER BY id")
        refused = subprocess.run([sys.executable, str(script), "--native", "restore", str(archive), "--database", "recovered"], env=env, capture_output=True)
        assert refused.returncode != 0 and before == sql("recovered", "SELECT * FROM recovery_probe ORDER BY id"), "Existing target was modified"
        invalid = root / "invalid.dump"
        invalid.write_bytes(b"not a PostgreSQL archive")
        refused = subprocess.run([sys.executable, str(script), "--native", "restore", str(invalid), "--database", "invalid_target"], env=env, capture_output=True)
        assert refused.returncode != 0 and sql("postgres", "SELECT count(*) FROM pg_database WHERE datname='invalid_target'") == "0", "Invalid archive created a database"
        assert archive.read_bytes() == original, "Restore changed the backup"
        report = "PASS: PostgreSQL 16 archive round-trip, Unicode, view, identity sequence, private backup permissions, backup overwrite refusal, existing-target refusal, invalid-archive refusal, archive preservation.\n" + sql("postgres", "SELECT version()") + "\n"
        (root / "report.txt").write_text(report, encoding="utf-8")
        print(report + f"Evidence and backup retained: {root}")
    finally:
        run(str(tools / "pg_ctl"), "-D", str(root / "data"), "-m", "fast", "-w", "stop")


if __name__ == "__main__":
    main()
