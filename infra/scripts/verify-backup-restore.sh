#!/bin/sh
# Restore the newest snapshot into a fresh, disposable LOCAL database.
set -eu
umask 077

: "${BACKUP_DIR:=./backups}"
: "${DB_USER:?Set DB_USER for the local PostgreSQL test server}"
: "${DB_PASSWORD:?Set DB_PASSWORD for the local PostgreSQL test server}"
: "${DB_NAME:?Set DB_NAME to the local maintenance database}"
: "${BACKUP_ENCRYPTION_KEY:?Set BACKUP_ENCRYPTION_KEY}"
: "${DB_HOST:=127.0.0.1}"
: "${DB_PORT:=5432}"

case "$DB_HOST" in localhost|127.0.0.1|::1) ;; *) echo "Refusing non-local restore target" >&2; exit 1;; esac
command -v psql >/dev/null 2>&1 && command -v createdb >/dev/null 2>&1 && command -v dropdb >/dev/null 2>&1 || {
  echo "psql, createdb, and dropdb are required" >&2; exit 1;
}

DB_FILE="$(find "$BACKUP_DIR/database" -maxdepth 1 -type f -name 'visitmi-db-*.sql.gz.enc' | sort | tail -n1)"
UPLOADS_FILE="$(find "$BACKUP_DIR/uploads" -maxdepth 1 -type f -name 'visitmi-uploads-*.tar.gz.enc' | sort | tail -n1)"
[ -n "$DB_FILE" ] && [ -n "$UPLOADS_FILE" ] || { echo "Database and upload backups are required" >&2; exit 1; }

WORK_DIR="$(mktemp -d "${TMPDIR:-/tmp}/visitmi-restore-test.XXXXXX")"
TEST_DB="${RESTORE_TEST_DB_NAME:-visitmi_test_restore_$(date +%s)_$$}"
KEEP_RESTORE_DB="${KEEP_RESTORE_DB:-0}"
case "$TEST_DB" in
  visitmi_test_restore_*) ;;
  *) echo "Disposable database name must start with visitmi_test_restore_" >&2; exit 1 ;;
esac
case "$TEST_DB" in
  *[!a-zA-Z0-9_]*) echo "Disposable database name contains unsupported characters" >&2; exit 1 ;;
esac
CREATED=false
cleanup() {
  rm -rf "$WORK_DIR"
  if [ "$CREATED" = true ] && [ "$KEEP_RESTORE_DB" != 1 ]; then
    PGPASSWORD="$DB_PASSWORD" dropdb --if-exists --host="$DB_HOST" --port="$DB_PORT" --username="$DB_USER" "$TEST_DB"
  fi
}
trap cleanup EXIT INT TERM
chmod 700 "$WORK_DIR"
printf '%s' "$BACKUP_ENCRYPTION_KEY" > "$WORK_DIR/key"
chmod 600 "$WORK_DIR/key"
MAC_KEY_HEX="$(printf 'visitmi-backup-hmac-v1' | openssl dgst -sha256 -hmac "$BACKUP_ENCRYPTION_KEY" | awk '{print $NF}')"

verify_and_decrypt() {
  encrypted="$1"
  plain="$2"
  [ -f "${encrypted}.hmac" ] || { echo "Missing HMAC for backup" >&2; return 1; }
  expected="$(cat "${encrypted}.hmac")"
  actual="$(openssl dgst -sha256 -mac HMAC -macopt "hexkey:${MAC_KEY_HEX}" "$encrypted" | awk '{print $NF}')"
  [ "$expected" = "$actual" ] || { echo "Backup authentication failed" >&2; return 1; }
  openssl enc -d -aes-256-cbc -pbkdf2 -iter 1000000 -md sha256 \
    -pass "file:${WORK_DIR}/key" -in "$encrypted" -out "$plain"
}

verify_and_decrypt "$DB_FILE" "$WORK_DIR/database.sql.gz"
gzip -t "$WORK_DIR/database.sql.gz"
gunzip -c "$WORK_DIR/database.sql.gz" > "$WORK_DIR/database.sql"
# Strip PostgreSQL 17+ parameters that break restore on PostgreSQL <= 16
sed -e '/^SET transaction_timeout/d' "$WORK_DIR/database.sql" > "$WORK_DIR/database.sql.clean" && mv "$WORK_DIR/database.sql.clean" "$WORK_DIR/database.sql"
verify_and_decrypt "$UPLOADS_FILE" "$WORK_DIR/uploads.tar.gz"
tar -tzf "$WORK_DIR/uploads.tar.gz" > "$WORK_DIR/uploads.list"
while IFS= read -r member; do
  case "$member" in
    /*|..|../*|*/../*|*/..)
      echo "Unsafe path in uploads archive" >&2
      exit 1
      ;;
  esac
done < "$WORK_DIR/uploads.list"
mkdir "$WORK_DIR/uploads"
tar --no-same-owner --no-same-permissions -xzf "$WORK_DIR/uploads.tar.gz" -C "$WORK_DIR/uploads"
if [ -n "${RESTORE_EXPECTED_UPLOAD_FILE:-}" ]; then
  case "$RESTORE_EXPECTED_UPLOAD_FILE" in
    */*|..|*..*) echo "Expected upload fixture must be a simple filename" >&2; exit 1 ;;
  esac
  expected_upload="$WORK_DIR/uploads/$RESTORE_EXPECTED_UPLOAD_FILE"
  [ -f "$expected_upload" ] || { echo "Expected upload was not restored" >&2; exit 1; }
  if [ -n "${RESTORE_EXPECTED_UPLOAD_CONTENT:-}" ]; then
    printf '%s\n' "$RESTORE_EXPECTED_UPLOAD_CONTENT" | cmp -s - "$expected_upload" || {
      echo "Restored upload contents did not match" >&2
      exit 1
    }
  fi
fi

exists="$(PGPASSWORD="$DB_PASSWORD" psql -XAt --set=ON_ERROR_STOP=1 --host="$DB_HOST" --port="$DB_PORT" --username="$DB_USER" --dbname="$DB_NAME" -v name="$TEST_DB" <<'SQL'
SELECT 1 FROM pg_database WHERE datname = :'name';
SQL
)"
[ -z "$exists" ] || { echo "Disposable database name already exists; refusing to drop it" >&2; exit 1; }
PGPASSWORD="$DB_PASSWORD" createdb --host="$DB_HOST" --port="$DB_PORT" --username="$DB_USER" "$TEST_DB"
CREATED=true
PGPASSWORD="$DB_PASSWORD" psql -X --host="$DB_HOST" --port="$DB_PORT" --username="$DB_USER" --dbname="$TEST_DB" -v ON_ERROR_STOP=1 -f "$WORK_DIR/database.sql" >/dev/null
PGPASSWORD="$DB_PASSWORD" psql -XAt --host="$DB_HOST" --port="$DB_PORT" --username="$DB_USER" --dbname="$TEST_DB" -c "SELECT to_regclass('public.\"Users\"') IS NOT NULL AND to_regclass('public.\"Appointments\"') IS NOT NULL" | grep -qx t
echo "Backup authenticated and restored successfully into disposable local database ${TEST_DB}."
