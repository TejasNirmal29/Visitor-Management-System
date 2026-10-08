# VisitMI forward recovery after security migrations

## Why automatic rollback is disabled

The previous backend reads and writes plaintext `EmailOtp.otp`. Migration 001 invalidates pre-existing plaintext codes and new backend releases store only a keyed HMAC in `EmailOtp.otp_hash`. An HMAC cannot be converted back to an OTP value. The previous image therefore cannot verify codes issued by the new image, and restarting it would restore insecure plaintext OTP writes. Restoring encrypted TOTP/Google values to plaintext does not reverse this OTP incompatibility or the schema migrations.

The deployment workflow waits for backup dependencies, stops the backend, and then creates the encrypted database and uploads backups while application writes are quiesced. If backup creation fails before migrations, it attempts to restart the unchanged backend against the unchanged schema. The verified backup is required before migration begins. The workflow then keeps the old backend stopped through baseline/security migrations and secret backfill, so old code cannot issue plaintext OTPs against the migrated schema. From the first migration onward, the release is forward-only. Migration, backfill, startup, and health-check failures do not restore the old image or run `restoreLegacySecrets.js`.

## Failure handling and safe stop points

- Before the protected deployment job is approved, reject the pending deployment to stop safely; no server command has run.
- During role preflight or backup-service readiness, a failure occurs before the backend is stopped. The workflow fails closed and does not begin migrations.
- After the service is ready, the workflow stops the backend and creates a consistent backup. If backup creation fails, the workflow attempts to restart the unchanged backend; confirm its health before retrying.
- After the verified backup, the first migration begins and the release enters the forward-only window. From there, canceling or failing the job leaves the backend stopped. Do not start the previous image, even if migration 001 or 002 appears to have completed only partly.
- Baseline and migrations 001, 003, 004, and 005 use transactions. Migration 002 deliberately runs concurrent index operations outside a transaction; a failure may leave an invalid index, which the next guarded run must inspect and repair. Do not manually drop a valid index. Migration 005 validates the three appointment constraints after checking historical violations; if validation fails, keep the backend stopped and repair the inconsistent rows through an approved forward migration.
- On migration failure, preserve the encrypted backup pair and logs, keep the backend stopped, inspect the failing migration and database health, then prepare and test an idempotent forward fix against the already-migrated schema. Resume only with a compatible release and the normal protected approval.
- On new-backend startup or health failure, keep the schema and data in place and deploy a corrected forward-compatible image. The workflow does not perform database rollback, restore legacy secrets, or restart the previous backend.
- Stop a deployment before the remote job begins by rejecting its approval. If the job is stopped after the backend shutdown but before migrations, it attempts to restart the unchanged backend. Once migrations begin, do not assume canceling the GitHub job restores service or terminates every remote process; have the release operator confirm the remote command has ended and follow this runbook.

## Explicit database recovery

Restoring a backup is a separate, explicitly approved recovery operation, not an automatic deployment rollback. It requires the database operator and release owner to authorize the specific backup and target, verify the backup's authentication sidecar and encryption, restore it into an isolated PostgreSQL 16 environment first, and validate schema and representative synthetic checks. Only after a separate recovery approval may the operator stop database writers and restore to the production target. Historical artifacts without HMAC sidecars do not satisfy this verification and cannot be used as trusted recovery points. After any approved restore, run the compatible release's migrations and checks before starting application traffic. Never restore production data as an unapproved troubleshooting step.

## Recovery steps

1. Let the failed deployment command exit and confirm its remote process state. Do not rerun migrations blindly, downgrade the schema, or start the prior backend image.
2. Preserve the pre-deploy encrypted backup pair and deployment logs. Do not overwrite or delete any legacy backup artifact.
3. From an approved operator session, inspect `docker compose ps`, backend logs, database health, and the failed health endpoint. Do not include secrets or visitor records in incident output.
4. Fix the defect in source and produce a new image that supports the already-applied schema, HMAC-only OTP rows, and encrypted credential columns. Make additive, idempotent forward migrations only.
5. Run the full local PostgreSQL 16.15 migration and application test suite against the current migrated schema. Verify the authenticated backup/restore test in an isolated Linux runner.
6. After the normal protected production approval, deploy the corrected image with the schema left at its current version. Reapply only migrations verified safe to rerun; do not run a schema downgrade.
7. Recheck database, backend, frontend, and host proxy health. Require users to request a fresh OTP; old codes were intentionally invalidated and cannot be recovered from HMACs.

If forward repair is not possible, open a recovery incident with the database operator. A restore from an older backup requires independent verification of its format and contents in an isolated environment. The historical backups without HMAC sidecars are not authenticated by the current restore script and must not be treated as verified restores. Never fabricate sidecars.
