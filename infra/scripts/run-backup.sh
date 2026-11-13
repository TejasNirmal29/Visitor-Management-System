#!/bin/sh
# Encrypted, authenticated database and uploads snapshots.

set -eu
umask 077

BACKUP_DIR="${BACKUP_DIR:-/backups}"
UPLOADS_DIR="${UPLOADS_DIR:-/uploads}"
RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-7}"
BACKUP_ENCRYPTION_KEY="${BACKUP_ENCRYPTION_KEY:-}"
KEY_FILE=""
DB_PLAIN=""
DB_GZIP=""
UPLOADS_PLAIN=""
ENCRYPT_TMP=""
HMAC_TMP=""
DB_FILE=""
UPLOADS_FILE=""
BACKUP_COMPLETE=0

cleanup() {
  status=$?
  if [ "$BACKUP_COMPLETE" -ne 1 ]; then
    # Remove only artifacts named by this invocation. Preserve every prior
    # backup, including historical files without authentication sidecars.
    for file in "$DB_FILE" "$DB_FILE.hmac" "$UPLOADS_FILE" "$UPLOADS_FILE.hmac"; do
      [ -n "$file" ] && [ -f "$file" ] && rm -f -- "$file"
    done
  fi
  for file in "$KEY_FILE" "$DB_PLAIN" "$DB_GZIP" "$UPLOADS_PLAIN" "$ENCRYPT_TMP" "$HMAC_TMP"; do
    [ -n "$file" ] && [ -f "$file" ] && rm -f -- "$file"
  done
  return "$status"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

for bin in openssl tar gzip pg_dump; do
  command -v "$bin" >/dev/null 2>&1 || { echo "[backup] ERROR: missing $bin" >&2; exit 1; }
done
[ -n "${DB_USER:-}" ] && [ -n "${DB_PASSWORD:-}" ] && [ -n "${DB_NAME:-}" ] || {
  echo "[backup] ERROR: DB_USER, DB_PASSWORD, and DB_NAME are required" >&2; exit 1;
}
[ "$(printf '%s' "$BACKUP_ENCRYPTION_KEY" | wc -c | tr -d ' ')" -ge 32 ] || {
  echo "[backup] ERROR: BACKUP_ENCRYPTION_KEY must be at least 32 bytes" >&2; exit 1;
}
[ -d "$UPLOADS_DIR" ] || { echo "[backup] ERROR: uploads mount missing" >&2; exit 1; }
case "$RETENTION_DAYS" in ''|*[!0-9]*) echo "[backup] ERROR: invalid retention period" >&2; exit 1;; esac

mkdir -p "$BACKUP_DIR/database" "$BACKUP_DIR/uploads"
chmod 700 "$BACKUP_DIR" "$BACKUP_DIR/database" "$BACKUP_DIR/uploads"

KEY_FILE="$(mktemp /tmp/visitmi-backup-key.XXXXXX)"
DB_PLAIN="$(mktemp /tmp/visitmi-db.XXXXXX)"
DB_GZIP="$(mktemp /tmp/visitmi-db-gzip.XXXXXX)"
UPLOADS_PLAIN="$(mktemp /tmp/visitmi-uploads.XXXXXX)"
chmod 600 "$KEY_FILE" "$DB_PLAIN" "$DB_GZIP" "$UPLOADS_PLAIN"
printf '%s' "$BACKUP_ENCRYPTION_KEY" > "$KEY_FILE"

# Derive a separate MAC key from the configured backup key using a domain tag.
MAC_KEY_HEX="$(printf 'visitmi-backup-hmac-v1' | openssl dgst -sha256 -hmac "$BACKUP_ENCRYPTION_KEY" | awk '{print $NF}')"
STAMP="$(date +%Y%m%d-%H%M%S)-$$"

encrypt_and_authenticate() {
  input="$1"
  output="$2"
  ENCRYPT_TMP="${output}.tmp.$$"
  HMAC_TMP="${output}.hmac.tmp.$$"

  openssl enc -aes-256-cbc -salt -pbkdf2 -iter 1000000 -md sha256 \
    -pass "file:${KEY_FILE}" -in "$input" -out "$ENCRYPT_TMP"
  [ -s "$ENCRYPT_TMP" ] || { echo "[backup] ERROR: encryption produced an empty file" >&2; return 1; }

  digest_output="$(openssl dgst -sha256 -mac HMAC -macopt "hexkey:${MAC_KEY_HEX}" "$ENCRYPT_TMP")"
  printf '%s\n' "$digest_output" | awk '{print $NF}' > "$HMAC_TMP"
  [ -s "$HMAC_TMP" ] || { echo "[backup] ERROR: HMAC generation produced an empty file" >&2; return 1; }

  chmod 600 "$ENCRYPT_TMP" "$HMAC_TMP"
  # Publish the sidecar first and the .enc file last. Restore discovery only
  # selects .enc files, so it cannot observe an incomplete backup pair.
  mv "$HMAC_TMP" "${output}.hmac"
  mv "$ENCRYPT_TMP" "$output"
  ENCRYPT_TMP=""
  HMAC_TMP=""
}

DB_FILE="${BACKUP_DIR}/database/visitmi-db-${STAMP}.sql.gz.enc"
UPLOADS_FILE="${BACKUP_DIR}/uploads/visitmi-uploads-${STAMP}.tar.gz.enc"

echo "[backup] Dumping database to protected temporary storage"
PGPASSWORD="$DB_PASSWORD" pg_dump \
  --host="${DB_HOST:-database}" --port="${DB_PORT:-5432}" \
  --username="$DB_USER" --dbname="$DB_NAME" \
  --format=plain --no-owner --no-privileges --no-password > "$DB_PLAIN"
[ -s "$DB_PLAIN" ] || { echo "[backup] ERROR: database dump is empty" >&2; exit 1; }
# Strip PostgreSQL 17+ parameters that break restore on PostgreSQL <= 16
sed -e '/^SET transaction_timeout/d' "$DB_PLAIN" > "${DB_PLAIN}.clean" && mv "${DB_PLAIN}.clean" "$DB_PLAIN"
gzip -9 -c "$DB_PLAIN" > "$DB_GZIP"
encrypt_and_authenticate "$DB_GZIP" "$DB_FILE"

echo "[backup] Archiving uploads to protected temporary storage"
tar -C "$UPLOADS_DIR" -czf "$UPLOADS_PLAIN" .
[ -s "$UPLOADS_PLAIN" ] || { echo "[backup] ERROR: uploads archive is empty" >&2; exit 1; }
encrypt_and_authenticate "$UPLOADS_PLAIN" "$UPLOADS_FILE"

# Retain unauthenticated legacy artifacts for manual recovery assessment. Only
# prune new-format backup pairs after their retention age has elapsed.
find "$BACKUP_DIR/database" -type f -name 'visitmi-db-*.sql.gz.enc' -mtime "+${RETENTION_DAYS}" \
  -exec sh -c 'for file do [ -f "${file}.hmac" ] || continue; rm -f -- "$file" "${file}.hmac"; done' sh {} +
find "$BACKUP_DIR/uploads" -type f -name 'visitmi-uploads-*.tar.gz.enc' -mtime "+${RETENTION_DAYS}" \
  -exec sh -c 'for file do [ -f "${file}.hmac" ] || continue; rm -f -- "$file" "${file}.hmac"; done' sh {} +
BACKUP_COMPLETE=1
echo "[backup] VisitMI backup completed: ${STAMP}"
