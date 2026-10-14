# Masked Staff Phone Duplicate Preflight

**Review date:** 2026-10-12
**Scope:** read-only aggregate checks only. No names, email addresses, phone values, organization IDs, or individual rows were returned. No database records or schema were changed.

## Findings

| Target | PostgreSQL / phone type | Exact duplicate groups | Affected staff records | Organizations affected | Active status | Normalization-only collision |
|---|---|---:|---:|---:|---|---:|
| Local development `visitmi` | PostgreSQL 18.1 / `bigint` | 2 | 4 | 2 | Both groups contain only active records | 0 |
| Production database, read-only aggregate query | Version not collected / `bigint` | 0 | 0 | 0 | Not applicable | 0 |

The migration's rule is tenant-scoped uniqueness for active staff roles (`admin`, `employee`, `user`, `receptionist`). Grouping was performed by `(organization_id, phone)`, matching migration 008. Local raw and normalized group counts were equal because the stored phone column is `bigint`; no formatting-only collision was observed. Production had no duplicate groups at the time of this preflight. Cross-organization reuse is outside this uniqueness rule.

The previous one-group local report has changed: the current local database now reports two groups. No record identifiers or phone values were retrieved, so the owners and legitimate business use of either shared number remain unknown.

## Resolution options for the local records

1. An organization administrator confirms each account owner's correct phone; correct only mistaken values after approval, preserving each account and audit history.
2. If the same number is intentional for distinct active staff, obtain a product-owner decision on whether migration 008's uniqueness rule is correct. If not, revise the rule and migration before rollout; do not force data changes to fit an incorrect rule.
3. If records represent duplicate accounts, perform a separately reviewed account merge/deactivation plan with tenant, appointments, MFA, and audit references preserved. No merge or deactivation is authorized by this report.

## Release gate

**Migration 008 must remain unexecuted** until the local duplicate groups receive an explicit resolution decision and a fresh read-only preflight reports zero violations for the target database. Production's zero count is time-sensitive and must be rechecked immediately before a separately authorized release. No automated reconciliation or DDL was run.
