import { Link, useNavigate } from "react-router-dom";
import { LogOut } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from "@/components/ui/dropdown-menu";

import { Button } from "@/components/ui/button";
import { getPublicAssetUrl } from "@/lib/utils/helperFunctions";

import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { clearUser, selectUser } from "@/lib/features/auth/authSlice";
import { useDispatch, useSelector } from "react-redux";
import { homePathForRole, ROLES } from "@/contants";
import { useSignOutMutation } from "@/lib/features/auth/authApi";
import { DEMO_STORAGE_KEY } from "@/data/demoSaaS";

export default function Header() {
  const user = useSelector(selectUser);
  const dispatch = useDispatch();
  const [signOut] = useSignOutMutation();
  const navigate = useNavigate();
  const isDemo = !!sessionStorage.getItem(DEMO_STORAGE_KEY);

  const handleLogout = async () => {
    try {
      if (isDemo) {
        sessionStorage.removeItem(DEMO_STORAGE_KEY);
        dispatch(clearUser());
        navigate("/");
        return;
      }
      await signOut().unwrap();
      navigate("/");
    } catch (err) {
      console.error("Error while logging out: ", err);
    }
  };

  const roleLabel =
    user?.role && user.role in ROLES
      ? ROLES[user.role as keyof typeof ROLES].text
      : user?.role;

  return (
    <div className="bg-zinc-100 sticky top-0 z-50">
      <nav
        className="w-full px-4 lg:px-6 h-16 flex items-center justify-between bg-maroon shadow-lg"
        style={{
          background:
            "linear-gradient(90deg, rgb(112, 26, 64) 0%, rgb(84, 11, 40) 100%)",
        }}
      >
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
            <span className="font-bold text-white text-lg">Iravya</span>
          </Link>
        </div>

        <div className="flex items-center gap-3">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <div className="flex items-center gap-2">
                <span className="hidden sm:block text-sm font-semibold text-white tracking-wide">
                  {user
                    ? `${user.first_name} ${user.last_name} (${roleLabel})`
                    : "Admin Manager"}
                  {isDemo ? " · Demo" : ""}
                </span>
                <Button
                  variant="ghost"
                  className="flex items-center gap-2 px-2 py-1.5 hover:bg-transparent focus-visible:ring-0"
                >
                  <Avatar className="w-9 h-9">
                    <AvatarFallback className="bg-amber-500 text-maroon font-bold border-2 border-orange-200">
                      {user?.first_name.charAt(0) || "A"}
                      {user?.last_name.charAt(0) || "M"}
                    </AvatarFallback>
                  </Avatar>
                </Button>
              </div>
            </DropdownMenuTrigger>

            <DropdownMenuContent align="end" className="w-44 mt-2">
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
