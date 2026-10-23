const UNSAFE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

export const createCsrfProtection = (allowedOrigins) => {
  const trustedOrigins = new Set(allowedOrigins);

  return (req, res, next) => {
    if (!UNSAFE_METHODS.has(req.method)) {
      return next();
    }

    // Appointment approval is a public, one-time capability link sent by
    // email. The POST is authenticated by its decision-specific token (not a
    // browser session cookie), so email clients with cross-site webviews must
    // be allowed to submit it. Keep this exception limited to this endpoint.
    if (
      req.method === "POST" &&
      /^\/api\/v1\/employee\/is-approve\/[^/]+\/?$/.test(req.path)
    ) {
      return next();
    }

    // Razorpay webhooks are authenticated with their HMAC signature in the
    // webhook controller. They originate outside the browser and cannot send
    // the app's trusted Origin/CSRF context.
    if (req.method === "POST" && req.path === "/api/v1/webhooks/razorpay") {
      return next();
    }

    const origin = req.get("origin");
    const fetchSite = req.get("sec-fetch-site");
    if (
      fetchSite === "cross-site" ||
      (origin && (origin === "null" || !trustedOrigins.has(origin))) ||
      (req.cookies?.token && !origin)
    ) {
      return res.status(403).json({
        status: "fail",
        message: "Cross-site request rejected",
      });
    }

    return next();
  };
};
