import { Outlet } from "react-router-dom";
import Header from "@/components/header/Header";
import { DemoSaaSProvider } from "@/lib/demoSaaSContext";

export default function AdminLayout() {
  return (
    <DemoSaaSProvider>
      <div className="app-container">
        <Header />
        <main className="">
          <Outlet />
        </main>
      </div>
    </DemoSaaSProvider>
  );
}
