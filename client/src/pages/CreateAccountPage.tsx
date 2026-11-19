import {
  useState,
  useEffect,
  useRef,
  type FormEvent,
  type ReactNode,
} from "react";
import { useForm, useWatch, type UseFormRegister } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  ClipboardList,
  Eye,
  EyeOff,
  HardDrive,
  KeyRound,
  Loader2,
  LockKeyhole,
  Mail,
  ShieldCheck,
  Users,
} from "lucide-react";
import { Link } from "react-router-dom";
import { getPublicAssetUrl } from "@/lib/utils/helperFunctions";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  useCreateSignupCheckoutMutation,
  useGetSignupPlansQuery,
  useVerifySignupPaymentMutation,
  useSubmitEnterpriseQuoteRequestMutation,
  type CheckoutPlan,
} from "@/lib/features/auth/authApi";
import {
  createOrganizationSchema,
  slugifyOrgName,
  type CreateOrganizationFormValues,
} from "@/schema/createOrganizationSchema";
import { PLAN_FEATURE_OPTIONS } from "@/data/saasModels";
import { notify } from "@/lib/utils/toasts";
import { loadRazorpayCheckout } from "@/lib/utils/razorpay";

type SignupVerificationAttempt = {
  signup_id: string;
  razorpay_payment_id: string;
  razorpay_subscription_id: string;
  razorpay_signature: string;
};
const CURRENCY_OPTIONS = ["INR", "EUR", "USD", "JPY", "GBP"] as const;
type SignupCurrency = (typeof CURRENCY_OPTIONS)[number];

function money(value: number, currency: SignupCurrency = "INR") {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency,
    maximumFractionDigits: currency === "JPY" ? 0 : 2,
  }).format(value);
}

function subscriptionTax(base: number, currency: SignupCurrency, country: string | undefined) {
  const scale = currency === "JPY" ? 1 : 100;
  const baseMinor = Math.round((Number(base) || 0) * scale);
  const normalizedCountry = String(country ?? "").trim().toUpperCase();
  const taxRateBps = ["IN", "INDIA", "IND"].includes(normalizedCountry) ? 1800 : 0;
  const taxMinor = Math.round(baseMinor * taxRateBps / 10_000);
  return { taxableAmount: baseMinor / scale, taxRateBps, taxAmount: taxMinor / scale, grossAmount: (baseMinor + taxMinor) / scale };
}

function featureNames(features: CheckoutPlan["features"]) {
  const enabled = Array.isArray(features)
    ? new Set(features)
    : new Set(
        Object.entries(features ?? {})
          .filter(([, active]) => Boolean(active))
          .map(([key]) => key),
      );
  return PLAN_FEATURE_OPTIONS.filter((feature) => enabled.has(feature.key)).map(
    (feature) => feature.label,
  );
}

function Field({
  id,
  label,
  placeholder,
  name,
  type = "text",
  icon: Icon,
  autoComplete,
  defaultValue,
  rightElement,
  required = true,
  className = "",
  inputClassName = "",
  minLength,
  maxLength,
  min,
  max,
  pattern,
  register,
  onChange,
  error,
}: {
  id: string;
  label: string;
  placeholder: string;
  name?: string;
  type?: string;
  icon?: typeof Building2;
  autoComplete?: string;
  defaultValue?: string;
  rightElement?: ReactNode;
  required?: boolean;
  className?: string;
  inputClassName?: string;
  minLength?: number;
  maxLength?: number;
  min?: number;
  max?: number;
  pattern?: string;
  register?: UseFormRegister<CreateOrganizationFormValues>;
  onChange?: (e: React.ChangeEvent<HTMLInputElement>) => void;
  error?: string;
}) {
  const registration = register && name ? register(name as keyof CreateOrganizationFormValues) : undefined;

  return (
    <div className={`space-y-2 ${className}`}>
      <label htmlFor={id} className="block text-xs font-medium text-[#1a1a2e]">
        {label}
        {required && <span className="ml-1 text-red-500">*</span>}
      </label>
      <span className="relative block">
        {Icon && (
          <Icon
            className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
        )}
        <Input
          id={id}
          name={name ?? id}
          type={type}
          placeholder={placeholder}
          autoComplete={autoComplete}
          defaultValue={defaultValue}
          required={required}
          minLength={minLength}
          maxLength={maxLength}
          min={min}
          max={max}
          pattern={pattern}
          {...(registration ?? {})}
          onChange={(event) => {
            registration?.onChange(event);
            onChange?.(event);
          }}
          className={`rounded-md border border-[#e8e8f0] bg-[#fafafa] text-sm text-[#1a1a2e] placeholder:text-xs placeholder:text-muted-foreground ${Icon ? "pl-10" : ""} ${rightElement ? "pr-10" : ""} ${inputClassName}`}
        />
        {rightElement && (
          <span className="absolute right-3 top-1/2 -translate-y-1/2">
            {rightElement}
          </span>
        )}
      </span>
      {error && <p className="text-xs text-red-600" role="alert">{error}</p>}
    </div>
  );
}

