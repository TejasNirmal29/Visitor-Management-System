BEGIN;

-- Reconcile public and private plan catalog entries down to the canonical 7 offerings:
-- 6 standard public plans (Basic monthly/annual, Business monthly/annual, Enterprise monthly/annual)
-- and 1 private custom offering (Customise monthly).

CREATE TEMP TABLE _plan_replacements AS
WITH ranked_plans AS (
  SELECT
    p.id,
    lower(p.type) AS plan_type,
    p.billing_interval,
    p.is_public,
    ROW_NUMBER() OVER (
      PARTITION BY lower(p.type), p.billing_interval, p.is_public
      ORDER BY
        (EXISTS (SELECT 1 FROM public."Organizations" o WHERE o.plan_id = p.id)) DESC,
        (EXISTS (SELECT 1 FROM public."OrganizationSubscriptions" s WHERE s.plan_id = p.id)) DESC,
        (p.razorpay_plan_id IS NOT NULL) DESC,
        (p.is_active IS TRUE) DESC,
        (p.id IN (
          'a1b2c3d4-e5f6-7890-abcd-ef1234567890'::uuid,
          '298cca35-bfbb-4e3f-8024-d1367f8b0937'::uuid,
          'b2c3d4e5-f6a7-8901-bcde-f12345678901'::uuid
        )) DESC,
        p.created_at ASC,
        p.id ASC
    ) AS rank
  FROM public."Plans" p
)
SELECT
  dup.id AS duplicate_id,
  canonical.id AS canonical_id
FROM ranked_plans dup
JOIN ranked_plans canonical
  ON canonical.plan_type = dup.plan_type
 AND canonical.billing_interval = dup.billing_interval
 AND canonical.is_public = dup.is_public
 AND canonical.rank = 1
WHERE dup.rank > 1;

