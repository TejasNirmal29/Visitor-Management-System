import { Link, useLocation, useNavigate } from "react-router-dom";
import { Bell, CheckCheck, Circle, Clock, LogOut, Settings as SettingsIcon } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";

import { Button } from "@/components/ui/button";
import { getPublicAssetUrl } from "@/lib/utils/helperFunctions";

import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { selectUser } from "@/lib/features/auth/authSlice";
import { useDispatch, useSelector } from "react-redux";
import { homePathForRole } from "@/contants";
import { useSignOutMutation } from "@/lib/features/auth/authApi";
import { useGetMyOrganizationQuery } from "@/lib/features/platform/platformApi";
import { useGetMyNotificationsQuery, useMarkAllNotificationsReadMutation, useMarkNotificationReadMutation } from "@/lib/features/notifications/notificationApi";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { getSocket } from "@/lib/utils/socket";
import { useEffect } from "react";
import BranchSelectorDropdown from "./BranchSelectorDropdown";
import { resetActiveBranch } from "@/lib/features/branch/activeBranchSlice";

const notificationDate = (value: string) => new Intl.DateTimeFormat(undefined, {
  month: "short", day: "numeric", hour: "numeric", minute: "2-digit",
}).format(new Date(value));

export default function Header() {
  const dispatch = useDispatch();
  const user = useSelector(selectUser);
  const { pathname } = useLocation();
  const isDashboardHome = pathname === "/admin" || pathname === "/org" || pathname === "/user";
  const [signOut] = useSignOutMutation();
  const navigate = useNavigate();
  const { data: organization } = useGetMyOrganizationQuery(undefined, {
    skip: !user?.organization_id || user.role === "super_admin",
  });
  const organizationName = organization?.name || user?.organization_name;
  const { data: notificationResponse, refetch: refetchNotifications } = useGetMyNotificationsQuery({ userId: user?.id ?? "", limit: 10 }, {
    skip: !user,
    pollingInterval: 60_000,
  });
  const [markRead] = useMarkNotificationReadMutation();
  const [markAllRead, { isLoading: isMarkingAllRead }] = useMarkAllNotificationsReadMutation();
  const notifications = notificationResponse?.data?.notifications ?? [];
  const unreadCount = notificationResponse?.data?.unread_count ?? 0;

  useEffect(() => {
    if (!user) return;
    const socket = getSocket();
    const handleNewNotification = () => { void refetchNotifications(); };
    socket.on("notification_created", handleNewNotification);
    return () => { socket.off("notification_created", handleNewNotification); };
  }, [user?.id, refetchNotifications]);

  const handleLogout = async () => {
    try {
      await signOut().unwrap();
      dispatch(resetActiveBranch());
      navigate("/");
    } catch (err) {
      console.error("Error while logging out: ", err);
    }
  };

  return (
    <div className={`${isDashboardHome ? "" : "animate-header-slide-down"} sticky top-0 z-50`}>
      <nav className="flex h-16 w-full items-center justify-between gap-1.5 sm:gap-2 bg-maroon px-2 sm:px-4 lg:px-6">
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-3">
          <img
            src={getPublicAssetUrl("/app.png")}
            alt="Visit MI logo"
            width={40}
            height={40}
            loading="eager"
            decoding="async"
            className="size-8 shrink-0 rounded-full bg-white text-center sm:size-10"
          />

          <Link
            to={homePathForRole(user?.role)}
            className="flex shrink-0 flex-col whitespace-nowrap leading-tight"
          >
            <span className="text-sm font-bold text-white sm:text-lg">Visit MI</span>
            <p className="text-start text-[9px] sm:text-[10px] font-semibold text-white/85">
              Powered by
              <span className="text-gold"> Iravya</span>
            </p>
          </Link>
        </div>

        <div className="flex min-w-0 items-center gap-1.5 sm:gap-3">
          {user && user.role !== "super_admin" && <BranchSelectorDropdown />}
          {user?.role === "admin" && user?.is_trial && user?.trial_days_remaining != null && (
            <Link
              to="/org/settings?section=billing"
              className="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-amber-400/20 hover:bg-amber-400/30 border border-amber-300/40 px-3 py-1 text-xs font-semibold text-amber-100 transition-colors shadow-2xs"
            >
              <Clock className="size-3.5 text-amber-300" />
              <span>Trial: {user.trial_days_remaining} {user.trial_days_remaining === 1 ? "day" : "days"} left</span>
              <span className="text-[10px] text-white font-medium underline ml-0.5">Upgrade</span>
            </Link>
          )}

          <Popover>
            <PopoverTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                aria-label={unreadCount ? `Notifications, ${unreadCount} unread` : "Notifications"}
                className="relative size-9 rounded-full p-0 text-white shadow-none bg-white/10 hover:bg-white/30 hover:text-white"
              >
                <Bell className="size-4" aria-hidden="true" />
                {unreadCount > 0 && (
                  <span className="absolute -right-0.5 -top-0.5 flex min-w-5 items-center justify-center rounded-full border-2 border-maroon bg-amber-400 px-1 text-[10px] font-bold leading-4 text-maroon">
                    {unreadCount > 99 ? "99+" : unreadCount}
                  </span>
                )}
              </Button>
            </PopoverTrigger>
            <PopoverContent align="end" sideOffset={10} className="w-[min(24rem,calc(100vw-1.5rem))] gap-0 overflow-hidden p-0">
              <div className="flex items-center justify-between border-b px-4 py-3">
                <div>
                  <h2 className="text-sm font-semibold">Notifications</h2>
                  <p className="text-xs text-muted-foreground">{unreadCount ? `${unreadCount} unread` : "You're all caught up"}</p>
                </div>
                {unreadCount > 0 && (
                  <Button variant="ghost" size="sm" disabled={isMarkingAllRead} onClick={() => void markAllRead()} className="h-8 gap-1.5 px-2 text-xs">
                    <CheckCheck className="size-4" /> Mark all read
                  </Button>
                )}
              </div>
              <div className="max-h-[min(70vh,26rem)] overflow-y-auto">
                {notifications.length === 0 ? (
                  <div className="px-5 py-10 text-center">
                    <Bell className="mx-auto mb-2 size-6 text-muted-foreground/50" />
                    <p className="text-sm font-medium">No notifications yet</p>
                    <p className="mt-1 text-xs text-muted-foreground">Important visit and account updates will appear here.</p>
                  </div>
                ) : notifications.map((notification) => (
                  <button
                    type="button"
                    key={notification.id}
                    onClick={async () => {
                      if (!notification.read_at) await markRead(notification.id).unwrap().catch(() => {});
                      if (notification.link) navigate(notification.link);
                    }}
                    className={`flex w-full gap-3 border-b px-4 py-3 text-left transition-colors last:border-b-0 hover:bg-muted/60 ${notification.read_at ? "bg-background" : "bg-rose-50/70"}`}
                  >
                    <span className="mt-1.5 shrink-0" aria-hidden="true">
                      {notification.read_at ? <Circle className="size-2 fill-transparent text-muted-foreground/50" /> : <Circle className="size-2 fill-maroon text-maroon" />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-start justify-between gap-2">
                        <span className="text-sm font-semibold text-foreground">{notification.title}</span>
                        <span className="shrink-0 text-[10px] text-muted-foreground">{notificationDate(notification.created_at)}</span>
                      </span>
                      <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">{notification.message}</span>
                    </span>
                  </button>
                ))}
              </div>
            </PopoverContent>
          </Popover>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                className="flex h-auto items-center gap-2 px-2 py-1.5 text-white shadow-none hover:border-transparent hover:bg-transparent hover:text-white hover:shadow-none aria-expanded:border-transparent aria-expanded:bg-transparent aria-expanded:text-white"
              >
                <span className="hidden min-w-0 text-right leading-tight sm:flex sm:flex-col">
                  <span className="max-w-48 truncate text-sm font-semibold tracking-wide">
                    {user ? `${user.first_name} ${user.last_name}` : "Admin Manager"}
                  </span>
                  {organizationName && (
                    <span className="max-w-48 truncate text-xs text-white/75">
                      {user?.branch_name ? `${organizationName} · ${user.branch_name}` : organizationName}
                    </span>
                  )}
                </span>
                <Avatar className="size-9">
                  <AvatarFallback className="border-2 border-orange-200 bg-amber-500 font-bold text-maroon uppercase">
                    {user?.first_name.charAt(0) || "A"}
                    {user?.last_name.charAt(0) || "M"}
                  </AvatarFallback>
                </Avatar>
              </Button>
            </DropdownMenuTrigger>

            <DropdownMenuContent align="end" className="mt-2 w-56 sm:w-48">
              <DropdownMenuLabel className="px-3.5 py-2.5 sm:hidden">
                <div className="flex min-w-0 flex-col gap-1">
                  <span className="truncate text-base font-bold text-foreground">
                    {user ? `${user.first_name} ${user.last_name}` : "Admin Manager"}
                  </span>
                  {organizationName && (
                    <span className="truncate text-xs font-medium text-muted-foreground">
                      {user?.branch_name ? `${organizationName} · ${user.branch_name}` : organizationName}
                    </span>
                  )}
                </div>
              </DropdownMenuLabel>
              <DropdownMenuSeparator className="sm:hidden" />
              <DropdownMenuItem asChild className="py-2.5 text-sm sm:py-2">
                <Link to={`${homePathForRole(user?.role)}/settings`}>
                  <SettingsIcon className="mr-2 h-4 w-4" />
                  <span>Settings</span>
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={handleLogout}
                className="py-2.5 text-sm text-red-500 focus:text-red-600 sm:py-2"
              >
                <LogOut className="mr-2 h-4 w-4" />
                <span>Logout</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </nav>
    </div>
  );
}
