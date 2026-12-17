import jwt from "jsonwebtoken";
import { sessionVersionMatches } from "./sessionRegistry.js";

const readCookie = (header, name) => {
  const cookie = String(header || "")
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${name}=`));
  return cookie ? decodeURIComponent(cookie.slice(name.length + 1)) : null;
};

export const createSocketAuthMiddleware = ({
  getUserById,
  isSessionActive,
  jwtSecret = process.env.JWT_SECRET,
}) => async (socket, next) => {
  try {
    const token = readCookie(socket.handshake.headers.cookie, "token");
    if (!token) return next(new Error("Authentication required"));

    const decoded = jwt.verify(token, jwtSecret);
    const user = await getUserById(decoded);
    if (!user || !user.is_active || user.mfa_enrollment_required) return next(new Error("Account is inactive or requires enrollment"));
    if (!sessionVersionMatches(decoded.sessionVersion, user.session_version)) {
      return next(new Error("Session has been revoked"));
    }
    if (isSessionActive && (!decoded.sessionId || !(await isSessionActive(decoded.sessionId, decoded.id, user.session_version)))) {
      return next(new Error("Device session has ended"));
    }
    if (user.organization_id && (!user.organization_is_active || !user.plan_is_active)) {
      return next(new Error("Organization subscription is unavailable"));
    }

    socket.data.user = user;
    socket.data.sessionId = decoded.sessionId;
    return next();
  } catch {
    return next(new Error("Authentication required"));
  }
};
