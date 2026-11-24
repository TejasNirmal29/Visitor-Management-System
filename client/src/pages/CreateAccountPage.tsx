import {
  useState,
  useEffect,
  useRef,
  type ReactNode,
} from "react";
import { useForm, type UseFormRegister } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  Eye,
  EyeOff,
  Loader2,
  LockKeyhole,
  Mail,
  Sparkles,
} from "lucide-react";
import { Link } from "react-router-dom";
import { getPublicAssetUrl } from "@/lib/utils/helperFunctions";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  useCreateTrialSignupMutation,
  type SignupTrialResponse,
} from "@/lib/features/auth/authApi";
import {
  trialSignupSchema,
  slugifyOrgName,
  type TrialSignupFormValues,
} from "@/schema/createOrganizationSchema";
import { notify } from "@/lib/utils/toasts";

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
  register?: UseFormRegister<TrialSignupFormValues>;
  onChange?: (e: React.ChangeEvent<HTMLInputElement>) => void;
  error?: string;
}) {
  const registration = register && name ? register(name as keyof TrialSignupFormValues) : undefined;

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
    handleSubmit,
    setValue,
    watch,
    formState: { errors },
  } = useForm<TrialSignupFormValues>({
    resolver: zodResolver(trialSignupSchema),
    defaultValues: {
      name: "",
      slug: "",
      email: "",
      phone: "",
      country: "India",
      city: "",
      state: "",
      pincode: "",
      address: "",
      gstin: "",
      admin_first_name: "",
      admin_last_name: "",
      admin_email: "",
      admin_phone: "",
      admin_password: "",
    },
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

  const [showPassword, setShowPassword] = useState(false);
  const [signupComplete, setSignupComplete] = useState(false);
  const [formError, setFormError] = useState("");
  const [createTrialSignup, { isLoading: isCreatingTrialSignup }] =
    useCreateTrialSignupMutation();
  const [trialResult, setTrialResult] =
    useState<SignupTrialResponse | null>(null);

  const onSubmit = handleSubmit(
    async (validated) => {
      setFormError("");
      try {
        const result = await createTrialSignup({
          ...validated,
          currency: "INR",
        }).unwrap();
        setTrialResult(result);
        setSignupComplete(true);
        notify.success(
          "30-Day Free Basic Trial Activated!",
          `Welcome to Visit MI! Your organization has been created with full access to the Basic plan.`,
        );
      } catch (error) {
        const message = errorMessage(error);
        setFormError(message);
        notify.error("Could not create account", message);
      }
    },
    (validationErrors) => {
      console.warn("Trial signup validation errors:", validationErrors);
      const firstError = Object.values(validationErrors)[0]?.message;
      if (typeof firstError === "string") {
        setFormError(firstError);
        notify.error("Please check the form", firstError);
      }
    }
  );

  return (
    <main className="min-h-screen w-full bg-[radial-gradient(circle_at_50%_0%,var(--color-maroon),var(--color-maroon-dark))] px-4 py-6 sm:py-8">
      <section className="mx-auto w-full max-w-4xl rounded-2xl bg-white p-5 shadow-xl sm:p-8 lg:p-10">
        <div className="mb-6">
          <div className="flex items-center justify-between">
            <Link
              to="/"
              aria-label="Visit MI sign in"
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
            <Link
              to="/"
              className="inline-flex items-center gap-1 text-sm font-medium text-maroon hover:underline"
            >
              ← Back to Sign In
            </Link>
          </div>
          {!signupComplete && (
            <div className="mt-4 text-center">
              <h1 className="text-2xl font-bold tracking-tight text-[#1a1a2e] sm:text-3xl">
                Create Your Organization Account
              </h1>
              <p className="mt-2 text-sm text-[#7a7a8a]">
                Get started with 30 days of free Basic plan access. Instant setup, no credit card required.
              </p>
            </div>
          )}
        </div>

        {signupComplete ? (
          <div className="mx-auto max-w-xl rounded-2xl border border-emerald-200 bg-emerald-50/80 p-8 text-center shadow-lg animate-in fade-in-50 zoom-in-95 duration-200">
            <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 shadow-sm">
              <Check className="h-7 w-7" strokeWidth={2.5} />
            </span>
            <h1 className="mt-4 text-2xl font-bold text-emerald-950">
              Your 30-Day Free Basic Trial is Active! 🎉
            </h1>
            <p className="mt-3 text-sm text-emerald-900 leading-relaxed">
              Welcome to Visit MI! Your organization account on the <strong>{trialResult?.plan_name ?? "Basic"}</strong> plan is ready with full access until <strong>{trialResult?.trial_ends_on}</strong>. No credit card was charged.
            </p>
            <p className="mt-2 text-xs text-emerald-800">
              Sign in with your admin email (<strong>{trialResult?.admin_email}</strong>) and the password you entered.
            </p>
            <Button
              asChild
              className="mt-6 bg-maroon text-white hover:bg-maroon-dark px-8 h-11 text-base font-semibold shadow-md"
            >
              <Link to="/">Sign In to Your Dashboard</Link>
            </Button>
          </div>
        ) : (
          <>
            {formError && (
              <div role="alert" className="mx-auto mb-6 max-w-3xl rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-900">
                {formError}
              </div>
            )}

            <form
              noValidate
              onSubmit={onSubmit}
              className="mx-auto space-y-6"
            >
              {/* Organization details */}
              <section
                className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 lg:p-6"
                aria-labelledby="organization-details-heading"
              >
                <div>
                  <h2
                    id="organization-details-heading"
                    className="text-base font-semibold text-gray-900"
                  >
                    Organization details
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    Company profile and location information
                  </p>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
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
                      Choose carefully — it becomes part of your public visitor check-in URL.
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
                    placeholder="Phone number (e.g. +91 98765 43210)"
                    type="tel"
                    autoComplete="tel"
                    maxLength={20}
                  />
                  <Field
                    id="gstin"
                    name="gstin"
                    register={register}
                    error={errors.gstin?.message}
                    label="GSTIN"
                    placeholder="Optional (15 alphanumeric characters)"
                    required={false}
                  />
                  <Field
                    id="address"
                    name="address"
                    register={register}
                    error={errors.address?.message}
                    label="Address"
                    placeholder="Street address / office suite"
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

              {/* Super Admin details */}
              <section
                className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 lg:p-6"
                aria-labelledby="admin-details-heading"
              >
                <div>
                  <h2
                    id="admin-details-heading"
                    className="text-base font-semibold text-gray-900"
                  >
                    Super Administrator details
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    This account will hold main organization admin privileges.
                  </p>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field
                    id="admin-first-name"
                    name="admin_first_name"
                    register={register}
                    error={errors.admin_first_name?.message}
                    label="First name"
                    placeholder="John"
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
                    placeholder="Doe"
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
                    placeholder="Phone number (e.g. +91 98765 43210)"
                    type="tel"
                    autoComplete="tel"
                    maxLength={20}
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
                    8–128 characters, including an uppercase letter, a number, and a special character.
                  </p>
                </div>
              </section>

              {/* Free Trial Banner */}
              <div className="flex flex-col gap-3 rounded-xl border border-emerald-500/20 bg-emerald-500/[0.04] p-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-sm font-semibold text-[#1a1a2e] flex items-center gap-1.5">
                    <Sparkles className="size-4 text-emerald-600" />
                    30-Day Basic Plan Free Trial Included
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Get immediate access to visitor walk-in & pre-scheduled check-ins, badge generation, and check-in desks. No upfront payment or credit card required.
                  </p>
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    You can upgrade to Business or Enterprise anytime from your account settings.
                  </p>
                </div>
                <div className="text-right sm:shrink-0">
                  <p className="text-2xl font-bold text-emerald-700">₹0</p>
                  <span className="text-xs font-semibold text-emerald-800 block">
                    for 30 days
                  </span>
                </div>
              </div>

              {/* Actions */}
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-2">
                <Link
                  to="/"
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-maroon"
                >
                  <ArrowLeft className="h-4 w-4" /> Back to sign in
                </Link>
                <div className="flex justify-end gap-2">
                  <Button asChild variant="outline" disabled={isCreatingTrialSignup}>
                    <Link to="/">Cancel</Link>
                  </Button>
                  <Button
                    type="submit"
                    disabled={isCreatingTrialSignup}
                    className="bg-maroon text-white hover:bg-maroon-dark px-6 h-11 text-sm font-semibold shadow-md"
                  >
                    {isCreatingTrialSignup ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Creating your account…
                      </>
                    ) : (
                      <>
                        <ArrowRight className="mr-2 h-4 w-4" />
                        Create Account & Start Free Trial
                      </>
                    )}
                  </Button>
                </div>
              </div>
            </form>
          </>
        )}
      </section>
    </main>
  );
}
