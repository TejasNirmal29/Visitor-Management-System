import { useEffect, useMemo, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useNavigate, useSearchParams } from "react-router-dom";
import AdminSubHeader from "@/components/AdminSubHeader";
import UsageMeter from "@/components/saas/UsageMeter";
import QuotaViolationBanner from "@/components/saas/QuotaViolationBanner";
import { Badge } from "@/components/ui/badge";
import { formatLimit, formatStorage, PLAN_FEATURE_OPTIONS } from "@/data/saasModels";
import { selectUser } from "@/lib/features/auth/authSlice";
import { authApi } from "@/lib/features/auth/authApi";
import { useGetSignupPlansQuery, useSubmitEnterpriseQuoteRequestMutation } from "@/lib/features/auth/authApi";
import { useGetMyOrganizationQuery } from "@/lib/features/platform/platformApi";
import { AlertTriangle, Check, CircleCheck, ClipboardList, CreditCard, ExternalLink, HardDrive, Loader2, ShieldCheck, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { notify as toast } from "@/lib/utils/toasts";
import { loadRazorpayCheckout } from "@/lib/utils/razorpay";
import {
  useCancelMyOrganizationSubscriptionMutation,
  useCancelMyOrganizationScheduledPlanChangeMutation,
  useGetMyOrganizationBillingQuery,
  useStartMyOrganizationSubscriptionRenewalMutation,
  useStartMyOrganizationSubscriptionMutation,
  useVerifyMyOrganizationSubscriptionStartMutation,
  useVerifyMyOrganizationSubscriptionRenewalMutation,
  useStartMyOrganizationPlanUpgradeMutation,
  useVerifyMyOrganizationPlanUpgradePaymentMutation,
  useAbortMyOrganizationPlanUpgradeMutation,
  useReconcileMyOrganizationPlanUpgradeMutation,
} from "@/lib/features/platform/platformApi";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

function enabledFeatureKeys(
  features: Record<string, boolean> | string[] | null | undefined,
): Set<string> {
  if (Array.isArray(features)) {
    return new Set(features);
  }
  if (features && typeof features === "object") {
    return new Set(
      Object.entries(features)
        .filter(([, enabled]) => Boolean(enabled))
        .map(([key]) => key),
    );
  }
  return new Set();
}

type RazorpayCheckoutResponse = {
  razorpay_payment_id: string;
  razorpay_subscription_id: string;
  razorpay_order_id?: string;
  razorpay_signature: string;
};

type QuotaViolation = {
  resource: string;
  label: string;
  current: number;
  limit: number;
};

function formatBillingAmount(amountInSubunits: number, currency = "INR") {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency,
    minimumFractionDigits: currency === "JPY" ? 0 : 2,
    maximumFractionDigits: currency === "JPY" ? 0 : 2,
  }).format(currency === "JPY" ? amountInSubunits : amountInSubunits / 100);
}

function subscriptionTaxBreakdown(baseAmount: number, currency: string, country?: string | null) {
  const scale = currency === "JPY" ? 1 : 100;
  const taxableMinor = Math.round((Number(baseAmount) || 0) * scale);
  const normalizedCountry = String(country ?? "").trim().toUpperCase();
  const taxRateBps = ["IN", "INDIA", "IND"].includes(normalizedCountry) ? 1800 : 0;
  const taxMinor = Math.round(taxableMinor * taxRateBps / 10_000);
  return {
    taxableAmount: taxableMinor / scale,
    taxRateBps,
    taxAmount: taxMinor / scale,
    grossAmount: (taxableMinor + taxMinor) / scale,
  };
}

function formatSubscriptionAmount(amount: number, currency: string) {
  return formatBillingAmount(Math.round(amount * (currency === "JPY" ? 1 : 100)), currency);
}

function formatRecurringPriceDescription(
  planName: string,
  taxableAmount: number,
  taxRateBps: number,
  taxAmount: number,
  grossAmount: number,
  currency: string,
  interval: string,
) {
  const taxDetails = taxRateBps > 0
    ? `Base ${formatSubscriptionAmount(taxableAmount, currency)} + GST ${taxRateBps / 100}% ${formatSubscriptionAmount(taxAmount, currency)} = total ${formatSubscriptionAmount(grossAmount, currency)}`
    : `Base ${formatSubscriptionAmount(taxableAmount, currency)} · GST not applicable · total ${formatSubscriptionAmount(grossAmount, currency)}`;
  return `${planName} · ${taxDetails} / ${interval}`;
}

function formatUpgradeCheckoutDescription(
  planName: string,
  totalAmount: number,
  currency: string,
  taxRateBps: number,
) {
  const scale = currency === "JPY" ? 1 : 100;
  const totalMinor = Math.round(totalAmount * scale);
  const taxMinor = taxRateBps > 0
    ? Math.round(totalMinor * taxRateBps / (10_000 + taxRateBps))
    : 0;
  const baseMinor = totalMinor - taxMinor;
  if (taxMinor === 0) {
    return `${planName} upgrade · Base ${formatBillingAmount(baseMinor, currency)} · Total ${formatBillingAmount(totalMinor, currency)}`;
  }
  const taxLabel = currency === "INR" ? "GST" : "Tax";
  const taxRate = Number((taxRateBps / 100).toFixed(2));
  return `${planName} upgrade · Base ${formatBillingAmount(baseMinor, currency)} + ${taxLabel} ${taxRate}% ${formatBillingAmount(taxMinor, currency)} · Total ${formatBillingAmount(totalMinor, currency)}`;
}

function razorpayDescription(value: string) {
  // Razorpay rejects checkout descriptions longer than 255 characters.
  return value.trim().slice(0, 255);
}

function formatInvoiceDate(timestamp: number | null | undefined) {
  if (!timestamp) return "Date unavailable";
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(
    new Date(timestamp * 1000),
  );
}

function formatDayBeforeInvoiceDate(timestamp: number | null | undefined) {
  if (!timestamp) return "the day before the plan starts";
  const date = new Date(timestamp * 1000);
  date.setDate(date.getDate() - 1);
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(date);
}

const PLAN_TIER_ORDER: Record<string, number> = {
  basic: 1,
  business: 2,
  enterprise: 3,
};

function paymentMethodLabel(method?: string | null) {
  if (!method) return "Payment method not available";
  const labels: Record<string, string> = {
    card: "Card",
    upi: "UPI",
    netbanking: "Net banking",
    wallet: "Wallet",
    emandate: "Bank mandate",
  };
  return labels[method] ?? method.replaceAll("_", " ");
}

type SubscriptionPageProps = {
  embedded?: boolean;
  view?: "billing" | "upgrade" | "usage";
  onUpgradeClick?: () => void;
};

