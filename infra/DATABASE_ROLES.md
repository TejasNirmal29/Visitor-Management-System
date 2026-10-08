# VisitMI PostgreSQL role provisioning

The production workflow uses the existing protected PostgreSQL administrator connection for the ordered migrations and role bootstrap. It creates/updates a dedicated restricted runtime login (`visitmi_runtime`) with a fresh generated password on each release. The administrator credentials are not placed in the backend environment. Local migration runs can use a separate non-superuser migration login with the permissions below.

## Identities

- Runtime login (`DB_USER`): `LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS`; member of `visitmi_app` only.
- Optional non-superuser migration login for local/controlled manual migrations: `LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS`; owns the application schema objects, has `CREATE` on `public`, and is a member of `visitmi_audit_owner`.
- `visitmi_app`: `NOLOGIN` capability role. Deployment grants application table DML and sequence access through this role; audit rows are restricted to `SELECT` and `INSERT` by migration 001.
- `visitmi_audit_owner`: `NOLOGIN` owner of `Audits` and its guard/retention functions. It needs `CREATE` on schema `public` for PostgreSQL's ownership-transfer rule.
- `visitmi_audit_maintenance`: `NOLOGIN`; receives `EXECUTE` only on the fixed audit-retention function.
- DBA/maintenance login: separate, held by the database operations team. Use it for one-time role provisioning and controlled ownership transition, not for the application or normal deployment workflow.

## Provisioning and transition

The production release workflow idempotently creates the three NOLOGIN capability roles and the restricted runtime login using its protected administrative connection. Its runtime password is generated for the release, stored only in the protected server environment file, and injected into the backend at runtime. The administrator login and password remain server/deployment-only and are filtered out of the backend environment file.

For an existing installation, the workflow leaves the existing administrator login intact, creates `visitmi_runtime`, grants it `visitmi_app`, and updates the backend environment before restarting the backend. The prior backend is not restarted after forward-only migrations begin.

The production migration step runs as the protected database administrator, so deployment credential security and required human approval remain critical. Runtime application connections use the restricted login, which cannot create/alter roles or modify/delete audit history.

## Privilege scope and limitations

The current compatibility grants give `visitmi_app` `SELECT`, `INSERT`, `UPDATE`, and `DELETE` across all public tables, plus sequence usage. Migration 001 removes audit update/delete/truncate rights and installs a trigger as defense in depth. This is materially safer than a superuser runtime account, but it is not a fully minimal per-table privilege design: sensitive non-audit tables still have broad DML. A production GO requires a separate query-by-query grant inventory and runtime-role integration test before narrowing those grants.

The audit-retention function deletes only rows older than 365 days under its fixed owner; application identities cannot invoke it unless explicitly granted `visitmi_audit_maintenance` membership. Do not grant that capability to the application login.

## Production approval

`.github/workflows/deploy.yml` targets the GitHub Environment named `production`; repository administrators must configure required reviewers, prevent self-review, and restrict deployment branches in GitHub Settings. The YAML reference alone does not enforce human approval. See the release checklist for exact UI settings. This document does not change production roles, secrets, or settings.
