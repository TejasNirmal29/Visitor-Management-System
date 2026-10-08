import { Outlet } from "react-router-dom";
import Header from "@/components/header/Header";

export default function AdminLayout() {
  return (
    <div className="app-container">
      <Header />
      <main className="">
        <Outlet />
      </main>
    </div>
  );
}
