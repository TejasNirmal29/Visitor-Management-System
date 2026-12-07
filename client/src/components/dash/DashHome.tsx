import { selectUser } from "@/lib/features/auth/authSlice"
import {
  ORG_ADMIN_TASKS,
  PLATFORM_SUPER_ADMIN_TASKS,
  RECEPTIONIST_TASKS,
  TASK_ORDER_MAP,
} from "@/tasks"
import { useSelector } from "react-redux"
import DashHomeCard, { type MenuCardItem } from "./DashHomeCard";
import { useMemo } from "react";
import { Link } from "react-router-dom";

import { CircleHelp } from "lucide-react";
import FirstLoginUpgradeModal from "@/components/saas/FirstLoginUpgradeModal";
import QuotaViolationBanner from "@/components/saas/QuotaViolationBanner";

export default function DashHome() {
  const user = useSelector(selectUser);
  const role = user?.role;

  const tasks = useMemo(() => {
    if (role === "super_admin") {
      return PLATFORM_SUPER_ADMIN_TASKS;
    }
    let roleTasks: MenuCardItem[] = [];
    if (role === "admin") {
      roleTasks = ORG_ADMIN_TASKS.filter((task) => {
        if (task.key === "check-in") {
          return user?.features?.walk_in_check_in === true || user?.features?.pre_schedule_check_in === true;
        }
        if (task.key === "analytics") return user?.features?.smart_reports === true;
        if (task.key === "audit") return user?.features?.audit_logs === true;
        return true;
      });
    } else if (user?.branch_access_role === "branch_admin") {
      roleTasks = ORG_ADMIN_TASKS
        .filter((task) => task.key !== "audit")
        .filter((task) => task.key !== "check-in" || user?.features?.walk_in_check_in === true || user?.features?.pre_schedule_check_in === true)
        .filter((task) => task.key !== "analytics" || user?.features?.smart_reports === true)
        .map((task) => ({ ...task, path: task.path.replace("/org", "/user") }));
    } else {
      roleTasks = RECEPTIONIST_TASKS.filter((task) =>
        task.key !== "check-in" || user?.features?.walk_in_check_in === true || user?.features?.pre_schedule_check_in === true
      );
    }

    return [...roleTasks].sort((a, b) => (TASK_ORDER_MAP[a.key] ?? 99) - (TASK_ORDER_MAP[b.key] ?? 99));
  }, [role, user?.branch_access_role, user?.features]);

  return (
    <div
      className="relative flex flex-1 w-full min-h-[calc(100dvh-4rem)] flex-col px-4 sm:px-6 pt-3 sm:pt-4 pb-6 bg-[#2d0a1a]"
      style={{
        background: `
          radial-gradient(
            circle at 50% 0%,
            var(--color-maroon) 0%,
            var(--color-maroon-dark) 100%
          )
        `,
        backgroundColor: "var(--color-maroon-dark, #2d0a1a)",
      }}
    >
      {role === "admin" && (
        <div className="w-full max-w-7xl mx-auto mb-3">
          <QuotaViolationBanner variant="dashboard" />
        </div>
      )}

      <DashHomeCard tasks={tasks} />

      {role === "admin" && <FirstLoginUpgradeModal />}

      {(role === "admin" || role === "user") && (
        <div className="mt-6 flex justify-start sm:fixed sm:bottom-4 sm:left-6 sm:mt-0 z-20">
          <Link
            to={role === "admin" ? "/org/help" : "/user/help"}
            className="inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-white/90 transition border border-white/15 bg-white/10 backdrop-blur-md shadow-sm hover:bg-white/20 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
          >
            <CircleHelp className="size-4" aria-hidden="true" />
            Help & Guidelines
          </Link>
        </div>
      )}
    </div>
  );
}
