# VisitMI PostgreSQL role provisioning

The application login and migration login are separate. Migration 001 can run without a superuser when the following roles, schema permissions, and object ownership are pre-provisioned by a DBA. `db:init` and the production workflow validate these prerequisites and fail closed; they do not create global roles or change login passwords.

## Identities

- Runtime login (`DB_USER`): `LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS`; member of `visitmi_app` only.
- Migration login: `LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS`; owns the application schema objects, has `CREATE` on `public`, and is a member of `visitmi_audit_owner`. The deployment workflow reads this login from the existing `POSTGRES_USER` and `POSTGRES_PASSWORD` production credentials; those credentials must identify this migration role, not the runtime application login or a superuser.
- `visitmi_app`: `NOLOGIN` capability role. Deployment grants application table DML and sequence access through this role; audit rows are restricted to `SELECT` and `INSERT` by migration 001.
- `visitmi_audit_owner`: `NOLOGIN` owner of `Audits` and its guard/retention functions. It needs `CREATE` on schema `public` for PostgreSQL's ownership-transfer rule.
- `visitmi_audit_maintenance`: `NOLOGIN`; receives `EXECUTE` only on the fixed audit-retention function.
- DBA/maintenance login: separate, held by the database operations team. Use it for one-time role provisioning and controlled ownership transition, not for the application or normal deployment workflow.

## Provisioning and transition

Use a DBA-controlled session to create the three capability roles and two distinct logins. Set login passwords through the approved secret manager rather than embedding them in SQL history. Grant the runtime login membership in `visitmi_app`; grant the migration login membership in `visitmi_audit_owner`; grant `USAGE, CREATE` on `public` to the migration login and `visitmi_audit_owner`. Assign the migration login ownership of all existing application relations and the database, or grant membership in a dedicated `NOLOGIN` schema-owner role that owns them. Confirm the migration login can access each owner role before configuring the GitHub Environment secrets.

For an existing installation, do not revoke or alter the currently running `DB_USER` role first. Provision the new runtime login and grant it `visitmi_app`; verify app queries in a disposable database; then update the runtime secret during a separately approved release. Keep the existing login available for a rollback window. Provision the migration identity independently and verify its ownership/membership preflight locally. Configure the migration identity credentials as the existing `POSTGRES_USER` and `POSTGRES_PASSWORD` GitHub `production` Environment secrets. No production role transition is performed by this repository workflow.

The production workflow's migration login is not a superuser and cannot create/alter roles. It requires pre-provisioned roles and ownership. A DBA with sufficient privileges is needed for the one-time bootstrap and role transition, but not for ordinary schema migration execution after setup.

## Privilege scope and limitations

The current compatibility grants give `visitmi_app` `SELECT`, `INSERT`, `UPDATE`, and `DELETE` across all public tables, plus sequence usage. Migration 001 removes audit update/delete/truncate rights and installs a trigger as defense in depth. This is materially safer than a superuser runtime account, but it is not a fully minimal per-table privilege design: sensitive non-audit tables still have broad DML. A production GO requires a separate query-by-query grant inventory and runtime-role integration test before narrowing those grants.

The audit-retention function deletes only rows older than 365 days under its fixed owner; application identities cannot invoke it unless explicitly granted `visitmi_audit_maintenance` membership. Do not grant that capability to the application login.

## Production approval

`.github/workflows/deploy.yml` targets the GitHub Environment named `production`; repository administrators must configure required reviewers, prevent self-review, and restrict deployment branches in GitHub Settings. The YAML reference alone does not enforce human approval. See the release checklist for exact UI settings. This document does not change production roles, secrets, or settings.
