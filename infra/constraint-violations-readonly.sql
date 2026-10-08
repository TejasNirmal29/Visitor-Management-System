-- Review-only preflight for the three NOT VALID appointment constraints.
-- Counts only; this script returns no visitor, employee, or appointment rows.
-- Run against production only after separate scope and authorization approval.
BEGIN READ ONLY;

SELECT
    'Appointments_employee_org_fkey' AS constraint_name,
    count(*) AS violation_count
FROM public."Appointments" a
LEFT JOIN public."Employee" e
    ON e.id = a.employee_id
   AND e.organization_id = a.organization_id
WHERE a.employee_id IS NOT NULL
  AND a.organization_id IS NOT NULL
  AND e.id IS NULL

UNION ALL

SELECT
    'chk_appointment_approve_reject_conflict',
    count(*)
FROM public."Appointments"
WHERE COALESCE(is_approve, false)
  AND COALESCE(is_rejected, false)

UNION ALL

SELECT
    'chk_appointment_checkin_checkout_order',
    count(*)
FROM public."Appointments"
WHERE check_out IS NOT NULL
  AND (check_in IS NULL OR check_out < check_in);

ROLLBACK;
