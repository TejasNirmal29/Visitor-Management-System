import { useState, type ReactNode } from "react";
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
  LockKeyhole,
  Mail,
  ShieldCheck,
  Users,
} from "lucide-react";
import { Link } from "react-router-dom";
import { getPublicAssetUrl } from "@/lib/utils/helperFunctions";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

type PlanId = "basic" | "business" | "enterprise";

const planOptions: Array<{
  id: PlanId;
  name: string;
  description: string;
  price: string;
  listPrice: string;
  priceUnit: string;
  limits: Array<{ label: string; value: string; icon: typeof Users }>;
  features: string[];
  trial?: string;
}> = [
  {
    id: "basic",
    name: "Basic",
    description: "Experience Visit MI firsthand with essential visitor management features before choosing the right plan for your organization.",
    price: "₹500",
    listPrice: "₹1,000",
    priceUnit: "/ user / month",
    limits: [
      { label: "Users", value: "10", icon: Users },
      { label: "Super admins", value: "1", icon: ShieldCheck },
      { label: "Visitors per month", value: "Up to 1,000", icon: ClipboardList },
      { label: "Storage", value: "Customized secure storage", icon: HardDrive },
    ],
    features: [
      "Walk-in check-in",
      "Pre-scheduled check-in",
      "Email notifications",
      "Basic visitor reports",
      "Role-based access",
      "MFA security",
    ],
    trial: "30-day free trial",
  },
  {
    id: "business",
    name: "Business",
    description: "Advanced modules for growing organizations that need enhanced security, automation, and operational control.",
    price: "₹1,000",
    listPrice: "₹2,000",
    priceUnit: "/ user / month",
    limits: [
      { label: "Users", value: "50", icon: Users },
      { label: "Super admins", value: "5", icon: ShieldCheck },
      { label: "Visitors per month", value: "Up to 5,000", icon: ClipboardList },
      { label: "Storage", value: "Customized secure storage", icon: HardDrive },
    ],
    features: [
      "Walk-in check-in",
      "Pre-scheduled check-in",
      "Email notifications",
      "Basic visitor reports",
      "Audit logs",
      "Role-based access",
      "MFA security",
      "Smart reports",
      "Live chat",
    ],
  },
  {
    id: "enterprise",
    name: "Enterprise",
    description: "A comprehensive, enterprise-grade solution with advanced integrations, analytics, customization, and maximum scalability.",
    price: "₹1,500",
    listPrice: "₹3,000",
    priceUnit: "/ user / month",
    limits: [
      { label: "Users", value: "Unlimited", icon: Users },
      { label: "Super admins", value: "Customized", icon: ShieldCheck },
      { label: "Visitors per year", value: "Unlimited", icon: ClipboardList },
      { label: "Storage", value: "Customized secure storage", icon: HardDrive },
    ],
    features: [
      "Walk-in check-in",
      "Pre-scheduled check-in",
      "Email notifications",
      "Audit logs",
      "Role-based access",
      "MFA security",
      "Smart reports",
      "Live chat",
    ],
  },
];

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
}) {
  return (
    <div className={`space-y-2 ${className}`}>
      <label htmlFor={id} className="block text-xs font-medium text-[#1a1a2e]">
        {label}{required && <span className="ml-1 text-red-500">*</span>}
      </label>
      <span className="relative block">
        {Icon && <Icon className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />}
        <Input
          id={id}
          name={id}
          type={type}
          placeholder={placeholder}
          autoComplete={autoComplete}
          defaultValue={defaultValue}
          required={required}
          className={`rounded-md border border-[#e8e8f0] bg-[#fafafa] text-sm text-[#1a1a2e] placeholder:text-xs placeholder:text-muted-foreground ${Icon ? "pl-10" : ""} ${rightElement ? "pr-10" : ""}`}
        />
        {rightElement && <span className="absolute right-3 top-1/2 -translate-y-1/2">{rightElement}</span>}
      </span>
    </div>
  );
}

