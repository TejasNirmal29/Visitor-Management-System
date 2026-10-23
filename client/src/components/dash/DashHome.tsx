import { selectUser } from "@/lib/features/auth/authSlice"
import {
  ORG_ADMIN_TASKS,
  PLATFORM_SUPER_ADMIN_TASKS,
  RECEPTIONIST_TASKS,
} from "@/tasks"
import { useSelector } from "react-redux"
import DashHomeCard from "./DashHomeCard";
import { useMemo } from "react";
import { Link } from "react-router-dom";

import { CircleHelp } from "lucide-react";

export default function DashHome() {
  const user = useSelector(selectUser);
  const role = user?.role;

  const tasks = useMemo(() => {
    if (role === "super_admin") {
      return PLATFORM_SUPER_ADMIN_TASKS;
    }
    if (role === "admin") {
      return ORG_ADMIN_TASKS.filter((task) => {
        if (task.key === "check-in") {
          return user?.features?.walk_in_check_in === true || user?.features?.pre_schedule_check_in === true;
        }
        if (task.key === "analytics") return user?.features?.smart_reports === true;
        if (task.key === "audit") return user?.features?.audit_logs === true;
        return true;
      });
    }
    if (user?.branch_access_role === "branch_admin") {
      return ORG_ADMIN_TASKS
        .filter((task) => task.key !== "audit")
        .filter((task) => task.key !== "check-in" || user?.features?.walk_in_check_in === true || user?.features?.pre_schedule_check_in === true)
        .filter((task) => task.key !== "analytics" || user?.features?.smart_reports === true)
        .map((task) => ({ ...task, path: task.path.replace("/org", "/user") }));
    }
    return RECEPTIONIST_TASKS.filter((task) =>
      task.key !== "check-in" || user?.features?.walk_in_check_in === true || user?.features?.pre_schedule_check_in === true
    );
  }, [role, user?.branch_access_role, user?.features]);

  return (
    <div className="relative flex min-h-[calc(100dvh-4rem)] flex-col p-6 pb-16"
      style={{
        background: `
    radial-gradient(
      circle at 50% 0%,
      var(--color-maroon) 0%,
      var(--color-maroon-dark) 100%
    )
  `
      }}
    >
      <DashHomeCard tasks={tasks} />

      {(role === "admin" || role === "user") && (
        <Link
          to={role === "admin" ? "/org/help" : "/user/help"}
          className="absolute bottom-4 left-6 inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-white transition border border-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
        >
          <CircleHelp className="size-4" aria-hidden="true" />
          Help & Guidelines
        </Link>
      )}

    </div>
  )
}
