import { useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import AdminSubHeader from "@/components/AdminSubHeader";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import {
  appointmentApi,
} from "@/lib/features/appointment/appointmentApi";
import { getSocket } from "@/lib/utils/socket";
import { useDispatch, useSelector } from "react-redux";
import AppointmentTable from "@/components/appointment/AppointmentTable";
import AppointmentReportDownload from "@/components/appointment/AppointmentReportDownload";
import { selectUser } from "@/lib/features/auth/authSlice";
import { homePathForRole } from "@/contants";
// import AppointmentDetailSheet from "@/components/appointment/AppointmentDetailSheet";
// import type { AppointmentRow } from "@/types";

const socket = getSocket();

export default function ManageAppointment() {
  const dispatch = useDispatch();
  const user = useSelector(selectUser);
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedTab = searchParams.get("tab");
  const activeTab = requestedTab === "prescheduled" || requestedTab === "past" ? requestedTab : "walkin";
  const initialSearch = searchParams.get("search") ?? "";

  const handleTabChange = (value: string) => {
    setSearchParams((previous) => {
      const next = new URLSearchParams(previous);
      next.set("tab", value);
      return next;
    }, { replace: true });
  };

  // const isReceptionist = user?.role === "receptionist";

  

  useEffect(() => {
    // const refreshAppointments = () => {
    //   walkInQuery.refetch();
    //   preQuery.refetch();
    //   pastQuery.refetch();
    // };

    const refreshAppointments = () => {
      dispatch(
        appointmentApi.util.invalidateTags([
          "Appointments",
        ])
      );
    };

    socket.on("appointment_created", refreshAppointments);
    socket.on("appointment_updated", refreshAppointments);
    socket.on("appointment_checked_out", refreshAppointments);
    socket.on("appointment_pass_set", refreshAppointments);

    return () => {
      socket.off("appointment_created", refreshAppointments);
      socket.off("appointment_updated", refreshAppointments);
      socket.off("appointment_checked_out", refreshAppointments);
      socket.off("appointment_pass_set", refreshAppointments);
    };

  }, [dispatch]);


  return (
    <section className="space-y-5 mb-10">

      <AdminSubHeader
        showBack={true}
        to={homePathForRole(user?.role)}
        heading="Manage Appointments"
        subh={"View, approve, reject, check-out appointments"}
      />

     

      <Tabs value={activeTab} onValueChange={handleTabChange} className="mt-6 px-4 lg:px-10 gap-0">
        {/* Tabs + Button Row */}
        <div className="relative mb-3 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex sm:flex-1 justify-center">
            <TabsList className="inline-flex w-auto justify-center bg-slate-100 p-1 rounded-full border border-slate-200">
              <TabsTrigger
                value="walkin"
                className="rounded-full px-5 py-2 text-sm font-medium text-slate-700 data-[state=active]:bg-maroon data-[state=active]:text-white data-[state=active]:shadow-sm transition-all"
              >
                All
              </TabsTrigger>

              <TabsTrigger
                value="prescheduled"
                className="rounded-full px-5 py-2 text-sm font-medium text-slate-700 data-[state=active]:bg-maroon data-[state=active]:text-white data-[state=active]:shadow-sm transition-all"
              >
                Pre Scheduled
              </TabsTrigger>

              <TabsTrigger
                value="past"
                className="rounded-full px-5 py-2 text-sm font-medium text-slate-700 data-[state=active]:bg-maroon data-[state=active]:text-white data-[state=active]:shadow-sm transition-all"
              >
                Past
              </TabsTrigger>
            </TabsList>
          </div>

          <div className="shrink-0 flex justify-end">
            <AppointmentReportDownload />
          </div>
        </div>
      
        {/* WALK-IN */}
        <TabsContent value="walkin" className="mt-0">
          <AppointmentTable key={`walkin:${initialSearch}`} type="walkin" initialSearch={initialSearch} />
        </TabsContent>

        {/* PRE-SCHEDULED */}
        <TabsContent value="prescheduled" className="mt-0">
          <AppointmentTable key={`prescheduled:${initialSearch}`} type="prescheduled" initialSearch={initialSearch} />
        </TabsContent>

        {/* PAST */}
        <TabsContent value="past" className="mt-0">
          <AppointmentTable key={`past:${initialSearch}`} type="past" initialSearch={initialSearch} />
        </TabsContent>

      </Tabs>
    </section>
  );
}
