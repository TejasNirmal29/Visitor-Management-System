import { Navigate, Outlet, useLocation } from "react-router-dom"
import LoadingSpinner from "./components/LoadinSpinner"
import { useSelector } from "react-redux"
import { selectAuth, selectUser } from "./lib/features/auth/authSlice"
import type { UserRole } from "./contants"

interface ProtectedRouteProps {
    allowedRoles?: UserRole[];
    requiredBranchAccessRole?: "branch_admin";
}

export default function ProtectedRoute({ allowedRoles, requiredBranchAccessRole }: ProtectedRouteProps) {
    const { isAuthChecked } = useSelector(selectAuth);
    const user = useSelector(selectUser)
    const location = useLocation()
    if (!isAuthChecked) {
        return <LoadingSpinner />
    }


    if (!user) {
        const target = location.pathname + location.search;
        const redirectTo = target && target !== "/" ? `?redirectTo=${encodeURIComponent(target)}` : "";
        return <Navigate to={`/${redirectTo}`} replace />
    }

    if (user.mfa_enrollment_required) {
        const settingsPath = user.role === "super_admin" ? "/admin/settings" : user.role === "admin" ? "/org/settings" : "/user/settings";
        if (location.pathname !== settingsPath || new URLSearchParams(location.search).get("section") !== "authentication") {
            return <Navigate to={settingsPath + "?section=authentication"} replace />;
        }
    }

    if (allowedRoles && !allowedRoles.includes(user.role)) {
        return <Navigate to="/" replace />
    }
    if (requiredBranchAccessRole && user.branch_access_role !== requiredBranchAccessRole) {
        return <Navigate to={user.role === "admin" ? "/org" : "/user"} replace />
    }
    if (user.role === "admin" && user.billing_only && !user.mfa_enrollment_required &&
        !["/org/settings", "/org/subscription", "/org/upgrade", "/org/team"].includes(location.pathname)) {
        return <Navigate to="/org/settings?section=billing" replace />
    }

    return <Outlet />
}
