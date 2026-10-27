# Razorpay multi-currency subscription setup

The signup checkout accepts `currency` and `tier` and resolves the Razorpay Plan ID from `RazorpayCurrencyPlanMappings`. The `032_razorpay_currency_plan_mapping.sql` migration copies any existing INR Basic and Business Plan IDs into this table. Platform Admin → Plans now manages the foreign-currency prices: edit the monthly or yearly tier, enter EUR, USD, JPY, or GBP prices, and save. VisitMI creates the currency-specific Razorpay Plans and stores their IDs in the mapping table. The INR price remains the main organization price on that plan form.

The API and SQL setup below remain available for one-off setup or migration work.

Create a Razorpay Subscription Plan for each tier/currency pair first. The Plan must use the same billing interval and amount configured below. Store `amount` as a major-unit value (for example, `19.99` for USD or `2500` for JPY); the server checks the provider Plan amount using the currency's subunit rules.

```sql
INSERT INTO public."RazorpayCurrencyPlanMappings" (
  tier, currency, amount, razorpay_plan_id
) VALUES
  ('basic_monthly', 'USD', 19.99, 'plan_REPLACE_WITH_USD_ID'),
  ('basic_monthly', 'EUR', 18.99, 'plan_REPLACE_WITH_EUR_ID'),
  ('basic_monthly', 'JPY', 2500,  'plan_REPLACE_WITH_JPY_ID'),
  ('basic_monthly', 'GBP', 16.99, 'plan_REPLACE_WITH_GBP_ID');
```

Repeat this for `basic_yearly`, `business_monthly`, and `business_yearly` as needed. Each `(tier, currency)` pair and Razorpay Plan ID must be unique. Razorpay must enable international recurring-card payments on the merchant account for international currencies; account eligibility and supported payment methods are controlled by Razorpay.
