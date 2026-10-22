import { selectUser } from "@/lib/features/auth/authSlice"
import {
  ORG_ADMIN_TASKS,
  PLATFORM_SUPER_ADMIN_TASKS,
  RECEPTIONIST_TASKS,
} from "@/tasks"
import { useSelector } from "react-redux"
import DashHomeCard from "./DashHomeCard";
import { getSocket } from "@/lib/utils/socket";
import { useEffect, useMemo, useState } from "react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

import { Button } from "@/components/ui/button";
import { Link } from "react-router-dom";

import {
  Cake,
  CircleHelp,
  Sparkles,
} from "lucide-react";

const socket = getSocket();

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

  const [
    birthdayNotification,
    setBirthdayNotification
  ] = useState<{
    title: string;
    message: string;
  }[]>([]);

  useEffect(() => {
    const handleBirthdayNotification = (
      data: {
        title: string;
        message: string;
      }
    ) => {
      setBirthdayNotification((prev) => [
        ...prev,
        data
      ]);
    };

    socket.on(
      "birthdayNotification",
      handleBirthdayNotification
    );

    return () => {
      socket.off(
        "birthdayNotification",
        handleBirthdayNotification
      );
    };
  }, []);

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

      {birthdayNotification.length > 0 && (
        <div className="fixed bottom-5 right-5 z-50">
          <div className="flex items-center gap-3 rounded-xl border border-yellow-200 bg-white/95 backdrop-blur shadow-2xl p-3 min-w-[320px]">
            <div className="w-11 h-11 rounded-full bg-yellow-100 flex items-center justify-center shrink-0">
              <Cake className="w-5 h-5 text-yellow-700" />
            </div>

            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-1">
                <h3 className="font-semibold text-sm text-maroon">
                  Birthday Wishes
                </h3>

                <Sparkles className="w-4 h-4 text-yellow-500" />
              </div>

              <p className="text-xs text-gray-600 truncate mt-0.5">
                {birthdayNotification[0]?.message}
              </p>
            </div>

            {birthdayNotification.length > 1 && (
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    size="sm"
                    variant="outline"
                    className="text-xs h-8"
                  >
                    +{birthdayNotification.length - 1} more
                  </Button>
                </PopoverTrigger>

                <PopoverContent
                  align="end"
                  className="w-80 p-0 overflow-hidden"
                >
                  <div className="border-b px-4 py-3 bg-muted/40">
                    <h4 className="font-semibold text-sm">
                      Today's Birthdays 🎉
                    </h4>
                  </div>

                  <div className="max-h-72 overflow-y-auto">
                    {birthdayNotification.map((item, index) => (
                      <div
                        key={index}
                        className="flex gap-3 px-4 py-3 border-b last:border-b-0"
                      >
                        <div className="w-9 h-9 rounded-full bg-yellow-100 flex items-center justify-center shrink-0">
                          🎂
                        </div>

                        <div>
                          <p className="text-sm font-medium text-gray-800">
                            {item.title}
                          </p>

                          <p className="text-xs text-gray-500 mt-0.5">
                            {item.message}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </PopoverContent>
              </Popover>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
