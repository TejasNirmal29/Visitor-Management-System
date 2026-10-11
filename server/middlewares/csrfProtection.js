const UNSAFE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

export const createCsrfProtection = (allowedOrigins) => {
  const trustedOrigins = new Set(allowedOrigins);

  return (req, res, next) => {
    if (!UNSAFE_METHODS.has(req.method)) {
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