export default function SubscriptionPage({
  embedded = false,
  view = "billing",
  onUpgradeClick,
}: SubscriptionPageProps) {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const queryPlanId = searchParams.get("plan");
  const queryInterval = searchParams.get("interval");
  const dispatch = useDispatch();
  const user = useSelector(selectUser);
  const organizationId = user?.organization_id ?? "";

  const {
    data: org,
    isLoading,
    isError,
    refetch: refetchOrg,
  } = useGetMyOrganizationQuery(undefined, {
    skip: !organizationId,
  });
  const {
    data: billing,
    isLoading: isBillingLoading,
    isError: isBillingError,
    refetch: refetchBilling,
  } = useGetMyOrganizationBillingQuery(undefined, {
    skip: !organizationId || view === "usage",
  });
  const {
    data: availablePlans = [],
    isLoading: isPlansLoading,
    isError: isPlansError,
  } = useGetSignupPlansQuery(undefined, {
    skip: !organizationId || view === "usage",
  });

  const branchesUsed = org?.usage?.branches.used ?? org?.total_branches ?? 0;
  const branchesLimit = org?.usage?.branches.limit ?? org?.no_of_branches ?? null;
  const usersUsed = org?.usage?.users.used ?? org?.total_users ?? 0;
  const usersLimit = org?.usage?.users.limit ?? org?.no_of_users ?? null;
  const adminsUsed = org?.usage?.admins.used ?? org?.total_admins ?? 0;
  const adminsLimit = org?.usage?.admins.limit ?? org?.no_of_admins ?? null;
  const visitorsUsed = org?.usage?.visitors.used ?? org?.total_visitors ?? 0;
  const visitorsLimit =
    org?.usage?.visitors.limit ?? org?.no_of_visitors ?? null;

  const rawStorageBytes = Number(
    org?.usage?.storage.used ?? org?.storage_used ?? 0,
  );
  const storageLimitGb = org?.usage?.storage.limit ?? org?.storage_gb ?? null;
  const storageUsedGb =
    rawStorageBytes > 0
      ? Math.round((rawStorageBytes / (1024 * 1024 * 1024)) * 100) / 100
      : 0;

  const includedFeatures = useMemo(() => {
    const keys = enabledFeatureKeys(org?.features);
    return PLAN_FEATURE_OPTIONS.filter((f) => keys.has(f.key));
  }, [org?.features]);

  const isOwner = Boolean(
    user?.id && org?.org_admin_id && (user.id === org.org_admin_id || user.is_main_admin)
  );

  const [cancelDialogOpen, setCancelDialogOpen] = useState(false);
  const [renewDialogOpen, setRenewDialogOpen] = useState(false);
  const [replacementAuthorization, setReplacementAuthorization] = useState<{
    planId: string;
    planName: string;
    mode: "now" | "renewal";
    prorationAmount: number;
    currency: string;
    taxRateBps: number;
    effectiveAt: number;
    reason: string;
  } | null>(null);
  const [isRenewingSubscription, setIsRenewingSubscription] = useState(false);
  const [isStartingSubscription, setIsStartingSubscription] = useState(false);
  const [isChangingPlan, setIsChangingPlan] = useState(false);
  const [changingPlanId, setChangingPlanId] = useState<string | null>(null);
  const [upgradeMode, setUpgradeMode] = useState<"now" | "renewal">("renewal");
  const [enterpriseUpgradeMode, setEnterpriseUpgradeMode] = useState<"now" | "renewal">("renewal");
  const [selectedPlanId, setSelectedPlanId] = useState("");
  const [selectedEnterprisePlanId, setSelectedEnterprisePlanId] = useState("");
  const [selectedCurrentPlanId, setSelectedCurrentPlanId] = useState("");
  const [billingIntervalChoice, setBillingIntervalChoice] = useState<"month" | "year">("month");
  const [enterpriseQuoteOpen, setEnterpriseQuoteOpen] = useState(false);
  const [enterpriseQuoteLimits, setEnterpriseQuoteLimits] = useState({
    users: "100",
    admins: "10",
    visitors: "25000",
    storage: "50",
    billing_interval: "year" as "month" | "year",
  });
  const [quotaViolations, setQuotaViolations] = useState<QuotaViolation[] | null>(null);
  const [quotaModalOpen, setQuotaModalOpen] = useState(false);
  const [downgradeConfirmationPlanId, setDowngradeConfirmationPlanId] = useState<string | null>(null);
  const [downgradeConfirmationOpen, setDowngradeConfirmationOpen] = useState(false);
  const [cancelSubscription, { isLoading: isCancelling }] =
    useCancelMyOrganizationSubscriptionMutation();
  const [cancelScheduledPlanChange, { isLoading: isCancellingScheduledPlanChange }] =
    useCancelMyOrganizationScheduledPlanChangeMutation();
  const [startRenewal] = useStartMyOrganizationSubscriptionRenewalMutation();
  const [startSubscription] = useStartMyOrganizationSubscriptionMutation();
  const [verifySubscriptionStart] = useVerifyMyOrganizationSubscriptionStartMutation();
  const [verifyRenewal] = useVerifyMyOrganizationSubscriptionRenewalMutation();
  const [startPlanUpgrade] = useStartMyOrganizationPlanUpgradeMutation();
  const [verifyUpgradePayment] = useVerifyMyOrganizationPlanUpgradePaymentMutation();
  const [abortPlanUpgrade] = useAbortMyOrganizationPlanUpgradeMutation();
  const [reconcilePlanUpgrade] = useReconcileMyOrganizationPlanUpgradeMutation();
  const [submitEnterpriseQuote, { isLoading: isSubmittingEnterpriseQuote }] =
    useSubmitEnterpriseQuoteRequestMutation();

  useEffect(() => {
    if (queryInterval === "month" || queryInterval === "year") {
      setBillingIntervalChoice(queryInterval);
    }
    if (queryPlanId && availablePlans.length > 0) {
      const target = availablePlans.find((p) => p.id === queryPlanId);
      if (target) {
        setSelectedPlanId(target.id);
        if (target.type.toLowerCase() === "enterprise") {
          setSelectedEnterprisePlanId(target.id);
        }
        if (target.billing_interval === "month" || target.billing_interval === "year") {
          setBillingIntervalChoice(target.billing_interval);
        }
      }
    }
  }, [queryPlanId, queryInterval, availablePlans]);

  useEffect(() => {
    if (org?.plan_id) {
      setSelectedPlanId((current) => {
        const assignedCatalogPlan = availablePlans.find((plan) => plan.id === org.plan_id);
        const currentChoiceIsSelfServe = availablePlans.some(
          (plan) => plan.id === current && ["basic", "business", "enterprise"].includes(plan.type.toLowerCase()),
        );
        const currentChoiceIsAssignedCustom = current === org.plan_id && !assignedCatalogPlan;
        if (currentChoiceIsSelfServe || currentChoiceIsAssignedCustom) return current;
        if (assignedCatalogPlan?.requires_quote) {
          return availablePlans.find((plan) => ["basic", "business", "enterprise"].includes(plan.type.toLowerCase()))?.id ?? "";
        }
        return current || org.plan_id;
      });
    }
    if (org) {
      setBillingIntervalChoice(org.billing_interval === "year" ? "year" : "month");
      setEnterpriseQuoteLimits((current) => ({
        ...current,
        users: String(Math.max(1, org.no_of_users ?? 100)),
        admins: String(Math.max(1, org.no_of_admins ?? 10)),
        visitors: String(Math.max(1, org.no_of_visitors ?? 25000)),
        storage: String(Math.max(1, org.storage_gb ?? 50)),
        billing_interval: org.billing_interval ?? "year",
      }));
    }
  }, [availablePlans, org?.plan_id, org?.no_of_users, org?.no_of_admins, org?.no_of_visitors, org?.storage_gb, org?.billing_interval]);

  const handleCancelSubscription = async () => {
    try {
      await cancelSubscription().unwrap();
      setCancelDialogOpen(false);
      await Promise.all([refetchBilling(), refetchOrg()]);
      toast.success("Auto-renewal cancelled. Access continues through the current billing period.");
    } catch (error) {
      const response = error as { data?: { message?: string } };
      toast.error(response.data?.message || "Could not cancel auto-renewal. Please try again.");
    }
  };

  const handleCancelScheduledPlanChange = async () => {
    try {
      const result = await cancelScheduledPlanChange().unwrap();
      await Promise.all([refetchBilling(), refetchOrg()]);
      if (result.requires_current_plan_reauthorization) {
        const effectiveDate = result.effective_at ? formatInvoiceDate(result.effective_at) : "the renewal date";
        const currentPlanName = result.current_plan_name ?? "current plan";
        toast.success(`The ${result.plan_name} upgrade was cancelled. ${currentPlanName} access continues through ${effectiveDate}.`);
        toast.info(`To keep ${currentPlanName} after that date, choose Renew plan and authorize a new subscription. Razorpay may request a temporary verification amount; in Test Mode this was refunded.`);
      } else {
        toast.success(`The scheduled change to ${result.plan_name} was cancelled. Your current plan will continue.`);
      }
    } catch (error) {
      const response = error as { data?: { message?: string } };
      toast.error(response.data?.message || "Could not cancel the scheduled plan change. Refresh Billing and try again.");
    }
  };

  const handleRenewSubscription = async (restoreScheduledPlanChangeId?: string) => {
    setIsRenewingSubscription(true);
    try {
      const checkout = await startRenewal(restoreScheduledPlanChangeId
        ? { restore_scheduled_plan_change_id: restoreScheduledPlanChangeId }
        : undefined).unwrap();
      if (checkout.completed) {
        setRenewDialogOpen(false);
        await Promise.all([refetchBilling(), refetchOrg()]);
        dispatch(authApi.util.invalidateTags(["Auth"]));
        toast.success(checkout.restored_scheduled_plan_change
          ? `${checkout.plan_name} renewal is ready. The scheduled upgrade has been cancelled.`
          : `${checkout.plan_name} renewal is already authorized. Billing has been refreshed.`);
        setIsRenewingSubscription(false);
        return;
      }
      const loaded = await loadRazorpayCheckout();
      if (!loaded || !window.Razorpay) {
        throw new Error("Could not load Razorpay Checkout. Please try again.");
      }
      // Razorpay opens a second modal. Close the Radix confirmation dialog
      // first so its focus trap and overlay cannot block payment option clicks.
      setRenewDialogOpen(false);
      await new Promise<void>((resolve) => window.setTimeout(resolve, 180));
      const modal = new window.Razorpay({
        key: checkout.key_id,
        subscription_id: checkout.subscription_id,
        name: "Iravya",
        description: formatRecurringPriceDescription(
          checkout.plan_name,
          checkout.taxable_amount,
          checkout.tax_rate_bps,
          checkout.tax_amount,
          checkout.gross_amount,
          checkout.currency,
          billing?.subscription?.billing_interval === "year" ? "year" : "month",
        ),
        prefill: checkout.prefill,
        theme: { color: "#800d3d" },
        handler: async (response: RazorpayCheckoutResponse) => {
          try {
            if (!response.razorpay_subscription_id) throw new Error("Razorpay did not return the subscription reference.");
            const verification = await verifyRenewal({ renewal_id: checkout.renewal_id, ...response }).unwrap();
            setRenewDialogOpen(false);
            await Promise.all([refetchBilling(), refetchOrg()]);
            dispatch(authApi.util.invalidateTags(["Auth"]));
            toast.success(verification.restored_scheduled_plan_change
              ? `${verification.current_plan_name ?? checkout.plan_name} will renew. The scheduled upgrade was cancelled.`
              : "Your subscription renewal is authorized.");
          } catch (error) {
            const result = error as { data?: { message?: string } };
            toast.error(result.data?.message || "Could not verify your renewal. Please contact support before retrying.");
          } finally {
            setIsRenewingSubscription(false);
          }
        },
        modal: { ondismiss: () => setIsRenewingSubscription(false) },
      });
      modal.on?.("payment.failed", (event) => {
        const failure = event as { error?: { description?: string } };
        toast.error(failure.error?.description || "Renewal authorization failed. No renewal was scheduled.");
        setIsRenewingSubscription(false);
      });
      modal.open();
    } catch (error) {
      const result = error as { data?: { message?: string }; message?: string };
      toast.error(result.data?.message || result.message || "Could not start subscription renewal.");
      setIsRenewingSubscription(false);
    }
  };

  const handleStartSubscription = async (
    planId = selectedPlanId || org?.plan_id || "",
    confirmedDowngrade = false,
  ) => {
    if (!org) return;
    const targetPlan = availablePlans.find((p) => p.id === planId);
    const tierOrder: Record<string, number> = { basic: 1, business: 2, enterprise: 3 };
    const currentTier = tierOrder[String(org?.plan_type || "business").toLowerCase()] ?? 2;
    const targetTier = tierOrder[String(targetPlan?.type || "").toLowerCase()] ?? currentTier;

    // Show downgrade confirmation if moving to lower tier
    if (targetPlan && targetTier < currentTier && !confirmedDowngrade) {
      setDowngradeConfirmationPlanId(planId);
      setDowngradeConfirmationOpen(true);
      return;
    }

    setIsStartingSubscription(true);
    try {
      const checkoutCurrency = billing?.subscription?.currency ?? "INR";
      const checkout = await startSubscription({
        plan_id: planId,
        currency: checkoutCurrency,
      }).unwrap();
      const loaded = await loadRazorpayCheckout();
      if (!loaded || !window.Razorpay) throw new Error("Could not load Razorpay Checkout. Please try again.");
      const Razorpay = window.Razorpay;
      const billingUnit = checkout.billing_interval === "year" ? "year" : "month";
      const modal = new Razorpay({
        key: checkout.key_id,
        subscription_id: checkout.subscription_id,
        name: "Iravya",
        description: formatRecurringPriceDescription(
          checkout.plan_name,
          checkout.taxable_amount,
          checkout.tax_rate_bps,
          checkout.tax_amount,
          checkout.gross_amount,
          checkout.currency,
          billingUnit,
        ),
        prefill: checkout.prefill,
        theme: { color: "#800d3d" },
        handler: async (response: RazorpayCheckoutResponse) => {
          try {
            if (!response.razorpay_subscription_id) throw new Error("Razorpay did not return the subscription reference.");
            await verifySubscriptionStart({ start_id: checkout.start_id, ...response }).unwrap();
            await Promise.all([refetchBilling(), refetchOrg()]);
            dispatch(authApi.util.invalidateTags(["Auth"]));
            toast.success("Your organization subscription is active.");
          } catch (error) {
            const result = error as { data?: { message?: string } };
            toast.error(result.data?.message || "Could not verify the subscription. Please contact support before retrying.");
          } finally {
            setIsStartingSubscription(false);
          }
        },
        modal: { ondismiss: () => setIsStartingSubscription(false) },
      });
      modal.on?.("payment.failed", (event) => {
        const failure = event as { error?: { description?: string } };
        toast.error(failure.error?.description || "Subscription authorization failed. No recurring charge was started.");
        setIsStartingSubscription(false);
      });
      modal.open();
    } catch (error) {
      const result = error as { data?: { message?: string; violations?: QuotaViolation[] }; message?: string };
      if (result.data?.violations && Array.isArray(result.data.violations) && result.data.violations.length > 0) {
        setQuotaViolations(result.data.violations);
        setQuotaModalOpen(true);
      } else {
        toast.error(result.data?.message || result.message || "Could not start the subscription.");
      }
      setIsStartingSubscription(false);
    }
  };

  const handleStartPlanUpgrade = async (
    planId = selectedPlanId,
    allowReplacement = false,
    mode = upgradeMode,
  ) => {
    if (!org || !planId || planId === org.plan_id) return;
    const isEnterprisePlan = planId === selectedEnterprisePlan?.id || planId === billing?.enterprise_upgrade_offer?.plan_id;
    const isTrialBusinessUpgrade = Boolean(
      planId === selectedUpgradePlan?.id && authenticatedTrialStartAt && mode === "now",
    );
    const isTrialEnterpriseUpgrade = Boolean(
      planId === selectedEnterprisePlan?.id && authenticatedTrialStartAt && mode === "now",
    );
    const immediateChargeLabel = isTrialEnterpriseUpgrade
      ? "pro-rated Enterprise charge"
      : isTrialBusinessUpgrade
      ? "pro-rated Business charge"
      : "pro-rated charge";
    const checkoutPrice = planId === billing?.enterprise_upgrade_offer?.plan_id
      ? subscriptionTaxBreakdown(
          billing.enterprise_upgrade_offer.plan_price,
          billing.enterprise_upgrade_offer.currency,
          org.country,
        )
      : isEnterprisePlan
      ? selectedEnterprisePrice
      : selectedUpgradePrice;
    setIsChangingPlan(true);
    setChangingPlanId(planId);
    let renewalId: string | null = null;
    try {
      const change = await startPlanUpgrade({
        plan_id: planId,
        mode,
        allow_replacement: allowReplacement,
      }).unwrap();
      if (change.reconciled) {
        await Promise.all([refetchBilling(), refetchOrg()]);
        if (change.scheduled) {
          toast.success(`Upgrade to ${change.plan_name} is scheduled for ${formatInvoiceDate(change.start_at)}.`);
          navigate("/org/settings?section=billing");
        } else {
          dispatch(authApi.util.invalidateTags(["Auth"]));
          toast.success(`Upgraded to ${change.plan_name}. The ${immediateChargeLabel} was ${formatBillingAmount(Math.round(change.proration_amount * 100))}.`);
        }
        setIsChangingPlan(false);
        setChangingPlanId(null);
        return;
      }
      if (change.replacement_required) {
        setReplacementAuthorization({
          planId,
          planName: change.plan_name,
          mode: change.mode,
          prorationAmount: change.proration_amount,
          currency: change.currency ?? subscriptionCurrency,
          taxRateBps: change.tax_rate_bps ?? checkoutPrice?.taxRateBps ?? 0,
          effectiveAt: change.start_at,
          reason: change.replacement_reason || "Razorpay requires a new subscription authorization for this payment method.",
        });
        setIsChangingPlan(false);
        setChangingPlanId(null);
        return;
      }
      const activeRenewalId = change.renewal_id;
      if (!activeRenewalId) throw new Error("The plan change reference was not returned.");
      renewalId = activeRenewalId;
      const relevantQuote = planId === selectedEnterprisePlan?.id
        ? (trialEnterpriseUpgradeQuote ?? paidEnterpriseUpgradeQuote)
        : planId === selectedUpgradePlan?.id
        ? (trialUpgradeQuote ?? paidUpgradeQuote)
        : null;
      if (relevantQuote && mode === "now") {
        const scale = relevantQuote.currency === "JPY" ? 1 : 100;
        const serverQuoteMinor = Math.round(change.proration_amount * scale);
        if (serverQuoteMinor !== relevantQuote.totalMinor) {
          const chargeLabel = planId === selectedEnterprisePlan?.id
            ? "Enterprise charge"
            : relevantQuote.currency === subscriptionCurrency
            ? "Business charge"
            : "upgrade charge";
          const accepted = window.confirm(
            `The ${chargeLabel} was recalculated. The estimate was ${formatBillingAmount(relevantQuote.totalMinor, relevantQuote.currency)}; the current charge is ${formatBillingAmount(serverQuoteMinor, relevantQuote.currency)}. Continue to Razorpay with the current amount?`,
          );
          if (!accepted) {
            await abortPlanUpgrade({ renewal_id: activeRenewalId }).unwrap().catch(() => undefined);
            setIsChangingPlan(false);
            setChangingPlanId(null);
            return;
          }
        }
      }
      if (change.in_place) {
        await Promise.all([refetchBilling(), refetchOrg()]);
        if (change.applied_now) {
          dispatch(authApi.util.invalidateTags(["Auth"]));
          toast.success(`Razorpay updated your subscription to ${change.plan_name}. The estimated pro-rated adjustment is ${formatBillingAmount(Math.round(change.proration_amount * 100))}.`);
        } else {
          toast.success(`Your ${change.plan_name} plan change is scheduled for ${formatInvoiceDate(change.start_at)}. Your current plan stays active until then.`);
        }
        setIsChangingPlan(false);
        setChangingPlanId(null);
        return;
      }
      let handingOffToSubscriptionAuthorization = false;
      const loaded = await loadRazorpayCheckout();
      if (!loaded || !window.Razorpay) throw new Error("Could not load Razorpay Checkout. Please try again.");
      const Razorpay = window.Razorpay;

      const openSubscriptionAuthorization = (subscriptionId: string, descriptionSuffix = "") => {
        handingOffToSubscriptionAuthorization = true;
        let authorizationReturned = false;
        const modal = new Razorpay({
          key: change.key_id,
          subscription_id: subscriptionId,
          name: "Visit MI",
          description: razorpayDescription(`${change.plan_name} organization subscription${descriptionSuffix}`),
          prefill: change.prefill,
          theme: { color: "#800d3d" },
          handler: async (response: RazorpayCheckoutResponse) => {
            // Razorpay closes the checkout after invoking the success handler.
            // Do not let ondismiss race verification and abort a paid upgrade.
            authorizationReturned = true;
            try {
              if (!response.razorpay_subscription_id) throw new Error("Razorpay did not return the subscription reference.");
              const result = await verifyRenewal({
                renewal_id: activeRenewalId,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_subscription_id: response.razorpay_subscription_id,
                razorpay_signature: response.razorpay_signature,
              }).unwrap();
              await Promise.all([refetchBilling(), refetchOrg()]);
              if (result.scheduled) {
                toast.success(`Upgrade to ${change.plan_name} is scheduled for ${formatInvoiceDate(change.start_at)}.`);
                navigate("/org/settings?section=billing");
              } else {
                dispatch(authApi.util.invalidateTags(["Auth"]));
                toast.success(`Upgraded to ${change.plan_name}. The ${immediateChargeLabel} was ${formatBillingAmount(Math.round(change.proration_amount * 100))}.`);
              }
            } catch (error) {
              const result = error as { data?: { message?: string }; message?: string };
              try {
                const reconciled = await reconcilePlanUpgrade({ renewal_id: activeRenewalId }).unwrap();
                await Promise.all([refetchBilling(), refetchOrg()]);
                if (reconciled.scheduled) {
                  toast.success(`Upgrade to ${reconciled.plan_name ?? change.plan_name} is scheduled for ${formatInvoiceDate(reconciled.effective_at ?? change.start_at)}.`);
                  navigate("/org/settings?section=billing");
                } else {
                  dispatch(authApi.util.invalidateTags(["Auth"]));
                  toast.success(`Upgraded to ${reconciled.plan_name ?? change.plan_name}. The ${immediateChargeLabel} was ${formatBillingAmount(Math.round((reconciled.proration_amount ?? change.proration_amount) * 100))}.`);
                }
              } catch (reconcileError) {
                const reconcileResult = reconcileError as { data?: { message?: string }; message?: string };
                toast.error(reconcileResult.data?.message || result.data?.message || result.message || "Payment was authorized, but Visit MI could not confirm the plan change yet. Check Billing before retrying.");
              }
            } finally {
              setIsChangingPlan(false);
              setChangingPlanId(null);
            }
          },
          modal: { ondismiss: () => {
            if (!authorizationReturned) {
              void abortPlanUpgrade({ renewal_id: activeRenewalId });
            }
            setIsChangingPlan(false);
            setChangingPlanId(null);
          } },
        });
        modal.on?.("payment.failed", (event) => {
          const failure = event as { error?: { description?: string } };
          toast.error(failure.error?.description || "Plan change authorization failed. The existing subscription remains in place.");
          void abortPlanUpgrade({ renewal_id: activeRenewalId });
          setIsChangingPlan(false);
          setChangingPlanId(null);
        });
        modal.open();
      };

      if (change.order_id) {
        const orderModal = new Razorpay({
          key: change.key_id,
          order_id: change.order_id,
          name: "Visit MI",
          description: formatUpgradeCheckoutDescription(
            change.plan_name,
            change.proration_amount,
            change.currency ?? subscriptionCurrency,
            checkoutPrice?.taxRateBps ?? 0,
          ),
          prefill: change.prefill,
          theme: { color: "#800d3d" },
          handler: async (response: RazorpayCheckoutResponse) => {
            try {
              if (!response.razorpay_order_id) throw new Error("Razorpay did not return the order reference.");
              const verified = await verifyUpgradePayment({
                renewal_id: activeRenewalId,
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
              }).unwrap();
              if (!verified.subscription_id) throw new Error("The upgrade subscription could not be prepared.");
              openSubscriptionAuthorization(verified.subscription_id, ` · ${formatBillingAmount(Math.round(change.proration_amount * 100))} ${immediateChargeLabel} today`);
            } catch (error) {
              const result = error as { data?: { message?: string }; message?: string };
              toast.error(result.data?.message || result.message || "Could not verify the upgrade payment.");
              await abortPlanUpgrade({ renewal_id: activeRenewalId }).unwrap().catch(() => undefined);
              setIsChangingPlan(false);
              setChangingPlanId(null);
            }
          },
          modal: { ondismiss: () => {
            // Razorpay closes the order checkout after the prorated payment
            // succeeds. That close is a handoff to the subscription mandate
            // checkout, not a user cancellation of the upgrade.
            if (!handingOffToSubscriptionAuthorization) {
              void abortPlanUpgrade({ renewal_id: activeRenewalId });
              setIsChangingPlan(false);
              setChangingPlanId(null);
            }
          } },
        });
        orderModal.on?.("payment.failed", (event) => {
          const failure = event as { error?: { description?: string } };
          toast.error(failure.error?.description || `The ${immediateChargeLabel} failed. Your current plan remains unchanged.`);
          void abortPlanUpgrade({ renewal_id: activeRenewalId });
          setIsChangingPlan(false);
          setChangingPlanId(null);
        });
        orderModal.open();
      } else if (change.subscription_id) {
        const checkoutCurrency = change.currency ?? subscriptionCurrency;
        const recurringAmount = checkoutPrice?.grossAmount ?? Number(change.plan_price);
        const recurringDescription = `${formatSubscriptionAmount(recurringAmount, checkoutCurrency)}/${change.billing_interval}${checkoutPrice?.taxRateBps ? " incl. GST" : ""}`;
        const renewalDate = formatInvoiceDate(change.start_at);
        const mandateVerificationDescription = checkoutCurrency === "INR"
          ? "₹5 authorization may be refunded"
          : "Mandate authorization may apply";
        const upfrontDetails = change.mode === "now"
          ? change.proration_amount > 0
            ? ` · ${formatUpgradeCheckoutDescription(change.plan_name, change.proration_amount, checkoutCurrency, checkoutPrice?.taxRateBps ?? 0)} today · ${isTrialBusinessUpgrade ? "pro-rated Business charge" : "pro-rated charge"} · recurring ${recurringDescription} from ${renewalDate} · ${mandateVerificationDescription}`
            : ` · recurring ${recurringDescription} from ${renewalDate}; no prorated charge today · ${mandateVerificationDescription}`
          : ` · starts ${renewalDate}; recurring ${recurringDescription}; no plan fee today · ${mandateVerificationDescription}`;
        openSubscriptionAuthorization(change.subscription_id, upfrontDetails);
      } else {
        throw new Error("Razorpay checkout could not be prepared for this plan change.");
      }
    } catch (error) {
      const result = error as { data?: { message?: string }; message?: string };
      toast.error(result.data?.message || result.message || "Could not start the plan change.");
      if (renewalId) void abortPlanUpgrade({ renewal_id: renewalId });
      setIsChangingPlan(false);
      setChangingPlanId(null);
    }
  };

  const handleEnterpriseQuoteSubmit = async () => {
    if (!org) return;
    const requestedUsers = Number(enterpriseQuoteLimits.users);
    const requestedAdmins = Number(enterpriseQuoteLimits.admins);
    const requestedVisitors = Number(enterpriseQuoteLimits.visitors);
    const requestedStorage = Number(enterpriseQuoteLimits.storage);
    if ([requestedUsers, requestedAdmins, requestedVisitors, requestedStorage].some((value) => !Number.isInteger(value) || value < 1)) {
      toast.error("Enter a positive whole number for each requested limit.");
      return;
    }
    try {
      await submitEnterpriseQuote({
        organization_name: org.name,
        contact_name: [user?.first_name, user?.last_name].filter(Boolean).join(" ") || org.name,
        contact_email: user?.email ?? "",
        phone: String(org.phone || user?.phone || ""),
        requested_users: requestedUsers,
        requested_admins: requestedAdmins,
        expected_visitors_per_month: requestedVisitors,
        requested_storage_gb: requestedStorage,
        billing_interval: enterpriseQuoteLimits.billing_interval,
        requirements: `Upgrade quote for existing organization ${organizationId}. Current package: ${org.plan_name ?? "Unknown"}.`,
      }).unwrap();
      setEnterpriseQuoteOpen(false);
      toast.success("Enterprise upgrade quote request sent to the Visit MI platform team.");
    } catch (error) {
      const response = error as { data?: { message?: string } };
      toast.error(response.data?.message || "Could not submit the Enterprise upgrade request.");
    }
  };

  if (!organizationId) {
    return (
      <section>
        {!embedded && <AdminSubHeader
          showBack
          to="/org"
          heading="Subscription"
          subh="Your plan limits and current usage"
        />}
        <p className="p-6 text-center text-muted-foreground">
          No organization is linked to this account.
        </p>
      </section>
    );
  }

  if (isLoading) {
    return (
      <section>
        {!embedded && <AdminSubHeader
          showBack
          to="/org"
          heading="Subscription"
          subh="Your plan limits and current usage"
        />}
        <p className="p-6 text-center text-muted-foreground">Loading…</p>
      </section>
    );
  }

  if (isError || !org) {
    return (
      <section>
        {!embedded && (
          <AdminSubHeader
            showBack
            to="/org"
            heading="Subscription"
            subh="Your plan limits and current usage"
          />
        )}
        <p className="p-6 text-center text-muted-foreground">
          Organization not found.
        </p>
      </section>
    );
  }

  const selfServePlans = availablePlans.filter((plan) =>
    !plan.requires_quote && ["basic", "business", "enterprise"].includes(plan.type.toLowerCase()),
  );
  const subscriptionPlanName = billing?.subscription?.plan_name?.trim().toLowerCase();
  const currentPlan = selfServePlans.find((plan) => plan.id === org.plan_id)
    // The public catalog collapses identical plan rows. Existing organizations
    // can still reference a duplicate row that is no longer in that response.
    ?? selfServePlans.find((plan) =>
      subscriptionPlanName && plan.name.trim().toLowerCase() === subscriptionPlanName &&
      plan.billing_interval === billing?.subscription?.billing_interval,
    )
    ?? selfServePlans.find((plan) =>
      subscriptionPlanName && plan.name.trim().toLowerCase() === subscriptionPlanName,
    );
  const hasCapturedPayment = Boolean(
    billing?.latest_payment?.status === "captured" ||
    billing?.transactions?.some((tx) => tx.status === "paid"),
  );
  const isCurrentPlanTrialEligible = Boolean(
    !hasCapturedPayment &&
    (org.trial_days != null
      ? Number(org.trial_days) > 0
      : (Number(currentPlan?.trial_days ?? 0) > 0 || !billing?.subscription))
  );
  const authenticatedTrialStartAt = isCurrentPlanTrialEligible &&
    billing?.subscription?.status === "authenticated" &&
    !billing.subscription.current_start &&
    !billing.subscription.current_end &&
    billing.subscription.start_at && billing.subscription.start_at * 1000 > Date.now()
      ? billing.subscription.start_at
      : null;
  const trialAccessThrough = authenticatedTrialStartAt
    ? formatInvoiceDate(authenticatedTrialStartAt - 24 * 60 * 60)
    : null;
  const billingCurrentEndTimestamp = Number(billing?.subscription?.current_end ?? 0);
  const orgCurrentEndDate = org.subscription_current_end
    ? new Date(org.subscription_current_end)
    : null;
  const subscriptionEndDate = org.subscription_ends_on
    ? new Date(`${org.subscription_ends_on.slice(0, 10)}T00:00:00Z`)
    : billingCurrentEndTimestamp > 0
      ? new Date(billingCurrentEndTimestamp * 1000)
      : orgCurrentEndDate && !Number.isNaN(orgCurrentEndDate.getTime())
        ? orgCurrentEndDate
        : authenticatedTrialStartAt
          ? new Date((authenticatedTrialStartAt - 24 * 60 * 60) * 1000)
          : null;
  const formattedSubscriptionEndDate = org.subscription_ends_on && subscriptionEndDate
    ? new Intl.DateTimeFormat(undefined, {
        dateStyle: "long",
        timeZone: "UTC",
      }).format(subscriptionEndDate)
    : subscriptionEndDate
      ? new Intl.DateTimeFormat(undefined, { dateStyle: "long" }).format(subscriptionEndDate)
      : null;
  const compactSubscriptionEndDate = org.subscription_ends_on && subscriptionEndDate
    ? new Intl.DateTimeFormat(undefined, {
        dateStyle: "medium",
        timeZone: "UTC",
      }).format(subscriptionEndDate)
    : billingCurrentEndTimestamp > 0
      ? formatInvoiceDate(billingCurrentEndTimestamp)
      : subscriptionEndDate
        ? new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(subscriptionEndDate)
        : null;
  const upcomingBillingStartDate = billing?.subscription?.status === "authenticated" &&
    !billing.subscription.current_start &&
    !billing.subscription.current_end &&
    billing.subscription.start_at && billing.subscription.start_at * 1000 > Date.now()
      ? formatInvoiceDate(billing.subscription.start_at)
      : null;
  const nextRenewalTimestamp = Number(
    billing?.subscription?.charge_at || billing?.subscription?.current_end || 0,
  );
  const nextRenewalDate = nextRenewalTimestamp > 0
    ? formatInvoiceDate(nextRenewalTimestamp)
    : upcomingBillingStartDate ?? compactSubscriptionEndDate;
  const subscriptionActivatedDate = billing?.subscription?.activated_at
    ? formatInvoiceDate(billing.subscription.activated_at)
    : null;
  const todayUtc = new Date();
  todayUtc.setUTCHours(0, 0, 0, 0);
  const effectiveCancelAtCycleEnd = Boolean(
    org.subscription_cancel_at_cycle_end || billing?.subscription?.cancel_at_cycle_end,
  );
  const subscriptionMatchesOrgPlan = Boolean(
    billing?.subscription &&
    (!org.plan_name || billing.subscription.plan_name === org.plan_name) &&
    (!org.billing_interval || billing.subscription.billing_interval === org.billing_interval),
  );
  const currentEndAlreadyPassed = Boolean(
    billingCurrentEndTimestamp > 0 && billingCurrentEndTimestamp * 1000 < Date.now(),
  );
  const effectiveEndAlreadyPassed = org.subscription_ends_on
    ? Boolean(subscriptionEndDate && subscriptionEndDate < todayUtc)
    : currentEndAlreadyPassed;
  const cancellationScheduledForFuture = Boolean(
    effectiveCancelAtCycleEnd &&
    !user?.billing_only &&
    subscriptionMatchesOrgPlan &&
    !effectiveEndAlreadyPassed &&
    (!subscriptionEndDate || subscriptionEndDate >= todayUtc),
  );
  const hasFutureSubscriptionAccess = Boolean(
    !user?.billing_only &&
    !effectiveEndAlreadyPassed &&
    subscriptionEndDate &&
    subscriptionEndDate >= todayUtc,
  );
  const isAssignedPrivatePlan = Boolean(org.plan_is_public === false);
  const isAssignedPrivateEnterprise = Boolean(
    org.plan_type?.toLowerCase() === "enterprise" && org.plan_is_public === false,
  );
  const assignedPlanBasePrice = org.plan_price == null || org.plan_price === ""
    ? Number.NaN
    : Number(org.plan_price);
  const subscriptionCurrency = billing?.subscription?.currency ?? "INR";
  const assignedPlanPriceBreakdown = (org.plan_is_public === false || !subscriptionMatchesOrgPlan) && Number.isFinite(assignedPlanBasePrice)
    ? subscriptionTaxBreakdown(assignedPlanBasePrice, subscriptionCurrency, org.country)
    : null;
  const planPriceValue = subscriptionMatchesOrgPlan
    ? billing?.subscription?.plan_price
    : (assignedPlanPriceBreakdown?.grossAmount ?? org.plan_price);
  const planPrice = planPriceValue == null || planPriceValue === ""
    ? Number.NaN
    : Number(planPriceValue);
  const isFreePlan = Number(planPrice) === 0 || !Number.isFinite(planPrice) || Number(org.plan_price ?? 0) === 0;
  const isCustomOrFreePlan = Boolean(isAssignedPrivatePlan || isFreePlan);
  const canActivateCurrentPlan = Boolean(
    org?.plan_id &&
    !isFreePlan &&
    Number(org?.plan_price ?? 0) > 0 &&
    (!isAssignedPrivatePlan || Boolean(org?.plan_razorpay_plan_id))
  );
  const isDirectTrialActive = Boolean(
    hasFutureSubscriptionAccess &&
    !billing?.subscription &&
    !isCustomOrFreePlan &&
    org.subscription_status === "trial"
  );
  const isManualOverridePeriodActive = Boolean(
    !user?.billing_only &&
    hasFutureSubscriptionAccess &&
    Boolean(org.subscription_ends_on) &&
    !isDirectTrialActive &&
    (!billing?.subscription || !subscriptionMatchesOrgPlan || ["cancelled", "completed", "expired"].includes(billing.subscription.status)),
  );
  const isTrialActive = Boolean(
    !isCustomOrFreePlan &&
    isCurrentPlanTrialEligible &&
    (trialAccessThrough ||
      isDirectTrialActive ||
      org.subscription_status === "trial")
  );
  const cancellationPeriodHasEnded = Boolean(
    effectiveCancelAtCycleEnd &&
    subscriptionEndDate &&
    subscriptionEndDate < todayUtc,
  );
  const subscriptionAccessHasEnded = Boolean(
    user?.billing_only &&
    (currentEndAlreadyPassed || (subscriptionEndDate && subscriptionEndDate < todayUtc)),
  );
  const cancelledSubscriptionWithAccess = Boolean(
    billing?.subscription &&
    !user?.billing_only &&
    subscriptionMatchesOrgPlan &&
    ["cancelled", "completed", "expired"].includes(billing.subscription.status) &&
    hasFutureSubscriptionAccess,
  );
  const canRenewScheduledSubscription = Boolean(
    cancellationScheduledForFuture,
  );
  const canStartAssignedSubscription = Boolean(
    !isBillingLoading &&
    (!billing?.subscription || !subscriptionMatchesOrgPlan || (
      ["cancelled", "completed", "expired"].includes(billing.subscription.status) &&
      (currentEndAlreadyPassed || !subscriptionEndDate || subscriptionEndDate < todayUtc)
    ) || (user?.billing_only && (currentEndAlreadyPassed || !subscriptionEndDate || subscriptionEndDate < todayUtc))) &&
    !canRenewScheduledSubscription,
  );
  const canCancelAutoRenewal = Boolean(
    billing?.subscription &&
    org.subscription_status &&
    !user?.billing_only &&
    !subscriptionAccessHasEnded &&
    !cancellationPeriodHasEnded &&
    !org.subscription_cancel_at_cycle_end &&
    !billing.subscription.cancel_at_cycle_end &&
    !["cancelled", "completed", "expired", "trial"].includes(org.subscription_status) &&
    !["cancelled", "completed", "expired", "trial"].includes(billing.subscription.status),
  );
  const currentPlanTier = currentPlan?.type.toLowerCase() === "enterprise" ? 3 : currentPlan?.type.toLowerCase() === "business" ? 2 : 1;
  const currentTier = currentPlan?.type.toLowerCase() ?? org.plan_type?.toLowerCase() ?? "basic";
  const currentTierPlans = selfServePlans.filter(
    (plan) => plan.type.toLowerCase() === currentTier,
  );
  const currentIntervalPlans = [...new Map(
    currentTierPlans.map((plan) => [plan.billing_interval, plan]),
  ).values()];
  const selectedCurrentPlan = currentTierPlans.find((plan) => plan.id === selectedCurrentPlanId)
    ?? currentPlan
    ?? currentTierPlans[0];
  const isCurrentPlanDifferentInterval = Boolean(
    selectedCurrentPlan &&
    selectedCurrentPlan.id !== currentPlan?.id &&
    selectedCurrentPlan.billing_interval !== billing?.subscription?.billing_interval,
  );
  const selectedCurrentBasePrice = selectedCurrentPlan
    ? Number(selectedCurrentPlan.currency_prices?.[subscriptionCurrency] ?? (subscriptionCurrency === "INR" ? selectedCurrentPlan.price : Number.NaN))
    : Number.NaN;
  const selectedCurrentPrice = selectedCurrentPlan && Number.isFinite(selectedCurrentBasePrice)
    ? subscriptionTaxBreakdown(selectedCurrentBasePrice, subscriptionCurrency, org.country)
    : null;

  const eligibleUpgradePlans = selfServePlans.filter((plan) =>
    plan.id !== org.plan_id && ((plan.type.toLowerCase() === "enterprise" ? 3 : plan.type.toLowerCase() === "business" ? 2 : 1) > currentPlanTier),
  );
  const businessUpgradePlans = eligibleUpgradePlans.filter((plan) => plan.type.toLowerCase() === "business");
  const upgradeIntervalPlans = [...new Map(
    businessUpgradePlans.map((plan) => [plan.billing_interval, plan]),
  ).values()];
  const sameIntervalUpgradePlan = businessUpgradePlans.find(
    (plan) => plan.billing_interval === billing?.subscription?.billing_interval,
  );
  const selectedUpgradePlan = businessUpgradePlans.find((plan) => plan.id === selectedPlanId)
    ?? sameIntervalUpgradePlan
    ?? businessUpgradePlans[0];
  const selectedUpgradeBasePrice = selectedUpgradePlan
    ? Number(selectedUpgradePlan.currency_prices?.[subscriptionCurrency] ?? (subscriptionCurrency === "INR" ? selectedUpgradePlan.price : Number.NaN))
    : Number.NaN;
  const selectedUpgradePrice = selectedUpgradePlan && Number.isFinite(selectedUpgradeBasePrice)
    ? subscriptionTaxBreakdown(selectedUpgradeBasePrice, subscriptionCurrency, org.country)
    : null;
  const trialUpgradeQuote = authenticatedTrialStartAt && selectedUpgradePlan && selectedUpgradePrice
    ? (() => {
        const scale = subscriptionCurrency === "JPY" ? 1 : 100;
        const secondsPerDay = 24 * 60 * 60;
        const cycleDays = selectedUpgradePlan.billing_interval === "year" ? 365 : 30;
        const trialStartedAt = Number(billing?.subscription?.activated_at ?? 0);
        const remainingDays = trialStartedAt > 0
          ? Math.max(0, Math.min(
              cycleDays,
              Math.ceil((authenticatedTrialStartAt - trialStartedAt) / secondsPerDay) -
                Math.max(0, Math.floor((Math.floor(Date.now() / 1000) - trialStartedAt) / secondsPerDay)),
            ))
          : Math.ceil(Math.max(0, authenticatedTrialStartAt - Math.floor(Date.now() / 1000)) / secondsPerDay);
        const chargeFraction = remainingDays / cycleDays;
        const totalMinor = Math.round(selectedUpgradePrice.grossAmount * chargeFraction * scale);
        const baseMinor = Math.round(selectedUpgradePrice.taxableAmount * chargeFraction * scale);
        return {
          baseMinor,
          taxMinor: totalMinor - baseMinor,
          totalMinor,
          taxRateBps: selectedUpgradePrice.taxRateBps,
          recurringAmount: selectedUpgradePrice.grossAmount,
          currency: subscriptionCurrency,
          remainingDays,
          startsAt: authenticatedTrialStartAt,
        };
      })()
    : null;
  const paidUpgradeQuote = !authenticatedTrialStartAt && billing?.subscription && selectedUpgradePlan && selectedUpgradePrice
    ? (() => {
        const scale = subscriptionCurrency === "JPY" ? 1 : 100;
        const secondsPerDay = 24 * 60 * 60;
        const periodEnd = Number(
          billing.subscription.current_end ??
          billing.subscription.charge_at ??
          billing.subscription.start_at ??
          (org.subscription_ends_on ? Math.floor(new Date(`${org.subscription_ends_on.slice(0, 10)}T23:59:59Z`).getTime() / 1000) : 0)
        );
        const sourceCycleDays = billing.subscription.billing_interval === "year" ? 365 : 30;
        const periodStart = billing.subscription.current_start
          ? Number(billing.subscription.current_start)
          : !billing.subscription.current_end
          ? (periodEnd - sourceCycleDays * secondsPerDay)
          : billing.subscription.activated_at
          ? Number(billing.subscription.activated_at)
          : org.created_at
          ? Math.floor(new Date(org.created_at).getTime() / 1000)
          : (periodEnd - sourceCycleDays * secondsPerDay);
        const now = Math.floor(Date.now() / 1000);
        if (!periodEnd || periodEnd <= now || !periodStart || periodStart >= periodEnd) return null;

        const currentPeriodSeconds = periodEnd - periodStart;
        const totalCycleDays = Math.max(1, Math.round(currentPeriodSeconds / secondsPerDay));
        const elapsedDays = Math.max(0, Math.floor((now - periodStart) / secondsPerDay));
        const remainingDays = Math.max(0, Math.min(totalCycleDays, totalCycleDays - elapsedDays));
        const remainingFraction = Math.max(0, Math.min(1, remainingDays / totalCycleDays));

        const currentGross = Number(billing.subscription.gross_amount ?? billing.subscription.plan_price);
        const targetGross = Number(selectedUpgradePrice.grossAmount);

        let totalMinor = 0;
        if (selectedUpgradePlan.billing_interval === billing.subscription.billing_interval) {
          totalMinor = Math.max(0, Math.round((targetGross - currentGross) * remainingFraction * scale));
        } else {
          const targetCycleSeconds = (selectedUpgradePlan.billing_interval === "year" ? 365 : 30) * secondsPerDay;
          const billableSeconds = remainingDays * secondsPerDay;
          const dailyDiff = targetGross / targetCycleSeconds - currentGross / currentPeriodSeconds;
          totalMinor = Math.max(0, Math.round(dailyDiff * billableSeconds * scale));
        }

        const taxRate = selectedUpgradePrice.taxRateBps / 10_000;
        const baseMinor = Math.round(totalMinor / (1 + taxRate));
        const taxMinor = totalMinor - baseMinor;

        return {
          baseMinor,
          taxMinor,
          totalMinor,
          taxRateBps: selectedUpgradePrice.taxRateBps,
          recurringAmount: selectedUpgradePrice.grossAmount,
          currency: subscriptionCurrency,
          remainingDays,
          startsAt: periodEnd,
        };
      })()
    : null;
  const selectedUpgradeIntervalMatches = Boolean(
    selectedUpgradePlan && selectedUpgradePlan.billing_interval === billing?.subscription?.billing_interval,
  );
  const enterprisePlans = selfServePlans.filter(
    (plan) => plan.type.toLowerCase() === "enterprise",
  );
  const enterpriseIntervalPlans = [...new Map(
    enterprisePlans.map((plan) => [plan.billing_interval, plan]),
  ).values()];
  const selectedEnterprisePlan = enterprisePlans.find((plan) => plan.id === selectedEnterprisePlanId)
    ?? enterprisePlans.find((plan) => plan.billing_interval === billing?.subscription?.billing_interval)
    ?? enterprisePlans[0];
  const selectedEnterpriseBasePrice = selectedEnterprisePlan
    ? Number(selectedEnterprisePlan.currency_prices?.[subscriptionCurrency] ?? (subscriptionCurrency === "INR" ? selectedEnterprisePlan.price : Number.NaN))
    : Number.NaN;
  const selectedEnterprisePrice = selectedEnterprisePlan && Number.isFinite(selectedEnterpriseBasePrice)
    ? subscriptionTaxBreakdown(selectedEnterpriseBasePrice, subscriptionCurrency, org.country)
    : null;
  const trialEnterpriseUpgradeQuote = authenticatedTrialStartAt && selectedEnterprisePlan && selectedEnterprisePrice
    ? (() => {
        const scale = subscriptionCurrency === "JPY" ? 1 : 100;
        const secondsPerDay = 24 * 60 * 60;
        const cycleDays = selectedEnterprisePlan.billing_interval === "year" ? 365 : 30;
        const trialStartedAt = Number(billing?.subscription?.activated_at ?? 0);
        const remainingDays = trialStartedAt > 0
          ? Math.max(0, Math.min(
              cycleDays,
              Math.ceil((authenticatedTrialStartAt - trialStartedAt) / secondsPerDay) -
                Math.max(0, Math.floor((Math.floor(Date.now() / 1000) - trialStartedAt) / secondsPerDay)),
            ))
          : Math.ceil(Math.max(0, authenticatedTrialStartAt - Math.floor(Date.now() / 1000)) / secondsPerDay);
        const chargeFraction = remainingDays / cycleDays;
        const targetGrossMinor = Math.round(selectedEnterprisePrice.grossAmount * scale);
        const rawChargeMinor = targetGrossMinor * chargeFraction;
        const totalMinor = rawChargeMinor < scale ? 0 : Math.round(rawChargeMinor);
        const taxRate = selectedEnterprisePrice.taxRateBps / 10_000;
        const baseMinor = Math.round(totalMinor / (1 + taxRate));
        return {
          baseMinor,
          taxMinor: totalMinor - baseMinor,
          totalMinor,
          taxRateBps: selectedEnterprisePrice.taxRateBps,
          recurringAmount: selectedEnterprisePrice.grossAmount,
          currency: subscriptionCurrency,
          remainingDays,
          startsAt: authenticatedTrialStartAt,
        };
      })()
    : null;
  const paidEnterpriseUpgradeQuote = !authenticatedTrialStartAt && billing?.subscription && selectedEnterprisePlan && selectedEnterprisePrice
    ? (() => {
        const scale = subscriptionCurrency === "JPY" ? 1 : 100;
        const secondsPerDay = 24 * 60 * 60;
        const periodEnd = Number(
          billing.subscription.current_end ??
          billing.subscription.charge_at ??
          billing.subscription.start_at ??
          (org.subscription_ends_on ? Math.floor(new Date(`${org.subscription_ends_on.slice(0, 10)}T23:59:59Z`).getTime() / 1000) : 0)
        );
        const sourceCycleDays = billing.subscription.billing_interval === "year" ? 365 : 30;
        const periodStart = billing.subscription.current_start
          ? Number(billing.subscription.current_start)
          : !billing.subscription.current_end
          ? (periodEnd - sourceCycleDays * secondsPerDay)
          : billing.subscription.activated_at
          ? Number(billing.subscription.activated_at)
          : org.created_at
          ? Math.floor(new Date(org.created_at).getTime() / 1000)
          : (periodEnd - sourceCycleDays * secondsPerDay);
        const now = Math.floor(Date.now() / 1000);
        if (!periodEnd || periodEnd <= now || !periodStart || periodStart >= periodEnd) return null;

        const currentPeriodSeconds = periodEnd - periodStart;
        const totalCycleDays = Math.max(1, Math.round(currentPeriodSeconds / secondsPerDay));
        const elapsedDays = Math.max(0, Math.floor((now - periodStart) / secondsPerDay));
        const remainingDays = Math.max(0, Math.min(totalCycleDays, totalCycleDays - elapsedDays));
        const remainingFraction = Math.max(0, Math.min(1, remainingDays / totalCycleDays));

        const currentGross = Number(billing.subscription.gross_amount ?? billing.subscription.plan_price);
        const targetGross = Number(selectedEnterprisePrice.grossAmount);

        let totalMinor = 0;
        if (selectedEnterprisePlan.billing_interval === billing.subscription.billing_interval) {
          totalMinor = Math.max(0, Math.round((targetGross - currentGross) * remainingFraction * scale));
        } else {
          const targetCycleSeconds = (selectedEnterprisePlan.billing_interval === "year" ? 365 : 30) * secondsPerDay;
          const billableSeconds = remainingDays * secondsPerDay;
          const dailyDiff = targetGross / targetCycleSeconds - currentGross / currentPeriodSeconds;
          totalMinor = Math.max(0, Math.round(dailyDiff * billableSeconds * scale));
        }

        const taxRate = selectedEnterprisePrice.taxRateBps / 10_000;
        const baseMinor = Math.round(totalMinor / (1 + taxRate));
        const taxMinor = totalMinor - baseMinor;

        return {
          baseMinor,
          taxMinor,
          totalMinor,
          taxRateBps: selectedEnterprisePrice.taxRateBps,
          recurringAmount: selectedEnterprisePrice.grossAmount,
          currency: subscriptionCurrency,
          remainingDays,
          startsAt: periodEnd,
        };
      })()
    : null;
  const enterpriseUpgradeOffer = billing?.enterprise_upgrade_offer ?? null;
  const enterpriseUpgradePrice = enterpriseUpgradeOffer
    ? subscriptionTaxBreakdown(
        enterpriseUpgradeOffer.plan_price,
        enterpriseUpgradeOffer.currency,
        org.country,
      )
    : null;
  const canUpgradeActiveSubscription = Boolean(
    !user?.billing_only &&
    Boolean(currentPlan) &&
    billing?.subscription &&
    ["active", "authenticated"].includes(billing.subscription.status) &&
    Boolean(
      billing.subscription.current_end ||
      billing.subscription.charge_at ||
      billing.subscription.start_at ||
      authenticatedTrialStartAt
    ) &&
    !billing.subscription.cancel_at_cycle_end &&
    !org.subscription_cancel_at_cycle_end,
  );
  const renewalStartAt = billing?.subscription?.status === "cancelled"
    ? billing.subscription.start_at
    : billing?.subscription?.current_end ?? billing?.subscription?.charge_at ?? billing?.subscription?.start_at ?? authenticatedTrialStartAt;
  const renewalStartDate = renewalStartAt ? formatInvoiceDate(renewalStartAt) : compactSubscriptionEndDate;
  const isBillingView = view === "billing";
  const isUpgradeView = view === "upgrade";
  const availablePlansForInterval = availablePlans
    .filter(
      (plan) => plan.billing_interval === billingIntervalChoice && (
        plan.requires_quote || plan.type.toLowerCase() === "enterprise" ||
        plan.currency_prices?.[billing?.subscription?.currency ?? "INR"] != null
      ),
    )
    .sort((a, b) => {
      const rankA = PLAN_TIER_ORDER[a.type?.toLowerCase()] ?? 99;
      const rankB = PLAN_TIER_ORDER[b.type?.toLowerCase()] ?? 99;
      if (rankA !== rankB) return rankA - rankB;
      return Number(a.price || 0) - Number(b.price || 0);
    });
  const billingInterval = subscriptionMatchesOrgPlan && billing?.subscription?.billing_interval
    ? (billing.subscription.billing_interval === "year" ? "year" : "month")
    : (org.billing_interval === "year" ? "year" : "month");
  const formattedPlanPrice = Number.isFinite(planPrice)
    ? (isFreePlan
        ? "Free / Complimentary access"
        : new Intl.NumberFormat("en-IN", {
            style: "currency",
            currency: billing?.subscription?.currency ?? "INR",
            maximumFractionDigits: billing?.subscription?.currency === "JPY" ? 0 : 2,
          }).format(planPrice))
    : null;
  const currentSubscription = billing?.subscription ?? null;
  const scheduledPlanChange = billing?.scheduled_plan_change ?? null;
  const formattedTaxablePrice = Number.isFinite(Number(currentSubscription?.taxable_amount))
    ? formatBillingAmount(Math.round(Number(currentSubscription?.taxable_amount) * (currentSubscription?.currency === "JPY" ? 1 : 100)), currentSubscription?.currency)
    : null;
  const billingAddress = [org.address, org.city, org.state, org.pincode, org.country]
    .filter(Boolean)
    .join(", ");
  const billingContactName = org.contact_person || [
    org.primary_admin?.first_name,
    org.primary_admin?.last_name,
  ].filter(Boolean).join(" ");
  const isIntervalChange = Boolean(
    scheduledPlanChange &&
    String(scheduledPlanChange.plan_name).trim().toLowerCase() === String(currentSubscription?.plan_name ?? org.plan_name ?? "").trim().toLowerCase()
  );
  const statusLabel = scheduledPlanChange
    ? isIntervalChange
      ? `Switch to ${scheduledPlanChange.billing_interval === "year" ? "Annual" : "Monthly"} scheduled`
      : `${scheduledPlanChange.plan_name} upgrade scheduled`
    : cancelledSubscriptionWithAccess
    ? "Access through period end"
    : cancellationScheduledForFuture
    ? "Cancels at period end"
    : isAssignedPrivateEnterprise && user?.billing_only
      ? "Authorization required"
    : subscriptionAccessHasEnded
      ? "Ended"
    : isDirectTrialActive || org.subscription_status === "trial" || Boolean(authenticatedTrialStartAt)
      ? (isFreePlan ? "Free Plan" : "Trial")
    : isCustomOrFreePlan && (hasFutureSubscriptionAccess || org.subscription_status === "active")
      ? (isFreePlan ? "Free Plan" : "Custom Plan")
    : isManualOverridePeriodActive
      ? "Active"
    : org.subscription_status === "authenticated" && !authenticatedTrialStartAt && (hasFutureSubscriptionAccess || billing?.latest_payment?.status === "captured")
      ? "Active"
    : org.subscription_status
      ? org.subscription_status.replaceAll("_", " ").replace(/\b\w/g, (character) => character.toUpperCase())
      : "No linked subscription";
  const statusTone = scheduledPlanChange
    ? "border-blue-200 bg-blue-50 text-blue-900"
    : cancellationScheduledForFuture
    ? "border-amber-200 bg-amber-50 text-amber-800"
    : isAssignedPrivateEnterprise && user?.billing_only
      ? "border-amber-200 bg-amber-50 text-amber-800"
    : subscriptionAccessHasEnded
      ? "border-slate-200 bg-slate-50 text-slate-700"
    : statusLabel === "Active" || isDirectTrialActive || org.subscription_status === "trial" || (org.subscription_status && !["cancelled", "completed", "expired"].includes(org.subscription_status))
      ? "border-emerald-200 bg-emerald-50 text-emerald-800"
      : "border-slate-200 bg-slate-50 text-slate-700";
  const hasInvoiceForLatestPayment = Boolean(
    billing?.latest_payment && billing.transactions.some(
      (invoice) => invoice.payment_id === billing.latest_payment?.id,
    ),
  );

  if ((isBillingView || isUpgradeView) && (isLoading || isBillingLoading || isPlansLoading)) {
    return (
      <div className={embedded ? "min-h-56 w-full rounded-2xl border bg-white p-6" : "mx-auto min-h-56 w-full px-4 py-6 lg:px-10"} aria-busy="true">
        <div className="flex min-h-44 items-center justify-center rounded-xl border bg-slate-50/70 text-sm text-muted-foreground">
          Loading subscription details…
        </div>
      </div>
    );
  }

  return (
    <section>
      {!embedded && (
        <AdminSubHeader
          showBack={isUpgradeView || !user?.billing_only}
          to={isUpgradeView ? "/org/settings?section=billing" : "/org"}
          heading={isBillingView ? "Billing" : isUpgradeView ? "Upgrade plan" : "Usage"}
          subh={isBillingView ? "Manage your subscription and billing details." : isUpgradeView ? "Compare plans, limits, and features before changing your package." : "Monitor your plan limits and current usage."}
        />
      )}

      {embedded && (
        <div className="mb-5">
          <h2 className="text-lg font-semibold text-gray-800">{isBillingView ? "Billing" : isUpgradeView ? "Upgrade plan" : "Usage"}</h2>
          <p className="text-sm text-muted-foreground">
            {isBillingView ? "Manage your subscription and billing details." : isUpgradeView ? "Compare plans, limits, and features before changing your package." : "Monitor your plan limits and current usage."}
          </p>
        </div>
      )}

      <div
        className={
          embedded
            ? `${isBillingView || isUpgradeView ? "w-full max-w-none" : canStartAssignedSubscription ? "max-w-6xl" : "max-w-3xl"} space-y-5`
            : `px-4 lg:px-10 py-6 ${isBillingView || isUpgradeView ? "w-full max-w-none" : canStartAssignedSubscription ? "max-w-6xl" : "max-w-3xl"} mx-auto space-y-5`
        }
      >
        <QuotaViolationBanner org={org} />
        {user?.billing_only && (
          <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-amber-950">
            <AlertTriangle className="mt-0.5 size-5 shrink-0 text-amber-700" aria-hidden="true" />
            <div>
              <p className="text-sm font-semibold">Activate your organization subscription</p>
              <p className="mt-1 text-sm leading-relaxed text-amber-900">
                Your organization workspace is limited to billing until Razorpay confirms the subscription. Review the package and authorize it below to unlock the workspace.
              </p>
            </div>
          </div>
        )}
        {user?.role === "admin" && org && !isOwner && (isBillingView || isUpgradeView) && (
          <div className="flex items-start gap-3 rounded-xl border border-blue-200 bg-blue-50/70 p-4 text-blue-950">
            <ShieldCheck className="mt-0.5 size-5 shrink-0 text-blue-700" aria-hidden="true" />
            <div>
              <p className="text-sm font-semibold">Read-Only Billing & Subscription View</p>
              <p className="mt-1 text-xs leading-relaxed text-blue-900">
                You are viewing billing details as an organization administrator. Financial actions—such as starting or upgrading plans, updating payment methods, and cancelling renewals—are restricted to the primary organization owner.
              </p>
            </div>
          </div>
        )}
        {isUpgradeView && (
          <Button type="button" variant="outline" size="sm" onClick={() => navigate("/org/settings?section=billing")}>
            Back to Billing
          </Button>
        )}
        {!isUpgradeView && user?.role === "admin" && canUpgradeActiveSubscription && enterpriseUpgradeOffer && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-amber-950">
            <div>
              <p className="text-sm font-semibold">
                {enterpriseUpgradeOffer.status === "pending" ? "Enterprise checkout needs attention" : "Your Enterprise quote is ready"}
              </p>
              <p className="mt-1 text-sm leading-relaxed text-amber-900">
                Your Basic plan remains active until the Enterprise payment and subscription authorization are confirmed.
              </p>
            </div>
            <Button type="button" variant="outline" className="border-amber-300 bg-white" onClick={() => navigate("/org/upgrade")}>
              {enterpriseUpgradeOffer.status === "pending" ? "Review Enterprise checkout" : "Review Enterprise quote"}
            </Button>
          </div>
        )}
        {isBillingView || isUpgradeView ? (
          <>
            <div className="bg-white border rounded-2xl p-4 lg:p-5 space-y-4">
              {!isUpgradeView && <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold text-gray-800">{org.plan_name ?? "Subscription"}</h2>
                  <p className="mt-1 text-sm text-muted-foreground">{org.name}</p>
                  <p className="mt-2 text-sm text-muted-foreground">
                    {isFreePlan
                      ? "Free / Complimentary access"
                      : formattedPlanPrice
                      ? `${formattedPlanPrice} per organization / ${billingInterval}`
                      : "Plan pricing details are not available."}
                  </p>
                  {assignedPlanPriceBreakdown ? (
                    <p className="mt-1 text-xs text-muted-foreground">
                      Base {formatSubscriptionAmount(assignedPlanPriceBreakdown.taxableAmount, subscriptionCurrency)}
                      {assignedPlanPriceBreakdown.taxRateBps > 0
                        ? ` · GST ${assignedPlanPriceBreakdown.taxRateBps / 100}% ${formatSubscriptionAmount(assignedPlanPriceBreakdown.taxAmount, subscriptionCurrency)}`
                        : " · GST not applicable"}
                      {` · total recurring ${formatSubscriptionAmount(assignedPlanPriceBreakdown.grossAmount, subscriptionCurrency)}`}
                    </p>
                  ) : formattedTaxablePrice && Number(currentSubscription?.tax_rate_bps ?? 0) > 0 && (
                    <p className="mt-1 text-xs text-muted-foreground">Base {formattedTaxablePrice} · GST {Number(currentSubscription?.tax_rate_bps) / 100}% {formatBillingAmount(Math.round(Number(currentSubscription?.tax_amount) * (currentSubscription?.currency === "JPY" ? 1 : 100)), currentSubscription?.currency)} · total recurring {formattedPlanPrice}</p>
                  )}
                  {(billing?.subscription || hasFutureSubscriptionAccess) && (
                    <dl className="mt-4 grid gap-3 border-t pt-3 text-sm sm:grid-cols-2">
                      <div>
                        <dt className="text-xs text-muted-foreground">
                          {isTrialActive ? (isFreePlan ? "Plan started" : "Trial started") : "Subscription activated"}
                        </dt>
                        <dd className="mt-1 font-medium text-gray-900">
                          {subscriptionActivatedDate ?? (org.created_at ? formatInvoiceDate(new Date(org.created_at).getTime() / 1000) : "Activation date unavailable")}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-muted-foreground">
                          {scheduledPlanChange
                            ? `${scheduledPlanChange.plan_name} starts`
                            : cancelledSubscriptionWithAccess
                              ? "Access through"
                            : cancellationScheduledForFuture
                              ? "Access through"
                              : isTrialActive
                                ? (isFreePlan ? "Access through" : "Trial ends")
                              : isCustomOrFreePlan && hasFutureSubscriptionAccess
                                ? "Access through"
                              : isManualOverridePeriodActive
                                ? "Access through"
                              : subscriptionAccessHasEnded || cancellationPeriodHasEnded ? "Plan ended" : "Next renewal"}
                        </dt>
                        <dd className="mt-1 font-medium text-gray-900">
                          {scheduledPlanChange
                            ? formatInvoiceDate(scheduledPlanChange.effective_at)
                            : cancelledSubscriptionWithAccess
                              ? compactSubscriptionEndDate ?? "End of trial"
                            : cancellationScheduledForFuture
                            ? compactSubscriptionEndDate ?? nextRenewalDate ?? "End of current period"
                            : isTrialActive
                            ? compactSubscriptionEndDate ?? "End of trial"
                            : isCustomOrFreePlan && hasFutureSubscriptionAccess
                            ? compactSubscriptionEndDate ?? "Active"
                            : isManualOverridePeriodActive
                            ? compactSubscriptionEndDate ?? "Active"
                            : subscriptionAccessHasEnded || cancellationPeriodHasEnded
                              ? compactSubscriptionEndDate ?? "Expired"
                              : nextRenewalDate ?? "Razorpay has not provided a renewal date yet"}
                        </dd>
                      </div>
                    </dl>
                  )}
                </div>
                <Badge variant="outline" className={statusTone}>{statusLabel}</Badge>
              </div>}

              <div className={isUpgradeView ? "space-y-4" : "rounded-xl border bg-slate-50/70 p-4"}>
                {!isUpgradeView && <>
                <p className="text-sm font-medium text-gray-900">
                  {cancelledSubscriptionWithAccess
                    ? `Your ${org.plan_name ?? "current"} ${isTrialActive ? "trial" : "plan"} remains available through ${compactSubscriptionEndDate ?? "the end of the period"}.`
                    : cancellationScheduledForFuture
                    ? `Your plan is scheduled to end${compactSubscriptionEndDate ? ` on ${compactSubscriptionEndDate}` : " at the end of the current billing period"}.`
                    : subscriptionAccessHasEnded || cancellationPeriodHasEnded
                      ? isAssignedPrivateEnterprise
                        ? "Your assigned Enterprise package is ready. Authorize its subscription below to restore access."
                        : `Your plan ended${compactSubscriptionEndDate ? ` on ${compactSubscriptionEndDate}` : " at the end of the billing period"}. Choose a plan to restore access.`
                    : isCustomOrFreePlan && hasFutureSubscriptionAccess
                      ? `Your ${org.plan_name ?? "custom"} plan is active through ${compactSubscriptionEndDate ?? "the end of the period"}.`
                    : isManualOverridePeriodActive
                      ? `Your ${org.plan_name ?? "current"} plan is active through ${compactSubscriptionEndDate ?? "the end of the period"}.`
                    : isDirectTrialActive
                      ? `Your ${org.plan_name ?? "current"} ${isFreePlan ? "plan" : "trial"} is active through ${compactSubscriptionEndDate ?? "the end of the period"}.`
                    : trialAccessThrough
                      ? `Your plan remains available through ${trialAccessThrough}.`
                    : org.subscription_status
                      ? `Your subscription is ${statusLabel.toLowerCase()}${compactSubscriptionEndDate ? ` through ${compactSubscriptionEndDate}` : ""}.`
                      : "Your assigned package is ready. Authorize its Razorpay subscription to start recurring billing."}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {cancelledSubscriptionWithAccess && billing?.cancelled_scheduled_plan_change_requires_current_plan_reauthorization
                    ? `Your Basic trial stays available through ${compactSubscriptionEndDate ?? "the end of the trial"}, but its Razorpay authorization will not renew automatically. Authorize a plan before then if you want access to continue afterward.`
                    : cancellationScheduledForFuture
                    ? "Your team keeps access through the current period. No further renewal charge is scheduled."
                    : subscriptionAccessHasEnded || cancellationPeriodHasEnded
                      ? isAssignedPrivateEnterprise
                        ? "Your workspace stays limited to billing until Razorpay confirms the Enterprise subscription. Review the base price, GST, and recurring total above before continuing."
                        : org?.plan_name && canStartAssignedSubscription
                          ? `Your organization has been provisioned with the ${org.plan_name} plan. Activate your subscription below to complete setup and start using Visit MI.`
                          : "Your organization is limited to billing. Previous invoices and payment records remain available."
                    : isCustomOrFreePlan && hasFutureSubscriptionAccess
                      ? `You have full access to all features included in your ${org.plan_name ?? "custom"} plan. You can switch to a standard plan or upgrade anytime.`
                    : isManualOverridePeriodActive
                      ? `You have full access to all features included in your ${org.plan_name ?? "current"} plan. Activate recurring billing below or choose a different plan anytime.`
                    : isDirectTrialActive
                      ? `You have full access to all features included in your ${org.plan_name ?? "package"}. Upgrade to any paid plan to start your recurring subscription immediately.`
                    : upcomingBillingStartDate
                      ? `Your next billing cycle is scheduled to start on ${upcomingBillingStartDate}.`
                    : org.subscription_status
                      ? "Your plan renews through Razorpay according to its billing interval unless auto-renewal is cancelled."
                      : "You will review the billing amount and authorize the payment method with Razorpay. No charge is made by Visit MI before you confirm there."}
                </p>
                {scheduledPlanChange && (
                  <div className="mt-3 rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm text-blue-950">
                    <p className="font-semibold">
                      {isIntervalChange
                        ? `Switch to ${scheduledPlanChange.billing_interval === "year" ? "Annual" : "Monthly"} billing scheduled`
                        : `${scheduledPlanChange.plan_name} upgrade scheduled`}
                    </p>
                    <p className="mt-1 text-xs leading-relaxed">
                      Your current {currentSubscription?.plan_name ?? org.plan_name ?? "plan"} plan and limits stay in place through {formatDayBeforeInvoiceDate(scheduledPlanChange.effective_at)}. Starting {formatInvoiceDate(scheduledPlanChange.effective_at)}, your plan changes to {formatRecurringPriceDescription(
                        scheduledPlanChange.plan_name,
                        scheduledPlanChange.taxable_amount ?? scheduledPlanChange.plan_price,
                        scheduledPlanChange.tax_rate_bps ?? 0,
                        scheduledPlanChange.tax_amount ?? 0,
                        scheduledPlanChange.gross_amount ?? scheduledPlanChange.plan_price,
                        billing?.subscription?.currency ?? "INR",
                        scheduledPlanChange.billing_interval === "year" ? "year" : "month",
                      )}. No charge is due today.
                    </p>
                    {scheduledPlanChange.requires_current_plan_reauthorization && (
                      <p className="mt-2 text-xs leading-relaxed text-blue-900">
                        Canceling this change requires authorizing a replacement {scheduledPlanChange.source_plan_name ?? "current plan"} subscription. The current plan will remain active through this date. Its regular renewal starts then; Razorpay may ask for a temporary mandate verification.
                      </p>
                    )}
                    {scheduledPlanChange.can_cancel ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="mt-3 border-blue-300 bg-white"
                        disabled={isCancellingScheduledPlanChange || isRenewingSubscription}
                        onClick={() => void (scheduledPlanChange.requires_current_plan_reauthorization
                          ? handleRenewSubscription(scheduledPlanChange.id)
                          : handleCancelScheduledPlanChange())}
                      >
                        {isRenewingSubscription
                          ? "Opening Razorpay…"
                          : isCancellingScheduledPlanChange
                            ? "Cancelling change…"
                            : scheduledPlanChange.requires_current_plan_reauthorization
                              ? "Keep current plan & cancel upgrade"
                              : isIntervalChange ? "Cancel scheduled interval switch" : "Cancel scheduled upgrade"}
                      </Button>
                    ) : (
                      <p className="mt-3 text-xs leading-relaxed text-blue-900">
                        This change uses a replacement subscription. Contact Iravya support before its start date if you need to change it.
                      </p>
                    )}
                  </div>
                )}
                </>}
                {!isUpgradeView && user?.role === "admin" && isOwner && canStartAssignedSubscription && !scheduledPlanChange && (
                  <div className="mt-4 flex flex-wrap items-center gap-3">
                    {canActivateCurrentPlan && (
                      <Button
                        type="button"
                        className="bg-maroon text-white hover:bg-maroon-dark"
                        disabled={isStartingSubscription}
                        onClick={() => void handleStartSubscription(org.plan_id)}
                      >
                        {isStartingSubscription ? (
                          <><Loader2 className="mr-2 size-4 animate-spin" />Opening checkout…</>
                        ) : isDirectTrialActive ? (
                          isAssignedPrivatePlan && org.plan_razorpay_plan_id ? "Authorize recurring billing" : `Activate ${org.plan_name || "assigned"} plan`
                        ) : cancellationScheduledForFuture ? (
                      <>
                        <h3 className="font-semibold text-gray-900">Auto-renewal is cancelled</h3>
                        <p className="mt-2">
                          Your {org.plan_name ?? "current"} plan remains active through {compactSubscriptionEndDate ?? "the end of the current billing period"}. Renew your plan in Billing to restore automatic renewal before making plan changes, or choose a new plan after your current period ends.
                        </p>
                        <Button className="mt-3" size="sm" variant="outline" onClick={() => navigate("/org/settings?section=billing")}>
                          View Billing details
                        </Button>
                      </>
                    ) : isAssignedPrivateEnterprise ? (
                          "Authorize Enterprise subscription"
                        ) : (
                          `Activate ${org.plan_name || "Assigned"} subscription`
                        )}
                      </Button>
                    )}
                    <Button
                      type="button"
                      variant={canActivateCurrentPlan ? "outline" : "default"}
                      className={canActivateCurrentPlan ? "border-slate-300" : "bg-maroon text-white hover:bg-maroon-dark"}
                      onClick={() => navigate("/org/upgrade")}
                    >
                      {org?.plan_id ? "Choose a different plan" : "Choose a plan"}
                    </Button>
                  </div>
                )}
                {isUpgradeView && user?.role === "admin" && isOwner && canStartAssignedSubscription && !scheduledPlanChange && (
                  <div className="mt-4 space-y-4 rounded-xl border border-slate-200 bg-white p-3 sm:p-4">
                    <div>
                      <h3 className="text-sm font-semibold text-gray-900">Choose a plan</h3>
                      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                        Compare plan limits and features, then choose monthly or annual billing. Listed plan prices are base prices and exclude GST; the recurring total before payment shows GST separately.
                      </p>
                    </div>
                    {isPlansLoading ? (
                      <p className="text-sm text-muted-foreground">Loading available plans…</p>
                    ) : availablePlans.length > 0 ? (
                      <>
                      <div className="inline-flex w-fit rounded-lg border bg-white p-1" aria-label="Billing interval">
                        {(["month", "year"] as const).map((interval) => (
                          <button
                            key={interval}
                            type="button"
                            aria-pressed={billingIntervalChoice === interval}
                            onClick={() => {
                              const selectedType = availablePlans.find((plan) => plan.id === selectedPlanId)?.type;
                              const matchingPlan = availablePlans.find((plan) => plan.billing_interval === interval && plan.type === selectedType);
                              setBillingIntervalChoice(interval);
                              if (matchingPlan) setSelectedPlanId(matchingPlan.id);
                            }}
                            className={`rounded-md px-3 py-1.5 text-xs font-medium ${billingIntervalChoice === interval ? "bg-maroon text-white" : "text-gray-700 hover:bg-gray-50"}`}
                          >
                            {interval === "month" ? "Monthly" : "Yearly"}
                          </button>
                        ))}
                      </div>
                      <div className="grid items-stretch gap-3 lg:grid-cols-3">
                        {availablePlansForInterval.map((plan) => {
                          const isSelected = selectedPlanId === plan.id;
                          const isQuotePlan = Boolean(plan.requires_quote);
                          const displayCurrency = billing?.subscription?.currency ?? "INR";
                          const displayPrice = isQuotePlan
                            ? plan.price
                            : Number(plan.currency_prices?.[displayCurrency] ?? (displayCurrency === "INR" ? plan.price : Number.NaN));
                          const planFeatures = PLAN_FEATURE_OPTIONS.filter((feature) =>
                            enabledFeatureKeys(plan.features).has(feature.key),
                          );
                          const planLimits = [
                            {
                              label: "Users",
                              value: plan.no_of_users == null
                                ? "Unlimited"
                                : `Up to ${formatLimit(plan.no_of_users)}`,
                              Icon: Users,
                            },
                            {
                              label: "Super admins",
                              value: plan.no_of_admins == null
                                ? "Unlimited"
                                : formatLimit(plan.no_of_admins),
                              Icon: ShieldCheck,
                            },
                            {
                              label: plan.billing_interval === "year" || plan.type.toLowerCase() === "enterprise" ? "Visitors / year" : "Visitors / month",
                              value: plan.no_of_visitors == null ? "Unlimited" : `Up to ${formatLimit(plan.no_of_visitors)}`,
                              Icon: ClipboardList,
                            },
                            {
                              label: "Storage",
                              value: plan.storage_gb == null ? "Custom" : formatStorage(plan.storage_gb),
                              Icon: HardDrive,
                            },
                          ];
                          return (
                            <article
                              key={plan.id}
                              className={`flex h-full flex-col rounded-xl border p-3 transition ${isSelected ? "border-maroon bg-maroon/5 shadow-sm ring-1 ring-maroon/20" : "border-border bg-white hover:border-maroon/40"}`}
                            >
                              <button
                                type="button"
                                aria-pressed={isSelected}
                                onClick={() => setSelectedPlanId(plan.id)}
                                disabled={isStartingSubscription || isChangingPlan}
                                className="flex flex-1 flex-col text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-maroon focus-visible:ring-offset-2"
                              >
                                <span className="flex w-full items-start justify-between gap-2">
                                  <span>
                                    <span className="block text-sm font-semibold text-gray-900">{plan.name}</span>
                                    <span className="mt-1 block min-h-8 text-[11px] leading-4 text-muted-foreground">{plan.description}</span>
                                  </span>
                                  <span className={`flex size-5 shrink-0 items-center justify-center rounded-full border ${isSelected ? "border-maroon bg-maroon text-white" : "border-slate-300 bg-white text-transparent"}`}>
                                    <Check className="size-3" strokeWidth={3} aria-hidden="true" />
                                  </span>
                                </span>
                                <span className="mt-3 flex flex-wrap items-baseline gap-x-1 border-b pb-2">
                                  <span className="text-lg font-bold tracking-tight text-maroon">
                                    {formatBillingAmount(displayPrice * (displayCurrency === "JPY" ? 1 : 100), displayCurrency)}+
                                  </span>
                                  <span className="text-[11px] text-muted-foreground">/ organization / {plan.billing_interval === "year" ? "year" : "month"}</span>
                                  {!isQuotePlan && <span className="w-full text-[10px] text-muted-foreground">Base price · excludes GST</span>}
                                  {displayCurrency === "INR" && plan.list_price != null && plan.list_price > plan.price && (
                                    <span className="w-full text-[10px] text-muted-foreground"><span className="line-through">{formatBillingAmount(plan.list_price * 100)}</span> regular price per interval</span>
                                  )}
                                </span>
                                <span className="mt-2 grid w-full grid-cols-2 gap-1.5">
                                  {planLimits.map(({ label, value, Icon }) => (
                                    <span key={label} className="min-h-11 rounded-md bg-muted/50 px-2 py-1.5">
                                      <span className="flex items-center gap-1 text-[9px] font-medium leading-3 text-muted-foreground"><Icon className="size-2.5 shrink-0 text-maroon" aria-hidden="true" />{label}</span>
                                      <span className="mt-0.5 block text-[11px] font-semibold leading-4 text-gray-900">{value}</span>
                                    </span>
                                  ))}
                                </span>
                                <span className="mt-3 block w-full border-t pt-2">
                                  <span className="mb-1.5 block text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Included features</span>
                                  <span className="grid w-full grid-cols-2 gap-x-1.5 gap-y-1">
                                    {planFeatures.map((feature) => (
                                      <span key={feature.key} className="flex items-start gap-1 text-[10px] leading-3.5 text-gray-800">
                                        <Check className="mt-0.5 size-2.5 shrink-0 text-green-600" strokeWidth={2.5} aria-hidden="true" />{feature.label}
                                      </span>
                                    ))}
                                    {planFeatures.length === 0 && <span className="text-[10px] text-muted-foreground">No included features listed</span>}
                                  </span>
                                </span>
                              </button>
                              {isQuotePlan ? (
                                <Button
                                  type="button"
                                  variant={isSelected ? "default" : "outline"}
                                  className={`mt-3 h-9 w-full text-xs ${isSelected ? "bg-maroon text-white hover:bg-maroon-dark" : ""}`}
                                  onClick={() => {
                                    setSelectedPlanId(plan.id);
                                    setEnterpriseQuoteOpen(true);
                                  }}
                                >Request Enterprise quote</Button>
                              ) : (
                                <Button
                                  type="button"
                                  className="mt-3 h-9 w-full bg-maroon text-xs text-white hover:bg-maroon-dark"
                                  disabled={isStartingSubscription || isPlansLoading}
                                  onClick={() => {
                                    setSelectedPlanId(plan.id);
                                    void handleStartSubscription(plan.id);
                                  }}
                                >
                                  {isStartingSubscription && selectedPlanId === plan.id ? <><Loader2 className="mr-2 size-3.5 animate-spin" />Opening checkout…</> : `${subscriptionMatchesOrgPlan && billing?.subscription ? "Restart" : "Choose"} ${plan.name}`}
                                </Button>
                              )}
                            </article>
                          );
                        })}
                      </div>
                      {!availablePlansForInterval.length && (
                        <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                          No {billingIntervalChoice === "year" ? "annual" : "monthly"} plans are available. Please contact Iravya.
                        </p>
                      )}
                      </>
                    ) : (
                      <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">No subscription plans are available. Please contact Iravya for assistance.</div>
                    )}
                    {isPlansError ? (
                      <p role="alert" className="text-xs text-amber-800">Could not load subscription plans. Refresh Billing and try again.</p>
                    ) : null}
                  </div>
                )}
                {!isUpgradeView && user?.role === "admin" && isOwner && canCancelAutoRenewal && (
                  <Button className="mt-3" variant="outline" size="sm" onClick={() => setCancelDialogOpen(true)}>
                    Cancel auto-renewal
                  </Button>
                )}
                {!isUpgradeView && user?.role === "admin" && isOwner && canRenewScheduledSubscription && !billing?.scheduled_plan_change && (
                  <Button className="mt-3" size="sm" disabled={isRenewingSubscription} onClick={() => setRenewDialogOpen(true)}>
                    Renew plan
                  </Button>
                )}
                {!isUpgradeView && user?.role === "admin" && isOwner && canUpgradeActiveSubscription && !scheduledPlanChange && (
                  <div className="mt-4 flex flex-wrap gap-2.5">
                    <Button
                      type="button"
                      className="bg-maroon text-white hover:bg-maroon-dark"
                      onClick={() => onUpgradeClick ? onUpgradeClick() : navigate("/org/upgrade")}
                    >
                      Compare plans & upgrade
                    </Button>
                    {currentIntervalPlans.length > 1 && (
                      <Button
                        type="button"
                        variant="outline"
                        className="border-slate-300 bg-white text-gray-800 hover:border-maroon/50"
                        onClick={() => {
                          const otherPlan = currentIntervalPlans.find((p) => p.billing_interval !== billing?.subscription?.billing_interval);
                          if (otherPlan) {
                            setSelectedCurrentPlanId(otherPlan.id);
                          }
                          if (onUpgradeClick) {
                            onUpgradeClick();
                          } else {
                            navigate("/org/upgrade");
                          }
                        }}
                      >
                        Switch to {billing?.subscription?.billing_interval === "year" ? "Monthly" : "Annual"} billing
                      </Button>
                    )}
                  </div>
                )}
                {isUpgradeView && user?.role === "admin" && canUpgradeActiveSubscription && !scheduledPlanChange && (
                  <section className="mt-4 space-y-5" aria-labelledby="plan-comparison-heading">
                    <div>
                      <h3 id="plan-comparison-heading" className="text-base font-semibold text-gray-900">Compare plans & upgrade</h3>
                      <p className="mt-1 max-w-3xl text-sm leading-5 text-muted-foreground">
                        Review the limits and features before changing. Choose whether your new package starts after checkout or when your current billing period ends.
                      </p>
                    </div>
                    <div className="grid items-stretch gap-4 lg:grid-cols-2 xl:grid-cols-3">
                      <article className={`flex h-full flex-col rounded-xl border p-4 sm:p-5 ${isCurrentPlanDifferentInterval ? "border-maroon/40 bg-white shadow-sm ring-1 ring-maroon/10" : "border-slate-200 bg-slate-50/70"}`}>
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h4 className="text-sm font-semibold text-gray-900">{isCurrentPlanDifferentInterval ? selectedCurrentPlan.name : (org.plan_name ?? currentPlan?.name ?? "Current plan")}</h4>
                            <p className="mt-1 text-xs text-muted-foreground">{isCurrentPlanDifferentInterval ? `Switch to ${selectedCurrentPlan.billing_interval === "year" ? "annual" : "monthly"} billing` : "Your current package"}</p>
                          </div>
                          {isCurrentPlanDifferentInterval ? (
                            <Badge className="shrink-0 bg-maroon text-white">Change interval</Badge>
                          ) : (
                            <Badge variant="outline" className="shrink-0 border-slate-300 bg-white text-slate-700">Current</Badge>
                          )}
                        </div>
                        <div className="mt-3 flex flex-wrap items-baseline gap-x-1 border-b pb-2">
                          {selectedCurrentPlan && selectedCurrentPrice ? (
                            <>
                              <span className={isCurrentPlanDifferentInterval ? "text-lg font-bold text-maroon" : "text-base font-bold text-gray-900"}>
                                {formatSubscriptionAmount(selectedCurrentPrice.grossAmount, subscriptionCurrency)}
                              </span>
                              <span className="ml-1 text-xs font-normal text-muted-foreground">
                                / organization / {selectedCurrentPlan.billing_interval === "year" ? "year" : "month"}
                              </span>
                              <span className="w-full text-xs text-muted-foreground">
                                Base {formatSubscriptionAmount(selectedCurrentPrice.taxableAmount, subscriptionCurrency)}
                                {selectedCurrentPrice.taxRateBps > 0
                                  ? ` · GST ${selectedCurrentPrice.taxRateBps / 100}% ${formatSubscriptionAmount(selectedCurrentPrice.taxAmount, subscriptionCurrency)}`
                                  : " · GST not applicable for this billing country"}
                                {" · total recurring"}
                              </span>
                            </>
                          ) : (
                            <>
                              <span className="text-base font-bold text-gray-900">{formattedPlanPrice ?? "Price unavailable"}</span>
                              <span className="ml-1 text-xs font-normal text-muted-foreground">/ organization / {billingInterval}</span>
                              {formattedTaxablePrice && Number.isFinite(Number(currentSubscription?.tax_rate_bps)) && (
                                <span className="w-full text-xs text-muted-foreground">
                                  Base {formattedTaxablePrice}
                                  {Number(currentSubscription?.tax_rate_bps) > 0
                                    ? ` · GST ${Number(currentSubscription?.tax_rate_bps) / 100}% ${formatBillingAmount(Math.round(Number(currentSubscription?.tax_amount ?? 0) * (currentSubscription?.currency === "JPY" ? 1 : 100)), currentSubscription?.currency)}`
                                    : " · GST not applicable"}
                                  {" · total recurring"}
                                </span>
                              )}
                            </>
                          )}
                        </div>
                        {currentIntervalPlans.length > 1 && (
                          <div className="mt-2 flex gap-1.5" aria-label={`Choose ${org.plan_name ?? currentPlan?.name ?? "Current"} billing interval`}>
                            {currentIntervalPlans.map((plan) => {
                              const planPriceBreakdown = subscriptionTaxBreakdown(
                                Number(plan.currency_prices?.[subscriptionCurrency] ?? (subscriptionCurrency === "INR" ? plan.price : Number.NaN)),
                                subscriptionCurrency,
                                org.country,
                              );
                              const isSelected = plan.id === (selectedCurrentPlan?.id ?? currentPlan?.id);
                              return (
                                <button
                                  key={plan.id}
                                  type="button"
                                  onClick={() => setSelectedCurrentPlanId(plan.id)}
                                  disabled={isChangingPlan}
                                  aria-pressed={isSelected}
                                  className={`rounded-md border px-3 py-2 text-xs font-medium ${isSelected ? "border-maroon bg-rose-50 text-maroon" : "border-slate-200 text-gray-700 hover:border-maroon/50"}`}
                                >
                                  {plan.billing_interval === "year" ? "Annual" : "Monthly"} · {formatSubscriptionAmount(
                                    planPriceBreakdown.grossAmount,
                                    subscriptionCurrency,
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        )}
                        <dl className="mt-3 grid grid-cols-2 gap-2">
                          {[
                            ["Users", usersLimit == null ? "Unlimited" : `Up to ${formatLimit(usersLimit)}`],
                            ["Super admins", adminsLimit == null ? "Unlimited" : formatLimit(adminsLimit)],
                            [selectedCurrentPlan?.billing_interval === "year" ? "Visitors / year" : "Visitors / month", visitorsLimit == null ? "Unlimited" : `Up to ${formatLimit(visitorsLimit)}`],
                            ["Storage", formatStorage(storageLimitGb)],
                          ].map(([label, value]) => (
                            <div key={label} className="rounded-md bg-white px-3 py-2">
                              <dt className="text-xs leading-4 text-muted-foreground">{label}</dt>
                              <dd className="mt-1 text-sm font-semibold leading-5 text-gray-900">{value}</dd>
                            </div>
                          ))}
                        </dl>
                        <div className="mt-3 border-t pt-2">
                          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Included features</p>
                          <ul className="grid grid-cols-2 gap-x-3 gap-y-2">
                            {includedFeatures.map((feature) => (
                              <li key={feature.key} className="flex items-start gap-1.5 text-xs leading-5 text-gray-800">
                                <Check className="mt-1 size-3.5 shrink-0 text-green-600" strokeWidth={2.5} aria-hidden="true" />{feature.label}
                              </li>
                            ))}
                            {includedFeatures.length === 0 && <li className="col-span-2 text-xs text-muted-foreground">No features listed</li>}
                          </ul>
                        </div>
                        {isCurrentPlanDifferentInterval && (
                          <section className="mt-4 space-y-3 border-t pt-4" aria-labelledby="current-interval-heading">
                            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                              <p className="text-xs font-semibold text-gray-900">Takes effect at renewal</p>
                              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                                {authenticatedTrialStartAt
                                  ? `Your trial remains free through ${compactSubscriptionEndDate ?? "the end of the trial"}. The ${selectedCurrentPlan.billing_interval === "year" ? "annual" : "monthly"} charge of ${selectedCurrentPrice ? formatSubscriptionAmount(selectedCurrentPrice.grossAmount, subscriptionCurrency) : "the displayed total"} starts when the trial ends on ${renewalStartDate}.`
                                  : `Keep your current ${billingInterval} interval through ${renewalStartDate ?? "the current period end"}. Recurring ${selectedCurrentPlan.billing_interval === "year" ? "annual" : "monthly"} billing of ${selectedCurrentPrice ? formatSubscriptionAmount(selectedCurrentPrice.grossAmount, subscriptionCurrency) : "the displayed total"} begins at renewal.`}
                              </p>
                            </div>
                            <Button
                              className="h-10 w-full bg-maroon text-sm font-semibold text-white shadow-sm hover:bg-maroon-dark"
                              disabled={isChangingPlan || isPlansLoading}
                              onClick={() => void handleStartPlanUpgrade(selectedCurrentPlan.id, false, "renewal")}
                            >
                              {isChangingPlan && changingPlanId === selectedCurrentPlan.id && <Loader2 className="mr-2 size-4 animate-spin" />}
                              {isChangingPlan && changingPlanId === selectedCurrentPlan.id
                                ? "Preparing secure checkout…"
                                : `Switch to ${selectedCurrentPlan.name} ${selectedCurrentPlan.billing_interval === "year" ? "Annual" : "Monthly"}`}
                            </Button>
                          </section>
                        )}
                      </article>

                      {currentPlanTier === 1 && selectedUpgradePlan && (
                        <article className="flex h-full flex-col rounded-xl border border-maroon/40 bg-white p-4 shadow-sm ring-1 ring-maroon/10 sm:p-5">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <h4 className="text-sm font-semibold text-gray-900">{selectedUpgradePlan.name}</h4>
                              <p className="mt-1 text-xs text-muted-foreground">More capacity for a growing team</p>
                            </div>
                            <Badge className="shrink-0 bg-maroon text-white">Upgrade</Badge>
                          </div>
                          <div className="mt-3 flex flex-wrap items-baseline gap-x-1 border-b pb-2">
                            <span className="text-lg font-bold text-maroon">{selectedUpgradePrice ? formatSubscriptionAmount(selectedUpgradePrice.grossAmount, subscriptionCurrency) : "Price unavailable"}</span>
                            <span className="text-xs text-muted-foreground">/ organization / {selectedUpgradePlan.billing_interval === "year" ? "year" : "month"}</span>
                            {selectedUpgradePrice && (
                              <span className="w-full text-xs text-muted-foreground">
                                Base {formatSubscriptionAmount(selectedUpgradePrice.taxableAmount, subscriptionCurrency)}
                                {selectedUpgradePrice.taxRateBps > 0
                                  ? ` · GST ${selectedUpgradePrice.taxRateBps / 100}% ${formatSubscriptionAmount(selectedUpgradePrice.taxAmount, subscriptionCurrency)}`
                                  : " · GST not applicable for this billing country"}
                                {" · total recurring"}
                              </span>
                            )}
                          </div>
                          {upgradeIntervalPlans.length > 1 && (
                            <div className="mt-2 flex gap-1.5" aria-label="Choose Business billing interval">
                              {upgradeIntervalPlans.map((plan) => (
                                <button
                                  key={plan.id}
                                  type="button"
                                  onClick={() => {
                                    setSelectedPlanId(plan.id);
                                  }}
                                  disabled={isChangingPlan}
                                  aria-pressed={plan.id === selectedUpgradePlan.id}
                                  className={`rounded-md border px-3 py-2 text-xs font-medium ${plan.id === selectedUpgradePlan.id ? "border-maroon bg-rose-50 text-maroon" : "border-slate-200 text-gray-700 hover:border-maroon/50"}`}
                                >
                                  {plan.billing_interval === "year" ? "Annual" : "Monthly"} · {formatSubscriptionAmount(
                                    subscriptionTaxBreakdown(
                                      Number(plan.currency_prices?.[subscriptionCurrency] ?? (subscriptionCurrency === "INR" ? plan.price : Number.NaN)),
                                      subscriptionCurrency,
                                      org.country,
                                    ).grossAmount,
                                    subscriptionCurrency,
                                  )}
                                </button>
                              ))}
                            </div>
                          )}
                          <dl className="mt-3 grid grid-cols-2 gap-2">
                            {[
                              ["Users", selectedUpgradePlan.no_of_users == null ? "Customised" : `Up to ${formatLimit(selectedUpgradePlan.no_of_users)}`],
                              ["Super admins", selectedUpgradePlan.no_of_admins == null ? "Customized" : formatLimit(selectedUpgradePlan.no_of_admins)],
                              [selectedUpgradePlan.billing_interval === "year" || selectedUpgradePlan.type.toLowerCase() === "enterprise" ? "Visitors / year" : "Visitors / month", selectedUpgradePlan.no_of_visitors == null ? "Unlimited" : `Up to ${formatLimit(selectedUpgradePlan.no_of_visitors)}`],
                              ["Storage", selectedUpgradePlan.storage_gb == null ? "Customised secure storage" : formatStorage(selectedUpgradePlan.storage_gb)],
                            ].map(([label, value]) => (
                              <div key={label} className="rounded-md bg-slate-50 px-3 py-2">
                                <dt className="text-xs leading-4 text-muted-foreground">{label}</dt>
                                <dd className="mt-1 text-sm font-semibold leading-5 text-gray-900">{value}</dd>
                              </div>
                            ))}
                          </dl>
                          <div className="mt-3 border-t pt-3">
                            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Included features</p>
                            <ul className="grid grid-cols-2 gap-x-3 gap-y-2">
                              {PLAN_FEATURE_OPTIONS.filter((feature) => enabledFeatureKeys(selectedUpgradePlan.features).has(feature.key)).map((feature) => (
                                <li key={feature.key} className="flex items-start gap-1.5 text-xs leading-5 text-gray-800">
                                  <Check className="mt-1 size-3.5 shrink-0 text-green-600" strokeWidth={2.5} aria-hidden="true" />{feature.label}
                                </li>
                              ))}
                            </ul>
                          </div>
                          <section className="mt-4 space-y-3 border-t pt-4" aria-labelledby="upgrade-timing-heading">
                            <div>
                              <h5 id="upgrade-timing-heading" className="text-sm font-semibold text-gray-900">When should {selectedUpgradePlan.name} begin?</h5>
                              <p className="mt-1 text-xs leading-4 text-muted-foreground">Choose when the new plan’s limits and features should take effect.</p>
                            </div>
                            <fieldset className="space-y-2">
                              <legend className="sr-only">When should the upgrade start?</legend>
                              <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-slate-200 bg-white p-3 hover:border-slate-300 has-[:checked]:border-maroon has-[:checked]:bg-rose-50">
                                <input type="radio" name="upgrade-mode" value="now" checked={upgradeMode === "now"} onChange={() => setUpgradeMode("now")} disabled={isChangingPlan} className="mt-1 accent-[#800d3d]" />
                                <span>
                                  <span className="block text-sm font-semibold text-gray-900">Upgrade now</span>
                                  <span className="mt-1 block text-xs leading-4 text-muted-foreground">{authenticatedTrialStartAt ? "Your Basic trial stays free. Business limits start after authorization; today’s prorated charge covers the remaining trial days, and regular Business billing starts when the trial ends." : "When Razorpay allows your existing card subscription to be updated, Visit MI applies the prorated adjustment without a new authorization checkout. If the payment method or card type is not eligible, your current plan stays active and Visit MI will explain whether a replacement subscription is required."}</span>
                                </span>
                              </label>
                              <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-slate-200 bg-white p-3 hover:border-slate-300 has-[:checked]:border-maroon has-[:checked]:bg-rose-50">
                                <input type="radio" name="upgrade-mode" value="renewal" checked={upgradeMode === "renewal"} onChange={() => setUpgradeMode("renewal")} disabled={isChangingPlan} className="mt-1 accent-[#800d3d]" />
                                <span>
                                  <span className="block text-sm font-semibold text-gray-900">At renewal</span>
                                  <span className="mt-1 block text-xs leading-4 text-muted-foreground">Keep today’s limits and features through {authenticatedTrialStartAt ? formatInvoiceDate(authenticatedTrialStartAt - 24 * 60 * 60) : compactSubscriptionEndDate ?? "the current period end"}. When Razorpay supports an in-place scheduled change for your payment method, Visit MI schedules it on the existing subscription. Otherwise, a replacement subscription may require a new authorization.</span>
                                </span>
                              </label>
                            </fieldset>
                            {!selectedUpgradeIntervalMatches && upgradeMode === "now" && <p className="text-xs leading-4 text-amber-800">{authenticatedTrialStartAt ? `The prorated charge covers the remaining ${org?.plan_name ?? "current"} trial days. Regular billing starts when the trial ends.` : `Your new ${selectedUpgradePlan.billing_interval === "year" ? "annual" : "monthly"} recurring cycle begins at renewal. The amount due now is prorated using the new plan’s billing interval.`}</p>}
                            {upgradeMode === "now" && trialUpgradeQuote && (
                              <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-950">
                                <p className="font-semibold">Business charge today</p>
                                <dl className="mt-2 space-y-1.5">
                                  <div className="flex justify-between gap-3"><dt>Business plan base</dt><dd className="font-medium">{formatBillingAmount(trialUpgradeQuote.baseMinor, trialUpgradeQuote.currency)}</dd></div>
                                  {trialUpgradeQuote.taxRateBps > 0 && <div className="flex justify-between gap-3"><dt>{trialUpgradeQuote.currency === "INR" ? `GST (${trialUpgradeQuote.taxRateBps / 100}%)` : `Tax (${trialUpgradeQuote.taxRateBps / 100}%)`}</dt><dd className="font-medium">{formatBillingAmount(trialUpgradeQuote.taxMinor, trialUpgradeQuote.currency)}</dd></div>}
                                  <div className="flex justify-between gap-3 border-t border-amber-200 pt-1.5"><dt className="font-semibold">Total due now</dt><dd className="font-semibold">{formatBillingAmount(trialUpgradeQuote.totalMinor, trialUpgradeQuote.currency)}</dd></div>
                                </dl>
                                <p className="mt-2">Your {org?.plan_name ?? "current"} trial days remain free. Today’s prorated Business charge covers the remaining {trialUpgradeQuote.remainingDays} {org?.plan_name ?? "trial"} days. Regular {selectedUpgradePlan.billing_interval === "year" ? "annual" : "monthly"} billing of {formatSubscriptionAmount(trialUpgradeQuote.recurringAmount, trialUpgradeQuote.currency)} starts when the trial ends on {formatInvoiceDate(trialUpgradeQuote.startsAt)}.</p>
                              </div>
                            )}
                            {upgradeMode === "now" && paidUpgradeQuote && (
                              <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-3 text-xs text-emerald-950">
                                <p className="font-semibold">Business charge today (Prorated difference)</p>
                                <dl className="mt-2 space-y-1.5">
                                  <div className="flex justify-between gap-3"><dt>Business plan base</dt><dd className="font-medium">{formatBillingAmount(paidUpgradeQuote.baseMinor, paidUpgradeQuote.currency)}</dd></div>
                                  {paidUpgradeQuote.taxRateBps > 0 && <div className="flex justify-between gap-3"><dt>{paidUpgradeQuote.currency === "INR" ? `GST (${paidUpgradeQuote.taxRateBps / 100}%)` : `Tax (${paidUpgradeQuote.taxRateBps / 100}%)`}</dt><dd className="font-medium">{formatBillingAmount(paidUpgradeQuote.taxMinor, paidUpgradeQuote.currency)}</dd></div>}
                                  <div className="flex justify-between gap-3 border-t border-emerald-200 pt-1.5"><dt className="font-semibold">Total due now</dt><dd className="font-semibold text-emerald-900">{formatBillingAmount(paidUpgradeQuote.totalMinor, paidUpgradeQuote.currency)}</dd></div>
                                </dl>
                                <p className="mt-2 text-emerald-800">Your paid {billing?.subscription?.plan_name ?? "current"} plan payment is credited for the remaining {paidUpgradeQuote.remainingDays} days. You only pay the difference today. Regular {selectedUpgradePlan.billing_interval === "year" ? "annual" : "monthly"} Business billing of {formatSubscriptionAmount(paidUpgradeQuote.recurringAmount, paidUpgradeQuote.currency)} starts on {formatInvoiceDate(paidUpgradeQuote.startsAt)}.</p>
                              </div>
                            )}
                            {upgradeMode === "now" && selectedUpgradeIntervalMatches && !paidUpgradeQuote && (
                              <p className="rounded-md bg-slate-50 px-3 py-2 text-xs leading-4 text-gray-700">{authenticatedTrialStartAt ? "One Razorpay checkout collects the prorated amount for the remaining Basic trial days and authorizes recurring billing. Business limits take effect after authorization; regular billing at your selected interval begins when the trial ends. Any mandate verification amount is shown separately by Razorpay." : "A successful update uses your existing card mandate without another ₹5 authorization checkout. If Razorpay rejects an in-place update, your current plan stays active."}</p>
                            )}
                            {upgradeMode === "renewal" && (
                              <p className="rounded-md bg-slate-50 px-3 py-2 text-xs leading-4 text-gray-700">No Business plan charge is collected today. {subscriptionCurrency === "INR" ? "Razorpay may collect a temporary ₹5 mandate-verification amount and automatically refund it." : "Razorpay may collect a temporary mandate-verification amount and refund it."} The {selectedUpgradePlan.billing_interval === "year" ? "annual" : "monthly"} Business charge of {selectedUpgradePrice ? formatSubscriptionAmount(selectedUpgradePrice.grossAmount, subscriptionCurrency) : "the displayed recurring total"} begins on {authenticatedTrialStartAt ? formatInvoiceDate(authenticatedTrialStartAt) : compactSubscriptionEndDate ?? "your renewal date"}.</p>
                            )}
                            <Button
                              className="h-10 w-full bg-maroon text-sm text-white hover:bg-maroon-dark"
                              disabled={isChangingPlan || isPlansLoading}
                              onClick={() => void handleStartPlanUpgrade(selectedUpgradePlan.id, false, upgradeMode)}
                            >
                              {isChangingPlan && changingPlanId === selectedUpgradePlan.id && <Loader2 className="mr-2 size-4 animate-spin" />}
                              {isChangingPlan && changingPlanId === selectedUpgradePlan.id ? "Preparing secure checkout…" : "Continue with " + selectedUpgradePlan.name}
                            </Button>
                          </section>
                        </article>
                      )}

                      {currentPlanTier === 3 ? (
                        <article className="flex h-full flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
                          <div>
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <h4 className="text-sm font-semibold text-gray-900">Enterprise Package</h4>
                                <p className="mt-1 text-xs text-muted-foreground">Your highest-tier package is active</p>
                              </div>
                              <Badge className="shrink-0 bg-maroon text-white">Active Plan</Badge>
                            </div>
                            <p className="mt-4 text-sm leading-relaxed text-gray-700">
                              Your organization is currently on our highest plan. You have full access to all features, unlimited capacity, and maximum performance.
                            </p>
                            <div className="mt-4 border-t pt-3">
                              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Everything Included</p>
                              <ul className="grid grid-cols-2 gap-x-3 gap-y-2">
                                {PLAN_FEATURE_OPTIONS.filter((feature) => feature.key !== "basic_visitor_reports").map((feature) => (
                                  <li key={feature.key} className="flex items-start gap-1.5 text-xs leading-5 text-gray-800">
                                    <Check className="mt-1 size-3.5 shrink-0 text-green-600" strokeWidth={2.5} aria-hidden="true" />{feature.label}
                                  </li>
                                ))}
                                <li className="flex items-start gap-1.5 text-xs leading-5 text-gray-800">
                                  <Check className="mt-1 size-3.5 shrink-0 text-green-600" strokeWidth={2.5} aria-hidden="true" />Customized secure storage
                                </li>
                              </ul>
                            </div>
                          </div>
                          <div className="mt-6 border-t pt-4">
                            <Button variant="outline" className="w-full text-xs" onClick={() => navigate("/org/settings?section=billing")}>
                              View Billing & Invoices
                            </Button>
                          </div>
                        </article>
                      ) : enterpriseUpgradeOffer ? (
                        <article className="flex h-full flex-col rounded-xl border border-amber-200 bg-amber-50/40 p-4 sm:p-5">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <h4 className="text-sm font-semibold text-gray-900">{enterpriseUpgradeOffer.plan_name}</h4>
                              <p className="mt-1 text-[11px] text-muted-foreground">Approved custom package</p>
                            </div>
                            <Badge variant="outline" className="shrink-0 border-amber-300 bg-white text-amber-800">{enterpriseUpgradeOffer.status === "pending" ? "Checkout pending" : "Quote ready"}</Badge>
                          </div>
                          <div className="mt-3 border-b pb-3">
                            <p className="text-lg font-bold text-maroon">
                              {enterpriseUpgradePrice ? `${formatSubscriptionAmount(enterpriseUpgradePrice.grossAmount, enterpriseUpgradeOffer.currency)} / organization / ${enterpriseUpgradeOffer.billing_interval === "year" ? "year" : "month"}` : "Custom pricing"}
                            </p>
                            {enterpriseUpgradePrice && (
                              <p className="mt-1 text-xs text-muted-foreground">
                                Base {formatSubscriptionAmount(enterpriseUpgradePrice.taxableAmount, enterpriseUpgradeOffer.currency)}
                                {enterpriseUpgradePrice.taxRateBps > 0
                                  ? ` · GST ${enterpriseUpgradePrice.taxRateBps / 100}% ${formatSubscriptionAmount(enterpriseUpgradePrice.taxAmount, enterpriseUpgradeOffer.currency)}`
                                  : " · GST not applicable"}
                                {` · total recurring ${formatSubscriptionAmount(enterpriseUpgradePrice.grossAmount, enterpriseUpgradeOffer.currency)}`}
                              </p>
                            )}
                          </div>
                          <dl className="mt-3 grid grid-cols-2 gap-2">
                            {[
                              ["Users", enterpriseUpgradeOffer.users == null ? "Unlimited" : `Up to ${formatLimit(enterpriseUpgradeOffer.users)}`],
                              ["Super admins", enterpriseUpgradeOffer.admins == null ? "Unlimited" : formatLimit(enterpriseUpgradeOffer.admins)],
                              ["Visitors / month", enterpriseUpgradeOffer.visitors == null ? "Unlimited" : `Up to ${formatLimit(enterpriseUpgradeOffer.visitors)}`],
                              ["Storage", enterpriseUpgradeOffer.storage_gb == null ? "Custom" : formatStorage(enterpriseUpgradeOffer.storage_gb)],
                            ].map(([label, value]) => (
                              <div key={label} className="rounded-md bg-white px-3 py-2">
                                <dt className="text-xs leading-4 text-muted-foreground">{label}</dt>
                                <dd className="mt-1 text-sm font-semibold leading-5 text-gray-900">{value}</dd>
                              </div>
                            ))}
                          </dl>
                          <div className="mt-3 border-t pt-3">
                            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Included features</p>
                            <ul className="grid grid-cols-2 gap-x-3 gap-y-2">
                              {PLAN_FEATURE_OPTIONS.filter((feature) => enabledFeatureKeys(enterpriseUpgradeOffer.features).has(feature.key)).map((feature) => (
                                <li key={feature.key} className="flex items-start gap-1.5 text-xs leading-5 text-gray-800">
                                  <Check className="mt-1 size-3.5 shrink-0 text-green-600" strokeWidth={2.5} aria-hidden="true" />{feature.label}
                                </li>
                              ))}
                              <li className="flex items-start gap-1.5 text-xs leading-5 text-gray-800"><Check className="mt-1 size-3.5 shrink-0 text-green-600" strokeWidth={2.5} aria-hidden="true" />Customized secure storage</li>
                            </ul>
                          </div>
                          <section className="mt-4 space-y-3 border-t pt-4" aria-labelledby="enterprise-upgrade-timing-heading">
                            {enterpriseUpgradeOffer.status === "pending" && (
                              <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-4 text-amber-950">
                                An Enterprise checkout was started but has not been confirmed. Continue below to check its status or retry. Enterprise access will not start until payment and subscription authorization are confirmed.
                              </p>
                            )}
                            <div>
                              <h5 id="enterprise-upgrade-timing-heading" className="text-sm font-semibold text-gray-900">When should Enterprise begin?</h5>
                              <p className="mt-1 text-xs leading-4 text-muted-foreground">Choose when the agreed custom limits and features take effect.</p>
                            </div>
                            <fieldset className="space-y-2">
                              <legend className="sr-only">When should the Enterprise upgrade start?</legend>
                              <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-slate-200 bg-white p-3 has-[:checked]:border-maroon has-[:checked]:bg-rose-50">
                                <input type="radio" name="enterprise-upgrade-mode" value="now" checked={enterpriseUpgradeMode === "now"} onChange={() => setEnterpriseUpgradeMode("now")} disabled={isChangingPlan} className="mt-1 accent-[#800d3d]" />
                                <span><span className="block text-sm font-semibold text-gray-900">Upgrade now</span><span className="mt-1 block text-xs leading-4 text-muted-foreground">Visit MI calculates the prorated Enterprise total from the remaining time in your current period and shows the amount with applicable tax before checkout. Enterprise access starts after payment and authorization; recurring Enterprise billing starts {formatInvoiceDate(enterpriseUpgradeOffer.effective_at)}.</span></span>
                              </label>
                              <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-slate-200 bg-white p-3 has-[:checked]:border-maroon has-[:checked]:bg-rose-50">
                                <input type="radio" name="enterprise-upgrade-mode" value="renewal" checked={enterpriseUpgradeMode === "renewal"} onChange={() => setEnterpriseUpgradeMode("renewal")} disabled={isChangingPlan} className="mt-1 accent-[#800d3d]" />
                                <span><span className="block text-sm font-semibold text-gray-900">At renewal</span><span className="mt-1 block text-xs leading-4 text-muted-foreground">{authenticatedTrialStartAt ? `Your Basic trial stays free through ${formatDayBeforeInvoiceDate(enterpriseUpgradeOffer.effective_at)}. No Enterprise fee is collected today; the full agreed Enterprise billing interval starts ${formatInvoiceDate(enterpriseUpgradeOffer.effective_at)} after you authorize the new subscription.` : `Keep your current plan through ${formatDayBeforeInvoiceDate(enterpriseUpgradeOffer.effective_at)}. No Enterprise plan fee is collected today; recurring Enterprise billing starts ${formatInvoiceDate(enterpriseUpgradeOffer.effective_at)} after you authorize the new subscription.`}</span></span>
                              </label>
                            </fieldset>
                            <Button type="button" className="h-10 w-full bg-maroon text-sm font-semibold text-white shadow-sm hover:bg-maroon-dark" disabled={isChangingPlan} onClick={() => void handleStartPlanUpgrade(enterpriseUpgradeOffer.plan_id, false, enterpriseUpgradeMode)}>
                              {isChangingPlan && changingPlanId === enterpriseUpgradeOffer.plan_id ? <><Loader2 className="mr-2 size-4 animate-spin" />Preparing secure checkout…</> : `Continue with ${enterpriseUpgradeOffer.plan_name}`}
                            </Button>
                          </section>
                        </article>
                      ) : selectedEnterprisePlan ? (
                        <article className="flex h-full flex-col rounded-xl border border-maroon/40 bg-white p-4 shadow-sm ring-1 ring-maroon/10 sm:p-5">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <h4 className="text-sm font-semibold text-gray-900">{selectedEnterprisePlan.name}</h4>
                              <p className="mt-1 text-xs text-muted-foreground">Maximum scale, unlimited capacity, and all features</p>
                            </div>
                            <Badge className="shrink-0 bg-maroon text-white">Upgrade</Badge>
                          </div>
                          <div className="mt-3 flex flex-wrap items-baseline gap-x-1 border-b pb-2">
                            <span className="text-lg font-bold text-maroon">
                              {selectedEnterprisePrice ? formatSubscriptionAmount(selectedEnterprisePrice.grossAmount, subscriptionCurrency) : "Price unavailable"}
                            </span>
                            <span className="text-xs text-muted-foreground">/ organization / {selectedEnterprisePlan.billing_interval === "year" ? "year" : "month"}</span>
                            {selectedEnterprisePrice && (
                              <span className="w-full text-xs text-muted-foreground">
                                Base {formatSubscriptionAmount(selectedEnterprisePrice.taxableAmount, subscriptionCurrency)}
                                {selectedEnterprisePrice.taxRateBps > 0
                                  ? ` · GST ${selectedEnterprisePrice.taxRateBps / 100}% ${formatSubscriptionAmount(selectedEnterprisePrice.taxAmount, subscriptionCurrency)}`
                                  : " · GST not applicable for this billing country"}
                                {" · total recurring"}
                              </span>
                            )}
                          </div>
                          {enterpriseIntervalPlans.length > 1 && (
                            <div className="mt-2 flex gap-1.5" aria-label="Choose Enterprise billing interval">
                              {enterpriseIntervalPlans.map((plan) => {
                                const planPriceBreakdown = subscriptionTaxBreakdown(
                                  Number(plan.currency_prices?.[subscriptionCurrency] ?? (subscriptionCurrency === "INR" ? plan.price : Number.NaN)),
                                  subscriptionCurrency,
                                  org.country,
                                );
                                const isSelected = plan.id === selectedEnterprisePlan?.id;
                                return (
                                  <button
                                    key={plan.id}
                                    type="button"
                                    onClick={() => {
                                      setSelectedEnterprisePlanId(plan.id);
                                    }}
                                    disabled={isChangingPlan}
                                    aria-pressed={isSelected}
                                    className={`rounded-md border px-3 py-2 text-xs font-medium ${isSelected ? "border-maroon bg-rose-50 text-maroon" : "border-slate-200 text-gray-700 hover:border-maroon/50"}`}
                                  >
                                    {plan.billing_interval === "year" ? "Annual" : "Monthly"} · {formatSubscriptionAmount(
                                      planPriceBreakdown.grossAmount,
                                      subscriptionCurrency,
                                    )}
                                  </button>
                                );
                              })}
                            </div>
                          )}
                          <dl className="mt-3 grid grid-cols-2 gap-2">
                            {[
                              ["Users", "Unlimited"],
                              ["Super admins", "Unlimited"],
                              [selectedEnterprisePlan.billing_interval === "year" ? "Visitors / year" : "Visitors / month", "Unlimited"],
                              ["Storage", "Custom"],
                            ].map(([label, value]) => (
                              <div key={label} className="rounded-md bg-slate-50 px-3 py-2">
                                <dt className="text-xs leading-4 text-muted-foreground">{label}</dt>
                                <dd className="mt-1 text-sm font-semibold leading-5 text-gray-900">{value}</dd>
                              </div>
                            ))}
                          </dl>
                          <div className="mt-3 border-t pt-3">
                            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Included features</p>
                            <ul className="grid grid-cols-2 gap-x-3 gap-y-2">
                              {PLAN_FEATURE_OPTIONS.filter((feature) => feature.key !== "basic_visitor_reports").map((feature) => (
                                <li key={feature.key} className="flex items-start gap-1.5 text-xs leading-5 text-gray-800">
                                  <Check className="mt-1 size-3.5 shrink-0 text-green-600" strokeWidth={2.5} aria-hidden="true" />{feature.label}
                                </li>
                              ))}
                              <li className="flex items-start gap-1.5 text-xs leading-5 text-gray-800">
                                <Check className="mt-1 size-3.5 shrink-0 text-green-600" strokeWidth={2.5} aria-hidden="true" />Customized secure storage
                              </li>
                            </ul>
                          </div>
                          <section className="mt-4 space-y-3 border-t pt-4" aria-labelledby="enterprise-upgrade-timing-heading">
                            <div>
                              <h5 id="enterprise-upgrade-timing-heading" className="text-sm font-semibold text-gray-900">When should Enterprise begin?</h5>
                              <p className="mt-1 text-xs leading-4 text-muted-foreground">Choose when Enterprise limits and features should take effect.</p>
                            </div>
                            <fieldset className="space-y-2">
                              <legend className="sr-only">When should the Enterprise upgrade start?</legend>
                              <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-slate-200 bg-white p-3 hover:border-slate-300 has-[:checked]:border-maroon has-[:checked]:bg-rose-50">
                                <input type="radio" name="enterprise-upgrade-mode" value="now" checked={enterpriseUpgradeMode === "now"} onChange={() => setEnterpriseUpgradeMode("now")} disabled={isChangingPlan} className="mt-1 accent-[#800d3d]" />
                                <span>
                                  <span className="block text-sm font-semibold text-gray-900">Upgrade now</span>
                                  <span className="mt-1 block text-xs leading-4 text-muted-foreground">{authenticatedTrialStartAt ? `Your ${org?.plan_name ?? "current"} trial stays free. Enterprise limits start after authorization; today’s prorated charge covers the remaining trial days, and regular ${selectedEnterprisePlan.billing_interval === "year" ? "annual" : "monthly"} billing starts when the trial ends.` : "Enterprise limits and all features take effect after checkout."}</span>
                                </span>
                              </label>
                              <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-slate-200 bg-white p-3 hover:border-slate-300 has-[:checked]:border-maroon has-[:checked]:bg-rose-50">
                                <input type="radio" name="enterprise-upgrade-mode" value="renewal" checked={enterpriseUpgradeMode === "renewal"} onChange={() => setEnterpriseUpgradeMode("renewal")} disabled={isChangingPlan} className="mt-1 accent-[#800d3d]" />
                                <span>
                                  <span className="block text-sm font-semibold text-gray-900">At renewal</span>
                                  <span className="mt-1 block text-xs leading-4 text-muted-foreground">{authenticatedTrialStartAt ? `Your ${org?.plan_name ?? "current"} trial stays free through ${compactSubscriptionEndDate ?? "the end of the trial"}. No Enterprise fee is collected today; regular ${selectedEnterprisePlan.billing_interval === "year" ? "annual" : "monthly"} Enterprise billing of ${selectedEnterprisePrice ? formatSubscriptionAmount(selectedEnterprisePrice.grossAmount, subscriptionCurrency) : "the displayed total"} starts when the trial ends on ${renewalStartDate}.` : `Keep today’s plan through renewal. Enterprise (${selectedEnterprisePlan.billing_interval === "year" ? "annual" : "monthly"}) takes effect when the new cycle begins.`}</span>
                                </span>
                              </label>
                            </fieldset>
                            {enterpriseUpgradeMode === "now" && trialEnterpriseUpgradeQuote && (
                              <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-950">
                                <p className="font-semibold">Enterprise charge today</p>
                                <dl className="mt-2 space-y-1.5">
                                  <div className="flex justify-between gap-3"><dt>Enterprise plan base</dt><dd className="font-medium">{formatBillingAmount(trialEnterpriseUpgradeQuote.baseMinor, trialEnterpriseUpgradeQuote.currency)}</dd></div>
                                  {trialEnterpriseUpgradeQuote.taxRateBps > 0 && <div className="flex justify-between gap-3"><dt>{trialEnterpriseUpgradeQuote.currency === "INR" ? `GST (${trialEnterpriseUpgradeQuote.taxRateBps / 100}%)` : `Tax (${trialEnterpriseUpgradeQuote.taxRateBps / 100}%)`}</dt><dd className="font-medium">{formatBillingAmount(trialEnterpriseUpgradeQuote.taxMinor, trialEnterpriseUpgradeQuote.currency)}</dd></div>}
                                  <div className="flex justify-between gap-3 border-t border-amber-200 pt-1.5"><dt className="font-semibold">Total due now</dt><dd className="font-semibold">{formatBillingAmount(trialEnterpriseUpgradeQuote.totalMinor, trialEnterpriseUpgradeQuote.currency)}</dd></div>
                                </dl>
                                <p className="mt-2">Your {org?.plan_name ?? "current"} trial days remain free. Today’s prorated Enterprise charge covers the remaining {trialEnterpriseUpgradeQuote.remainingDays} {org?.plan_name ?? "trial"} days. Regular {selectedEnterprisePlan.billing_interval === "year" ? "annual" : "monthly"} billing of {formatSubscriptionAmount(trialEnterpriseUpgradeQuote.recurringAmount, trialEnterpriseUpgradeQuote.currency)} starts when the trial ends on {formatInvoiceDate(trialEnterpriseUpgradeQuote.startsAt)}.</p>
                              </div>
                            )}
                            {enterpriseUpgradeMode === "now" && paidEnterpriseUpgradeQuote && (
                              <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-3 text-xs text-emerald-950">
                                <p className="font-semibold">Enterprise charge today (Prorated difference)</p>
                                <dl className="mt-2 space-y-1.5">
                                  <div className="flex justify-between gap-3"><dt>Enterprise plan base</dt><dd className="font-medium">{formatBillingAmount(paidEnterpriseUpgradeQuote.baseMinor, paidEnterpriseUpgradeQuote.currency)}</dd></div>
                                  {paidEnterpriseUpgradeQuote.taxRateBps > 0 && <div className="flex justify-between gap-3"><dt>{paidEnterpriseUpgradeQuote.currency === "INR" ? `GST (${paidEnterpriseUpgradeQuote.taxRateBps / 100}%)` : `Tax (${paidEnterpriseUpgradeQuote.taxRateBps / 100}%)`}</dt><dd className="font-medium">{formatBillingAmount(paidEnterpriseUpgradeQuote.taxMinor, paidEnterpriseUpgradeQuote.currency)}</dd></div>}
                                  <div className="flex justify-between gap-3 border-t border-emerald-200 pt-1.5"><dt className="font-semibold">Total due now</dt><dd className="font-semibold text-emerald-900">{formatBillingAmount(paidEnterpriseUpgradeQuote.totalMinor, paidEnterpriseUpgradeQuote.currency)}</dd></div>
                                </dl>
                                <p className="mt-2 text-emerald-800">Your paid {billing?.subscription?.plan_name ?? "current"} plan payment is credited for the remaining {paidEnterpriseUpgradeQuote.remainingDays} days. You only pay the difference today. Regular {selectedEnterprisePlan.billing_interval === "year" ? "annual" : "monthly"} Enterprise billing of {formatSubscriptionAmount(paidEnterpriseUpgradeQuote.recurringAmount, paidEnterpriseUpgradeQuote.currency)} begins on {formatInvoiceDate(paidEnterpriseUpgradeQuote.startsAt)}.</p>
                              </div>
                            )}
                            {enterpriseUpgradeMode === "renewal" && (
                              <p className="rounded-md bg-slate-50 px-3 py-2 text-xs leading-4 text-gray-700">No Enterprise plan charge is collected today. {subscriptionCurrency === "INR" ? "Razorpay may collect a temporary ₹5 mandate-verification amount and automatically refund it." : "Razorpay may collect a temporary mandate-verification amount and refund it."} The {selectedEnterprisePlan.billing_interval === "year" ? "annual" : "monthly"} Enterprise charge of {selectedEnterprisePrice ? formatSubscriptionAmount(selectedEnterprisePrice.grossAmount, subscriptionCurrency) : "the displayed recurring total"} begins on {authenticatedTrialStartAt ? formatInvoiceDate(authenticatedTrialStartAt) : compactSubscriptionEndDate ?? "your renewal date"}.</p>
                            )}
                            <Button
                              className="h-10 w-full bg-maroon text-sm font-semibold text-white shadow-sm hover:bg-maroon-dark"
                              disabled={isChangingPlan || isPlansLoading}
                              onClick={() => void handleStartPlanUpgrade(selectedEnterprisePlan.id, false, enterpriseUpgradeMode)}
                            >
                              {isChangingPlan && changingPlanId === selectedEnterprisePlan.id && <Loader2 className="mr-2 size-4 animate-spin" />}
                              {isChangingPlan && changingPlanId === selectedEnterprisePlan.id ? "Preparing secure checkout…" : "Continue with " + selectedEnterprisePlan.name}
                            </Button>
                          </section>
                        </article>
                      ) : null}
                    </div>
                    {isPlansError && <p role="alert" className="text-xs text-amber-800">Could not load all plan details. Refresh Billing and try again.</p>}
                  </section>
                )}
                {isUpgradeView && user?.role === "admin" && (Boolean(scheduledPlanChange) || (!canStartAssignedSubscription && !canUpgradeActiveSubscription)) && (
                  <div className="rounded-xl border border-slate-200 bg-white p-5 text-sm leading-5 text-gray-700">
                    {billing?.scheduled_plan_change ? (
                      <>
                        <h3 className="font-semibold text-gray-900">
                          {isIntervalChange
                            ? `Switch to ${billing.scheduled_plan_change.billing_interval === "year" ? "Annual" : "Monthly"} billing scheduled`
                            : `${billing.scheduled_plan_change.plan_name} upgrade scheduled`}
                        </h3>
                        <p className="mt-2">
                          Your current plan and limits stay in place through {formatInvoiceDate(billing.scheduled_plan_change.effective_at)}. Then {formatRecurringPriceDescription(
                            billing.scheduled_plan_change.plan_name,
                            billing.scheduled_plan_change.taxable_amount ?? billing.scheduled_plan_change.plan_price,
                            billing.scheduled_plan_change.tax_rate_bps ?? 0,
                            billing.scheduled_plan_change.tax_amount ?? 0,
                            billing.scheduled_plan_change.gross_amount ?? billing.scheduled_plan_change.plan_price,
                            billing.subscription?.currency ?? subscriptionCurrency,
                            billing.scheduled_plan_change.billing_interval === "year" ? "year" : "month",
                          )} takes effect.
                        </p>
                        <Button className="mt-3" size="sm" variant="outline" onClick={() => navigate("/org/settings?section=billing")}>
                          View Billing details
                        </Button>
                      </>
                    ) : cancellationScheduledForFuture ? (
                      <>
                        <h3 className="font-semibold text-gray-900">Auto-renewal is cancelled</h3>
                        <p className="mt-2">
                          Your {org.plan_name ?? "current"} plan remains active through {compactSubscriptionEndDate ?? "the end of the current billing period"}. Renew your plan in Billing to restore automatic renewal before making plan changes, or choose a new plan after your current period ends.
                        </p>
                        <Button className="mt-3" size="sm" variant="outline" onClick={() => navigate("/org/settings?section=billing")}>
                          View Billing details
                        </Button>
                      </>
                    ) : billing?.subscription && ["pending", "halted"].includes(billing.subscription.status) ? (
                      <>
                        <h3 className="font-semibold text-gray-900">Subscription payment needs attention</h3>
                        <p className="mt-2">
                          Your current subscription is {billing.subscription.status}. Resolve the payment status in Billing before changing or upgrading your plan.
                        </p>
                        <Button className="mt-3" size="sm" variant="outline" onClick={() => navigate("/org/settings?section=billing")}>
                          View Billing details
                        </Button>
                      </>
                    ) : isAssignedPrivateEnterprise ? (
                      <>
                        <h3 className="font-semibold text-gray-900">Your Enterprise package is active</h3>
                        <p className="mt-2">Your Enterprise plan is active with custom limits and dedicated support.</p>
                      </>
                    ) : (
                      <>
                        <h3 className="font-semibold text-gray-900">Plan changes aren’t available right now</h3>
                        <p className="mt-2">Check your subscription status in Billing to manage or renew your plan.</p>
                        <Button className="mt-3" size="sm" variant="outline" onClick={() => navigate("/org/settings?section=billing")}>
                          View Billing details
                        </Button>
                      </>
                    )}
                  </div>
                )}
                {!isUpgradeView && user?.role === "admin" && !canStartAssignedSubscription && !canUpgradeActiveSubscription && !scheduledPlanChange && (subscriptionAccessHasEnded || cancellationPeriodHasEnded) && (
                  <>
                    <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
                      {cancellationScheduledForFuture
                        ? "Your current plan will end on the date above. Use Renew plan to keep this plan after that date, or choose another plan after access ends."
                        : "Your billing period has ended. Choose a Basic, Business, or Enterprise plan to restore access."}
                    </p>
                    {billing?.cancelled_scheduled_plan_change_requires_current_plan_reauthorization && (
                      <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                        Keeping your current plan after this date requires a new Razorpay authorization because its subscription was canceled when the upgrade was scheduled. Razorpay may request a temporary verification amount; in Test Mode this was refunded.
                      </p>
                    )}
                  </>
                )}
              </div>
            </div>

            {!isUpgradeView && <>
            <div className="bg-white border rounded-2xl p-4 lg:p-5">
              <h3 className="font-semibold text-gray-800">Transaction history</h3>
              {isBillingLoading ? (
                <p className="mt-3 text-sm text-muted-foreground">Loading Razorpay invoices…</p>
              ) : isBillingError ? (
                <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-4">
                  <p className="text-sm text-amber-900">Could not load invoices from Razorpay.</p>
                  <Button className="mt-2" size="sm" variant="outline" onClick={() => void refetchBilling()}>Try again</Button>
                </div>
              ) : (billing?.transactions.length ?? 0) === 0 && !billing?.latest_payment ? (
                <div className="mt-3 rounded-xl border border-dashed bg-slate-50 px-4 py-6 text-center">
                  <p className="text-sm font-medium text-gray-800">No invoices yet</p>
                  <p className="mx-auto mt-1 max-w-lg text-xs text-muted-foreground">
                    Razorpay will list invoices here after a billing cycle creates one. A trial authorization may be refunded and can appear as ₹0 net.
                  </p>
                </div>
              ) : (
                <div className="mt-3 divide-y rounded-xl border">
                  {[...(billing?.transactions ?? [])].sort((a, b) => b.issued_at - a.issued_at).map((invoice) => (
                    <div key={invoice.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-gray-900">
                          {invoice.description || billing?.subscription?.plan_name || "Subscription"}
                        </p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          Invoice {invoice.invoice_number} · {formatInvoiceDate(invoice.paid_at || invoice.issued_at)}
                        </p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          Base {formatBillingAmount(invoice.taxable_amount ?? invoice.amount, invoice.currency)}
                          {invoice.tax_rate_bps ? ` · GST ${invoice.tax_rate_bps / 100}% ${formatBillingAmount(invoice.tax_amount ?? 0, invoice.currency)}${invoice.tax_collected ? " collected" : " not confirmed in Razorpay total"}` : " · No GST amount recorded"}
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        <Badge variant="outline" className={invoice.status === "paid" ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "capitalize"}>
                          {invoice.status}
                        </Badge>
                        <span className="min-w-20 text-right text-sm font-semibold text-gray-900">
                          {formatBillingAmount(invoice.status === "paid" ? invoice.amount_paid : invoice.amount, invoice.currency)}
                        </span>
                        {invoice.short_url && (
                          <a href={invoice.short_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs font-medium text-maroon hover:underline">
                            View <ExternalLink className="size-3.5" aria-hidden="true" />
                          </a>
                        )}
                      </div>
                    </div>
                  ))}
                  {billing?.latest_payment && !hasInvoiceForLatestPayment && (
                    <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-gray-900">Subscription payment authorization</p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          Razorpay reference {billing.latest_payment.id} · {formatInvoiceDate(billing.latest_payment.created_at)}
                          {(billing.latest_payment.amount_refunded ?? 0) > 0 && ` · ${formatBillingAmount(billing.latest_payment.amount_refunded ?? 0, billing.latest_payment.currency)} refunded`}
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        <Badge variant="outline" className="capitalize">{billing.latest_payment.refund_status === "full" ? "Refunded" : billing.latest_payment.status || (billing.latest_payment.details_available === false ? "Details unavailable" : "Recorded")}</Badge>
                        <span className="min-w-20 text-right text-sm font-semibold text-gray-900">
                          {billing.latest_payment.amount == null
                            ? "—"
                            : formatBillingAmount(Math.max(0, billing.latest_payment.amount - (billing.latest_payment.amount_refunded ?? 0)), billing.latest_payment.currency)}
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="bg-white border rounded-2xl p-4 lg:p-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="font-semibold text-gray-800">Billing information</h3>
                  <p className="mt-1 text-xs text-muted-foreground">Update these details in Settings → Organization.</p>
                </div>
              </div>
              <dl className="mt-3 divide-y">
                <div className="py-3">
                  <dt className="text-xs text-muted-foreground">Billing email</dt>
                  <dd className="mt-1 text-sm font-medium text-gray-900">{org.email || org.primary_admin?.email || "Not provided"}</dd>
                </div>
                <div className="py-3">
                  <dt className="text-xs text-muted-foreground">Name</dt>
                  <dd className="mt-1 text-sm font-medium text-gray-900">{billingContactName || org.name}</dd>
                </div>
                <div className="py-3">
                  <dt className="text-xs text-muted-foreground">Billing address</dt>
                  <dd className="mt-1 text-sm text-gray-900">{billingAddress || "Not provided"}</dd>
                </div>
                <div className="py-3">
                  <dt className="text-xs text-muted-foreground">Phone</dt>
                  <dd className="mt-1 text-sm text-gray-900">{org.phone || org.primary_admin?.phone || "Not provided"}</dd>
                </div>
              </dl>
            </div>

            <div className="bg-white border rounded-2xl p-4 lg:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="font-semibold text-gray-800">Payment methods</h3>
                  <p className="mt-1 text-xs text-muted-foreground">Payment credentials remain securely with Razorpay.</p>
                </div>
              </div>
              {isBillingLoading ? (
                <p className="mt-3 text-sm text-muted-foreground">Loading saved payment method…</p>
              ) : isBillingError ? (
                <p className="mt-3 text-sm text-amber-800">Payment method details could not be loaded.</p>
              ) : billing?.payment_method?.method ? (
                <div className="mt-3 flex items-center gap-3 rounded-xl border p-4">
                  <CreditCard className="size-5 shrink-0 text-maroon" aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-gray-900">
                      {billing.payment_method.method === "card"
                        ? `${billing.payment_method.card?.network || "Card"}${billing.payment_method.card?.last4 ? ` ending in ${billing.payment_method.card.last4}` : ""}`
                        : billing.payment_method.method === "upi"
                          ? `UPI · ${billing.payment_method.upi_vpa || "linked account"}`
                          : `${paymentMethodLabel(billing.payment_method.method)}${billing.payment_method.bank ? ` · ${billing.payment_method.bank}` : billing.payment_method.wallet ? ` · ${billing.payment_method.wallet}` : ""}`}
                    </p>
                    <p className="mt-0.5 text-xs capitalize text-muted-foreground">
                      {billing.payment_method.method === "card"
                        ? [billing.payment_method.card?.type, billing.payment_method.card?.issuer, billing.payment_method.card?.expiry_month && billing.payment_method.card?.expiry_year ? `Expires ${String(billing.payment_method.card.expiry_month).padStart(2, "0")}/${billing.payment_method.card.expiry_year}` : null].filter(Boolean).join(" · ") || "Card saved with Razorpay; masked card details are unavailable"
                        : "Saved payment method with Razorpay"}
                    </p>
                  </div>
                  <Badge variant="outline" className="ml-auto shrink-0">Default</Badge>
                </div>
              ) : (
                <div className="mt-3 rounded-xl border border-dashed bg-slate-50 px-4 py-5 text-sm text-muted-foreground">
                  No saved payment method details are available for this subscription.
                </div>
              )}
              {billing?.payment_method?.method && billing.payment_method.method !== "card" && billing.subscription && ["active", "authenticated"].includes(billing.subscription.status) && !user?.billing_only && !subscriptionAccessHasEnded && !cancellationPeriodHasEnded && (
                <p className="mt-2 text-xs text-muted-foreground">
                  Razorpay does not support changing an existing {paymentMethodLabel(billing.payment_method.method)} mandate in place. Replacing it requires a new authorization and coordinated subscription change; contact platform support so billing is not interrupted or duplicated.
                </p>
              )}
            </div>
            </>}
          </>
        ) : (
          <>
        <div className="bg-white border rounded-2xl p-4 lg:p-5 space-y-3">
          <div className="flex flex-wrap items-center gap-2 justify-between">
            <div>
              <h2 className="text-lg font-semibold text-gray-800">{org.name}</h2>
              <p className="text-xs text-muted-foreground">
                Contact platform support to upgrade your user, visitor, or storage limits.
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {cancellationScheduledForFuture && compactSubscriptionEndDate
                  ? `Plan ends on ${compactSubscriptionEndDate}`
                  : nextRenewalDate && billing?.subscription && ["active", "authenticated"].includes(billing.subscription.status)
                    ? `Next renewal: ${nextRenewalDate}`
                    : compactSubscriptionEndDate
                      ? `Plan ends on ${compactSubscriptionEndDate}`
                      : "No subscription end date is set."}
              </p>
              {cancellationScheduledForFuture && (
                <p className="mt-1 text-xs font-medium text-amber-700">
                  Auto-renewal is cancelled. Access remains available through the date above.
                </p>
              )}
            </div>
            <Badge
              variant="outline"
              className="bg-rose-50 text-rose-700 border-rose-200"
            >
              {org.plan_name ?? "—"} plan
            </Badge>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-sm border-t pt-3">
            <div>
              <p className="text-[11px] uppercase text-muted-foreground">
                Branches included
              </p>
              <p className="font-semibold">{formatLimit(branchesLimit)}</p>
            </div>
            <div>
              <p className="text-[11px] uppercase text-muted-foreground">
                Users included
              </p>
              <p className="font-semibold">{formatLimit(usersLimit)}</p>
            </div>
            <div>
              <p className="text-[11px] uppercase text-muted-foreground">
                Admins included
              </p>
              <p className="font-semibold">{formatLimit(adminsLimit)}</p>
            </div>
            <div>
              <p className="text-[11px] uppercase text-muted-foreground">
                Visitors per calendar month
              </p>
              <p className="font-semibold">{formatLimit(visitorsLimit)}</p>
            </div>
            <div>
              <p className="text-[11px] uppercase text-muted-foreground">
                Storage
              </p>
              <p className="font-semibold">
                {storageLimitGb == null ? "Custom" : `${storageLimitGb} GB`}
              </p>
            </div>
          </div>
        </div>

        <div className="bg-white border rounded-2xl p-4 lg:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-semibold text-gray-800">Current usage</h3>
              <p className="mt-1 text-xs text-muted-foreground">See how your organization is using its plan limits.</p>
            </div>
            {user?.role === "admin" && !user?.billing_only && (
              <Button type="button" size="sm" className="bg-maroon text-white hover:bg-maroon-dark" onClick={() => onUpgradeClick ? onUpgradeClick() : navigate("/org/upgrade")}>
                Upgrade plan
              </Button>
            )}
          </div>
          <UsageMeter label="Branches" used={branchesUsed} limit={branchesLimit} />
          <UsageMeter label="Users" used={usersUsed} limit={usersLimit} />
          <UsageMeter label="Admins" used={adminsUsed} limit={adminsLimit} />
          <UsageMeter
            label="Visitors this calendar month"
            used={visitorsUsed}
            limit={visitorsLimit}
          />
          <UsageMeter
            label="Storage"
            used={storageUsedGb}
            limit={storageLimitGb}
            unit=" GB"
          />
        </div>

        <div className="bg-white border rounded-2xl p-4 lg:p-5">
          <h3 className="font-semibold text-gray-800 mb-3">Included features</h3>
          {includedFeatures.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No features listed for this plan.
            </p>
          ) : (
            <ul className="space-y-2.5">
              {includedFeatures.map((feature) => (
                <li
                  key={feature.key}
                  className="flex items-center gap-2.5 text-sm text-gray-700"
                >
                  <CircleCheck
                    size={18}
                    className="shrink-0 text-gray-800"
                    strokeWidth={1.75}
                  />
                  {feature.label}
                </li>
              ))}
            </ul>
          )}
          {org.support && (
            <p className="mt-4 pt-3 border-t text-xs text-muted-foreground">
              Support: {org.support}
            </p>
          )}
        </div>

        </>
        )}
      </div>

      <Dialog open={cancelDialogOpen} onOpenChange={(open) => !isCancelling && setCancelDialogOpen(open)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <div className="mb-1 flex h-11 w-11 items-center justify-center rounded-full bg-amber-50 text-amber-700">
              <AlertTriangle className="h-5 w-5" aria-hidden="true" />
            </div>
            <DialogTitle className="font-bold">Cancel auto-renewal?</DialogTitle>
            <DialogDescription>
              Your {org.plan_name ?? "current"} plan for {org.name} will not renew for another billing period.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 rounded-xl border bg-gray-50 p-4 text-sm">
            <div className="flex items-start justify-between gap-4">
              <span className="text-muted-foreground">Access through</span>
              <span className="text-right font-medium">
                {trialAccessThrough ?? formattedSubscriptionEndDate ?? "The current billing period end date"}
              </span>
            </div>
            <div className="border-t pt-3">
              <p className="font-medium text-gray-900">After cancellation</p>
              <ul className="mt-2 list-disc space-y-1.5 pl-5 text-muted-foreground">
                <li>You and your team can keep using the plan until the date above.</li>
                <li>Razorpay will not collect the next recurring renewal payment.</li>
                <li>After access ends, the organization admin can still sign in to Billing and choose a plan. The organization workspace stays locked until a new subscription is authorized; other team accounts cannot use the workspace during that time.</li>
                <li>Payments already collected for this billing period are not automatically refunded.</li>
              </ul>
            </div>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={isCancelling}
              onClick={() => setCancelDialogOpen(false)}
            >
              Keep subscription
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={isCancelling}
              onClick={handleCancelSubscription}
            >
              {isCancelling ? "Cancelling…" : "Confirm cancellation"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={renewDialogOpen} onOpenChange={(open) => !isRenewingSubscription && setRenewDialogOpen(open)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-bold">Renew your plan?</DialogTitle>
            <DialogDescription>
              Your current access stays active through {compactSubscriptionEndDate ?? "the scheduled end date"}.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 rounded-xl border bg-gray-50 p-4 text-sm">
            <div className="flex items-start justify-between gap-4">
              <span className="text-muted-foreground">Plan</span>
              <span className="text-right font-medium">{org.plan_name} · {formattedPlanPrice ?? "Current plan price"} / organization / {billingInterval}</span>
            </div>
            <div className="flex items-start justify-between gap-4 border-t pt-3">
              <span className="text-muted-foreground">Next billing begins</span>
              <span className="text-right font-medium">{renewalStartDate ?? "After your current access period"}</span>
            </div>
            <p className="border-t pt-3 text-xs text-muted-foreground">
              Razorpay will ask you to authorize a replacement subscription. The regular plan charge is scheduled to begin on the date above. Any authorization amount is handled by Razorpay.
            </p>
          </div>
          <DialogFooter>
            <Button variant="outline" disabled={isRenewingSubscription} onClick={() => setRenewDialogOpen(false)}>Keep cancellation</Button>
            <Button disabled={isRenewingSubscription} onClick={() => void handleRenewSubscription()}>
              {isRenewingSubscription ? <><Loader2 className="mr-2 size-4 animate-spin" />Opening Razorpay…</> : "Continue to Razorpay"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(replacementAuthorization)}
        onOpenChange={(open) => !isChangingPlan && !open && setReplacementAuthorization(null)}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-bold">Razorpay requires a new subscription authorization</DialogTitle>
            <DialogDescription>
              {replacementAuthorization?.reason}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 rounded-xl border bg-gray-50 p-4 text-sm">
            <div className="flex items-start justify-between gap-4">
              <span className="text-muted-foreground">New plan</span>
              <span className="text-right font-medium">{replacementAuthorization?.planName}</span>
            </div>
            {replacementAuthorization?.mode === "now" ? (
              <>
                <div className="flex items-start justify-between gap-4 border-t pt-3">
                  <span className="text-muted-foreground">Prorated charge today</span>
                  <span className="text-right font-medium">{formatBillingAmount(Math.round((replacementAuthorization.prorationAmount || 0) * (replacementAuthorization.currency === "JPY" ? 1 : 100)), replacementAuthorization.currency)}</span>
                </div>
                <p className="border-t pt-3 text-xs text-muted-foreground">
                  {formatUpgradeCheckoutDescription(
                    replacementAuthorization.planName,
                    replacementAuthorization.prorationAmount,
                    replacementAuthorization.currency,
                    replacementAuthorization.taxRateBps,
                  )}
                </p>
                <p className="border-t pt-3 text-xs text-muted-foreground">
                  Razorpay first collects this prorated amount, then opens subscription authorization. {replacementAuthorization.planName || "New plan"} access starts only after both steps are confirmed; recurring {replacementAuthorization.planName || "new plan"} billing starts {formatInvoiceDate(replacementAuthorization.effectiveAt)}. The current plan remains paid through its current period, and its auto-renewal is stopped after the replacement is confirmed.
                </p>
              </>
            ) : (
              <p className="border-t pt-3 text-xs text-muted-foreground">
                No {replacementAuthorization?.planName || "new plan"} plan charge is collected today. Continuing authorizes recurring {replacementAuthorization?.planName || "new plan"} billing for {formatInvoiceDate(replacementAuthorization?.effectiveAt)}. {replacementAuthorization?.currency === "INR" ? "Razorpay may show a temporary ₹5 mandate-verification amount, which it automatically refunds." : "Razorpay may show a temporary mandate-verification amount and refund it."} Your current plan stays in effect through the end of this billing period.
              </p>
            )}
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={isChangingPlan}
              onClick={() => setReplacementAuthorization(null)}
            >
              Keep current plan
            </Button>
            <Button
              type="button"
              disabled={isChangingPlan}
              onClick={() => {
                const fallback = replacementAuthorization;
                setReplacementAuthorization(null);
                if (fallback) void handleStartPlanUpgrade(fallback.planId, true, fallback.mode);
              }}
            >
              {isChangingPlan ? "Preparing checkout…" : "Continue with authorization"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={enterpriseQuoteOpen} onOpenChange={(open) => !isSubmittingEnterpriseQuote && setEnterpriseQuoteOpen(open)}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="font-bold">Request a custom Enterprise package</DialogTitle>
            <DialogDescription>
              Tell the platform team what this organization needs. They’ll agree on the final limits and price with you. This request does not change your package or start a payment.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-2 sm:grid-cols-2">
            {([
              ["users", "Users", 100000],
              ["admins", "Super admins", 10000],
              ["visitors", "Visitors per month", 100000000],
              ["storage", "Storage (GB)", 1000000],
            ] as const).map(([key, label, max]) => (
              <div key={key} className="space-y-1.5">
                <label htmlFor={`enterprise-quote-${key}`} className="block text-sm font-medium text-gray-800">{label}</label>
                <input
                  id={`enterprise-quote-${key}`}
                  type="number"
                  min={1}
                  max={max}
                  step={1}
                  value={enterpriseQuoteLimits[key]}
                  onChange={(event) => setEnterpriseQuoteLimits((current) => ({ ...current, [key]: event.target.value }))}
                  className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm outline-none transition focus:border-maroon focus:ring-2 focus:ring-maroon/20"
                />
              </div>
            ))}
            <div className="space-y-1.5 sm:col-span-2">
              <label htmlFor="enterprise-quote-billing-interval" className="block text-sm font-medium text-gray-800">Preferred billing</label>
              <select
                id="enterprise-quote-billing-interval"
                value={enterpriseQuoteLimits.billing_interval}
                onChange={(event) => setEnterpriseQuoteLimits((current) => ({ ...current, billing_interval: event.target.value as "month" | "year" }))}
                className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm outline-none transition focus:border-maroon focus:ring-2 focus:ring-maroon/20"
              >
                <option value="month">Monthly</option>
                <option value="year">Annual</option>
              </select>
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={isSubmittingEnterpriseQuote} onClick={() => setEnterpriseQuoteOpen(false)}>Cancel</Button>
            <Button type="button" disabled={isSubmittingEnterpriseQuote} onClick={() => void handleEnterpriseQuoteSubmit()}>
              {isSubmittingEnterpriseQuote ? "Sending request…" : "Send quote request"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Generic Quota Violations Blocking Dialog */}
      <Dialog open={quotaModalOpen} onOpenChange={setQuotaModalOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <div className="flex items-center gap-2 text-rose-600">
              <AlertTriangle className="size-5 shrink-0" />
              <DialogTitle className="font-bold text-rose-700">Usage Exceeds Plan Limits</DialogTitle>
            </div>
            <DialogDescription className="mt-2 text-xs leading-relaxed text-gray-600">
              Your organization currently uses more resources than this plan permits. You must reduce active counts before switching:
            </DialogDescription>
          </DialogHeader>
          <div className="my-3 space-y-2 rounded-lg border border-rose-200 bg-rose-50/50 p-3">
            {quotaViolations?.map((violation) => (
              <div key={violation.resource} className="flex items-center justify-between text-xs">
                <span className="font-medium capitalize text-gray-800">{violation.label}</span>
                <span className="font-semibold text-rose-700">
                  {violation.current} active <span className="font-normal text-gray-500">/ {violation.limit} allowed</span>
                </span>
              </div>
            ))}
          </div>
          <p className="text-[11px] text-muted-foreground">
            Deactivate or demote extra users in Team Settings, or choose a plan that accommodates your team size.
          </p>
          <DialogFooter className="mt-4 flex-col gap-2 sm:flex-row">
            <Button
              type="button"
              variant="outline"
              className="text-xs"
              onClick={() => setQuotaModalOpen(false)}
            >
              Keep Current Plan
            </Button>
            <Button
              type="button"
              className="bg-maroon text-xs text-white hover:bg-maroon-dark"
              onClick={() => {
                setQuotaModalOpen(false);
                navigate("/org/team");
              }}
            >
              Manage Team in Settings
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Downgrade Confirmation Dialog */}
      <Dialog open={downgradeConfirmationOpen} onOpenChange={setDowngradeConfirmationOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-bold text-gray-900">
              Confirm Plan Downgrade
            </DialogTitle>
            <DialogDescription className="mt-1 text-xs text-muted-foreground">
              You are switching your organization to a lower tier. Please review the updated limits and features:
            </DialogDescription>
          </DialogHeader>
          {(() => {
            const confirmedPlan = availablePlans.find((p) => p.id === downgradeConfirmationPlanId);
            return (
              <div className="my-2 space-y-3">
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
                  <p className="font-semibold text-gray-900">{confirmedPlan?.name ?? "Selected Plan"} Limits:</p>
                  <ul className="mt-1.5 space-y-1 text-muted-foreground">
                    <li>• Staff accounts: <strong className="text-gray-800">{confirmedPlan?.no_of_users ?? "Unlimited"}</strong></li>
                    <li>• Admin accounts: <strong className="text-gray-800">{confirmedPlan?.no_of_admins ?? "Unlimited"}</strong></li>
                    <li>• Monthly visitors: <strong className="text-gray-800">{confirmedPlan?.no_of_visitors?.toLocaleString() ?? "Unlimited"}</strong></li>
                  </ul>
                </div>
                {confirmedPlan?.type?.toLowerCase() === "basic" && (
                  <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-900">
                    <p className="font-semibold">Features that will no longer be available:</p>
                    <ul className="mt-1 space-y-0.5 text-[11px] text-amber-800">
                      <li>• Audit Logs & Activity Trails</li>
                      <li>• Smart Analytics & Advanced Reports</li>
                      <li>• Live Chat & Priority Support</li>
                    </ul>
                  </div>
                )}
              </div>
            );
          })()}
          <DialogFooter className="mt-3 flex-col gap-2 sm:flex-row">
            <Button
              type="button"
              variant="outline"
              className="text-xs"
              onClick={() => setDowngradeConfirmationOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              className="bg-maroon text-xs text-white hover:bg-maroon-dark"
              onClick={() => {
                const planId = downgradeConfirmationPlanId;
                setDowngradeConfirmationOpen(false);
                if (planId) void handleStartSubscription(planId, true);
              }}
            >
              Proceed to Razorpay Checkout
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
