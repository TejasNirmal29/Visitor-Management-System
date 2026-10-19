import { Link, useNavigate } from "react-router-dom";
import { LogOut, Settings as SettingsIcon } from "lucide-react";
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
import { useSelector } from "react-redux";
import { homePathForRole } from "@/contants";
import { useSignOutMutation } from "@/lib/features/auth/authApi";
import { useGetMyOrganizationQuery } from "@/lib/features/platform/platformApi";

export default function Header() {
  const user = useSelector(selectUser);
  const [signOut] = useSignOutMutation();
  const navigate = useNavigate();
  const { data: organization } = useGetMyOrganizationQuery(undefined, {
    skip: !user?.organization_id || user.role === "super_admin",
  });
  const organizationName = organization?.name || user?.organization_name;

  const handleLogout = async () => {
    try {
      await signOut().unwrap();
      navigate("/");
    } catch (err) {
      console.error("Error while logging out: ", err);
    }
  };

  return (
    <div className="bg-zinc-100 sticky top-0 z-50">
      <nav className="flex h-16 w-full items-center justify-between bg-maroon px-4 shadow-lg lg:px-6">
        <div className="flex items-center gap-3">
          <img
            src={getPublicAssetUrl("/app.png")}
            alt="VisitMi logo"
            width={40}
            height={40}
            loading="eager"
            decoding="async"
            className="text-center mx-auto bg-white rounded-full"
          />

          <Link
            to={homePathForRole(user?.role)}
            className="flex flex-col leading-tight"
          >
            <span className="font-bold text-white text-lg">VisitMI</span>
            <p
          className="
                        text-[10px]
                        text-center
                        text-white
                        font-semibold
                        text-muted-foreground
                    "
        >
          Powered by
          <span className="text-gold"> Iravya</span>
        </p>
          </Link>
        </div>

        <div className="flex items-center gap-3">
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
                  <AvatarFallback className="border-2 border-orange-200 bg-amber-500 font-bold text-maroon">
                    {user?.first_name.charAt(0) || "A"}
                    {user?.last_name.charAt(0) || "M"}
                  </AvatarFallback>
                </Avatar>
              </Button>
            </DropdownMenuTrigger>

            <DropdownMenuContent align="end" className="mt-2 w-48">
              <DropdownMenuLabel className="sm:hidden">
                <div className="flex min-w-0 flex-col gap-0.5">
                  <span className="truncate font-semibold text-foreground">
                    {user ? `${user.first_name} ${user.last_name}` : "Admin Manager"}
                  </span>
                  {organizationName && (
                    <span className="truncate text-[11px] text-muted-foreground">
                      {user?.branch_name ? `${organizationName} · ${user.branch_name}` : organizationName}
                    </span>
                  )}
                </div>
              </DropdownMenuLabel>
              <DropdownMenuSeparator className="sm:hidden" />
              <DropdownMenuItem asChild>
                <Link to={`${homePathForRole(user?.role)}/settings`}>
                  <SettingsIcon className="mr-2 h-4 w-4" />
                  <span>Settings</span>
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={handleLogout}
                className="text-red-500 focus:text-red-600"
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
