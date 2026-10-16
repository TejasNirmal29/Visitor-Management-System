import { Link, useNavigate } from "react-router-dom";
import { LogOut, Settings as SettingsIcon } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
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
            className="text-center mx-auto mb-2 bg-white rounded-full"
          />

          <Link
            to={homePathForRole(user?.role)}
            className="flex flex-col leading-tight"
          >
            <span className="font-bold text-white text-lg">VisitMI</span>
          </Link>
        </div>

        <div className="flex items-center gap-3">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" className="flex h-auto items-center gap-2 px-2 py-1.5 text-white hover:bg-white/10 hover:text-white">
                <span className="hidden min-w-0 text-right leading-tight sm:flex sm:flex-col">
                  <span className="max-w-48 truncate text-sm font-semibold tracking-wide">
                    {user ? `${user.first_name} ${user.last_name}` : "Admin Manager"}
                  </span>
                  {organizationName && (
                    <span className="max-w-48 truncate text-xs text-white/75">
                      {organizationName}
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