function errorMessage(error: unknown) {
  const response = error as {
    data?: { message?: unknown };
    error?: string;
    issues?: Array<{ message?: unknown }>;
  };
  return typeof response?.data?.message === "string"
    ? response.data.message
    : typeof response?.issues?.[0]?.message === "string"
      ? response.issues[0].message
    : response?.error || "Please check the details and try again.";
}

export default function CreateAccountPage() {
  const {
    register,
    control,
    handleSubmit,
    setValue,
    watch,
    formState: { errors },
  } = useForm<CreateOrganizationFormValues>({
    resolver: zodResolver(createOrganizationSchema),
    defaultValues: { country: "India", gstin: "", address: "" },
  });
  const slugTouchedRef = useRef(false);
  const orgName = watch("name");

  useEffect(() => {
    if (slugTouchedRef.current) return;
    const nextSlug = slugifyOrgName(orgName || "");
    setValue("slug", nextSlug, {
      shouldValidate: !!nextSlug && nextSlug.length >= 2,
    });
  }, [orgName, setValue]);
  const billingCountry = useWatch({ control, name: "country" }) ?? "India";
  const [signupStep, setSignupStep] = useState<"plan" | "details">("plan");
  const [billingInterval, setBillingInterval] = useState<"month" | "year">("month");
  const [currency, setCurrency] = useState<SignupCurrency>("INR");
  const [selectedPlanId, setSelectedPlanId] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isOpeningCheckout, setIsOpeningCheckout] = useState(false);
  const [signupComplete, setSignupComplete] = useState(false);
  const [quoteSubmitted, setQuoteSubmitted] = useState(false);
  const [isSubmittingQuote, setIsSubmittingQuote] = useState(false);
  const [isFinishingSignup, setIsFinishingSignup] = useState(false);
  const [verificationAttempt, setVerificationAttempt] =
    useState<SignupVerificationAttempt | null>(null);
  const [checkoutFailure, setCheckoutFailure] = useState("");
  const {
    data: plans = [],
    isLoading: plansLoading,
    isError: plansError,
  } = useGetSignupPlansQuery();
  const [createCheckout, { isLoading: isCreatingCheckout }] =
    useCreateSignupCheckoutMutation();
  const [verifyPayment, { isLoading: isVerifyingPayment }] =
    useVerifySignupPaymentMutation();
  const [submitQuote] = useSubmitEnterpriseQuoteRequestMutation();
  const visiblePlans = plans.filter((plan) =>
    plan.billing_interval === billingInterval &&
    plan.currency_prices?.[currency] != null,
  );
  const hasPaidPlansForInterval = plans.some(
    (plan) => plan.billing_interval === billingInterval && !plan.requires_quote,
  );
  const hasConfiguredCurrencyPlans = plans.some(
    (plan) => plan.billing_interval === billingInterval && plan.currency_prices?.[currency] != null,
  );
  const selectedPlan =
    visiblePlans.find((plan) => plan.id === selectedPlanId);
  const selectedPrice = selectedPlan
    ? Number(selectedPlan.currency_prices[currency] ?? 0)
    : 0;
  const selectedPriceCurrency = currency;
  const busy = isCreatingCheckout || isOpeningCheckout || isVerifyingPayment || isFinishingSignup;

  const finishSignup = async (attempt: SignupVerificationAttempt) => {
    setIsFinishingSignup(true);
    setVerificationAttempt(attempt);
    try {
      const result = await verifyPayment(attempt).unwrap();
      if (result.completed) {
        setVerificationAttempt(null);
        setCheckoutFailure("");
        setSignupComplete(true);
        return;
      }
      if (result.failed) {
        setVerificationAttempt(null);
        setCheckoutFailure(result.reason || "Razorpay closed this subscription. You can start a new checkout.");
        return;
      }
      notify.warning(
        "Authorization is still being confirmed",
        "Visit MI will finish setting up your account when Razorpay confirms the authorization. You can close this page; no second payment is needed.",
        { duration: 10000 },
      );
    } catch (error) {
      const status = Number((error as { status?: unknown })?.status);
      const message = errorMessage(error);
      if (status === 409 && /cancelled|refunded|failed/i.test(message)) {
        setVerificationAttempt(null);
        setCheckoutFailure(message);
        return;
      }
      if ([400, 404].includes(status)) {
        setVerificationAttempt(null);
        setCheckoutFailure(message);
        return;
      }
      notify.warning(
        "Authorization is still being confirmed",
        "We could not confirm the provider update yet. Visit MI will continue setup when Razorpay confirms it. Please do not start another checkout.",
        { duration: 10000 },
      );
    } finally {
      setIsFinishingSignup(false);
    }
  };

  const onSubmit = handleSubmit(async (validated) => {
    if (!selectedPlan || selectedPlan.requires_quote) return;
    setCheckoutFailure("");
    try {
      setIsOpeningCheckout(true);
      const checkout = await createCheckout({
        ...validated,
        tier: selectedPlan.tier,
        currency,
      }).unwrap();
      const scriptReady = await loadRazorpayCheckout();
      if (!scriptReady || !window.Razorpay)
        throw new Error(
          "Razorpay Checkout could not load. Check your connection and try again.",
        );

      if (checkout.trial_previously_used) {
        notify.warning(
          "Free trial already used",
          `This admin email has already used a Visit MI trial. No trial is available, so ${money(checkout.gross_amount, checkout.currency)} is due today and will recur ${checkout.billing_interval === "year" ? "yearly" : "monthly"}.`,
          { duration: 8000 },
        );
      }

      const intervalLabel = checkout.billing_interval === "year" ? "year" : "month";
      const recurringPrice = money(checkout.gross_amount, checkout.currency);
      const recurringBreakdown = checkout.tax_rate_bps
        ? `Base ${money(checkout.taxable_amount, checkout.currency)} + GST ${checkout.tax_rate_bps / 100}% ${money(checkout.tax_amount, checkout.currency)} = total ${recurringPrice}`
        : `Base ${money(checkout.taxable_amount, checkout.currency)} · GST not applicable · total ${recurringPrice}`;
      const checkoutDescription = checkout.trial_days > 0
        ? `${checkout.plan_name} · ${recurringBreakdown} per ${intervalLabel} · no subscription charge today · recurring billing starts after ${checkout.trial_days}-day trial`
        : `${checkout.plan_name} · ${recurringBreakdown} per ${intervalLabel} · due today`;
      const modal = new window.Razorpay({
        key: checkout.key_id,
        subscription_id: checkout.subscription_id,
        name: "Iravya",
        description: checkoutDescription,
        prefill: checkout.prefill,
        theme: { color: "#800d3d" },
        handler: async (response) => {
          setIsOpeningCheckout(false);
          const returnedSubscriptionId =
            response.razorpay_subscription_id || checkout.subscription_id;
          if (
            !response.razorpay_payment_id ||
            !response.razorpay_signature ||
            returnedSubscriptionId !== checkout.subscription_id
          ) {
            notify.error(
              "Razorpay did not return a valid authorization reference",
              "Your subscription was not submitted for verification. Please contact support before starting another checkout.",
            );
            return;
          }
          await finishSignup({
            signup_id: checkout.signup_id,
            razorpay_payment_id: response.razorpay_payment_id,
            razorpay_subscription_id: returnedSubscriptionId,
            razorpay_signature: response.razorpay_signature,
          });
        },
        modal: { ondismiss: () => setIsOpeningCheckout(false) },
      });
      modal.on?.("payment.failed", (response) => {
        const failure = response as { error?: { description?: string } };
        notify.error(
          "Subscription authorization failed",
          failure?.error?.description ||
            "No subscription was activated. You can try again.",
        );
        setIsOpeningCheckout(false);
      });
      modal.open();
    } catch (error) {
      setIsOpeningCheckout(false);
      notify.error(
        "Could not start checkout",
        error instanceof Error ? error.message : errorMessage(error),
      );
    }
  });

  const onQuoteSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    if (!form.reportValidity()) return;
    const values = new FormData(form);
    setIsSubmittingQuote(true);
    try {
      await submitQuote({
        organization_name: String(values.get("organization_name") ?? "").trim(),
        contact_name: String(values.get("contact_name") ?? "").trim(),
        contact_email: String(values.get("contact_email") ?? "").trim(),
        phone: String(values.get("phone") ?? "").trim(),
        requested_users: Number(values.get("requested_users")),
        requested_admins: Number(values.get("requested_admins")),
        expected_visitors_per_month: Number(values.get("expected_visitors_per_month")),
        requested_storage_gb: Number(values.get("requested_storage_gb")),
        billing_interval: String(values.get("billing_interval")) as "month" | "year",
        requirements: String(values.get("requirements") ?? "").trim(),
      }).unwrap();
      setQuoteSubmitted(true);
    } catch (error) {
      notify.error("Could not submit quote request", errorMessage(error));
    } finally {
      setIsSubmittingQuote(false);
    }
  };

  return (
    <main className="min-h-screen w-full bg-[radial-gradient(circle_at_50%_0%,var(--color-maroon),var(--color-maroon-dark))] px-4 py-6 sm:py-8">
      <section className="mx-auto w-full max-w-7xl rounded-2xl bg-white p-5 shadow-xl sm:p-8 lg:p-10">
        <div className="mb-4 text-center">
          <div className="flex justify-start">
            <Link
              to="/"
              aria-label="Iravya sign in"
              className="inline-flex items-center"
            >
              <img
                src={getPublicAssetUrl("/iravya-logo.png")}
                alt="Iravya logo"
                width={112}
                height={64}
                className="h-16 w-28 object-contain object-left"
              />
            </Link>
          </div>
          {/* <h1 className="mt-3 text-2xl font-semibold text-[#1a1a2e] sm:text-3xl">
            Create your organization account
          </h1> */}
          {!signupComplete && !verificationAttempt && <p className="mt-2 text-sm text-[#7a7a8a]">
            {signupStep === "plan"
              ? ""
              : selectedPlan?.requires_quote
                ? "Share your requirements to receive a tailored Enterprise quote."
                : "Add your organization and admin details, then authorize your subscription securely with Razorpay."}
          </p>}
          {/* <p className="mt-3 text-sm text-gray-600">
            Already have an account?{" "}
            <Link to="/" className="font-semibold text-maroon hover:underline">
              Sign in
            </Link>
          </p> */}
        </div>

        {signupComplete ? (
          <div className="mx-auto max-w-xl rounded-xl border border-green-200 bg-green-50 p-6 text-center">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-green-100 text-green-700">
              <Check />
            </span>
            <h2 className="mt-4 text-xl font-semibold text-green-950">
              Your organization account is ready
            </h2>
            <p className="mt-2 text-sm text-green-900">
              Subscription authorization was verified. Sign in using the admin
              email and password you entered.
            </p>
            <Button
              asChild
              className="mt-5 bg-maroon text-white hover:bg-maroon-dark"
            >
              <Link to="/">Go to sign in</Link>
            </Button>
          </div>
        ) : (
          <>
            {checkoutFailure && (
              <div role="alert" className="mx-auto mb-4 max-w-3xl rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-900">
                {checkoutFailure}
              </div>
            )}
            {verificationAttempt && (
              <div
                role="status"
                aria-live="polite"
                className="mx-auto flex max-w-3xl items-start gap-3 rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-950"
              >
                {isFinishingSignup
                  ? <Loader2 className="mt-0.5 h-5 w-5 shrink-0 animate-spin text-maroon" />
                  : <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-maroon" />}
                <span>
                  <strong className="block">
                    {isFinishingSignup ? "Finishing your subscription" : "Authorization is still being confirmed"}
                  </strong>
                  Your details are preserved. Please don’t start another checkout while Visit MI verifies this authorization.
                </span>
                {!isFinishingSignup && (
                  <Button
                    type="button"
                    variant="outline"
                    className="shrink-0 border-blue-300 bg-white"
                    onClick={() => void finishSignup(verificationAttempt)}
                  >
                    Check confirmation
                  </Button>
                )}
              </div>
            )}
            <div className={verificationAttempt ? "hidden" : ""}>
            <section
              aria-labelledby="plan-heading"
              className={signupStep === "plan" ? "" : "hidden"}
            >
              <div className="mb-4 grid gap-3 sm:mb-5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-4">
                <div className="min-w-0 sm:max-w-5xl">
                  <h2
                    id="plan-heading"
                    className="text-lg font-semibold text-[#1a1a2e]"
                  >
                    Choose a plan
                  </h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Choose monthly or annual billing. Annual plans are billed once per year. Listed base prices exclude GST where applicable; applicable GST is added to the total shown before checkout.
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Plan prices and Razorpay checkout use the selected currency.
                  </p>
                </div>
                <div className="flex flex-nowrap items-center justify-start gap-2 sm:justify-end">
                  <label className="flex items-center gap-2 text-xs font-medium text-gray-700">
                    Currency
                    <select
                      value={currency}
                      onChange={(event) => {
                        const nextCurrency = event.target.value as SignupCurrency;
                        const selectedType = selectedPlan?.type.toLowerCase();
                        const matchingPlan = plans.find((plan) =>
                          plan.billing_interval === billingInterval &&
                          plan.currency_prices?.[nextCurrency] != null &&
                          plan.type.toLowerCase() === selectedType,
                        );
                        setCurrency(nextCurrency);
                        setSelectedPlanId(matchingPlan?.id ?? "");
                        setValue("planId", matchingPlan?.id ?? "", { shouldValidate: true });
                      }}
                      className="h-9 rounded-md border border-border bg-white px-2.5 text-sm"
                    >
                      {CURRENCY_OPTIONS.map((code) => <option key={code} value={code}>{code}</option>)}
                    </select>
                  </label>
                  <div className="inline-flex w-fit rounded-lg border bg-white p-1" aria-label="Billing interval">
                    {(["month", "year"] as const).map((interval) => (
                      <button
                        key={interval}
                        type="button"
                        aria-pressed={billingInterval === interval}
                        onClick={() => {
                          const selectedType = selectedPlan?.type;
                          const matchingPlan = plans.find((plan) =>
                            plan.billing_interval === interval &&
                            plan.currency_prices?.[currency] != null &&
                            plan.type.toLowerCase() === selectedType?.toLowerCase(),
                          );
                          setBillingInterval(interval);
                          setSelectedPlanId(matchingPlan?.id ?? "");
                          setValue("planId", matchingPlan?.id ?? "", { shouldValidate: true });
                        }}
                        className={`rounded-md px-3 py-1.5 text-xs font-medium ${billingInterval === interval ? "bg-maroon text-white" : "text-gray-700 hover:bg-gray-50"}`}
                      >
                        {interval === "month" ? "Monthly" : "Yearly"}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
              {plansLoading ? (
                <div className="rounded-lg border p-5 text-sm text-muted-foreground">
                  Loading plans…
                </div>
              ) : null}
              {plansError ? (
                <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
                  Could not load subscription plans. Refresh the page and try
                  again.
                </div>
              ) : null}
              {!plansLoading && !plansError && plans.length === 0 ? (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                  Online signup is not available yet. Please contact Iravya to
                  subscribe.
                </div>
              ) : null}
              {!plansLoading && !plansError && hasPaidPlansForInterval && !hasConfiguredCurrencyPlans && (
                <div className="mb-3 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                  {currency} billing is coming soon. Choose another currency for now.
                </div>
              )}
              {visiblePlans.length > 0 && (
                <div className="grid items-stretch gap-3 lg:grid-cols-3 lg:gap-4">
                  {visiblePlans.map((plan) => {
                    const selected = selectedPlan?.id === plan.id;
                    const planPrice = Number(plan.currency_prices[currency]);
                    const planCurrency: SignupCurrency = currency;
                    const features = featureNames(plan.features);
                    const limits = [
                      {
                        label: "Users",
                        value:
                          plan.no_of_users == null
                            ? "Customised"
                            : `Up to ${plan.no_of_users}`,
                        icon: Users,
                      },
                      {
                        label: "Super admins",
                        value:
                          plan.no_of_admins == null
                            ? "Customized"
                            : String(plan.no_of_admins),
                        icon: ShieldCheck,
                      },
                      {
                        label:
                          plan.billing_interval === "year" || plan.type.toLowerCase() === "enterprise"
                            ? "Visitors per year"
                            : "Visitors per month",
                        value:
                          plan.no_of_visitors == null
                            ? "Unlimited"
                            : `Up to ${plan.no_of_visitors.toLocaleString("en-IN")}`,
                        icon: ClipboardList,
                      },
                      {
                        label: "Storage",
                        value:
                          plan.storage_gb == null
                            ? "Customised secure storage"
                            : `${plan.storage_gb} GB`,
                        icon: HardDrive,
                      },
                    ];
                    return (
                      <button
                        key={plan.id}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => {
                          setSelectedPlanId(plan.id);
                          setValue("planId", plan.id, { shouldValidate: true });
                        }}
                        className={`group relative flex h-full flex-col rounded-xl border p-2.5 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-maroon focus-visible:ring-offset-2 sm:p-3 ${selected ? "border-maroon bg-maroon/5 shadow-md ring-1 ring-maroon/20" : "border-border bg-white hover:border-maroon/40 hover:shadow-sm"}`}
                      >
                        <span className="flex items-start justify-between gap-3">
                          <span>
                            <span className="block text-sm font-semibold text-[#1a1a2e]">
                              {plan.name}
                            </span>
                            <span className="mt-1 block text-[11px] leading-4 text-muted-foreground">
                              {plan.description}
                            </span>
                          </span>
                          <span
                            className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${selected ? "border-maroon bg-maroon text-white" : "border-border bg-white text-transparent"}`}
                          >
                            <Check className="h-3 w-3" strokeWidth={3} />
                          </span>
                        </span>
                        <span className="mt-2 flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 border-b border-border pb-2">
                          <span className="text-lg font-bold tracking-tight text-maroon">
                            {currency === "INR" ? `Rs. ${planPrice}+` : `${money(planPrice, planCurrency)}+`}
                          </span>
                          <span className="text-[11px] text-muted-foreground">
                            / organization / {plan.billing_interval === "year" ? "year" : "month"}
                          </span>
                          <span className="w-full text-[10px] text-muted-foreground">
                            Base price · excludes GST
                          </span>
                          {currency === "INR" && plan.list_price != null &&
                            plan.list_price > plan.price && (
                              <span className="w-full text-[10px] text-muted-foreground">
                                <span className="line-through">
                                  {money(plan.list_price, planCurrency)}
                                </span>{" "}
                                regular price per interval
                              </span>
                            )}
                        </span>
                        <span className="mt-2 grid grid-cols-2 gap-1.5">
                          {limits.map(({ label, value, icon: Icon }) => (
                            <span
                              key={label}
                              className="min-h-[3rem] rounded-md bg-muted/50 px-2 py-1.5"
                            >
                              <span className="flex items-center gap-1 text-[9px] font-medium leading-3 text-muted-foreground">
                                <Icon
                                  className="h-2.5 w-2.5 shrink-0 text-maroon"
                                  aria-hidden="true"
                                />
                                {label}
                              </span>
                              <span className="mt-0.5 block text-[11px] font-semibold leading-3.5 text-[#1a1a2e]">
                                {value}
                              </span>
                            </span>
                          ))}
                        </span>
                        <span className="mt-2 block border-t border-border pt-2">
                          <span className="mb-1.5 block text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                            Included features
                          </span>
                          <span className="grid grid-cols-2 gap-x-1.5 gap-y-1">
                            {features.map((feature) => (
                              <span
                                key={feature}
                                className="flex items-start gap-1 text-[10px] leading-3.5 text-[#1a1a2e]"
                              >
                                <Check
                                  className="mt-0.5 h-2.5 w-2.5 shrink-0 text-green-600"
                                  strokeWidth={2.5}
                                  aria-hidden="true"
                                />
                                {feature}
                              </span>
                            ))}
                          </span>
                        </span>
                        {plan.trial_days > 0 && (
                          <span className="mt-2 inline-flex w-fit items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800 ring-1 ring-inset ring-amber-200">
                            <KeyRound
                              className="h-2.5 w-2.5"
                              aria-hidden="true"
                            />
                            Up to {plan.trial_days}-day free trial for eligible new accounts
                          </span>
                        )}
                        <span
                          className={`mt-2.5 inline-flex h-8 w-full items-center justify-center rounded-md text-[11px] font-semibold ${selected ? "bg-maroon text-white" : "border border-border bg-white text-foreground group-hover:border-maroon/40 group-hover:text-maroon"}`}
                        >
                          {plan.requires_quote
                            ? selected ? "Request a custom quote" : "Explore Enterprise"
                            : selected ? "Selected plan" : `Choose ${plan.name}`}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
              {!plansLoading && !plansError && plans.length > 0 && !hasPaidPlansForInterval && visiblePlans.length === 0 && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                  {currency} billing is coming soon. Choose another currency for now.
                </div>
              )}
            </section>

            <div className={signupStep === "plan" ? "mt-6 flex justify-end" : "hidden"}>
              <Button
                type="button"
                disabled={!selectedPlan || plansLoading || Boolean(plansError)}
                onClick={() => setSignupStep("details")}
                className="bg-maroon text-white hover:bg-maroon-dark"
              >
                Continue
                <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            </div>

            <div className={signupStep === "details" ? "" : "hidden"}>
              {selectedPlan && (
                <section className="mx-auto mt-2 flex max-w-3xl flex-col gap-3 rounded-xl border border-maroon/15 bg-maroon/[0.03] p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="text-xs font-medium text-muted-foreground">Selected plan</p>
                    <p className="mt-0.5 text-sm font-semibold text-[#1a1a2e]">
                      {selectedPlan.name} · {money(selectedPrice, selectedPriceCurrency)}+ / {selectedPlan.billing_interval === "year" ? "year" : "month"}
                    </p>
                  </div>
                  {!quoteSubmitted && (
                    <Button
                      type="button"
                      variant="outline"
                      disabled={busy || isSubmittingQuote || Boolean(verificationAttempt)}
                      onClick={() => setSignupStep("plan")}
                      className="shrink-0"
                    >
                      <ArrowLeft className="mr-2 h-4 w-4" />
                      Back to plans
                    </Button>
                  )}
                </section>
              )}

            {selectedPlan?.requires_quote ? (
              quoteSubmitted ? (
                <div className="mx-auto mt-8 max-w-3xl rounded-2xl border border-emerald-200 bg-emerald-50 p-6 text-center">
                  <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-700"><Check /></span>
                  <h2 className="mt-4 text-xl font-semibold text-emerald-950">Your Enterprise quote request is received</h2>
                  <p className="mt-2 text-sm text-emerald-900">Our team will review your requested limits and contact you to discuss a custom package. No account has been created and no payment has been taken.</p>
                  <Button asChild variant="outline" className="mt-5"><Link to="/">Back to sign in</Link></Button>
                </div>
              ) : (
                <form onSubmit={onQuoteSubmit} className="mx-auto mt-8 max-w-3xl space-y-4 px-0 sm:px-4">
                  <section className="space-y-3 rounded-2xl border bg-white p-4 lg:p-6">
                    <div>
                      <h2 className="text-base font-semibold text-gray-800">Request an Enterprise quote</h2>
                      <p className="text-xs text-muted-foreground">Tell us what your organization needs. We’ll agree on limits and price before any subscription or payment starts.</p>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <Field id="quote-organization" name="organization_name" label="Organization name" placeholder="Acme Corp" autoComplete="organization" />
                      <Field id="quote-contact" name="contact_name" label="Contact name" placeholder="Your name" autoComplete="name" />
                      <Field id="quote-email" name="contact_email" label="Work email" placeholder="you@company.com" type="email" autoComplete="email" />
                      <Field id="quote-phone" name="phone" label="Phone" placeholder="10-digit phone" type="tel" autoComplete="tel" />
                      <Field id="quote-users" name="requested_users" label="Users needed" placeholder="e.g. 100" type="number" min={1} max={100000} />
                      <Field id="quote-admins" name="requested_admins" label="Super admins needed" placeholder="e.g. 10" type="number" min={1} max={10000} />
                      <Field id="quote-visitors" name="expected_visitors_per_month" label="Expected visitors per month" placeholder="e.g. 25000" type="number" min={1} max={100000000} />
                      <Field id="quote-storage" name="requested_storage_gb" label="Secure storage needed (GB)" placeholder="e.g. 250" type="number" min={1} max={1000000} />
                      <div className="space-y-2">
                        <label htmlFor="quote-interval" className="block text-xs font-medium text-[#1a1a2e]">Preferred billing</label>
                        <select id="quote-interval" name="billing_interval" className="h-10 w-full rounded-md border border-[#e8e8f0] bg-[#fafafa] px-3 text-sm" defaultValue={selectedPlan.billing_interval}>
                          <option value="month">Monthly</option>
                          <option value="year">Annual</option>
                        </select>
                      </div>
                      <div className="space-y-2 sm:col-span-2">
                        <label htmlFor="quote-requirements" className="block text-xs font-medium text-[#1a1a2e]">Anything else we should know?</label>
                        <textarea id="quote-requirements" name="requirements" maxLength={2000} rows={3} className="w-full rounded-md border border-[#e8e8f0] bg-[#fafafa] px-3 py-2 text-sm" placeholder="Branches, integrations, security or storage requirements" />
                      </div>
                    </div>
                  </section>
                  <div className="flex justify-end gap-2">
                    <Button asChild variant="outline"><Link to="/">Cancel</Link></Button>
                    <Button type="submit" disabled={isSubmittingQuote} className="bg-maroon text-white hover:bg-maroon-dark">
                      {isSubmittingQuote && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                      {isSubmittingQuote ? "Sending request…" : "Request Enterprise quote"}
                    </Button>
                  </div>
                </form>
              )
            ) : selectedPlan && (
              <form
                onSubmit={onSubmit}
                className="mx-auto mt-8 max-w-3xl space-y-4 px-0 sm:mt-10 sm:px-4"
              >
                <section
                  className="space-y-3 rounded-2xl border bg-white p-4 lg:p-6"
                  aria-labelledby="organization-details-heading"
                >
                  <div>
                    <h2
                      id="organization-details-heading"
                      className="text-base font-semibold text-gray-800"
                    >
                      Organization details
                    </h2>
                    <p className="text-xs text-muted-foreground">
                      Company and organization admin information
                    </p>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field
                      id="organization-name"
                      name="name"
                      register={register}
                      error={errors.name?.message}
                      label="Organization name"
                      placeholder="Acme Corp"
                      icon={Building2}
                      autoComplete="organization"
                      className="sm:col-span-2"
                      onChange={(e) => {
                        if (!slugTouchedRef.current) {
                          const nextSlug = slugifyOrgName(e.target.value);
                          setValue("slug", nextSlug, {
                            shouldValidate: !!nextSlug && nextSlug.length >= 2,
                          });
                        }
                      }}
                    />
                    <div className="space-y-1">
                      <Field
                        id="organization-slug"
                        name="slug"
                        register={register}
                        error={errors.slug?.message}
                        label="Organization Slug"
                        placeholder="acme-corp"
                        minLength={2}
                        maxLength={200}
                        inputClassName="lowercase"
                        onChange={(e) => {
                          const val = e.target.value.trim();
                          const currentName = watch("name") || "";
                          if (!val || val === slugifyOrgName(currentName)) {
                            slugTouchedRef.current = false;
                          } else {
                            slugTouchedRef.current = true;
                          }
                        }}
                      />
                      <p className="rounded-lg border border-amber-100 bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-800">
                        Choose carefully — it becomes part of your public
                        visitor check-in URL.
                      </p>
                    </div>
                    <Field
                      id="organization-email"
                      name="email"
                      register={register}
                      error={errors.email?.message}
                      label="Organization email"
                      type="email"
                      placeholder="hello@acme.com"
                      icon={Mail}
                      autoComplete="email"
                    />
                    <Field
                      id="organization-phone"
                      name="phone"
                      register={register}
                      error={errors.phone?.message}
                      label="Organization phone"
                      placeholder="10-digit Indian mobile or +91 number"
                      type="tel"
                      autoComplete="tel"
                      pattern="(?:[6-9][0-9]{9}|\\+91[6-9][0-9]{9})"
                      maxLength={13}
                    />
                    <Field
                      id="gstin"
                      name="gstin"
                      register={register}
                      error={errors.gstin?.message}
                      label="GSTIN"
                      placeholder="Optional"
                      required={false}
                    />
                    <Field
                      id="address"
                      name="address"
                      register={register}
                      error={errors.address?.message}
                      label="Address"
                      placeholder="Street address"
                      required={false}
                      className="sm:col-span-2"
                    />
                    <Field id="city" name="city" register={register} error={errors.city?.message} label="City" placeholder="City" />
                    <Field id="state" name="state" register={register} error={errors.state?.message} label="State" placeholder="State" />
                    <Field
                      id="country"
                      name="country"
                      register={register}
                      error={errors.country?.message}
                      label="Country"
                      placeholder="Country"
                      defaultValue="India"
                    />
                    <Field id="pincode" name="pincode" register={register} error={errors.pincode?.message} label="Pincode" placeholder="Pincode" />
                  </div>
                </section>

                <section
                  className="space-y-3 rounded-2xl border bg-white p-4 lg:p-6"
                  aria-labelledby="admin-details-heading"
                >
                  <div>
                    <h2
                      id="admin-details-heading"
                      className="text-base font-semibold text-gray-800"
                    >
                      Organization admin details
                    </h2>
                    <p className="text-xs text-muted-foreground">
                      This is the organization&apos;s first super admin account. Staff and additional super admins are limited by the selected plan.
                    </p>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field
                      id="admin-first-name"
                      name="admin_first_name"
                      register={register}
                      error={errors.admin_first_name?.message}
                      label="First name"
                      placeholder="Aman"
                      autoComplete="given-name"
                      minLength={2}
                      maxLength={100}
                    />
                    <Field
                      id="admin-last-name"
                      name="admin_last_name"
                      register={register}
                      error={errors.admin_last_name?.message}
                      label="Last name"
                      placeholder="Shah"
                      autoComplete="family-name"
                      minLength={2}
                      maxLength={100}
                    />
                    <Field
                      id="admin-email"
                      name="admin_email"
                      register={register}
                      error={errors.admin_email?.message}
                      label="Admin email"
                      type="email"
                      placeholder="admin@acme.com"
                      icon={Mail}
                      autoComplete="email"
                    />
                    <Field
                      id="admin-phone"
                      name="admin_phone"
                      register={register}
                      error={errors.admin_phone?.message}
                      label="Admin phone"
                      placeholder="10-digit Indian mobile or +91 number"
                      type="tel"
                      autoComplete="tel"
                      pattern="(?:[6-9][0-9]{9}|\\+91[6-9][0-9]{9})"
                      maxLength={13}
                    />
                    <Field
                      id="admin-password"
                      name="admin_password"
                      register={register}
                      error={errors.admin_password?.message}
                      label="Password"
                      type={showPassword ? "text" : "password"}
                      placeholder="Create a secure password"
                      autoComplete="new-password"
                      icon={LockKeyhole}
                      className="sm:col-span-2"
                      minLength={8}
                      maxLength={128}
                      rightElement={
                        <button
                          type="button"
                          onClick={() => setShowPassword((visible) => !visible)}
                          className="flex items-center text-gray-400 hover:text-maroon"
                          aria-label={
                            showPassword ? "Hide password" : "Show password"
                          }
                        >
                          {showPassword ? (
                            <Eye size={18} />
                          ) : (
                            <EyeOff size={18} />
                          )}
                        </button>
                      }
                    />
                    <p className="-mt-1 text-[11px] text-muted-foreground sm:col-span-2">
                      8–128 characters, including an uppercase letter, a number,
                      and a special character.
                    </p>
                  </div>
                </section>

                <div className="flex flex-col gap-3 rounded-xl border border-maroon/15 bg-maroon/[0.03] p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="text-sm font-semibold text-[#1a1a2e]">
                      {selectedPlan.name} · Organization subscription
                    </p>
                    {(() => {
                      const breakdown = subscriptionTax(selectedPrice, selectedPriceCurrency, billingCountry);
                      const trialDays = selectedPlan.trial_days;
                      const firstCharge = new Date(Date.now() + trialDays * 86_400_000);
                      const interval = selectedPlan.billing_interval === "year" ? "year" : "month";
                      return <div className="mt-1 space-y-0.5 text-xs text-muted-foreground">
                        <p>Base price: {money(breakdown.taxableAmount, selectedPriceCurrency)} / {interval}</p>
                        <p>{breakdown.taxRateBps ? `GST (${breakdown.taxRateBps / 100}%): ${money(breakdown.taxAmount, selectedPriceCurrency)}` : "GST: not applicable under the India GST rule for this billing country"}</p>
                        <p className="font-semibold text-foreground">Total recurring charge: {money(breakdown.grossAmount, selectedPriceCurrency)} / {interval}</p>
                        {trialDays > 0 ? <>
                          <p className="font-semibold text-foreground">Due today if eligible for the trial: {money(0, selectedPriceCurrency)} subscription charge.</p>
                          <p>Razorpay may collect a temporary ₹5 card verification amount; it is automatically refunded. The first recurring charge is on or around {firstCharge.toLocaleDateString()}.</p>
                          <p>Trial eligibility is checked before checkout. If this admin email has used a trial before, the recurring total is due today instead.</p>
                        </> : <p>Billing begins after authorization. The recurring total is due today.</p>}
                      </div>;
                    })()}
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      User, super admin, visitor and storage limits follow the selected plan. Razorpay will ask you to authorize the organization subscription billed {selectedPlan.billing_interval === "year" ? "yearly" : "monthly"}.
                      Your account is created after that authorization is
                      verified.
                    </p>
                  </div>
                  <p className="text-xl font-bold text-maroon">
                    {selectedPlan.trial_days > 0
                      ? money(0, selectedPriceCurrency)
                      : money(subscriptionTax(selectedPrice, selectedPriceCurrency, billingCountry).grossAmount, selectedPriceCurrency)}
                    <span className="text-xs font-normal text-muted-foreground">
                      {" "}/ {selectedPlan.trial_days > 0 ? "today if trial eligible" : selectedPlan.billing_interval === "year" ? "year" : "month"}
                    </span>
                  </p>
                </div>

                <div className="flex justify-end gap-2">
                  <Button asChild variant="outline" disabled={busy}>
                    <Link to="/">Cancel</Link>
                  </Button>
                  <Button
                    type="submit"
                    disabled={busy || Boolean(verificationAttempt)}
                    className="bg-maroon text-white hover:bg-maroon-dark"
                  >
                    {busy ? (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    ) : (
                      <ArrowRight className="mr-2 h-4 w-4" />
                    )}
                    {isVerifyingPayment
                      ? "Verifying authorization…"
                      : isCreatingCheckout || isOpeningCheckout
                        ? "Opening Razorpay…"
                        : selectedPlan.trial_days > 0
                          ? "Continue to Razorpay · ₹0 subscription charge today"
                          : `Continue to Razorpay · ${money(subscriptionTax(selectedPrice, selectedPriceCurrency, billingCountry).grossAmount, selectedPriceCurrency)}`}
                  </Button>
                </div>
                <div className="flex flex-col gap-2 border-t pt-4 sm:flex-row sm:items-center sm:justify-between">
                  <Link
                    to="/"
                    className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-maroon"
                  >
                    <ArrowLeft className="h-4 w-4" /> Back to sign in
                  </Link>
                  <span className="text-xs text-muted-foreground">
                    Payments processed securely by Razorpay.
                  </span>
                </div>
              </form>
            )}
            </div>
            </div>
          </>
        )}
      </section>
    </main>
  );
}
