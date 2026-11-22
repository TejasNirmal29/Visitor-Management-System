
import { logSafeError } from "../utils/safeLogger.js";

export const globalErrorHandler = (err, req, res, next) => {
  err.statusCode = err.statusCode || 500;
  err.status = err.status || 'error';

  if (process.env.NODE_ENV === 'development') {
    // Detailed error for developers
    res.status(err.statusCode).json({
      status: err.status,
      error: err,
      message: err.message,
      ...(Array.isArray(err.violations) && err.violations.length > 0 ? { violations: err.violations } : {}),
      ...(Array.isArray(err.errors) && err.errors.length > 0 ? { errors: err.errors } : {}),
      stack: err.stack
    });
  } else {
    // Production: Leaner error for users
    if (err.isOperational) {
      res.status(err.statusCode).json({
        status: err.status,
        message: err.message,
        ...(Array.isArray(err.violations) && err.violations.length > 0 ? { violations: err.violations } : {}),
        ...(Array.isArray(err.errors) && err.errors.length > 0 ? { errors: err.errors } : {})
      });
    } else {
      // Non-operational: Don't leak implementation details
      logSafeError("api_request_failed", err, {
        method: req.method,
        route: req.route?.path || req.baseUrl || "unmatched_route",
        statusCode: err.statusCode,
      });
      res.status(500).json({
        status: 'error',
        message: 'Something went very wrong!'
      });
    }
  }
};
