import { Outlet, useLocation, Link } from "react-router-dom";
import { useSelector } from "react-redux";
import { ShieldAlert } from "lucide-react";
import Header from "@/components/header/Header";
import { selectUser } from "@/lib/features/auth/authSlice";

export default function AdminLayout() {
  const { pathname } = useLocation();
  const user = useSelector(selectUser);
  const isDashboardHome = pathname === "/admin" || pathname === "/org" || pathname === "/user";

  const isAdminPersona = user?.role === "admin" || user?.branch_access_role === "branch_admin";
  const showRecoveryMandate = Boolean(isAdminPersona && user?.recovery_mandate_pending && !pathname.includes("/settings"));

  return (
    <div className={`min-h-dvh flex flex-col ${isDashboardHome ? "bg-[#2d0a1a]" : "bg-background"}`}>
      <Header />
      {showRecoveryMandate && (
        <aside
          role="region"
          aria-label="Security requirement notification"
          className="bg-amber-600 text-white px-4 py-2 text-xs sm:text-sm font-medium flex items-center justify-between gap-3 shadow-sm"
        >
          <div className="flex items-center gap-2 min-w-0">
            <ShieldAlert className="size-4 shrink-0 text-amber-100" />
            <span className="truncate sm:whitespace-normal">
              <strong>Security Mandate:</strong> Complete your account recovery setup (recovery email) to safeguard admin access.
            </span>
          </div>
          <Link
            to={user?.role === "admin" ? "/org/settings?section=recovery" : "/user/settings?section=recovery"}
            className="underline hover:text-amber-100 whitespace-nowrap text-xs font-semibold shrink-0"
          >
            Configure now →
          </Link>
        </aside>
      )}
      <main id="main-content" className="min-w-0 flex-1 flex flex-col">
        <Outlet />
      </main>
    </div>
  );
}
