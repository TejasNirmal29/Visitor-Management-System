import { Outlet } from "react-router-dom";
import Header from "@/components/header/Header";

export default function AdminLayout() {
  return (
    <div className="min-h-dvh bg-background">
      <Header />
      <main id="main-content" className="min-w-0">
        <Outlet />
      </main>
    </div>
  );
}