DO $$
BEGIN
  IF to_regclass('public."Organizations"') IS NOT NULL THEN
    UPDATE public."Organizations" o
    SET plan_id = r.canonical_id
    FROM _plan_replacements r
    WHERE o.plan_id = r.duplicate_id;
  END IF;

  IF to_regclass('public."OrganizationSubscriptions"') IS NOT NULL THEN
    UPDATE public."OrganizationSubscriptions" s
    SET plan_id = r.canonical_id
    FROM _plan_replacements r
    WHERE s.plan_id = r.duplicate_id;
  END IF;

  IF to_regclass('public."PendingOrganizationSignups"') IS NOT NULL THEN
    UPDATE public."PendingOrganizationSignups" s
    SET plan_id = r.canonical_id
    FROM _plan_replacements r
    WHERE s.plan_id = r.duplicate_id;
  END IF;

  IF to_regclass('public."PendingOrganizationSubscriptionRenewals"') IS NOT NULL THEN
    UPDATE public."PendingOrganizationSubscriptionRenewals" s
    SET plan_id = r.canonical_id
    FROM _plan_replacements r
    WHERE s.plan_id = r.duplicate_id;
  END IF;

  IF to_regclass('public."PendingOrganizationSubscriptionStarts"') IS NOT NULL THEN
    UPDATE public."PendingOrganizationSubscriptionStarts" s
    SET plan_id = r.canonical_id
    FROM _plan_replacements r
    WHERE s.plan_id = r.duplicate_id;
  END IF;

  IF to_regclass('public."EnterpriseOffers"') IS NOT NULL THEN
    UPDATE public."EnterpriseOffers" o
    SET plan_id = r.canonical_id
    FROM _plan_replacements r
    WHERE o.plan_id = r.duplicate_id;
  END IF;

  IF to_regclass('public."RazorpayPlanCurrencyMappings"') IS NOT NULL THEN
    INSERT INTO public."RazorpayPlanCurrencyMappings" (plan_id, currency, amount, razorpay_plan_id)
    SELECT r.canonical_id, m.currency, m.amount, m.razorpay_plan_id
    FROM public."RazorpayPlanCurrencyMappings" m
    JOIN _plan_replacements r ON r.duplicate_id = m.plan_id
    ON CONFLICT (plan_id, currency) DO NOTHING;

    DELETE FROM public."RazorpayPlanCurrencyMappings" m
    USING _plan_replacements r
    WHERE m.plan_id = r.duplicate_id;
  END IF;

  IF to_regclass('public."RazorpaySubscriptionTaxPlanMappings"') IS NOT NULL THEN
    -- Multiple duplicate plans can converge on the same canonical plan. If
    -- their mappings collide with each other, there is no safe implicit choice
    -- between distinct Razorpay plan IDs, so fail before changing any mapping.
    IF EXISTS (
      SELECT 1
      FROM public."RazorpaySubscriptionTaxPlanMappings" m
      JOIN _plan_replacements r ON r.duplicate_id = m.plan_id
      GROUP BY r.canonical_id, m.currency, m.tax_jurisdiction, m.tax_rate_bps
      HAVING count(*) > 1
         AND NOT EXISTS (
           SELECT 1
           FROM public."RazorpaySubscriptionTaxPlanMappings" canonical_mapping
           WHERE canonical_mapping.plan_id = r.canonical_id
             AND canonical_mapping.currency = m.currency
             AND canonical_mapping.tax_jurisdiction = m.tax_jurisdiction
             AND canonical_mapping.tax_rate_bps = m.tax_rate_bps
         )
    ) THEN
      RAISE EXCEPTION 'Migration 047 found multiple duplicate tax mappings for one canonical tax profile; resolve the mapping conflict before retrying';
    END IF;

    -- Keep the already-canonical mapping if the logical key exists there,
    -- matching the prior conflict policy. Otherwise reparent the source row in
    -- place so its globally unique Razorpay plan ID is never inserted twice.
    DELETE FROM public."RazorpaySubscriptionTaxPlanMappings" duplicate_mapping
    USING _plan_replacements r
    WHERE duplicate_mapping.plan_id = r.duplicate_id
      AND EXISTS (
        SELECT 1
        FROM public."RazorpaySubscriptionTaxPlanMappings" canonical_mapping
        WHERE canonical_mapping.plan_id = r.canonical_id
          AND canonical_mapping.currency = duplicate_mapping.currency
          AND canonical_mapping.tax_jurisdiction = duplicate_mapping.tax_jurisdiction
          AND canonical_mapping.tax_rate_bps = duplicate_mapping.tax_rate_bps
      );

    UPDATE public."RazorpaySubscriptionTaxPlanMappings" m
    SET plan_id = r.canonical_id
    FROM _plan_replacements r
    WHERE m.plan_id = r.duplicate_id;
  END IF;
END $$;

-- Preserve any Razorpay plan ID discovered on a duplicate row if the canonical plan row lacks one
UPDATE public."Plans" canonical
SET razorpay_plan_id = dup.razorpay_plan_id
FROM _plan_replacements r
JOIN public."Plans" dup ON dup.id = r.duplicate_id
WHERE canonical.id = r.canonical_id
  AND canonical.razorpay_plan_id IS NULL
  AND dup.razorpay_plan_id IS NOT NULL;

-- Remove redundant duplicate plan catalog records
DELETE FROM public."Plans" p
USING _plan_replacements r
WHERE p.id = r.duplicate_id;

DROP TABLE IF EXISTS _plan_replacements;

-- Permanently guarantee only one active public plan exists for each type and billing interval
CREATE UNIQUE INDEX IF NOT EXISTS plans_public_type_interval_unique
  ON public."Plans" (lower(type), billing_interval)
  WHERE is_public IS TRUE AND is_active IS TRUE;

INSERT INTO public."SchemaMigrations" (id)
VALUES ('047-canonical-seven-plans-and-uniqueness-v1')
ON CONFLICT (id) DO NOTHING;

COMMIT;
