import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  useCreateSignupCheckoutMutation,
  useGetSignupPlansQuery,
  useVerifySignupPaymentMutation,
  type CheckoutPlan,
} from "@/lib/features/auth/authApi";
import { createOrganizationSchema } from "@/schema/createOrganizationSchema";
import { PLAN_FEATURE_OPTIONS } from "@/data/saasModels";
import { notify } from "@/lib/utils/toasts";

type RazorpayResponse = {
  razorpay_payment_id: string;
  razorpay_subscription_id: string;
  razorpay_signature: string;
};
type RazorpayOptions = {
  key: string;
  subscription_id: string;
  name: string;
  description: string;
  prefill: { name: string; email: string; contact: string };
  theme: { color: string };
  handler: (response: RazorpayResponse) => void | Promise<void>;
  modal?: { ondismiss?: () => void };
};
declare global {
  interface Window {
    Razorpay?: new (options: RazorpayOptions) => {
      open: () => void;
      on?: (event: string, callback: (response: unknown) => void) => void;
    };
  }
}

function loadRazorpayCheckout() {
  if (window.Razorpay) return Promise.resolve(true);
  return new Promise<boolean>((resolve) => {
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => resolve(Boolean(window.Razorpay));
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

function money(value: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(value);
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
  type = "text",
  icon: Icon,
  autoComplete,
  defaultValue,
  rightElement,
  required = true,
  className = "",
  minLength,
  maxLength,
}: {
  id: string;
  label: string;
  placeholder: string;
  type?: string;
  icon?: typeof Building2;
  autoComplete?: string;
  defaultValue?: string;
  rightElement?: ReactNode;
  required?: boolean;
  className?: string;
  minLength?: number;
  maxLength?: number;
}) {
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
          name={id}
          type={type}
          placeholder={placeholder}
          autoComplete={autoComplete}
          defaultValue={defaultValue}
          required={required}
          minLength={minLength}
          maxLength={maxLength}
          className={`rounded-md border border-[#e8e8f0] bg-[#fafafa] text-sm text-[#1a1a2e] placeholder:text-xs placeholder:text-muted-foreground ${Icon ? "pl-10" : ""} ${rightElement ? "pr-10" : ""}`}
        />
        {rightElement && (
          <span className="absolute right-3 top-1/2 -translate-y-1/2">
            {rightElement}
          </span>
        )}
      </span>
    </div>
  );
}

function errorMessage(error: unknown) {
  const response = error as { data?: { message?: unknown }; error?: string };
  return typeof response?.data?.message === "string"
    ? response.data.message
    : response?.error || "Please check the details and try again.";
}

export default function CreateAccountPage() {
  const formRef = useRef<HTMLFormElement>(null);
  const [selectedPlanId, setSelectedPlanId] = useState("");
  const [seatCount, setSeatCount] = useState(1);
  const [showPassword, setShowPassword] = useState(false);
  const [isOpeningCheckout, setIsOpeningCheckout] = useState(false);
  const [signupComplete, setSignupComplete] = useState(false);
  const {
    data: plans = [],
    isLoading: plansLoading,
    isError: plansError,
  } = useGetSignupPlansQuery();
  const [createCheckout, { isLoading: isCreatingCheckout }] =
    useCreateSignupCheckoutMutation();
  const [verifyPayment, { isLoading: isVerifyingPayment }] =
    useVerifySignupPaymentMutation();
  const selectedPlan =
    plans.find((plan) => plan.id === selectedPlanId) ?? plans[0];
  const maxSeatCount =
    selectedPlan?.no_of_users == null || selectedPlan?.no_of_admins == null
      ? undefined
      : selectedPlan.no_of_users + selectedPlan.no_of_admins;

  useEffect(() => {
    if (!selectedPlanId && plans.length) setSelectedPlanId(plans[0].id);
  }, [plans, selectedPlanId]);
  useEffect(() => {
    const maxSeats =
      selectedPlan?.no_of_users == null || selectedPlan?.no_of_admins == null
        ? null
        : selectedPlan.no_of_users + selectedPlan.no_of_admins;
    if (maxSeats != null && seatCount > maxSeats) setSeatCount(maxSeats);
  }, [selectedPlan, seatCount]);

  const total = useMemo(
    () => (selectedPlan ? selectedPlan.price * seatCount : 0),
    [selectedPlan, seatCount],
  );
  const busy = isCreatingCheckout || isOpeningCheckout || isVerifyingPayment;

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedPlan || !formRef.current) return;
    const form = formRef.current;
    if (!form.reportValidity()) return;
    const get = (name: string) =>
      String(new FormData(form).get(name) ?? "").trim();
    try {
      const validated = createOrganizationSchema.parse({
        name: get("organization-name"),
        slug: get("organization-slug"),
        planId: selectedPlan.id,
        subscriptionEndsOn: "",
        email: get("organization-email"),
        phone: get("organization-phone"),
        gstin: get("gstin"),
        address: get("address"),
        city: get("city"),
        state: get("state"),
        country: get("country") || "India",
        pincode: get("pincode"),
        admin_first_name: get("admin-first-name"),
        admin_last_name: get("admin-last-name"),
        admin_email: get("admin-email"),
        admin_phone: get("admin-phone"),
        admin_password: get("admin-password"),
      });
      setIsOpeningCheckout(true);
      const checkout = await createCheckout({
        ...validated,
        quantity: seatCount,
      }).unwrap();
      const scriptReady = await loadRazorpayCheckout();
      if (!scriptReady || !window.Razorpay)
        throw new Error(
          "Razorpay Checkout could not load. Check your connection and try again.",
        );

      const modal = new window.Razorpay({
        key: checkout.key_id,
        subscription_id: checkout.subscription_id,
        name: "Iravya",
        description: `${checkout.plan_name} · ${checkout.quantity} user seat${checkout.quantity === 1 ? "" : "s"}`,
        prefill: checkout.prefill,
        theme: { color: "#800d3d" },
        handler: async (response) => {
          setIsOpeningCheckout(false);
          try {
            await verifyPayment({
              signup_id: checkout.signup_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_subscription_id: response.razorpay_subscription_id,
              razorpay_signature: response.razorpay_signature,
            }).unwrap();
            setSignupComplete(true);
          } catch (error) {
            notify.error("Could not finish signup", errorMessage(error));
          }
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
  };

  return (
    <main className="min-h-screen w-full bg-[radial-gradient(circle_at_50%_0%,var(--color-maroon),var(--color-maroon-dark))] px-4 py-6 sm:py-8">
      <section className="mx-auto w-full max-w-7xl rounded-2xl bg-white p-5 shadow-xl sm:p-8 lg:p-10">
        <div className="mb-8 text-center sm:mb-10">
          <Link
            to="/"
            aria-label="Iravya sign in"
            className="inline-flex items-center"
          >
            <img
              src={getPublicAssetUrl("/iravya-logo.png")}
              alt="Iravya logo"
              width={140}
              height={100}
              className="mx-auto"
            />
          </Link>
          <h1 className="mt-3 text-2xl font-semibold text-[#1a1a2e] sm:text-3xl">
            Create your organization account
          </h1>
          <p className="mt-2 text-sm text-[#7a7a8a]">
            Choose a plan, add your details, then authorize your subscription
            securely with Razorpay.
          </p>
          <p className="mt-3 text-sm text-gray-600">
            Already have an account?{" "}
            <Link to="/" className="font-semibold text-maroon hover:underline">
              Sign in
            </Link>
          </p>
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
            <section aria-labelledby="plan-heading">
              <div className="mb-4 flex flex-col gap-1 sm:mb-5 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <h2
                    id="plan-heading"
                    className="text-lg font-semibold text-[#1a1a2e]"
                  >
                    Choose a plan
                  </h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Plan details are loaded from VisitMI. Razorpay-linked plans
                    are available for signup.
                  </p>
                </div>
                <span className="text-xs text-muted-foreground">
                  Prices shown per user, per billing interval
                </span>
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
              {plans.length > 0 && (
                <div className="grid items-stretch gap-3 lg:grid-cols-3 lg:gap-4">
                  {plans.map((plan) => {
                    const selected = selectedPlan?.id === plan.id;
                    const features = featureNames(plan.features);
                    const limits = [
                      {
                        label: "Users",
                        value:
                          plan.no_of_users == null
                            ? "Unlimited"
                            : String(plan.no_of_users),
                        icon: Users,
                      },
                      {
                        label: "Organization admins",
                        value:
                          plan.no_of_admins == null
                            ? "Customized"
                            : String(plan.no_of_admins),
                        icon: ShieldCheck,
                      },
                      {
                        label: "Visitors per month",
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
                            ? "Customized secure storage"
                            : `${plan.storage_gb} GB`,
                        icon: HardDrive,
                      },
                    ];
                    return (
                      <button
                        key={plan.id}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => setSelectedPlanId(plan.id)}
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
                            {money(plan.price)}
                          </span>
                          <span className="text-[11px] text-muted-foreground">
                            / user /{" "}
                            {plan.billing_interval === "year"
                              ? "year"
                              : "month"}
                          </span>
                          {plan.list_price != null &&
                            plan.list_price > plan.price && (
                              <span className="w-full text-[10px] text-muted-foreground">
                                <span className="line-through">
                                  {money(plan.list_price)}
                                </span>{" "}
                                regular price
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
                            {plan.trial_days}-day free trial
                          </span>
                        )}
                        <span
                          className={`mt-2.5 inline-flex h-8 w-full items-center justify-center rounded-md text-[11px] font-semibold ${selected ? "bg-maroon text-white" : "border border-border bg-white text-foreground group-hover:border-maroon/40 group-hover:text-maroon"}`}
                        >
                          {selected ? "Selected plan" : `Choose ${plan.name}`}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </section>

            {selectedPlan && (
              <form
                ref={formRef}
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
                      Company information and billing seat count
                    </p>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field
                      id="organization-name"
                      label="Organization name"
                      placeholder="Acme Corp"
                      icon={Building2}
                      autoComplete="organization"
                      className="sm:col-span-2"
                    />
                    <div className="space-y-1">
                      <Field
                        id="organization-slug"
                        label="Organization URL"
                        placeholder="acme-corp"
                        minLength={2}
                        maxLength={200}
                      />
                      <p className="rounded-lg border border-amber-100 bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-800">
                        Choose carefully — it becomes part of your public
                        visitor check-in URL.
                      </p>
                    </div>
                    <div className="space-y-2">
                      <label
                        htmlFor="plan-select"
                        className="text-xs font-medium text-[#1a1a2e]"
                      >
                        Plan<span className="ml-1 text-red-500">*</span>
                      </label>
                      <Select
                        value={selectedPlan.id}
                        onValueChange={setSelectedPlanId}
                      >
                        <SelectTrigger
                          id="plan-select"
                          className="mb-0 h-11 w-full rounded-md border border-[#e8e8f0] bg-[#fafafa] text-sm text-[#1a1a2e]"
                        >
                          <SelectValue placeholder="Select a plan" />
                        </SelectTrigger>
                        <SelectContent position="popper" sideOffset={5}>
                          {plans.map((plan) => (
                            <SelectItem
                              key={plan.id}
                              value={plan.id}
                              className="rounded-lg"
                            >
                              {plan.name} · {plan.no_of_users ?? "Unlimited"}{" "}
                              users
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <label
                        htmlFor="seat-count"
                        className="text-xs font-medium text-[#1a1a2e]"
                      >
                        User seats to subscribe
                        <span className="ml-1 text-red-500">*</span>
                      </label>
                      <Input
                        id="seat-count"
                        type="number"
                        min={1}
                        max={maxSeatCount}
                        value={seatCount}
                        onChange={(event) =>
                          setSeatCount(
                            Math.max(1, Number(event.target.value) || 1),
                          )
                        }
                        className="h-11 rounded-md border border-[#e8e8f0] bg-[#fafafa]"
                      />
                      <p className="text-[11px] text-muted-foreground">
                        Includes organization admins and staff accounts. Plan
                        maximum: {maxSeatCount ?? "unlimited"} total login
                        seats.
                      </p>
                    </div>
                    <Field
                      id="organization-email"
                      label="Organization email"
                      type="email"
                      placeholder="hello@acme.com"
                      icon={Mail}
                      autoComplete="email"
                    />
                    <Field
                      id="organization-phone"
                      label="Organization phone"
                      placeholder="10-digit phone"
                      type="tel"
                      autoComplete="tel"
                    />
                    <Field
                      id="gstin"
                      label="GSTIN"
                      placeholder="Optional"
                      required={false}
                    />
                    <Field
                      id="address"
                      label="Address"
                      placeholder="Street address"
                      required={false}
                      className="sm:col-span-2"
                    />
                    <Field id="city" label="City" placeholder="City" />
                    <Field id="state" label="State" placeholder="State" />
                    <Field
                      id="country"
                      label="Country"
                      placeholder="Country"
                      defaultValue="India"
                    />
                    <Field id="pincode" label="Pincode" placeholder="Pincode" />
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
                      This login is included in your seat count.
                    </p>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field
                      id="admin-first-name"
                      label="First name"
                      placeholder="Aman"
                      autoComplete="given-name"
                      minLength={2}
                      maxLength={100}
                    />
                    <Field
                      id="admin-last-name"
                      label="Last name"
                      placeholder="Shah"
                      autoComplete="family-name"
                      minLength={2}
                      maxLength={100}
                    />
                    <Field
                      id="admin-email"
                      label="Admin email"
                      type="email"
                      placeholder="admin@acme.com"
                      icon={Mail}
                      autoComplete="email"
                    />
                    <Field
                      id="admin-phone"
                      label="Admin phone"
                      placeholder="10-digit phone"
                      type="tel"
                      autoComplete="tel"
                    />
                    <Field
                      id="admin-password"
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
                      {selectedPlan.name} · {seatCount} user seat
                      {seatCount === 1 ? "" : "s"}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {selectedPlan.trial_days > 0
                        ? `${selectedPlan.trial_days}-day trial, then `
                        : "Recurring charge: "}
                      {money(total)} /{" "}
                      {selectedPlan.billing_interval === "year"
                        ? "year"
                        : "month"}
                    </p>
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      Razorpay will ask you to authorize recurring payments.
                      Your account is created after that authorization is
                      verified.
                    </p>
                  </div>
                  <p className="text-xl font-bold text-maroon">
                    {money(total)}
                    <span className="text-xs font-normal text-muted-foreground">
                      {" "}
                      /{" "}
                      {selectedPlan.billing_interval === "year"
                        ? "year"
                        : "month"}
                    </span>
                  </p>
                </div>

                <div className="flex justify-end gap-2">
                  <Button asChild variant="outline" disabled={busy}>
                    <Link to="/">Cancel</Link>
                  </Button>
                  <Button
                    type="submit"
                    disabled={busy}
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
                        : `Continue to Razorpay · ${money(total)}`}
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
          </>
        )}
      </section>
    </main>
  );
}
