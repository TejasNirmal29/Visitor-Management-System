import { useState, useMemo, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";
import { selectUser } from "@/lib/features/auth/authSlice";
import { useGetSignupPlansQuery, type CheckoutPlan } from "@/lib/features/auth/authApi";
import { useGetMyOrganizationQuery } from "@/lib/features/platform/platformApi";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  ArrowRight,
  Check,
  Crown,
  HardDrive,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";

function formatPlanPrice(price: number, currency = "INR") {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency,
    maximumFractionDigits: price % 1 === 0 ? 0 : 2,
  }).format(price);
}

export default function FirstLoginUpgradeModal() {
  const navigate = useNavigate();
  const user = useSelector(selectUser);
  const [billingInterval, setBillingInterval] = useState<"month" | "year">("month");

  // Determine whether to show the modal:
  // Must be organization admin (or main admin).
  // Shown when user.is_trial is true (or user.is_first_login is true) AND has not been dismissed in localStorage.
  const storageKey = user?.id ? `vms_first_login_prompt_dismissed_${user.id}` : null;
  const [isDismissed, setIsDismissed] = useState<boolean>(() => {
    if (!storageKey) return false;
    try {
      return localStorage.getItem(storageKey) === "true";
    } catch {
      return false;
    }
  });

  const [isOpen, setIsOpen] = useState(true);

  useEffect(() => {
    if (storageKey) {
      try {
        const dismissed = localStorage.getItem(storageKey) === "true";
        setIsDismissed(dismissed);
        if (dismissed) {
          setIsOpen(false);
        }
      } catch {
        // ignore localStorage access error
      }
    }
  }, [storageKey]);

  const { data: myOrg } = useGetMyOrganizationQuery(undefined, {
    skip: !user || user.role !== "admin",
  });
  const orgPlanType = myOrg?.plan_type?.toLowerCase();
  const isBasicTrialAccount = Boolean(
    (user?.is_trial || user?.is_first_login) &&
      orgPlanType === "basic" &&
      myOrg?.subscription_status === "trial",
  );
  const shouldOpen = Boolean(
    user &&
    user.role === "admin" &&
    isBasicTrialAccount &&
    !isDismissed
  );

  const { data: plans = [], isLoading } = useGetSignupPlansQuery();

  const handleDismiss = () => {
    if (storageKey) {
      try {
        localStorage.setItem(storageKey, "true");
      } catch {
        // ignore localStorage access error
      }
    }
    setIsDismissed(true);
    setIsOpen(false);
  };

  const handleSelectUpgrade = (plan: CheckoutPlan) => {
    if (storageKey) {
      try {
        localStorage.setItem(storageKey, "true");
      } catch {
        // ignore localStorage access error
      }
    }
    setIsDismissed(true);
    setIsOpen(false);
    navigate(`/org/upgrade?plan=${plan.id}&interval=${billingInterval}`);
  };

  const currentPlans = useMemo(() => {
    const activePlans = plans.filter(
      (p) => p.billing_interval === billingInterval,
    );
    const basic = activePlans.find((p) => p.type.toLowerCase() === "basic");
    const business = activePlans.find((p) => p.type.toLowerCase() === "business");
    const enterprise = activePlans.find((p) => p.type.toLowerCase() === "enterprise");
    return { basic, business, enterprise };
  }, [plans, billingInterval]);

  if (!shouldOpen || !isOpen) {
    return null;
  }

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && handleDismiss()}>
      <DialogContent className="w-[95vw] sm:max-w-5xl md:max-w-6xl lg:max-w-7xl max-h-[92vh] overflow-y-auto overflow-x-hidden p-5 sm:p-6 lg:p-7 gap-0 rounded-2xl">
        <DialogHeader className="text-center sm:text-center space-y-1">
          <div className="flex items-center justify-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
              <Sparkles className="h-4 w-4" />
            </span>
            <DialogTitle className="text-xl sm:text-2xl font-bold text-[#1a1a2e]">
              Welcome to Visit MI! 🎉
            </DialogTitle>
          </div>
          <DialogDescription className="text-xs sm:text-sm text-gray-600 max-w-xl mx-auto">
            Your account is active with a <strong>30-day free Basic trial</strong>. Upgrading to Business or Enterprise activates your paid subscription immediately.
          </DialogDescription>
        </DialogHeader>

        {/* Billing Interval Toggle */}
        <div className="mt-2.5 sm:mt-3 flex items-center justify-center">
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100/80 p-0.5">
            <button
              type="button"
              onClick={() => setBillingInterval("month")}
              className={`rounded-md px-3.5 py-1 text-xs font-semibold transition-all ${
                billingInterval === "month"
                  ? "bg-white text-maroon shadow-sm"
                  : "text-gray-600 hover:text-gray-900"
              }`}
            >
              Monthly Billing
            </button>
            <button
              type="button"
              onClick={() => setBillingInterval("year")}
              className={`rounded-md px-3.5 py-1 text-xs font-semibold transition-all flex items-center gap-1.5 ${
                billingInterval === "year"
                  ? "bg-white text-maroon shadow-sm"
                  : "text-gray-600 hover:text-gray-900"
              }`}
            >
              Annual Billing
              <span className="rounded-full bg-emerald-100 px-1.5 py-0.2 text-[10px] font-bold text-emerald-800">
                Save 5%
              </span>
            </button>
          </div>
        </div>

        {/* Plan Cards Grid */}
        <div className="mt-4 grid gap-4 md:grid-cols-3 items-stretch">
          {/* Basic Plan */}
          <div className="relative flex flex-col rounded-xl border border-slate-200 bg-white p-4 sm:p-4.5 shadow-sm">
            <div className="flex items-center justify-between">
              <h3 className="text-base sm:text-lg font-bold text-gray-900">Basic</h3>
              <Badge variant="outline" className="border-emerald-300 bg-emerald-50 text-emerald-800 font-semibold text-[10px] px-2 py-0.5">
                Starter
              </Badge>
            </div>
            <p className="mt-0.5 text-xs text-gray-500">
              Essential visitor check-in for single locations
            </p>
            <div className="mt-2 mb-2">
              <span className="text-xl sm:text-2xl font-extrabold text-gray-900">
                {currentPlans.basic ? formatPlanPrice(currentPlans.basic.price) : "₹999"}
              </span>
              <span className="text-xs text-gray-500"> / {billingInterval === "year" ? "year" : "month"}</span>
              <span className="block text-[10px] text-gray-500">
                + applicable taxes
              </span>
            </div>

            <div className="space-y-1.5 border-t border-slate-100 pt-2.5 text-xs text-gray-700 flex-1">
              <div className="flex items-center gap-2">
                <Users className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                <span>Up to {currentPlans.basic?.no_of_users ?? 10} Staff Members</span>
              </div>
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                <span>Up to {currentPlans.basic?.no_of_visitors ?? 500} Visitors/mo</span>
              </div>
              <div className="flex items-center gap-2">
                <HardDrive className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                <span>{currentPlans.basic?.storage_gb ?? 5} GB Storage</span>
              </div>
              <div className="flex items-center gap-2">
                <Check className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                <span>Walk-in & Pre-schedule Desk</span>
              </div>
              <div className="flex items-center gap-2">
                <Check className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                <span>Visitor Badge Generation</span>
              </div>
            </div>

            <Button
              type="button"
              variant="outline"
              disabled={isLoading || !currentPlans.basic}
              onClick={() => currentPlans.basic && handleSelectUpgrade(currentPlans.basic)}
              className="mt-3.5 w-full border-slate-300 text-slate-800 hover:bg-slate-50 font-semibold h-9 text-xs sm:text-sm"
            >
              Upgrade to Basic
              <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
            </Button>
          </div>

          {/* Business Plan (Recommended) */}
          <div className="relative flex flex-col rounded-xl border-2 border-maroon bg-white p-4 sm:p-4.5 shadow-md">
            <div className="absolute -top-3 left-1/2 -translate-x-1/2">
              <span className="rounded-full bg-maroon px-3 py-0.5 text-[10px] font-semibold text-white shadow-sm flex items-center gap-1">
                <Crown className="size-3" /> Most Popular
              </span>
            </div>
            <div className="flex items-center justify-between">
              <h3 className="text-base sm:text-lg font-bold text-gray-900">Business</h3>
              <Badge className="bg-rose-50 text-maroon border-maroon/20 font-semibold hover:bg-rose-50 text-[10px] px-2 py-0.5">
                Recommended
              </Badge>
            </div>
            <p className="mt-0.5 text-xs text-gray-500">
              Multi-branch operations with analytics and host alerts
            </p>
            <div className="mt-2 mb-2">
              <span className="text-xl sm:text-2xl font-extrabold text-maroon">
                {currentPlans.business ? formatPlanPrice(currentPlans.business.price) : "₹2,499"}
              </span>
              <span className="text-xs text-gray-500"> / {billingInterval === "year" ? "year" : "month"}</span>
              <span className="block text-[10px] text-gray-500">
                + applicable taxes
              </span>
            </div>

            <div className="space-y-1.5 border-t border-slate-100 pt-2.5 text-xs text-gray-700 flex-1">
              <div className="flex items-center gap-2 font-medium text-gray-900">
                <Check className="h-3.5 w-3.5 text-maroon shrink-0" />
                <span>Everything in Basic, plus:</span>
              </div>
              <div className="flex items-center gap-2">
                <Users className="h-3.5 w-3.5 text-maroon shrink-0" />
                <span>Up to {currentPlans.business?.no_of_users ?? 50} Staff Members</span>
              </div>
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-3.5 w-3.5 text-maroon shrink-0" />
                <span>Up to {currentPlans.business?.no_of_visitors ?? 2500} Visitors/mo</span>
              </div>
              <div className="flex items-center gap-2">
                <Check className="h-3.5 w-3.5 text-maroon shrink-0" />
                <span>Multi-branch & Gate Management</span>
              </div>
              <div className="flex items-center gap-2">
                <Check className="h-3.5 w-3.5 text-maroon shrink-0" />
                <span>Instant Host Email & SMS Alerts</span>
              </div>
              <div className="flex items-center gap-2">
                <Check className="h-3.5 w-3.5 text-maroon shrink-0" />
                <span>Smart Reports & Analytics</span>
              </div>
            </div>

            <Button
              type="button"
              disabled={isLoading || !currentPlans.business}
              onClick={() => currentPlans.business && handleSelectUpgrade(currentPlans.business)}
              className="mt-3.5 w-full bg-maroon text-white hover:bg-maroon-dark font-semibold shadow-sm h-9 text-xs sm:text-sm"
            >
              Upgrade to Business
              <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
            </Button>
          </div>

          {/* Enterprise Plan */}
          <div className="relative flex flex-col rounded-xl border border-slate-200 bg-white p-4 sm:p-4.5 shadow-sm">
            <div className="flex items-center justify-between">
              <h3 className="text-base sm:text-lg font-bold text-gray-900">Enterprise</h3>
              <Badge variant="outline" className="text-slate-700 font-semibold text-[10px] px-2 py-0.5">
                High Volume
              </Badge>
            </div>
            <p className="mt-0.5 text-xs text-gray-500">
              Unlimited capacity, audit compliance, and dedicated support
            </p>
            <div className="mt-2 mb-2">
              <span className="text-xl sm:text-2xl font-extrabold text-gray-900">
                {currentPlans.enterprise ? formatPlanPrice(currentPlans.enterprise.price) : "₹4,999"}
              </span>
              <span className="text-xs text-gray-500"> / {billingInterval === "year" ? "year" : "month"}</span>
              <span className="block text-[10px] text-gray-500">
                + applicable taxes
              </span>
            </div>

            <div className="space-y-1.5 border-t border-slate-100 pt-2.5 text-xs text-gray-700 flex-1">
              <div className="flex items-center gap-2 font-medium text-gray-900">
                <Check className="h-3.5 w-3.5 text-slate-800 shrink-0" />
                <span>Everything in Business, plus:</span>
              </div>
              <div className="flex items-center gap-2">
                <Users className="h-3.5 w-3.5 text-slate-800 shrink-0" />
                <span>Unlimited Staff & Gatekeepers</span>
              </div>
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-3.5 w-3.5 text-slate-800 shrink-0" />
                <span>10,000+ Visitors/mo & 100 GB</span>
              </div>
              <div className="flex items-center gap-2">
                <Check className="h-3.5 w-3.5 text-slate-800 shrink-0" />
                <span>Security Audit Logs & Retention</span>
              </div>
              <div className="flex items-center gap-2">
                <Check className="h-3.5 w-3.5 text-slate-800 shrink-0" />
                <span>MFA Enforcement & Security Policies</span>
              </div>
              <div className="flex items-center gap-2">
                <Check className="h-3.5 w-3.5 text-slate-800 shrink-0" />
                <span>24/7 Priority Dedicated Support</span>
              </div>
            </div>

            <Button
              type="button"
              variant="outline"
              disabled={isLoading || !currentPlans.enterprise}
              onClick={() => currentPlans.enterprise && handleSelectUpgrade(currentPlans.enterprise)}
              className="mt-3.5 w-full border-maroon text-maroon hover:bg-rose-50 font-semibold h-9 text-xs sm:text-sm"
            >
              Upgrade to Enterprise
              <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
            </Button>
          </div>
        </div>

        {/* Footer Dismiss / Continue */}
        <div className="mt-4 flex flex-col sm:flex-row items-center justify-between gap-2 border-t border-slate-100 pt-3">
          <p className="text-xs text-muted-foreground text-center sm:text-left">
            Your 30-day Basic trial is active. Upgrading to a paid plan begins immediate subscription billing.
          </p>
          <Button
            type="button"
            variant="ghost"
            onClick={handleDismiss}
            className="text-xs text-gray-600 hover:text-gray-900 hover:bg-slate-100 font-medium shrink-0 h-8 px-3"
          >
            Continue with 30-Day Free Basic Trial →
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