export default function CreateAccountPage() {
  const [selectedPlan, setSelectedPlan] = useState<PlanId>("basic");
  const [showPassword, setShowPassword] = useState(false);
  const activePlan = planOptions.find((plan) => plan.id === selectedPlan)!;

  return (
    <main className="min-h-screen w-full bg-[radial-gradient(circle_at_50%_0%,var(--color-maroon),var(--color-maroon-dark))] px-4 py-6 sm:py-8">
      <section className="mx-auto w-full max-w-7xl rounded-2xl bg-white p-5 shadow-xl sm:p-8 lg:p-10">
        <div className="mb-8 text-center sm:mb-10">
          <Link to="/" aria-label="Iravya sign in" className="inline-flex items-center">
            <img src={getPublicAssetUrl("/iravya-logo.png")} alt="Iravya logo" width={140} height={100} className="mx-auto" />
          </Link>
          <h1 className="mt-3 text-2xl font-semibold text-[#1a1a2e] sm:text-3xl">Create your organization account</h1>
          <p className="mt-2 text-sm text-[#7a7a8a]">Choose a plan, then add your organization and account details.</p>
          <p className="mt-3 text-sm text-gray-600">
            Already have an account?{" "}
            <Link to="/" className="font-semibold text-maroon hover:underline">Sign in</Link>
          </p>
        </div>

        <section aria-labelledby="plan-heading">
          <div className="mb-4 flex flex-col gap-1 sm:mb-5 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 id="plan-heading" className="text-lg font-semibold text-[#1a1a2e]">Choose a plan</h2>
              <p className="mt-1 text-sm text-muted-foreground">All plan limits and included features are listed below.</p>
            </div>
            <span className="text-xs text-muted-foreground">Prices shown per user, per month</span>
          </div>

          <div className="grid items-stretch gap-3 lg:grid-cols-3 lg:gap-4">
            {planOptions.map((plan) => {
              const selected = selectedPlan === plan.id;
              return (
                <button
                  key={plan.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setSelectedPlan(plan.id)}
                  className={`group relative flex h-full flex-col rounded-xl border p-2.5 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-maroon focus-visible:ring-offset-2 sm:p-3 ${selected ? "border-maroon bg-maroon/5 shadow-md ring-1 ring-maroon/20" : "border-border bg-white hover:border-maroon/40 hover:shadow-sm"}`}
                >
                  <span className="flex items-start justify-between gap-3">
                    <span>
                      <span className="block text-sm font-semibold text-[#1a1a2e]">{plan.name}</span>
                      <span className="mt-1 block text-[11px] leading-4 text-muted-foreground">{plan.description}</span>
                    </span>
                    <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition ${selected ? "border-maroon bg-maroon text-white" : "border-border bg-white text-transparent group-hover:border-maroon/50"}`}>
                      <Check className="h-3 w-3" strokeWidth={3} />
                    </span>
                  </span>

                  <span className="mt-2 flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 border-b border-border pb-2">
                    <span className="text-lg font-bold tracking-tight text-maroon">{plan.price}</span>
                    <span className="text-[11px] text-muted-foreground">{plan.priceUnit}</span>
                    <span className="w-full text-[10px] text-muted-foreground"><span className="line-through">{plan.listPrice} {plan.priceUnit}</span> regular price</span>
                  </span>

                  <span className="mt-2 grid grid-cols-2 gap-1.5">
                    {plan.limits.map(({ label, value, icon: Icon }) => (
                      <span key={label} className="min-h-[3rem] rounded-md bg-muted/50 px-2 py-1.5">
                        <span className="flex items-center gap-1 text-[9px] font-medium leading-3 text-muted-foreground">
                          <Icon className="h-2.5 w-2.5 shrink-0 text-maroon" aria-hidden="true" />{label}
                        </span>
                        <span className="mt-0.5 block text-[11px] font-semibold leading-3.5 text-[#1a1a2e]">{value}</span>
                      </span>
                    ))}
                  </span>

                  <span className="mt-2 block border-t border-border pt-2">
                    <span className="mb-1.5 block text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Included features</span>
                    <span className="grid grid-cols-2 gap-x-1.5 gap-y-1">
                      {plan.features.map((feature) => (
                        <span key={feature} className="flex items-start gap-1 text-[10px] leading-3.5 text-[#1a1a2e]">
                          <Check className="mt-0.5 h-2.5 w-2.5 shrink-0 text-green-600" strokeWidth={2.5} aria-hidden="true" />
                          {feature}
                        </span>
                      ))}
                    </span>
                  </span>

                  {plan.trial && (
                    <span className="mt-2 inline-flex w-fit items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800 ring-1 ring-inset ring-amber-200">
                      <KeyRound className="h-2.5 w-2.5" aria-hidden="true" />{plan.trial}
                    </span>
                  )}
                  <span className={`mt-2.5 inline-flex h-8 w-full items-center justify-center rounded-md text-[11px] font-semibold transition ${selected ? "bg-maroon text-white" : "border border-border bg-white text-foreground group-hover:border-maroon/40 group-hover:text-maroon"}`}>
                    {selected ? "Selected plan" : `Choose ${plan.name}`}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        <form onSubmit={(event) => event.preventDefault()} className="mx-auto mt-8 max-w-3xl space-y-4 px-0 sm:mt-10 sm:px-4">
          <section className="space-y-3 rounded-2xl border bg-white p-4 lg:p-6" aria-labelledby="organization-details-heading">
            <div>
              <h2 id="organization-details-heading" className="text-base font-semibold text-gray-800">Organization details</h2>
              <p className="text-xs text-muted-foreground">Company info and subscription plan</p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <Field id="organization-name" label="Organization name" placeholder="Acme Corp" icon={Building2} autoComplete="organization" className="sm:col-span-2" />
              <div className="space-y-1">
                <Field id="organization-slug" label="Slug" placeholder="acme-corp" />
                <p className="rounded-lg border border-amber-100 bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-800">
                  Choose carefully — you won’t be able to change the slug later. It becomes part of your public visitor check-in URL.
                </p>
              </div>
              <div className="space-y-2">
                <span className="text-xs font-medium text-[#1a1a2e]">Plan<span className="ml-1 text-red-500">*</span></span>
                <Select value={selectedPlan} onValueChange={(value) => setSelectedPlan(value as PlanId)}>
                  <SelectTrigger className="mb-0 h-11 w-full rounded-md border border-[#e8e8f0] bg-[#fafafa] text-sm text-[#1a1a2e]">
                    <SelectValue placeholder="Select a plan" />
                  </SelectTrigger>
                  <SelectContent position="popper" sideOffset={5}>
                    {planOptions.map((plan) => (
                      <SelectItem key={plan.id} value={plan.id} className="rounded-lg">
                        {plan.name} · {plan.limits[0].value} users · {plan.limits[1].value} super admins
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Field id="subscription-ends-on" label="Subscription ends on" placeholder="Optional" type="date" required={false} />
                <p className="mt-1 text-[11px] text-muted-foreground">Set an end date to send renewal reminders. Leave blank for no scheduled end date.</p>
              </div>
              <Field id="organization-email" label="Organization email" type="email" placeholder="hello@acme.com" icon={Mail} autoComplete="email" />
              <Field id="organization-phone" label="Organization phone" placeholder="10-digit phone" type="tel" autoComplete="tel" />
              <Field id="gstin" label="GSTIN" placeholder="Optional" required={false} />
              <Field id="address" label="Address" placeholder="Street address" required={false} className="sm:col-span-2" />
              <Field id="city" label="City" placeholder="City" />
              <Field id="state" label="State" placeholder="State" />
              <Field id="country" label="Country" placeholder="Country" defaultValue="India" />
              <Field id="pincode" label="Pincode" placeholder="Pincode" />
            </div>
          </section>

          <section className="space-y-3 rounded-2xl border bg-white p-4 lg:p-6" aria-labelledby="admin-details-heading">
            <div>
              <h2 id="admin-details-heading" className="text-base font-semibold text-gray-800">Org admin details</h2>
              <p className="text-xs text-muted-foreground">First admin account for this organization</p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <Field id="admin-first-name" label="First name" placeholder="Aman" autoComplete="given-name" />
              <Field id="admin-last-name" label="Last name" placeholder="Shah" autoComplete="family-name" />
              <Field id="admin-email" label="Email" type="email" placeholder="admin@acme.com" icon={Mail} autoComplete="email" />
              <Field id="admin-phone" label="Phone" placeholder="10-digit phone" type="tel" autoComplete="tel" />
              <Field
                id="admin-password"
                label="Password"
                type={showPassword ? "text" : "password"}
                placeholder="e.g. Pass@123"
                autoComplete="new-password"
                icon={LockKeyhole}
                className="sm:col-span-2"
                rightElement={(
                  <button type="button" onClick={() => setShowPassword((visible) => !visible)} className="flex items-center text-gray-400 hover:text-maroon" aria-label={showPassword ? "Hide password" : "Show password"}>
                    {showPassword ? <Eye size={18} /> : <EyeOff size={18} />}
                  </button>
                )}
              />
              <p className="-mt-1 text-[11px] text-muted-foreground sm:col-span-2">At least 6 characters, one uppercase letter, and one special character (!@#$%^&amp;*).</p>
              <div className="flex items-start gap-2 rounded-lg border bg-muted/30 px-3 py-2.5 text-xs leading-5 text-muted-foreground sm:col-span-2">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-maroon" aria-hidden="true" />
                <p>This is a signup page preview. Account creation, email verification and subscription payment will be connected in a later step.</p>
              </div>
            </div>
          </section>

          <div className="flex justify-end gap-2">
            <Button asChild variant="outline"><Link to="/">Cancel</Link></Button>
            <Button type="button" disabled className="bg-maroon text-white hover:bg-maroon-dark">
              Continue with {activePlan.name}<ArrowRight className="h-4 w-4" />
            </Button>
          </div>
          <div className="flex flex-col gap-2 border-t pt-4 sm:flex-row sm:items-center sm:justify-between">
            <Link to="/" className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-maroon">
              <ArrowLeft className="h-4 w-4" /> Back to sign in
            </Link>
            <span className="text-xs text-muted-foreground">Price is charged per user, per month.</span>
          </div>
        </form>
      </section>
    </main>
  );
}
