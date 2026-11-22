import { Outlet, useLocation } from "react-router-dom";
import Header from "@/components/header/Header";

export default function AdminLayout() {
  const { pathname } = useLocation();
  const isDashboardHome = pathname === "/admin" || pathname === "/org" || pathname === "/user";

  return (
    <div className={`min-h-dvh flex flex-col ${isDashboardHome ? "bg-[#2d0a1a]" : "bg-background"}`}>
      <Header />
      <main id="main-content" className="min-w-0 flex-1 flex flex-col">
        <Outlet />
      </main>
    </div>
  );
}
