const fromUnixSeconds = (value) => {
  const seconds = Number(value);
  return Number.isFinite(seconds) && seconds > 0
    ? new Date(seconds * 1000)
    : null;
};

export const normalizeRazorpaySubscriptionEvent = (event, subscription) => {
  const eventTime = Number(event?.created_at);
  const eventStatus = {
    "subscription.charged": "active",
    "subscription.authenticated": "authenticated",
    "subscription.activated": "active",
    "subscription.resumed": "active",
    "subscription.pending": "pending",
    "subscription.halted": "halted",
    "subscription.cancelled": "cancelled",
    "subscription.completed": "completed",
    "subscription.expired": "expired",
  }[event?.event];
  return {
    status: String(subscription?.status ?? eventStatus ?? "unknown"),
    currentStart: fromUnixSeconds(subscription?.current_start),
    currentEnd: fromUnixSeconds(subscription?.current_end),
    cancelAtCycleEnd:
      typeof subscription?.cancel_at_cycle_end === "boolean"
        ? subscription.cancel_at_cycle_end
        : null,
    eventAt: Number.isFinite(eventTime) && eventTime > 0
      ? new Date(eventTime * 1000)
      : new Date(),
  };
};

export const isTerminalRazorpaySubscriptionStatus = (status) =>
  ["halted", "cancelled", "completed", "expired"].includes(status);

// Checkout signatures are verified before this helper is used. A signed
// callback plus an authoritative authorized/captured payment can bridge the
// short delay before Razorpay updates its subscription resource. A refunded
// payment is never evidence that signup can be activated.
export const isRazorpaySignupAuthorizationConfirmed = ({
  subscriptionStatus,
  paymentStatus,
  checkoutSignatureVerified,
}) =>
  ["authenticated", "active"].includes(String(subscriptionStatus ?? "").toLowerCase()) ||
  (checkoutSignatureVerified === true && ["authorized", "captured"].includes(String(paymentStatus ?? "").toLowerCase()));
